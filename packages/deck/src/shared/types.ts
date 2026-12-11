import type { SpaceInfo, TabInfo } from "./messaging/protocol";

/**
 * The wire schemas in `messaging/protocol.ts` are the single source of truth for
 * these shapes; they are re-exported here so feature code keeps importing domain
 * types from one place.
 */
export type {
  FolderInfo,
  OverlayFolderInfo,
  HostOverrideGroup,
  HostProxyReport,
  HostProxyStatus,
  SeenHost,
  TabHostOverrides,
  LatestRelease,
  SpaceInfo,
  TabInfo,
  TabTimer,
  TabStatus,
  TabTags,
  TabTodo,
  TodoStatus,
  TrafficLight,
  UpdateStatus,
  BridgeStatus,
  ForgeOrganizeMode,
  OrganizeForgeIssueTabsResult,
  StashForgeTabsInBookmarksResult,
  ChromeDeckSpace,
  SwitchChromeDeckSpaceResult,
} from "./messaging/protocol";

export type SearchItem = { kind: "tab"; data: TabInfo } | { kind: "space"; data: SpaceInfo };

export function isUsableTabId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

export function formatTabDisplayTitle(tab: TabInfo): string {
  const title = tab.title || "Untitled";
  const customLabel = tab.customLabel?.trim();
  if (customLabel) {
    return `${customLabel} | ${title}`;
  }
  return title;
}

export function formatSpaceDisplayTitle(space: SpaceInfo): string {
  return space.name;
}

export function isActivatableTab(tab: TabInfo): boolean {
  return tabBrowserId(tab) !== undefined || (typeof tab.domId === "string" && tab.domId.length > 0);
}

/** Chrome Deck's essentials grid holds 4 columns by 3 rows, as Zen's does. */
export const MAX_DECK_ESSENTIALS = 12;

export function isEssentialTab(tab: TabInfo): boolean {
  return tab.essential === true;
}

/** Pinned tabs and essentials both have a stored URL Zen can edit or replace. */
export function isPinnedTab(tab: TabInfo): boolean {
  return tab.pinned === true || isEssentialTab(tab);
}

export function tabBrowserId(tab: TabInfo): number | undefined {
  return isUsableTabId(tab.id) ? tab.id : undefined;
}

/**
 * How timers, statuses, tags and todos find a row: its browser id, or for a
 * Chrome Deck tab with no live tab here, its Deck id.
 */
export type TabKey = number | string;

export function tabKey(tab: TabInfo): TabKey | undefined {
  return tabBrowserId(tab) ?? (tab.deckOwned === true && tab.domId ? tab.domId : undefined);
}

/** The key of a snapshot timer, status, tag list or todo. */
export function itemKey(item: { tabId: number; domId?: string | undefined }): TabKey {
  return item.domId ?? item.tabId;
}

/** The message fields that name the tab behind a key. */
export function tabRef(key: TabKey): { tabId: number } | { deckTabId: string } {
  return typeof key === "number" ? { tabId: key } : { deckTabId: key };
}

/** The keys of the rows that have one, in order. */
export function tabKeys(tabs: readonly TabInfo[]): TabKey[] {
  return tabs.flatMap((tab) => {
    const key = tabKey(tab);
    return key === undefined ? [] : [key];
  });
}

/** Browser ids and Deck ids of keys, for messages that take both. */
export function splitTabKeys(keys: readonly TabKey[]): { tabIds: number[]; deckTabIds?: string[] } {
  const tabIds = keys.filter((key): key is number => typeof key === "number");
  const deckTabIds = keys.filter((key): key is string => typeof key === "string");
  return { tabIds, ...(deckTabIds.length > 0 ? { deckTabIds } : {}) };
}

/** The browser ids of the tabs that have a usable one, in order. */
export function tabBrowserIds(tabs: readonly TabInfo[]): number[] {
  return tabs.flatMap((tab) => {
    const id = tabBrowserId(tab);
    return id === undefined ? [] : [id];
  });
}

export function canRenameTab(tab: TabInfo): boolean {
  if (tab.deckOwned === true) return Boolean(tab.domId);
  if (isEssentialTab(tab)) {
    return typeof tab.domId === "string" && tab.domId.length > 0;
  }
  return tabBrowserId(tab) !== undefined;
}
