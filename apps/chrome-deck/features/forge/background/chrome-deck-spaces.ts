import type {
  ForgeOrganizeMode,
  SwitchChromeDeckSpaceResult,
  TabInfo,
} from "@browser-deck/deck/shared/types";
import { isDeckNewTabUrl } from "@/features/search/deck-new-tab";
import { organizeForgeIssueTabs } from "./forge-tab-organize-service";
import { forgeTabFromBookmark } from "@browser-deck/deck/features/forge/model/forge-tab-organize";
import {
  collectHttpBookmarks,
  loadBookmarkFolder,
  withFetchedTargetBranches,
  type BookmarkPort,
} from "./stash-forge-bookmarks";
import type { GroupTabsResult } from "@/features/deck/background/tab-groups";

export type SpaceTabBits = {
  id?: number;
  title?: string;
  url?: string;
  pendingUrl?: string;
  pinned?: boolean;
  windowId?: number;
};

export type SpaceTabPort = {
  query: (info: { windowId: number }) => Promise<SpaceTabBits[]>;
  create: (info: {
    windowId: number;
    url?: string;
    active?: boolean;
  }) => Promise<SpaceTabBits>;
  remove: (ids: number[]) => Promise<void>;
  ungroup: (ids: number[]) => Promise<void>;
  unpin: (ids: number[]) => Promise<void>;
};

function tabHref(tab: SpaceTabBits): string {
  return tab.url || tab.pendingUrl || "";
}

function isNtp(tab: SpaceTabBits): boolean {
  const url = tabHref(tab);
  return isDeckNewTabUrl(url) || url.startsWith("chrome://newtab");
}

function samePage(tab: SpaceTabBits, url: string): boolean {
  const href = tabHref(tab);
  if (!href || isNtp(tab)) return false;
  return href === url || href.replace(/\/$/, "") === url.replace(/\/$/, "");
}

function toTabInfo(tab: SpaceTabBits, title: string, url: string): TabInfo | undefined {
  if (tab.id == null) return undefined;
  const href = tab.url || tab.pendingUrl || url;
  const fromBookmark = forgeTabFromBookmark(title, href);
  return {
    id: tab.id,
    title: title || tab.title || "Untitled",
    customLabel: fromBookmark.customLabel,
    url: href,
    favIconUrl: "",
    windowId: tab.windowId ?? -1,
    ...(fromBookmark.forgeTargetBranch
      ? { forgeTargetBranch: fromBookmark.forgeTargetBranch }
      : {}),
  };
}

export async function switchChromeDeckSpace(options: {
  spaceId: string;
  mode: ForgeOrganizeMode;
  windowId: number;
  bookmarks: BookmarkPort;
  tabs: SpaceTabPort;
  groupTabs: (tabIds: number[], name: string) => Promise<GroupTabsResult>;
  pinTabs: (tabIds: number[]) => Promise<number>;
  moveGroups?: (groupIds: number[]) => Promise<void>;
  fetchTargetBranch?: (url: string) => Promise<string | undefined>;
  /** Drop Zen pins of closed tabs, or Chrome respawns the old space's pins. */
  forgetPins?: (tabIds: number[]) => Promise<void>;
  /** Tab id → the bookmark URL it opened from, for the space sync. */
  onSpaceTabs?: (tabUrls: Record<number, string>) => Promise<void>;
}): Promise<SwitchChromeDeckSpaceResult> {
  const folder = await loadBookmarkFolder(options.bookmarks, options.spaceId);
  if (!folder) throw new Error("That space is gone.");
  const pages = collectHttpBookmarks(folder);
  const existing = await options.tabs.query({ windowId: options.windowId });
  const claimed = new Set<number>();
  const kept: { tab: SpaceTabBits; title: string; url: string }[] = [];
  let opened = 0;

  for (const page of pages) {
    const match = existing.find(
      (tab) => tab.id != null && !claimed.has(tab.id) && samePage(tab, page.url),
    );
    if (match?.id != null) {
      claimed.add(match.id);
      kept.push({ tab: match, title: page.title, url: page.url });
      continue;
    }
    const tab = await options.tabs.create({
      windowId: options.windowId,
      url: page.url,
      active: false,
    });
    if (tab.id != null) claimed.add(tab.id);
    opened += 1;
    kept.push({ tab, title: page.title, url: page.url });
  }

  const spaceIds = kept.flatMap((row) => (row.tab.id != null ? [row.tab.id] : []));
  const needsNtp = spaceIds.length === 0 || options.mode === "pin";
  let ntpId: number | undefined;
  if (needsNtp) {
    const leftoverNtp = existing.find(
      (tab) => tab.id != null && !claimed.has(tab.id) && isNtp(tab),
    );
    if (leftoverNtp?.id != null) {
      ntpId = leftoverNtp.id;
    } else {
      const ntp = await options.tabs.create({
        windowId: options.windowId,
        active: spaceIds.length === 0,
      });
      ntpId = ntp.id;
    }
  }

  const keep = new Set([...spaceIds, ...(ntpId != null ? [ntpId] : [])]);
  const toClose = existing.flatMap((tab) =>
    tab.id != null && !keep.has(tab.id) ? [tab.id] : [],
  );
  if (toClose.length > 0) {
    await options.forgetPins?.(toClose);
    await options.tabs.remove(toClose);
  }

  if (spaceIds.length > 0) {
    await options.tabs.ungroup(spaceIds);
    await options.tabs.unpin(spaceIds);
  }

  await options.onSpaceTabs?.(
    Object.fromEntries(
      kept.flatMap((row) => (row.tab.id != null ? [[row.tab.id, row.url] as const] : [])),
    ),
  );

  const tabInfos = await withFetchedTargetBranches(
    kept.flatMap((row) => {
      const info = toTabInfo(row.tab, row.title, row.url);
      return info ? [info] : [];
    }),
    options.fetchTargetBranch,
  );
  const organized = await organizeForgeIssueTabs({
    tabs: tabInfos,
    mode: options.mode,
    groupTabs: options.groupTabs,
    pinTabs: options.pinTabs,
    moveGroups: options.moveGroups,
  });

  return {
    tabsOpened: opened,
    foldersCreated: organized.foldersCreated,
    tabsMoved: organized.tabsMoved,
  };
}

/**
 * "No space": a clean window. Closes every tab but one New Tab (opening one if
 * needed). Callers clear the active space first so the bookmarks stay; pins
 * are forgotten and unpinned so Chrome does not respawn them.
 */
export async function leaveChromeDeckSpace(options: {
  windowId: number;
  tabs: SpaceTabPort;
  forgetPins: (tabIds: number[]) => Promise<void>;
}): Promise<{ tabsClosed: number }> {
  const existing = await options.tabs.query({ windowId: options.windowId });
  let ntpId = existing.find((tab) => tab.id != null && isNtp(tab))?.id;
  if (ntpId == null) {
    ntpId = (await options.tabs.create({ windowId: options.windowId, active: true })).id;
  }
  const toClose = existing.flatMap((tab) => (tab.id != null && tab.id !== ntpId ? [tab.id] : []));
  const pinned = existing.flatMap((tab) =>
    tab.id != null && tab.id !== ntpId && tab.pinned ? [tab.id] : [],
  );
  await options.forgetPins(toClose);
  if (pinned.length > 0) await options.tabs.unpin(pinned);
  if (toClose.length > 0) await options.tabs.remove(toClose);
  return { tabsClosed: toClose.length };
}
