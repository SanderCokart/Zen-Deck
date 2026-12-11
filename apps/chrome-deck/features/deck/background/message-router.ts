/**
 * Answers the Deck message protocol (`@browser-deck/deck/shared/messaging/protocol`)
 * with Chrome's tab API, so the search UI shared with Zen Deck runs unchanged.
 *
 * Settings open and wipe are implemented. Feature requests that Chrome Deck has
 * not ported yet return an error, which the UI already shows like any failed action.
 */
import {
  deckDispatch,
  deckRead,
  deckSpacesForWindow,
  deckSwitchSpace,
  isDeckStateOn,
  onDeckChanged,
} from "@/features/deck-state/background/register";
import { handleDeckRequest, NOT_HANDLED } from "@/features/deck-state/background/ui-requests";
import { isDeckNewTabTab } from "@/features/search/deck-new-tab";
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
import { playOverlayWhooshFromCommand } from "@/features/search/overlay-whoosh";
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
import {
  type ChromeGroupBits,
  chromeGroupTitles,
  groupTabsByName,
  moveTabGroupsInOrder,
  overlayFoldersFromChromeGroups,
} from "./tab-groups";
import { fetchForgeTargetBranch } from "@/features/forge/background/page-info";
import { organizeForgeIssueTabs } from "@/features/forge/background/forge-tab-organize-service";
import {
  leaveChromeDeckSpace,
  switchChromeDeckSpace,
} from "@/features/forge/background/chrome-deck-spaces";
import {
  chromeActiveSpaceStorage,
  getActiveSpace,
  setActiveSpace,
} from "@/features/forge/background/active-space";
import { loadPins, savePins } from "@/features/pins/background/pin-store";
import {
  chromeBookmarkPort,
  listChromeDeckSpaces,
  stashForgeTabsInBookmarks,
} from "@/features/forge/background/stash-forge-bookmarks";

type Sender = Browser.runtime.MessageSender;

async function forgetZenPins(tabIds: number[]): Promise<void> {
  const pins = await loadPins();
  for (const id of tabIds) delete pins[id];
  await savePins(pins);
}

/** The tab the search was opened over, or the focused window's active tab. */
/** A side panel or popup names its window (`senderWindowId`); the router puts it here. */
type WindowedSender = Sender & { windowId?: number };

async function anchorTab(sender: WindowedSender): Promise<Browser.tabs.Tab | undefined> {
  if (sender.tab?.id != null) return sender.tab;
  const [tab] = await browser.tabs.query(
    sender.windowId != null
      ? { active: true, windowId: sender.windowId }
      : { active: true, lastFocusedWindow: true },
  );
  return tab;
}

/**
 * The search lists Chrome tabs of the window it was opened in. Tab groups on
 * that strip show as folders; there is no second Deck-owned tree.
 */
async function chromeWindowForSender(sender: WindowedSender): Promise<{
  windowId: number;
  live: Browser.tabs.Tab[];
  groups: ChromeGroupBits[];
  anchor?: Browser.tabs.Tab;
}> {
  const anchor = await anchorTab(sender);
  const windowId =
    sender.windowId ??
    anchor?.windowId ??
    (await browser.windows.getLastFocused({ windowTypes: ["normal"] })).id;
  if (windowId == null) return { windowId: -1, live: [], groups: [], anchor };
  const [live, groups] = await Promise.all([
    browser.tabs.query({ windowId }),
    browser.tabGroups.query({ windowId }).catch(() => []),
  ]);
  return { windowId, live, groups, anchor };
}

async function getSnapshot(sender: Sender): Promise<SearchSnapshot> {
  const { live, groups, anchor } = await chromeWindowForSender(sender);
  const titles = chromeGroupTitles(groups);
  return searchSnapshot.compose(live.map((tab) => toTabInfo(tab, anchor, titles)));
}

async function pinTabs(tabIds: number[]): Promise<number> {
  const first = tabIds[0];
  if (first === undefined) return 0;
  await browser.tabs.ungroup([first, ...tabIds.slice(1)]).catch(() => undefined);
  let pinned = 0;
  for (const id of tabIds) {
    await browser.tabs.update(id, { pinned: true });
    pinned += 1;
  }
  return pinned;
}

function chromeSpaceTabPort() {
  return {
    query: (info: { windowId: number }) => browser.tabs.query(info),
    create: (info: { windowId: number; url?: string; active?: boolean }) =>
      browser.tabs.create(info),
    remove: (ids: number[]) => browser.tabs.remove(ids).then(() => undefined),
    ungroup: async (ids: number[]) => {
      const first = ids[0];
      if (first === undefined) return;
      await browser.tabs.ungroup([first, ...ids.slice(1)]).catch(() => undefined);
    },
    unpin: async (ids: number[]) => {
      for (const id of ids) {
        await browser.tabs.update(id, { pinned: false }).catch(() => undefined);
      }
    },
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

/** The tab a per-tab message names: a live Chrome tab, or a Deck tab by id. */
function tabRefOf(message: { tabId?: number | undefined; deckTabId?: string | undefined }): number | string {
  const ref = message.tabId ?? message.deckTabId;
  if (ref === undefined) throw new Error("Missing tab ID.");
  return ref;
}

export interface DeckHandlers {
  /** Close a tab for good: pins are unpinned and forgotten, not unloaded. */
  closeTab: (tabId: number) => Promise<void>;
  /** Unload tabs; Chrome refuses the active one and tabs still loading. */
  sleepTabs: (tabIds: number[]) => Promise<void>;
  openSettings: () => Promise<void>;
  resetExtensionData: () => Promise<void>;
}

async function handle(
  message: ExtensionRequest,
  sender: WindowedSender,
  handlers: DeckHandlers,
): Promise<unknown> {
  // Deck owns the tabs: the tab list comes from Deck state (plan phase 3).
  if (await isDeckStateOn()) {
    const { windowId } = await chromeWindowForSender(sender);
    const answer = await handleDeckRequest(message, windowId, {
      read: deckRead,
      dispatch: deckDispatch,
      compose: (tabs) => searchSnapshot.compose(tabs),
      newTabIn: async (id) => {
        const [active] = await browser.tabs.query({ active: true, windowId: id });
        return isDeckNewTabTab(active) ? active?.id : undefined;
      },
    });
    if (answer !== NOT_HANDLED) return answer;
  }
  switch (message.type) {
    case "getSnapshot":
      return getSnapshot(sender);
    case "getTabs":
      return (await getSnapshot(sender)).tabs;
    case "getTab": {
      if (message.tabId === undefined) throw new Error("Chrome Deck needs a tab ID.");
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
      const timer = await tabTimers.set(tabRefOf(message), endAt, message.repeat);
      notifySnapshotChanged();
      return timer;
    }
    case "clearTimer": {
      const cleared = await tabTimers.clear(tabRefOf(message));
      notifySnapshotChanged();
      return { success: true as const, cleared };
    }
    case "clearAllTimers": {
      const cleared = await tabTimers.clearAll();
      notifySnapshotChanged();
      return { success: true as const, cleared };
    }
    case "getTodos":
      return tabTodos.get(message.tabIds, message.deckTabIds);
    case "setTodo":
      await tabTodos.set(tabRefOf(message), message.status);
      notifySnapshotChanged();
      return undefined;
    case "clearTodos":
      await Promise.all(
        [...message.tabIds, ...(message.deckTabIds ?? [])].flatMap((tabId) => [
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
      await tabStatuses.set(tabRefOf(message), message.light);
      notifySnapshotChanged();
      return undefined;
    case "setTabTags":
      await tabTags.set(tabRefOf(message), message.tagIds);
      notifySnapshotChanged();
      return undefined;
    case "removeTagFromTabs":
      await tabTags.removeTag(message.tagId);
      notifySnapshotChanged();
      return undefined;
    case "getFolders": {
      const { windowId, groups } = await chromeWindowForSender(sender);
      return overlayFoldersFromChromeGroups(groups, windowId);
    }
    case "switchTab":
      return switchTab(message.tabId);
    case "organizeForgeIssueTabs": {
      const snapshot = await getSnapshot(sender);
      const result = await organizeForgeIssueTabs({
        tabs: snapshot.tabs,
        mode: message.mode,
        tabIds: message.tabIds,
        groupTabs: groupTabsByName,
        pinTabs,
        moveGroups: moveTabGroupsInOrder,
      });
      notifySnapshotChanged();
      return result;
    }
    case "stashForgeTabsInBookmarks": {
      const snapshot = await getSnapshot(sender);
      return stashForgeTabsInBookmarks({
        tabs: snapshot.tabs,
        name: message.name,
        tabIds: message.tabIds,
        bookmarks: chromeBookmarkPort(),
        fetchTargetBranch: fetchForgeTargetBranch,
      });
    }
    case "listChromeDeckSpaces": {
      if (await isDeckStateOn()) {
        return deckSpacesForWindow((await chromeWindowForSender(sender)).windowId);
      }
      const [spaces, { windowId }] = await Promise.all([
        listChromeDeckSpaces(chromeBookmarkPort()),
        chromeWindowForSender(sender),
      ]);
      const active = await getActiveSpace(chromeActiveSpaceStorage(), windowId);
      return spaces.map((space) => (space.id === active ? { ...space, active: true } : space));
    }
    case "leaveChromeDeckSpace": {
      // Deck-owned tabs: there is always a space; never close the window's tabs.
      if (await isDeckStateOn()) return undefined;
      const { windowId } = await chromeWindowForSender(sender);
      // Clear first: tabs closed on the way out must not delete bookmarks.
      await setActiveSpace(chromeActiveSpaceStorage(), windowId, undefined);
      await leaveChromeDeckSpace({
        windowId,
        tabs: chromeSpaceTabPort(),
        forgetPins: forgetZenPins,
      });
      notifySnapshotChanged();
      return undefined;
    }
    case "switchChromeDeckSpace": {
      const { windowId } = await chromeWindowForSender(sender);
      if (await isDeckStateOn()) {
        await deckSwitchSpace(windowId, message.spaceId);
        notifySnapshotChanged();
        return { tabsOpened: 0, foldersCreated: 0, tabsMoved: 0 };
      }
      const result = await switchChromeDeckSpace({
        spaceId: message.spaceId,
        mode: message.mode,
        windowId,
        bookmarks: chromeBookmarkPort(),
        tabs: chromeSpaceTabPort(),
        groupTabs: groupTabsByName,
        pinTabs,
        moveGroups: moveTabGroupsInOrder,
        fetchTargetBranch: fetchForgeTargetBranch,
        forgetPins: forgetZenPins,
        onSpaceTabs: (tabUrls) =>
          setActiveSpace(chromeActiveSpaceStorage(), windowId, message.spaceId, tabUrls),
      });
      notifySnapshotChanged();
      return result;
    }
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
      playOverlayWhooshFromCommand("out");
      return hideOmnibarFromSender(sender);
    case "getPinnedUrl":
      return message.tabId == null ? undefined : getPinnedUrl(message.tabId);
    case "setPinnedUrl":
      return message.tabId == null ? undefined : setPinnedUrl(message.tabId, message.url);
    case "replacePinnedUrlWithCurrent":
      return message.tabId == null ? undefined : replacePinnedUrlWithCurrent(message.tabId);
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
      return openTimerPopup(tabRefOf(message));
    case "openSettings":
      return handlers.openSettings();
    case "resetExtensionData":
      return handlers.resetExtensionData();
    default:
      throw new Error(`Chrome Deck does not support "${message.type}" yet.`);
  }
}

export function registerDeckMessageRouter(handlers: DeckHandlers): void {
  onDeckChanged(notifySnapshotChanged);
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
    const senderWindowId = (raw as { senderWindowId?: unknown }).senderWindowId;
    const windowed: WindowedSender =
      typeof senderWindowId === "number" && Number.isInteger(senderWindowId) && senderWindowId >= 0
        ? { ...sender, windowId: senderWindowId }
        : sender;
    handle(message, windowed, handlers)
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
