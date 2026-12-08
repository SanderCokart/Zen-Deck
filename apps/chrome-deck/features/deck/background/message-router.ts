/**
 * Answers the Deck message protocol (`@browser-deck/deck/shared/messaging/protocol`)
 * with Chrome's tab API, so the search UI shared with Zen Deck runs unchanged.
 *
 * Settings open and wipe are implemented. Feature requests that Chrome Deck has
 * not ported yet return an error, which the UI already shows like any failed action.
 */
import {
  type ExtensionRequest,
  type SearchSnapshot,
  type TabInfo,
  type UpdateStatus,
  SNAPSHOT_CHANGED_TYPE,
  invalidRequestMessage,
  isExtensionRequestType,
  parseExtensionRequest,
} from "@browser-deck/deck/shared/messaging/protocol";

type Sender = Browser.runtime.MessageSender;

/** The tab the search was opened over, or the focused window's active tab. */
async function anchorTab(sender: Sender): Promise<Browser.tabs.Tab | undefined> {
  if (sender.tab?.id != null) return sender.tab;
  const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

function toTabInfo(tab: Browser.tabs.Tab, anchor: Browser.tabs.Tab | undefined): TabInfo {
  return {
    id: tab.id ?? null,
    title: tab.title || "Untitled",
    url: tab.url || tab.pendingUrl || "",
    favIconUrl: tab.favIconUrl ?? "",
    windowId: tab.windowId,
    pinned: tab.pinned,
    lastOpenedAt: tab.lastAccessed,
    active: anchor?.id != null && tab.id === anchor.id,
  };
}

async function getSnapshot(sender: Sender): Promise<SearchSnapshot> {
  const [tabs, anchor] = await Promise.all([browser.tabs.query({}), anchorTab(sender)]);
  return {
    tabs: tabs.map((tab) => toTabInfo(tab, anchor)),
    spaces: [],
    timers: [],
    statuses: [],
    tags: [],
  };
}

async function switchTab(tabId: number | undefined) {
  if (tabId === undefined) throw new Error("Chrome Deck needs a tab ID to switch.");
  const tab = await browser.tabs.update(tabId, { active: true });
  if (tab?.windowId != null) await browser.windows.update(tab.windowId, { focused: true });
}

function updateStatus(): UpdateStatus {
  return {
    currentVersion: browser.runtime.getManifest().version,
    latest: null,
    updateAvailable: false,
    demo: false,
    canInstall: false,
    checkedAt: null,
  };
}

export interface DeckHandlers {
  /** Close a tab the way Ctrl+W does: Zen pins unload instead of closing. */
  closeTab: (tabId: number) => Promise<void>;
  /** Unload tabs; Chrome refuses the active one and tabs still loading. */
  sleepTabs: (tabIds: number[]) => Promise<void>;
  openSettings: () => Promise<void>;
  resetExtensionData: () => Promise<void>;
}

async function handle(
  message: ExtensionRequest,
  sender: Sender,
  handlers: DeckHandlers,
): Promise<unknown> {
  switch (message.type) {
    case "getSnapshot":
      return getSnapshot(sender);
    case "getTabs":
      return (await getSnapshot(sender)).tabs;
    case "getSpaces":
    case "getTimers":
    case "getTodos":
    case "getFolders":
      return [];
    case "switchTab":
      return switchTab(message.tabId);
    case "closeTab":
      return handlers.closeTab(message.tabId);
    case "reloadTabs":
      await Promise.all(message.tabIds.map((id) => browser.tabs.reload(id)));
      return undefined;
    case "sleepTabs":
      return handlers.sleepTabs(message.tabIds);
    case "openUrl":
      await browser.tabs.create({ url: message.url });
      return undefined;
    case "getTabZoom":
      return sender.tab?.id != null ? browser.tabs.getZoom(sender.tab.id) : 1;
    case "getUpdateStatus":
      return updateStatus();
    case "getBridgeStatus":
      return { connected: false };
    case "openSettings":
      return handlers.openSettings();
    case "resetExtensionData":
      return handlers.resetExtensionData();
    default:
      throw new Error(`Chrome Deck does not support "${message.type}" yet.`);
  }
}

export function registerDeckMessageRouter(handlers: DeckHandlers): void {
  browser.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
    const type = (raw as { type?: unknown } | null)?.type;
    if (!isExtensionRequestType(type)) return false;
    let message: ExtensionRequest;
    try {
      message = parseExtensionRequest(raw);
    } catch {
      sendResponse({ error: invalidRequestMessage(type) });
      return false;
    }
    handle(message, sender, handlers)
      .then((value) => sendResponse(value === undefined ? null : value))
      .catch((error: unknown) =>
        sendResponse({ error: error instanceof Error ? error.message : String(error) }),
      );
    return true;
  });
}

/** Tells open search pages to re-fetch, once a burst of tab events settles. */
export function broadcastSnapshotChanges(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      void browser.runtime.sendMessage({ type: SNAPSHOT_CHANGED_TYPE }).catch(() => {});
    }, 50);
  };
  browser.tabs.onCreated.addListener(changed);
  browser.tabs.onRemoved.addListener(changed);
  browser.tabs.onUpdated.addListener(changed);
  browser.tabs.onActivated.addListener(changed);
  browser.tabs.onMoved.addListener(changed);
  browser.tabs.onReplaced.addListener(changed);
}
