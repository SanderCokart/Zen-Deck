import { PanelToggle } from "./panel-toggle";

/** Chrome 114+ `sidePanel` is not on WXT's `browser` types. */
type SidePanelOpenOptions = { windowId: number } | { tabId: number };

type SidePanelApi = {
  open: (options: SidePanelOpenOptions) => Promise<void>;
  close?: (options: { windowId: number } | { tabId: number }) => Promise<void>;
  setPanelBehavior: (options: { openPanelOnActionClick: boolean }) => Promise<void>;
};

type CommandTab = { id?: number; windowId?: number };

export const SIDE_PANEL_OPENED = "chrome-deck:side-panel-opened";
export const SIDE_PANEL_CLOSED = "chrome-deck:side-panel-closed";
export const CLOSE_SIDE_PANEL = "chrome-deck:close-side-panel";
/** The worker asks a window's panel page whether it is there; it answers `true`. */
export const PING_SIDE_PANEL = "chrome-deck:ping-side-panel";

/**
 * `sidePanel.open()` must run in the same turn as the user gesture. Awaiting
 * `windows.getCurrent()` (a service worker has no current window) drops it,
 * which is why the New Tab button worked and the command did not.
 */
export function sidePanelOpenOptions(tab?: CommandTab | null): SidePanelOpenOptions | undefined {
  if (tab?.id != null) return { tabId: tab.id };
  if (tab?.windowId != null) return { windowId: tab.windowId };
  return undefined;
}

export function chromeSidePanel(): SidePanelApi {
  const chromeApi = (globalThis as { chrome?: { sidePanel?: SidePanelApi } }).chrome;
  if (chromeApi?.sidePanel == null) {
    throw new Error("chrome.sidePanel is unavailable");
  }
  return chromeApi.sidePanel;
}

const toggle = new PanelToggle();

/** After the last press, how long to wait before asking Chrome which panels exist. */
const RECONCILE_MS = 400;
let reconcileTimer: ReturnType<typeof setTimeout> | undefined;

function isSidePanelPresenceMessage(raw: unknown): raw is {
  type: typeof SIDE_PANEL_OPENED | typeof SIDE_PANEL_CLOSED;
  windowId: number;
  pageId?: string;
} {
  if (raw == null || typeof raw !== "object") return false;
  const message = raw as { type?: unknown; windowId?: unknown; pageId?: unknown };
  return (
    (message.type === SIDE_PANEL_OPENED || message.type === SIDE_PANEL_CLOSED) &&
    typeof message.windowId === "number" &&
    (message.pageId === undefined || typeof message.pageId === "string")
  );
}

/**
 * Whether a panel page answers for this window. `runtime.getContexts` is not
 * used: its side panel entries do not reliably name their window, which
 * made every open panel look closed.
 */
async function panelAnswers(windowId: number): Promise<boolean> {
  try {
    return (await browser.runtime.sendMessage({ type: PING_SIDE_PANEL, windowId })) === true;
  } catch {
    return false;
  }
}

/** The windows (of those asked) whose panel page answers. */
async function openPanelWindows(windowIds: Iterable<number>): Promise<Set<number>> {
  const ids = [...windowIds];
  const answers = await Promise.all(ids.map(panelAnswers));
  return new Set(ids.filter((_, index) => answers[index]));
}

/** Once presses stop, Chrome's list of panel pages replaces the guess. */
function scheduleReconcile(): void {
  if (reconcileTimer) clearTimeout(reconcileTimer);
  reconcileTimer = setTimeout(() => {
    reconcileTimer = undefined;
    const press = toggle.lastPress;
    void openPanelWindows(toggle.knownWindows()).then((open) => toggle.reconcile(open, press));
  }, RECONCILE_MS);
}

/** `close()` (Chrome 141+), and the page closes itself if that fails or is missing. */
async function closeSidePanel(windowId: number): Promise<void> {
  const panel = chromeSidePanel();
  try {
    if (panel.close) {
      await panel.close({ windowId });
      return;
    }
  } catch {
    // Opened for a tab, or already going: ask the page itself below.
  }
  await browser.runtime.sendMessage({ type: CLOSE_SIDE_PANEL, windowId }).catch(() => {});
}

function openSidePanel(options: SidePanelOpenOptions): Promise<boolean> {
  try {
    return chromeSidePanel()
      .open(options)
      .then(
        () => true,
        () => false,
      );
  } catch {
    return Promise.resolve(false);
  }
}

/** Open or close from a command, context menu, or other gesture that still has a tab. */
export function toggleSidePanelFromGesture(tab?: CommandTab | null): void {
  const options = sidePanelOpenOptions(tab);
  if (tab?.windowId == null) {
    if (options) void openSidePanel(options);
    else console.warn("[chrome-deck] side panel open needs a tab from the user gesture");
    return;
  }
  const windowId = tab.windowId;
  const { action, press } = toggle.press(windowId);
  // open() must be called now, inside the user gesture.
  const done = action === "open" && options ? openSidePanel(options) : closeSidePanel(windowId).then(() => true);
  void done.then((ok) => {
    toggle.settled(windowId, press, ok);
    scheduleReconcile();
  });
}

/** Kept for the New Tab button, which only opens. */
export function openSidePanelFromGesture(tab?: CommandTab | null): void {
  const options = sidePanelOpenOptions(tab);
  if (options == null) {
    console.warn("[chrome-deck] side panel open needs a tab from the user gesture");
    return;
  }
  void openSidePanel(options).then(scheduleReconcile);
}

/** Chrome's `onCommand` passes the active tab; the polyfill's often does not. */
export function registerOpenSidePanelCommand(): void {
  const commands = (
    globalThis as {
      chrome?: {
        commands?: {
          onCommand: { addListener: (listener: (command: string, tab?: CommandTab) => void) => void };
        };
      };
    }
  ).chrome?.commands;
  commands?.onCommand.addListener((command, tab) => {
    if (command !== "open-side-panel") return;
    toggleSidePanelFromGesture(tab);
  });
}

/** Track which windows show the panel so the command can close it. */
export function registerSidePanelLifecycle(): void {
  // A worker restart forgets everything: ask every window's panel.
  const press = toggle.lastPress;
  void browser.windows
    .getAll()
    .then((windows) => openPanelWindows(windows.flatMap((window) => (window.id != null ? [window.id] : []))))
    .then((open) => toggle.reconcile(open, press))
    .catch(() => undefined);
  browser.windows.onRemoved.addListener((windowId) => toggle.windowRemoved(windowId));
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (!isSidePanelPresenceMessage(raw)) return;
    const pageId = raw.pageId ?? "";
    if (raw.type === SIDE_PANEL_OPENED) toggle.pageOpened(raw.windowId, pageId);
    else toggle.pageClosed(raw.windowId, pageId);
    scheduleReconcile();
  });
}
