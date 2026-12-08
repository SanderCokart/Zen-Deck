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
import { tabBrowserIds } from "@browser-deck/deck/shared/types";

export type SnapshotLabel = { tabId?: number; deckTabId?: string; value: string };

export type SnapshotLists = {
  getTimers?: (tabIds: number[]) => Promise<TabTimer[]>;
  getStatuses?: (tabIds: number[]) => Promise<TabStatus[]>;
  getTags?: (tabIds: number[]) => Promise<TabTags[]>;
  getLabels?: (tabIds: number[]) => Promise<SnapshotLabel[]>;
  getAllLabels?: () => Promise<SnapshotLabel[]>;
  getTodos?: (tabIds: number[]) => Promise<TabTodo[]>;
  getFolders?: () => Promise<OverlayFolderInfo[]>;
  getTargetBranches?: () => Promise<StoredTargetBranches>;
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

/** Deck-owned id lives on `domId`. */
export function tabInfoByDeckId(tabs: readonly TabInfo[], deckTabId: string): TabInfo | undefined {
  return tabs.find((tab) => tab.domId === deckTabId);
}

/** Overlay names from the per-tab store; empty lists leave the rows unchanged. */
export function withCustomLabels(tabs: TabInfo[], labels: SnapshotLabel[]): TabInfo[] {
  if (labels.length === 0) return tabs;
  const byId = new Map(
    labels.flatMap((row) => (row.tabId != null ? [[row.tabId, row.value] as const] : [])),
  );
  const byDeck = new Map(
    labels.flatMap((row) => (row.deckTabId ? [[row.deckTabId, row.value] as const] : [])),
  );
  return tabs.map((tab) => {
    const customLabel =
      (tab.domId ? byDeck.get(tab.domId) : undefined) ??
      (tab.id != null ? byId.get(tab.id) : undefined);
    return customLabel ? { ...tab, customLabel } : tab;
  });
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
    const [timers, statuses, tags, labels, allLabels, targetBranches] = await Promise.all([
      (lists.getTimers ?? none)(tabIds),
      (lists.getStatuses ?? none)(tabIds),
      (lists.getTags ?? none)(tabIds),
      (lists.getLabels ?? none)(tabIds),
      (lists.getAllLabels ?? none)(),
      (lists.getTargetBranches ?? (async () => ({})))(),
    ]);
    return {
      tabs: withCustomLabels(mergeTabTargetBranches(tabs, targetBranches), [
        ...allLabels,
        ...labels,
      ]),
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
    getTodos: (tabIds: number[]) => (lists.getTodos ?? none)(tabIds),
    getFolders: () => (lists.getFolders ?? none)(),
  };
}

/** Process-wide composer. Feature services call `searchSnapshot.provide(...)`. */
export const searchSnapshot = createSnapshotComposer();
