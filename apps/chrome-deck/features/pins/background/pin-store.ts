/** Zen-style pin URLs in storage.local. Tab ids are keys; rematch lives in background.ts. */
export const ZEN_PINS_KEY = "zenPins";

export type Pin = { pinnedUrl: string; windowId: number; index: number };
export type Pins = Record<string, Pin>;

export type PinStoreDeps = {
  load?: () => Promise<Pins>;
  save?: (pins: Pins) => Promise<void>;
  getTab?: (tabId: number) => Promise<{
    id?: number;
    pinned?: boolean;
    url?: string;
    pendingUrl?: string;
    windowId: number;
    index: number;
  }>;
};

function defaultLoad(): Promise<Pins> {
  return browser.storage.local.get(ZEN_PINS_KEY).then((got) => (got[ZEN_PINS_KEY] as Pins) ?? {});
}

function defaultSave(pins: Pins): Promise<void> {
  return browser.storage.local.set({ [ZEN_PINS_KEY]: pins });
}

function defaultGetTab(tabId: number) {
  return browser.tabs.get(tabId);
}

export async function loadPins(): Promise<Pins> {
  return defaultLoad();
}

export async function savePins(pins: Pins): Promise<void> {
  return defaultSave(pins);
}

export async function getPinnedUrl(tabId: number, deps: PinStoreDeps = {}): Promise<string> {
  const load = deps.load ?? defaultLoad;
  const getTab = deps.getTab ?? defaultGetTab;
  const pin = (await load())[tabId];
  if (pin?.pinnedUrl) return pin.pinnedUrl;
  const tab = await getTab(tabId);
  return tab.url || tab.pendingUrl || "";
}

export async function setPinnedUrl(tabId: number, url: string, deps: PinStoreDeps = {}): Promise<void> {
  const load = deps.load ?? defaultLoad;
  const save = deps.save ?? defaultSave;
  const getTab = deps.getTab ?? defaultGetTab;
  const tab = await getTab(tabId);
  if (tab.id == null || !tab.pinned) {
    throw new Error("That tab is not pinned.");
  }
  const pins = await load();
  pins[tab.id] = { pinnedUrl: url, windowId: tab.windowId, index: tab.index };
  await save(pins);
}

export type LivePinTab = {
  id?: number;
  url?: string;
  pendingUrl?: string;
  windowId: number;
  index: number;
};

/**
 * The pin map that matches the tabs Chrome has pinned now. Rows whose tab
 * IDs are gone re-bind by pinned URL onto a still-pinned tab (restart).
 * Unpinned tabs never pick a leftover row up, so a bulk unpin clears storage.
 */
export function reconcilePins(stored: Pins, pinnedTabs: LivePinTab[]): Pins {
  const pins: Pins = {};
  const left: Pin[] = [];
  for (const [id, pin] of Object.entries(stored)) {
    const tab = pinnedTabs.find((candidate) => String(candidate.id) === id);
    if (tab?.id != null) {
      pins[tab.id] = { ...pin, windowId: tab.windowId, index: tab.index };
    } else {
      left.push(pin);
    }
  }
  for (const pin of left) {
    const match = pinnedTabs.find(
      (tab) =>
        tab.id != null &&
        !pins[tab.id] &&
        (tab.url === pin.pinnedUrl || tab.pendingUrl === pin.pinnedUrl),
    );
    if (match?.id != null) {
      pins[match.id] = { ...pin, windowId: match.windowId, index: match.index };
    }
  }
  for (const tab of pinnedTabs) {
    const url = tab.pendingUrl ?? tab.url;
    if (tab.id != null && !pins[tab.id] && url) {
      pins[tab.id] = { pinnedUrl: url, windowId: tab.windowId, index: tab.index };
    }
  }
  return pins;
}

export async function replacePinnedUrlWithCurrent(
  tabId: number,
  deps: PinStoreDeps = {},
): Promise<void> {
  const getTab = deps.getTab ?? defaultGetTab;
  const tab = await getTab(tabId);
  const url = tab.url || tab.pendingUrl;
  if (!url) throw new Error("That tab has no URL.");
  await setPinnedUrl(tabId, url, deps);
}
