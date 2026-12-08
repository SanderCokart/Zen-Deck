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
  type UpdateStatus,
  SNAPSHOT_CHANGED_TYPE,
  invalidRequestMessage,
  isExtensionRequestType,
  parseExtensionRequest,
} from "@browser-deck/deck/shared/messaging/protocol";
import { isAllowedTimerEnd } from "@browser-deck/deck/features/timers/model/timer";
import { hideOmnibarFromSender } from "@/features/search/overlay-hide";
import {
  getPinnedUrl,
  replacePinnedUrlWithCurrent,
  setPinnedUrl,
} from "@/features/pins/background/pin-store";
import { openTimerPopup } from "@/features/timers/background/popup";
import { tabLabels } from "./tab-labels";
import { tabStatuses } from "./tab-statuses";
import { tabTags } from "./tab-tags";
import { tabTimers } from "./tab-timers";
import { tabTodos } from "./tab-todos";
import { searchSnapshot, tabInfoAt, toTabInfo } from "./snapshot";

type Sender = Browser.runtime.MessageSender;

/** The tab the search was opened over, or the focused window's active tab. */
async function anchorTab(sender: Sender): Promise<Browser.tabs.Tab | undefined> {
  if (sender.tab?.id != null) return sender.tab;
  const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

/**
 * Each window keeps its own state: the search only lists the tabs of the window
 * it was opened in, never the other windows.
 */
async function getSnapshot(sender: Sender): Promise<SearchSnapshot> {
  const anchor = await anchorTab(sender);
  const tabs = await browser.tabs.query(
    anchor?.windowId != null ? { windowId: anchor.windowId } : { lastFocusedWindow: true },
  );
  return searchSnapshot.compose(tabs.map((tab) => toTabInfo(tab, anchor)));
}

async function switchTab(tabId: number | undefined) {
  if (tabId === undefined) throw new Error("Chrome Deck needs a tab ID to switch.");
  const tab = await browser.tabs.update(tabId, { active: true });
  if (tab?.windowId != null) await browser.windows.update(tab.windowId, { focused: true });
}

/**
 * `>group`: put tabs in a tab group named `name`, one group per window. An open
 * group with that title in the window is reused. Pinned tabs cannot join a group
 * in Chrome, so they are skipped.
 */
async function groupTabsByName(tabIds: number[], name: string): Promise<void> {
  const byWindow = new Map<number, number[]>();
  for (const tabId of tabIds) {
    const tab = await browser.tabs.get(tabId).catch(() => undefined);
    if (!tab || tab.windowId == null || tab.pinned) continue;
    const ids = byWindow.get(tab.windowId) ?? [];
    ids.push(tabId);
    byWindow.set(tab.windowId, ids);
  }

  for (const [windowId, ids] of byWindow) {
    const tabIdList = ids as [number, ...number[]];
    const [existing] = await browser.tabGroups.query({ windowId, title: name });
    if (existing) {
      await browser.tabs.group({ tabIds: tabIdList, groupId: existing.id });
    } else {
      const groupId = (await browser.tabs.group({
        tabIds: tabIdList,
        createProperties: { windowId },
      })) as number;
      await browser.tabGroups.update(groupId, { title: name });
    }
  }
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
    case "getTab": {
      const snapshot = await getSnapshot(sender);
      const row = tabInfoAt(snapshot.tabs, message.tabId);
      if (row) return row;
      const tab = await browser.tabs.get(message.tabId);
      return toTabInfo(tab, await anchorTab(sender));
    }
    case "getTimers":
      return (await getSnapshot(sender)).timers;
    case "setTimer": {
      const endAt =
        typeof message.endAt === "number"
          ? message.endAt
          : typeof message.durationMinutes === "number"
            ? Date.now() + message.durationMinutes * 60_000
            : Number.NaN;
      if (!isAllowedTimerEnd(endAt)) {
        return { error: "Timer duration must be between 1 minute and 31 days." };
      }
      const timer = await tabTimers.set(message.tabId, endAt, message.repeat);
      notifySnapshotChanged();
      return timer;
    }
    case "clearTimer": {
      const cleared = await tabTimers.clear(message.tabId);
      notifySnapshotChanged();
      return { success: true as const, cleared };
    }
    case "clearAllTimers": {
      const cleared = await tabTimers.clearAll();
      notifySnapshotChanged();
      return { success: true as const, cleared };
    }
    case "getTodos":
      return tabTodos.get(message.tabIds);
    case "setTodo":
      await tabTodos.set(message.tabId, message.status);
      notifySnapshotChanged();
      return undefined;
    case "clearTodos":
      await Promise.all(
        message.tabIds.flatMap((tabId) => [
          tabTodos.set(tabId, "none"),
          tabStatuses.set(tabId, "none"),
        ]),
      );
      if (message.close === true) {
        await Promise.all(message.tabIds.map((tabId) => handlers.closeTab(tabId)));
      }
      notifySnapshotChanged();
      return undefined;
    case "setTabStatus":
      await tabStatuses.set(message.tabId, message.light);
      notifySnapshotChanged();
      return undefined;
    case "setTabTags":
      await tabTags.set(message.tabId, message.tagIds);
      notifySnapshotChanged();
      return undefined;
    case "removeTagFromTabs":
      await tabTags.removeTag(message.tagId);
      notifySnapshotChanged();
      return undefined;
    case "getFolders":
      return searchSnapshot.getFolders();
    case "switchTab":
      return switchTab(message.tabId);
    case "groupTabs":
      await groupTabsByName(message.tabIds, message.name);
      notifySnapshotChanged();
      return undefined;
    case "closeTab":
      return handlers.closeTab(message.tabId);
    case "reloadTabs":
      await Promise.all(message.tabIds.map((id) => browser.tabs.reload(id)));
      return undefined;
    case "sleepTabs":
      return handlers.sleepTabs(message.tabIds);
    case "openUrl":
      await browser.tabs.create({
        url: message.url,
        windowId: (await anchorTab(sender))?.windowId,
      });
      return undefined;
    case "hideOmnibar":
      return hideOmnibarFromSender(sender);
    case "getPinnedUrl":
      return getPinnedUrl(message.tabId);
    case "setPinnedUrl":
      return setPinnedUrl(message.tabId, message.url);
    case "replacePinnedUrlWithCurrent":
      return replacePinnedUrlWithCurrent(message.tabId);
    case "setTabLabel":
      await tabLabels.set(message.tabId, message.label);
      notifySnapshotChanged();
      return undefined;
    case "getTabZoom":
      return sender.tab?.id != null ? browser.tabs.getZoom(sender.tab.id) : 1;
    case "getUpdateStatus":
      return updateStatus();
    case "getBridgeStatus":
      return { connected: false };
    case "openTimerPopup":
      return openTimerPopup(message.tabId);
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

export function notifySnapshotChanged(): void {
  void browser.runtime.sendMessage({ type: SNAPSHOT_CHANGED_TYPE }).catch(() => {});
}

/** Tells open search pages to re-fetch, once a burst of tab events settles. */
export function broadcastSnapshotChanges(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(notifySnapshotChanged, 50);
  };
  browser.tabs.onCreated.addListener(changed);
  browser.tabs.onRemoved.addListener(changed);
  browser.tabs.onUpdated.addListener(changed);
  browser.tabs.onActivated.addListener(changed);
  browser.tabs.onMoved.addListener(changed);
  browser.tabs.onReplaced.addListener(changed);
  browser.windows.onFocusChanged.addListener(changed);
}
