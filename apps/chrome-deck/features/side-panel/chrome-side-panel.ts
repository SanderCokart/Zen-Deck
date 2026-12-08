/** Chrome 114+ `sidePanel` is not on WXT's `browser` types. */
type SidePanelOpenOptions = { windowId: number } | { tabId: number };

type SidePanelApi = {
  open: (options: SidePanelOpenOptions) => Promise<void>;
  close?: (options: { windowId: number } | { tabId: number }) => Promise<void>;
  setPanelBehavior: (options: { openPanelOnActionClick: boolean }) => Promise<void>;
};

type CommandTab = { id?: number; windowId?: number };

type ExtensionContext = { contextType?: string; windowId?: number };

export const SIDE_PANEL_OPENED = "chrome-deck:side-panel-opened";
export const SIDE_PANEL_CLOSED = "chrome-deck:side-panel-closed";
export const CLOSE_SIDE_PANEL = "chrome-deck:close-side-panel";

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

/** Close does not need a user gesture; open does. */
export function sidePanelToggleAction(
  openWindowIds: ReadonlySet<number>,
  tab?: CommandTab | null,
): "open" | "close" {
  return tab?.windowId != null && openWindowIds.has(tab.windowId) ? "close" : "open";
}

export function chromeSidePanel(): SidePanelApi {
  const chromeApi = (globalThis as { chrome?: { sidePanel?: SidePanelApi } }).chrome;
  if (chromeApi?.sidePanel == null) {
    throw new Error("chrome.sidePanel is unavailable");
  }
  return chromeApi.sidePanel;
}

const openWindowIds = new Set<number>();

export function markSidePanelOpen(windowId: number): void {
  openWindowIds.add(windowId);
}

export function markSidePanelClosed(windowId: number): void {
  openWindowIds.delete(windowId);
}

function isSidePanelPresenceMessage(
  raw: unknown,
): raw is { type: typeof SIDE_PANEL_OPENED | typeof SIDE_PANEL_CLOSED; windowId: number } {
  if (raw == null || typeof raw !== "object") return false;
  const message = raw as { type?: unknown; windowId?: unknown };
  return (
    (message.type === SIDE_PANEL_OPENED || message.type === SIDE_PANEL_CLOSED) &&
    typeof message.windowId === "number"
  );
}

function chromeRuntimeGetContexts(): Promise<ExtensionContext[]> {
  const runtime = (
    globalThis as {
      chrome?: {
        runtime?: {
          getContexts?: (filter: { contextTypes: string[] }) => Promise<ExtensionContext[]>;
        };
      };
    }
  ).chrome?.runtime;
  if (runtime?.getContexts == null) return Promise.resolve([]);
  return runtime.getContexts({ contextTypes: ["SIDE_PANEL"] });
}

async function hydrateOpenSidePanels(): Promise<void> {
  const contexts = await chromeRuntimeGetContexts().catch(() => []);
  for (const context of contexts) {
    if (context.windowId != null) openWindowIds.add(context.windowId);
  }
}

async function closeSidePanel(windowId: number): Promise<void> {
  const panel = chromeSidePanel();
  if (panel.close) {
    await panel.close({ windowId });
    openWindowIds.delete(windowId);
    return;
  }
  await browser.runtime.sendMessage({ type: CLOSE_SIDE_PANEL, windowId }).catch(() => {});
}

/** Open or close from a command, context menu, or other gesture that still has a tab. */
export function toggleSidePanelFromGesture(tab?: CommandTab | null): void {
  if (sidePanelToggleAction(openWindowIds, tab) === "close" && tab?.windowId != null) {
    void closeSidePanel(tab.windowId);
    return;
  }
  const options = sidePanelOpenOptions(tab);
  if (options == null) {
    console.warn("[chrome-deck] side panel open needs a tab from the user gesture");
    return;
  }
  void chromeSidePanel().open(options);
}

/** Kept for the New Tab button, which only opens. */
export function openSidePanelFromGesture(tab?: CommandTab | null): void {
  const options = sidePanelOpenOptions(tab);
  if (options == null) {
    console.warn("[chrome-deck] side panel open needs a tab from the user gesture");
    return;
  }
  void chromeSidePanel().open(options);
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

/** Track which windows already show the panel so the command can close it. */
export function registerSidePanelLifecycle(): void {
  void hydrateOpenSidePanels();
  browser.windows.onRemoved.addListener((windowId) => openWindowIds.delete(windowId));
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (!isSidePanelPresenceMessage(raw)) return;
    if (raw.type === SIDE_PANEL_OPENED) markSidePanelOpen(raw.windowId);
    else markSidePanelClosed(raw.windowId);
  });
}
