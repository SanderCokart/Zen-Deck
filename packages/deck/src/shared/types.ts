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

/** The browser ids of the tabs that have a usable one, in order. */
export function tabBrowserIds(tabs: readonly TabInfo[]): number[] {
  return tabs.flatMap((tab) => {
    const id = tabBrowserId(tab);
    return id === undefined ? [] : [id];
  });
}

export function canRenameTab(tab: TabInfo): boolean {
  if (isEssentialTab(tab)) {
    return typeof tab.domId === "string" && tab.domId.length > 0;
  }
  // Chrome Deck pins (they carry `pinnedUrl`) are named in Deck state, loaded or not.
  if (tab.pinned === true && tab.pinnedUrl !== undefined && Boolean(tab.domId)) return true;
  return tabBrowserId(tab) !== undefined;
}
