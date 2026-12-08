import type { OverlayFolderInfo, TabInfo } from "@browser-deck/deck/shared/messaging/protocol";
import type { ChromeTabBits } from "../snapshot";
import type { DeckFolder, DeckTab, DeckWindowTree } from "./schema";

export function overlayFoldersFromTree(tree: DeckWindowTree): OverlayFolderInfo[] {
  return [...tree.folders]
    .sort((a, b) => a.sortIndex - b.sortIndex)
    .map((folder) => ({
      id: folder.id,
      name: folder.name,
      spaceId: String(tree.windowId),
      spaceName: "",
      ...(folder.parentId !== undefined ? { parentId: folder.parentId } : {}),
      collapsed: false,
    }));
}

export function folderNameFor(tab: DeckTab, folders: readonly DeckFolder[]): string | undefined {
  if (!tab.folderId) return undefined;
  return folders.find((folder) => folder.id === tab.folderId)?.name;
}

/** Snapshot row: Deck identity in `domId`, live Chrome id in `id` when attached. */
export function deckTabToTabInfo(
  tab: DeckTab,
  folders: readonly DeckFolder[],
  live?: ChromeTabBits,
  anchor?: { id?: number },
): TabInfo {
  const browserTabId = live?.id ?? tab.browserTabId;
  const folderName = folderNameFor(tab, folders);
  return {
    id: browserTabId ?? null,
    domId: tab.id,
    title: live?.title || tab.title || "Untitled",
    url: live?.url || live?.pendingUrl || tab.url,
    favIconUrl: live?.favIconUrl || tab.favicon || "",
    windowId: tab.windowId,
    ...(tab.folderId !== undefined ? { folderId: tab.folderId } : {}),
    ...(folderName !== undefined ? { folderName } : {}),
    pinned: tab.deckPinned,
    lastOpenedAt: live?.lastAccessed,
    active: anchor?.id != null && browserTabId === anchor.id,
  };
}

export function deckTabsToTabInfo(
  tree: DeckWindowTree,
  liveTabs: readonly ChromeTabBits[],
  anchor?: { id?: number },
): TabInfo[] {
  const liveById = new Map(
    liveTabs.flatMap((tab) => (tab.id != null ? [[tab.id, tab] as const] : [])),
  );
  return [...tree.tabs]
    .sort((a, b) => a.sortIndex - b.sortIndex)
    .map((tab) =>
      deckTabToTabInfo(
        tab,
        tree.folders,
        tab.browserTabId !== undefined ? liveById.get(tab.browserTabId) : undefined,
        anchor,
      ),
    );
}
