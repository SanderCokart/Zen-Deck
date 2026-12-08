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
