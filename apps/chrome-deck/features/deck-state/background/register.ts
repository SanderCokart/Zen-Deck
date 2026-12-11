/**
 * Wires Chrome's tab and window events into the Deck adapter, behind the
 * experimental "Deck-owned tabs" switch (`deckStateEnabled`). While the
 * switch is off nothing here reacts, and the old Chrome-strip model (Zen pins,
 * bookmark spaces) keeps running. Listeners are added synchronously at worker
 * start, as MV3 requires; each one checks the switch when it fires.
 */
import { tabValueHub } from "@/features/deck/background/tab-values";
import { browserDeckStoreAreas } from "./store";
import { browserDeckChromePort, createDeckAdapter, type DeckAdapter } from "./adapter";
import { findTabByChromeId, isPlaceholderUrl, type DeckEvent } from "../model/reducer";
import { isDeckNewTabTab } from "@/features/search/deck-new-tab";
import type { DeckModel } from "../model/schema";
import { isExternalOpen } from "./external";
import { FOCUS_QUIET_MS, FOCUS_RECHECK_MS, focusedShowsPlaceholder } from "./focus";

/** Where the old experimental switch was stored; removed at start. */
const OLD_SWITCH_KEY = "deckStateEnabled";

/**
 * Deck owns the tabs; there is no other mode since 2026-12-11. The old
 * model's branches behind this stay until plan phase 8 removes them.
 */
export function isDeckStateOn(): Promise<boolean> {
  return Promise.resolve(true);
}

let adapter: DeckAdapter | undefined;

const changeListeners = new Set<() => void>();

/** Called after the model changes (order, pins, folders, links), so lists re-fetch. */
export function onDeckChanged(listener: () => void): void {
  changeListeners.add(listener);
}

export function deckAdapter(): DeckAdapter {
  adapter ??= createDeckAdapter({
    areas: browserDeckStoreAreas(),
    chrome: browserDeckChromePort(),
    onChange: () => {
      for (const listener of changeListeners) listener();
    },
    forgetTabValues: (deckTabId) => tabValueHub.forget(deckTabId),
  });
  return adapter;
}

/** The model, after every queued event. */
export function deckRead(): Promise<DeckModel> {
  return enqueue(async () => undefined).then(() => deckAdapter().read());
}

/** Queue a UI event behind the Chrome events already waiting. */
export function deckDispatch(event: DeckEvent): Promise<void> {
  return enqueue(() => deckAdapter().dispatch(event));
}

/** Popups (settings, timer), devtools and app windows are not Deck's. */
const normalWindows = new Map<number, boolean>();

async function isDeckWindow(windowId: number | undefined): Promise<boolean> {
  if (windowId == null || windowId < 0) return false;
  const known = normalWindows.get(windowId);
  if (known != null) return known;
  const window = await browser.windows.get(windowId).catch(() => undefined);
  const deck = window?.type === "normal" && !window.incognito;
  normalWindows.set(windowId, deck);
  return deck;
}

/**
 * Every job runs in arrival order. The checks before a dispatch are async
 * (switch, window type), so without this a later Chrome event could reach
 * the model before an earlier one.
 */
let order: Promise<unknown> = Promise.resolve();

function enqueue(job: () => Promise<void>): Promise<void> {
  const next = order.then(job);
  order = next.catch((error: unknown) =>
    console.warn("[chrome-deck] deck state job failed", error),
  );
  return next;
}

function send(event: DeckEvent | (() => Promise<DeckEvent | undefined>), windowId?: number): void {
  void enqueue(async () => {
    if (!(await isDeckStateOn())) return;
    if (windowId != null && !(await isDeckWindow(windowId))) return;
    const resolved = typeof event === "function" ? await event() : event;
    if (resolved) await deckAdapter().dispatch(resolved);
  });
}

/**
 * Chrome tabs another app opened (Slack, mail, a terminal), until their first
 * real URL reaches Deck. Chrome has no "external" flag; such a tab has no
 * opener and is not a New Tab page (plan story 6). Only for the worker's
 * life, which covers the moment between create and first URL.
 */
const externalTabs = new Set<number>();

function tabEvent(tab: Browser.tabs.Tab): DeckEvent | undefined {
  if (tab.id == null || tab.incognito) return undefined;
  const url = tab.pendingUrl || tab.url || "";
  const external = externalTabs.has(tab.id);
  // Asked once, with the first real URL; after that it is a Deck tab like any other.
  if (external && !isPlaceholderUrl(url)) externalTabs.delete(tab.id);
  return {
    ...(external ? { external: true } : {}),
    type: "chromeTabChanged",
    chromeTabId: tab.id,
    windowId: tab.windowId,
    url: tab.pendingUrl || tab.url || "",
    title: tab.title ?? "",
    active: tab.active,
    ...(tab.favIconUrl ? { favicon: tab.favIconUrl } : {}),
    ...(tab.openerTabId != null ? { openerChromeTabId: tab.openerTabId } : {}),
  };
}

/**
 * With no session (browser start, extension reload, switch just turned on),
 * tell the model about every window and tab Chrome has, then which window
 * has focus. Restored tabs link to the Deck tab with their URL.
 */
export function syncDeckStateWithChrome(force = false): Promise<void> {
  return enqueue(() => syncNow(force));
}

async function syncNow(force: boolean): Promise<void> {
  if (!(await isDeckStateOn())) return;
  const deck = deckAdapter();
  const model = await deck.read();
  if (!force && Object.keys(model.session.windows).length > 0) return;
  const windows = await browser.windows.getAll({ populate: true, windowTypes: ["normal"] });
  for (const window of windows) {
    if (window.id == null || window.incognito) continue;
    normalWindows.set(window.id, true);
    await deck.dispatch({ type: "windowOpened", windowId: window.id });
    for (const tab of window.tabs ?? []) {
      if (tab.id == null) continue;
      await deck.dispatch({
        type: "chromeTabFound",
        chromeTabId: tab.id,
        windowId: window.id,
        url: tab.pendingUrl || tab.url || "",
        title: tab.title ?? "",
        active: tab.active,
        ...(tab.favIconUrl ? { favicon: tab.favIconUrl } : {}),
        ...(tab.pinned ? { pinned: true } : {}),
      });
    }
  }
  const focused = windows.find((window) => window.focused && !window.incognito);
  await deck.dispatch({
    type: "windowFocused",
    ...(focused?.id != null ? { windowId: focused.id } : {}),
  });
}

/** Ctrl+W through the model. Resolves false when the switch is off, so the caller runs the old path. */
export async function deckCtrlW(): Promise<boolean> {
  if (!(await isDeckStateOn())) return false;
  // Read the active tab now, at the key press, not when the queue gets to it.
  const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.id == null) return true;
  const chromeTabId = tab.id;
  // Incognito is not Deck's: Ctrl+W closes the tab as Chrome would.
  if (tab.incognito) {
    await browser.tabs.remove(chromeTabId).catch(() => undefined);
    return true;
  }
  void enqueue(async () => {
    const model = await deckAdapter().read();
    const owned =
      findTabByChromeId(model, chromeTabId) != null ||
      model.session.placeholders[String(chromeTabId)] != null;
    if (owned) {
      await deckAdapter().dispatch({
        type: "closeOrUnload",
        windowId: tab.windowId,
        chromeTabId,
        active: true,
      });
      return;
    }
    // A tab Deck does not own (New Tab, a blank page): close it while the
    // window keeps another tab, so the last New Tab stays.
    const others = await browser.tabs.query({ windowId: tab.windowId });
    if (others.some((other) => other.id !== chromeTabId)) {
      await browser.tabs.remove(chromeTabId).catch(() => undefined);
    }
  });
  return true;
}

let focusTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Report the window that really has focus once Chrome is quiet (`focus.ts`).
 * Popups, devtools and "outside Chrome" count as no Deck window. While the
 * focused window still shows a placeholder, look again a little later.
 */
function checkFocusSoon(delay: number, tries = 0): void {
  clearTimeout(focusTimer);
  focusTimer = setTimeout(() => {
    void enqueue(async () => {
      if (!(await isDeckStateOn())) return;
      const window = await browser.windows.getLastFocused().catch(() => undefined);
      const windowId = window?.focused ? window.id : undefined;
      const deck = deckAdapter();
      await deck.dispatch({
        type: "windowFocused",
        ...(windowId != null && (await isDeckWindow(windowId)) ? { windowId } : {}),
      });
      // A few tries cover the settle time; then a new focus event is needed.
      if (tries < 5 && (await focusedShowsPlaceholder(deck))) {
        checkFocusSoon(FOCUS_RECHECK_MS, tries + 1);
      }
    });
  }, delay);
}

export function registerDeckState(): void {
  void browser.storage.local.remove(OLD_SWITCH_KEY).catch(() => undefined);

  browser.tabs.onCreated.addListener((tab) => {
    if (tab.id != null && isExternalOpen(tab)) externalTabs.add(tab.id);
    const event = tabEvent(tab);
    if (event) send(event, tab.windowId);
    // One New Tab page per window: Ctrl+T replaces an older one.
    if (isDeckNewTabTab(tab) && tab.id != null) {
      const created = tab.id;
      void enqueue(async () => {
        if (!(await isDeckStateOn()) || !(await isDeckWindow(tab.windowId))) return;
        const others = await browser.tabs.query({ windowId: tab.windowId });
        const older = others.flatMap((other) =>
          other.id != null && other.id !== created && isDeckNewTabTab(other) ? [other.id] : [],
        );
        if (older.length > 0) await browser.tabs.remove(older).catch(() => undefined);
      });
    }
  });
  browser.tabs.onUpdated.addListener((tabId, change, tab) => {
    if (change.pinned === true && !tab.incognito)
      send({ type: "chromeTabPinned", chromeTabId: tabId }, tab.windowId);
    if (change.url == null && change.title == null && change.favIconUrl == null) return;
    const event = tabEvent(tab);
    if (event) send(event, tab.windowId);
  });
  browser.tabs.onActivated.addListener(({ tabId, windowId }) => {
    void enqueue(async () => {
      if (!(await isDeckStateOn()) || !(await isDeckWindow(windowId))) return;
      const deck = deckAdapter();
      const left = (await deck.read()).session.windows[String(windowId)]?.activeChromeTabId;
      await deck.dispatch({ type: "chromeTabActivated", chromeTabId: tabId, windowId });
      // Leaving Deck's New Tab page closes it (as in Zen there is no New Tab
      // to go back to); Ctrl+T or an empty window brings one back.
      if (left == null || left === tabId) return;
      const model = await deck.read();
      if (findTabByChromeId(model, left) || model.session.placeholders[String(left)]) return;
      const page = await browser.tabs.get(left).catch(() => undefined);
      if (page && isDeckNewTabTab(page)) await browser.tabs.remove(left).catch(() => undefined);
    });
  });
  browser.tabs.onRemoved.addListener((tabId, { isWindowClosing }) => {
    externalTabs.delete(tabId);
    send({ type: "chromeTabRemoved", chromeTabId: tabId, windowClosing: isWindowClosing });
  });
  browser.tabs.onReplaced.addListener((added, removed) => {
    send({ type: "chromeTabReplaced", addedChromeTabId: added, removedChromeTabId: removed });
  });
  browser.tabs.onAttached.addListener((tabId, { newWindowId }) => {
    send({ type: "chromeTabAttached", chromeTabId: tabId, windowId: newWindowId }, newWindowId);
  });
  browser.windows.onCreated.addListener((window) => {
    if (window.id == null) return;
    normalWindows.set(window.id, window.type === "normal" && !window.incognito);
    send({ type: "windowOpened", windowId: window.id }, window.id);
  });
  browser.windows.onRemoved.addListener((windowId) => {
    const deck = normalWindows.get(windowId);
    normalWindows.delete(windowId);
    if (deck !== false) send({ type: "windowClosed", windowId });
  });
  browser.windows.onFocusChanged.addListener(() => checkFocusSoon(FOCUS_QUIET_MS));

  void syncDeckStateWithChrome();
}

/**
 * The spaces menu while Deck owns the tabs: Deck's spaces, the window's own
 * one marked active. Until the side panel tab list (plan phase 3), the old
 * bookmark-space menu shows these instead of bookmark folders.
 */
export async function deckSpacesForWindow(
  windowId: number,
): Promise<{ id: string; name: string; deck: true; active?: boolean }[]> {
  const model = await deckAdapter().read();
  const shown = model.session.windows[String(windowId)]?.spaceId ?? model.state.lastSpaceId;
  return model.state.spaces.map((space) => ({
    id: space.id,
    name: space.name,
    deck: true,
    ...(space.id === shown ? { active: true } : {}),
  }));
}

/** Next or previous space in the focused window, wrapping around. */
export async function deckStepSpace(step: 1 | -1): Promise<void> {
  const focused = await browser.windows.getLastFocused().catch(() => undefined);
  if (focused?.id == null || focused.incognito || focused.type !== "normal") return;
  const windowId = focused.id;
  return enqueue(() => deckAdapter().dispatch({ type: "stepSpace", windowId, step }));
}

/**
 * Open a Deck tab in the last focused window and bring that window up, as
 * clicking a timer notification does. False when the tab is gone.
 */
export async function deckOpenTab(deckTabId: string): Promise<boolean> {
  const focused = await browser.windows
    .getLastFocused({ windowTypes: ["normal"] })
    .catch(() => undefined);
  if (focused?.id == null || focused.incognito) return false;
  const windowId = focused.id;
  const exists = (await deckRead()).state.tabs.some((tab) => tab.id === deckTabId);
  if (!exists) return false;
  await enqueue(() => deckAdapter().dispatch({ type: "open", deckTabId, windowId }));
  await browser.windows.update(windowId, { focused: true }).catch(() => undefined);
  return true;
}

/**
 * Rename the active tab (Alt+R). Chrome has no prompt of its own for an
 * extension, so the page asks; pages Chrome blocks scripts on are skipped.
 */
export async function deckRenameActiveTab(): Promise<void> {
  const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.id == null) return;
  const deckTab = findTabByChromeId(await deckRead(), tab.id);
  if (!deckTab) return;
  const [result] = await browser.scripting
    .executeScript({
      target: { tabId: tab.id },
      func: (current: string) => window.prompt("Rename tab (empty for the page title)", current),
      args: [deckTab.name ?? ""],
    })
    .catch(() => [undefined]);
  const name = result?.result;
  if (typeof name !== "string") return;
  await deckDispatch({ type: "renameTab", deckTabId: deckTab.id, name });
}

/** Switch the window's space. Unloads nothing (plan story 9). */
export function deckSwitchSpace(windowId: number, spaceId: string): Promise<void> {
  return enqueue(() => deckAdapter().dispatch({ type: "switchSpace", windowId, spaceId }));
}
