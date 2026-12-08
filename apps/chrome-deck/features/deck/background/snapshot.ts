/**
 * One snapshot for getSnapshot / getTabs (and the list messages that share it).
 * Timers, statuses, tags, labels, spaces, todos and folders start empty; a
 * feature calls `searchSnapshot.provide({ getTimers })` instead of editing the
 * router. Labels paint onto tab.customLabel.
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
import {
  mergeTabTargetBranches,
  type StoredTargetBranches,
} from "@browser-deck/deck/features/forge/model/target-branch";
import { tabBrowserIds } from "@browser-deck/deck/shared/types";

export type SnapshotLabel = { tabId: number; value: string };

export type SnapshotLists = {
  getSpaces?: (tabIds: number[]) => Promise<SpaceInfo[]>;
  getTimers?: (tabIds: number[]) => Promise<TabTimer[]>;
  getStatuses?: (tabIds: number[]) => Promise<TabStatus[]>;
  getTags?: (tabIds: number[]) => Promise<TabTags[]>;
  getLabels?: (tabIds: number[]) => Promise<SnapshotLabel[]>;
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

/** Windows-as-spaces: stamp workspaceId / workspaceName from the window list. */
export function withWorkspace(tabs: TabInfo[], spaces: SpaceInfo[]): TabInfo[] {
  if (spaces.length === 0) return tabs;
  const names = new Map(spaces.map((space) => [space.id, space.name]));
  return tabs.map((tab) => {
    const workspaceId = String(tab.windowId);
    const workspaceName = names.get(workspaceId);
    return workspaceName ? { ...tab, workspaceId, workspaceName } : tab;
  });
}

/** Overlay names from the per-tab store; empty lists leave the rows unchanged. */
export function withCustomLabels(tabs: TabInfo[], labels: SnapshotLabel[]): TabInfo[] {
  if (labels.length === 0) return tabs;
  const byId = new Map(labels.map((row) => [row.tabId, row.value]));
  return tabs.map((tab) => {
    if (tab.id == null) return tab;
    const customLabel = byId.get(tab.id);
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
    const [spaces, timers, statuses, tags, labels, targetBranches] = await Promise.all([
      (lists.getSpaces ?? none)(tabIds),
      (lists.getTimers ?? none)(tabIds),
      (lists.getStatuses ?? none)(tabIds),
      (lists.getTags ?? none)(tabIds),
      (lists.getLabels ?? none)(tabIds),
      (lists.getTargetBranches ?? (async () => ({})))(),
    ]);
    return {
      tabs: withWorkspace(
        withCustomLabels(mergeTabTargetBranches(tabs, targetBranches), labels),
        spaces,
      ),
      spaces,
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
