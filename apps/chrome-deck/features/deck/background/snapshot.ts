/**
 * One snapshot for getSnapshot / getTabs (and the list messages that share it).
 * Timers, statuses, tags, spaces, todos and folders start empty; a feature
 * calls `searchSnapshot.provide({ getTimers })` instead of editing the router.
 */
import {
  type OverlayFolderInfo,
  type SearchSnapshot,
  type SpaceInfo,
  type TabInfo,
  type TabStatus,
  type TabTags,
  type TabTimer,
  type TabTodo,
} from "@browser-deck/deck/shared/messaging/protocol";
import { tabBrowserIds } from "@browser-deck/deck/shared/types";

export type SnapshotLists = {
  getSpaces?: (tabIds: number[]) => Promise<SpaceInfo[]>;
  getTimers?: (tabIds: number[]) => Promise<TabTimer[]>;
  getStatuses?: (tabIds: number[]) => Promise<TabStatus[]>;
  getTags?: (tabIds: number[]) => Promise<TabTags[]>;
  getTodos?: () => Promise<TabTodo[]>;
  getFolders?: () => Promise<OverlayFolderInfo[]>;
};

const none = async <T>(): Promise<T[]> => [];

export type ChromeTabBits = {
  id?: number;
  title?: string;
  url?: string;
  pendingUrl?: string;
  favIconUrl?: string;
  windowId: number;
  pinned?: boolean;
  lastAccessed?: number;
};

/** The snapshot row for this tab id, so getTab matches getSnapshot including later fields. */
export function tabInfoAt(tabs: readonly TabInfo[], tabId: number): TabInfo | undefined {
  return tabs.find((tab) => tab.id === tabId);
}

export function toTabInfo(tab: ChromeTabBits, anchor?: { id?: number }): TabInfo {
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

export function createSnapshotComposer(initial: SnapshotLists = {}) {
  const lists: SnapshotLists = { ...initial };

  async function compose(tabs: TabInfo[]): Promise<SearchSnapshot> {
    const tabIds = tabBrowserIds(tabs);
    const [spaces, timers, statuses, tags] = await Promise.all([
      (lists.getSpaces ?? none)(tabIds),
      (lists.getTimers ?? none)(tabIds),
      (lists.getStatuses ?? none)(tabIds),
      (lists.getTags ?? none)(tabIds),
    ]);
    return { tabs, spaces, timers, statuses, tags };
  }

  return {
    provide(next: SnapshotLists) {
      Object.assign(lists, next);
    },
    compose,
    getTodos: () => (lists.getTodos ?? none)(),
    getFolders: () => (lists.getFolders ?? none)(),
  };
}

/** Process-wide composer. Feature services call `searchSnapshot.provide(...)`. */
export const searchSnapshot = createSnapshotComposer();
