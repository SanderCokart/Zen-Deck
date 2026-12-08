import type { DeckTab, DeckWindowTree } from "./schema";

export function reorderDeckTabs(tree: DeckWindowTree, ids: readonly string[]): DeckWindowTree {
  const byId = new Map(tree.tabs.map((tab) => [tab.id, tab]));
  const used = new Set<string>();
  const ordered: DeckTab[] = [];
  for (const id of ids) {
    const tab = byId.get(id);
    if (!tab || used.has(id)) continue;
    used.add(id);
    ordered.push(tab);
  }
  for (const tab of tree.tabs) {
    if (!used.has(tab.id)) ordered.push(tab);
  }
  return {
    ...tree,
    tabs: ordered.map((tab, sortIndex) => ({ ...tab, sortIndex })),
  };
}

export function moveDeckTabsToFolder(
  tree: DeckWindowTree,
  ids: readonly string[],
  folderId: string | undefined,
): DeckWindowTree {
  if (folderId !== undefined && !tree.folders.some((folder) => folder.id === folderId)) {
    return tree;
  }
  const moving = new Set(ids);
  return {
    ...tree,
    tabs: tree.tabs.map((tab) => {
      if (!moving.has(tab.id)) return tab;
      if (folderId === undefined) {
        const { folderId: _drop, ...rest } = tab;
        return rest;
      }
      return { ...tab, folderId };
    }),
  };
}

const FOLDER_NAME_MAX = 80;

export function cleanFolderName(name: string): string | undefined {
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (cleaned.length === 0 || cleaned.length > FOLDER_NAME_MAX) return undefined;
  return cleaned;
}

export function createDeckFolder(
  tree: DeckWindowTree,
  name: string,
  id: string,
): DeckWindowTree | undefined {
  const cleaned = cleanFolderName(name);
  if (!cleaned) return undefined;
  const sortIndex = tree.folders.reduce((max, folder) => Math.max(max, folder.sortIndex), -1) + 1;
  return {
    ...tree,
    folders: [...tree.folders, { id, name: cleaned, sortIndex, windowId: tree.windowId }],
  };
}

export function renameDeckFolder(
  tree: DeckWindowTree,
  id: string,
  name: string,
): DeckWindowTree | undefined {
  if (!tree.folders.some((folder) => folder.id === id)) return undefined;
  const cleaned = cleanFolderName(name);
  if (!cleaned) return undefined;
  return {
    ...tree,
    folders: tree.folders.map((folder) => (folder.id === id ? { ...folder, name: cleaned } : folder)),
  };
}

export function deleteDeckFolder(tree: DeckWindowTree, id: string): DeckWindowTree | undefined {
  if (!tree.folders.some((folder) => folder.id === id)) return undefined;
  return {
    ...tree,
    folders: tree.folders.filter((folder) => folder.id !== id),
    tabs: tree.tabs.map((tab) => {
      if (tab.folderId !== id) return tab;
      const { folderId: _drop, ...rest } = tab;
      return rest;
    }),
  };
}

export function setDeckTabsPinned(
  tree: DeckWindowTree,
  ids: readonly string[],
  pinned: boolean,
): DeckWindowTree {
  const changing = new Set(ids);
  return {
    ...tree,
    tabs: tree.tabs.map((tab) => (changing.has(tab.id) ? { ...tab, deckPinned: pinned } : tab)),
  };
}

export function findDeckTabByBrowserTabId(
  windows: readonly DeckWindowTree[],
  browserTabId: number,
): DeckTab | undefined {
  for (const tree of windows) {
    const tab = tree.tabs.find((row) => row.browserTabId === browserTabId);
    if (tab) return tab;
  }
  return undefined;
}

/** Deck-pinned rows stay; only unpinned ids are dropped from the tree. */
export function closableDeckTabIds(tree: DeckWindowTree, ids: readonly string[]): string[] {
  const requested = new Set(ids);
  return tree.tabs.filter((tab) => requested.has(tab.id) && !tab.deckPinned).map((tab) => tab.id);
}

export function removeDeckTabs(tree: DeckWindowTree, ids: readonly string[]): DeckWindowTree {
  const dropping = new Set(ids);
  return {
    ...tree,
    tabs: tree.tabs.filter((tab) => !dropping.has(tab.id)).map((tab, sortIndex) => ({ ...tab, sortIndex })),
  };
}

export function replaceWindowTree(
  windows: DeckWindowTree[],
  next: DeckWindowTree,
): DeckWindowTree[] {
  const exists = windows.some((tree) => tree.windowId === next.windowId);
  if (!exists) return [...windows, next];
  return windows.map((tree) => (tree.windowId === next.windowId ? next : tree));
}
