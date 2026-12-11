/**
 * One snapshot for getSnapshot / getTabs (and the list messages that share it).
 * The caller passes only the tabs of the window the search belongs to. Chrome
 * has no spaces or essentials, so `spaces` is always empty. Timers, statuses,
 * tags, labels, todos and folders start empty; a feature calls
 * `searchSnapshot.provide({ getTimers })` instead of editing the router.
 * Labels paint onto tab.customLabel.
 */
import {
  type OverlayFolderInfo,
  type SearchSnapshot,
  type TabInfo,
  type TabStatus,
  type TabTags,
  type TabTimer,
  type TabTodo,
} from "@browser-deck/deck/shared/messaging/protocol";
import {
  mergeTabTargetBranches,
  type StoredTargetBranches,
} from "@browser-deck/deck/features/forge/model/target-branch";
import {
  mergeTabForgeLabels,
  type StoredForgeLabels,
} from "@browser-deck/deck/features/forge/model/forge-labels";
import { tabBrowserId, tabBrowserIds } from "@browser-deck/deck/shared/types";
import { folderFromChromeGroup } from "./tab-groups";

export type SnapshotLabel = { tabId?: number; value: string };

export type SnapshotLists = {
  /** `deckTabIds`: Deck tabs with no live tab here, answered with `domId`. */
  getTimers?: (tabIds: number[], deckTabIds: string[]) => Promise<TabTimer[]>;
  getStatuses?: (tabIds: number[], deckTabIds: string[]) => Promise<TabStatus[]>;
  getTags?: (tabIds: number[], deckTabIds: string[]) => Promise<TabTags[]>;
  getLabels?: (tabIds: number[]) => Promise<SnapshotLabel[]>;
  getAllLabels?: () => Promise<SnapshotLabel[]>;
  getTodos?: (tabIds: number[], deckTabIds: string[]) => Promise<TabTodo[]>;
  getFolders?: () => Promise<OverlayFolderInfo[]>;
  getTargetBranches?: () => Promise<StoredTargetBranches>;
  getForgeLabels?: () => Promise<StoredForgeLabels>;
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
  groupId?: number;
};

/** The snapshot row for this tab id, so getTab matches getSnapshot including later fields. */
export function tabInfoAt(tabs: readonly TabInfo[], tabId: number): TabInfo | undefined {
  return tabs.find((tab) => tab.id === tabId);
}

/** Overlay names from the per-tab store; empty lists leave the rows unchanged. */
export function withCustomLabels(tabs: TabInfo[], labels: SnapshotLabel[]): TabInfo[] {
  if (labels.length === 0) return tabs;
  const byId = new Map(
    labels.flatMap((row) => (row.tabId != null ? [[row.tabId, row.value] as const] : [])),
  );
  return tabs.map((tab) => {
    // A Deck pin's own name wins over a per-Chrome-tab label.
    const customLabel = tab.customLabel ?? (tab.id != null ? byId.get(tab.id) : undefined);
    return customLabel ? { ...tab, customLabel } : tab;
  });
}

export function toTabInfo(
  tab: ChromeTabBits,
  anchor?: { id?: number },
  groupTitles: ReadonlyMap<number, string> = new Map(),
): TabInfo {
  const folder = folderFromChromeGroup(tab.groupId, groupTitles);
  return {
    id: tab.id ?? null,
    title: tab.title || "Untitled",
    url: tab.url || tab.pendingUrl || "",
    favIconUrl: tab.favIconUrl ?? "",
    windowId: tab.windowId,
    ...(folder?.folderId !== undefined ? { folderId: folder.folderId } : {}),
    ...(folder?.folderName !== undefined ? { folderName: folder.folderName } : {}),
    pinned: tab.pinned,
    lastOpenedAt: tab.lastAccessed,
    active: anchor?.id != null && tab.id === anchor.id,
  };
}

export function createSnapshotComposer(initial: SnapshotLists = {}) {
  const lists: SnapshotLists = { ...initial };

  async function compose(tabs: TabInfo[]): Promise<SearchSnapshot> {
    const tabIds = tabBrowserIds(tabs);
    const deckTabIds = tabs.flatMap((tab) =>
      tab.deckOwned === true && tab.domId && tabBrowserId(tab) === undefined ? [tab.domId] : [],
    );
    const [timers, statuses, tags, labels, allLabels, targetBranches, forgeLabels] =
      await Promise.all([
      (lists.getTimers ?? none)(tabIds, deckTabIds),
      (lists.getStatuses ?? none)(tabIds, deckTabIds),
      (lists.getTags ?? none)(tabIds, deckTabIds),
      (lists.getLabels ?? none)(tabIds),
      (lists.getAllLabels ?? none)(),
      (lists.getTargetBranches ?? (async () => ({})))(),
      (lists.getForgeLabels ?? (async () => ({})))(),
    ]);
    return {
      tabs: withCustomLabels(
        mergeTabForgeLabels(mergeTabTargetBranches(tabs, targetBranches), forgeLabels),
        [
        ...allLabels,
        ...labels,
        ],
      ),
      spaces: [],
      timers,
      statuses,
      tags,
    };
  }

  return {
    provide(next: SnapshotLists) {
      Object.assign(lists, next);
    },
    compose,
    getTodos: (tabIds: number[], deckTabIds: string[] = []) =>
      (lists.getTodos ?? none)(tabIds, deckTabIds),
    getFolders: () => (lists.getFolders ?? none)(),
  };
}

/** Process-wide composer. Feature services call `searchSnapshot.provide(...)`. */
export const searchSnapshot = createSnapshotComposer();
