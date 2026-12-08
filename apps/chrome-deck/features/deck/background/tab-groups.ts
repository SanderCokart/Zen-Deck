/**
 * `>group` and Organize: Chrome tab groups, one level, per window.
 * Pinned tabs cannot join a group. Groups are Chrome's, not a Deck store.
 */

import type { OverlayFolderInfo } from "@browser-deck/deck/shared/messaging/protocol";

export type GroupTabsResult = {
  groupsCreated: number;
  tabsMoved: number;
  groupIds: number[];
};

export type ChromeGroupBits = {
  id: number;
  title?: string;
  windowId: number;
  collapsed?: boolean;
};

const TAB_GROUP_ID_NONE = -1;

export function chromeGroupTitles(groups: readonly ChromeGroupBits[]): Map<number, string> {
  return new Map(
    groups.flatMap((group) => (group.title ? [[group.id, group.title] as const] : [])),
  );
}

export function overlayFoldersFromChromeGroups(
  groups: readonly ChromeGroupBits[],
  windowId: number,
): OverlayFolderInfo[] {
  return groups
    .filter((group) => group.windowId === windowId)
    .map((group) => ({
      id: String(group.id),
      name: group.title?.trim() || "Group",
      spaceId: String(windowId),
      spaceName: "",
      collapsed: group.collapsed === true,
    }));
}

export function folderFromChromeGroup(
  groupId: number | undefined,
  titles: ReadonlyMap<number, string>,
): { folderId: string; folderName?: string } | undefined {
  if (groupId == null || groupId === TAB_GROUP_ID_NONE) return undefined;
  const folderId = String(groupId);
  const folderName = titles.get(groupId);
  return folderName ? { folderId, folderName } : { folderId };
}

const GROUP_TITLE_MAX = 80;

export function chromeGroupTitle(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (cleaned.length <= GROUP_TITLE_MAX) return cleaned;
  return cleaned.slice(0, GROUP_TITLE_MAX);
}

export async function groupTabsByName(
  tabIds: readonly number[],
  name: string,
): Promise<GroupTabsResult> {
  const title = chromeGroupTitle(name);
  if (!title || tabIds.length === 0) return { groupsCreated: 0, tabsMoved: 0, groupIds: [] };

  const byWindow = new Map<number, number[]>();
  for (const tabId of tabIds) {
    const tab = await browser.tabs.get(tabId).catch(() => undefined);
    if (!tab || tab.windowId == null || tab.pinned) continue;
    const ids = byWindow.get(tab.windowId) ?? [];
    ids.push(tabId);
    byWindow.set(tab.windowId, ids);
  }

  let groupsCreated = 0;
  let tabsMoved = 0;
  const groupIds: number[] = [];
  for (const [windowId, ids] of byWindow) {
    const tabIdList = ids as [number, ...number[]];
    const [existing] = await browser.tabGroups.query({ windowId, title });
    if (existing) {
      await browser.tabs.group({ tabIds: tabIdList, groupId: existing.id });
      groupIds.push(existing.id);
    } else {
      const groupId = (await browser.tabs.group({
        tabIds: tabIdList,
        createProperties: { windowId },
      })) as number;
      await browser.tabGroups.update(groupId, { title });
      groupsCreated += 1;
      groupIds.push(groupId);
    }
    tabsMoved += ids.length;
  }
  return { groupsCreated, tabsMoved, groupIds };
}

/** Places groups after pins, in the given order: Issues, then requests, then issue groups. */
export async function moveTabGroupsInOrder(groupIds: readonly number[]): Promise<void> {
  const seen = new Set<number>();
  const ordered = groupIds.filter((id) => {
    if (id < 0 || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  for (let index = 0; index < ordered.length; index += 1) {
    const groupId = ordered[index];
    if (groupId === undefined) continue;
    const group = await browser.tabGroups.get(groupId).catch(() => undefined);
    if (!group || group.windowId == null) continue;
    const tabs = await browser.tabs.query({ windowId: group.windowId });
    let at = tabs.filter((tab) => tab.pinned).length;
    for (let previous = 0; previous < index; previous += 1) {
      const prevId = ordered[previous];
      at += tabs.filter((tab) => tab.groupId === prevId).length;
    }
    await browser.tabGroups.move(groupId, { index: at }).catch(() => undefined);
  }
}
