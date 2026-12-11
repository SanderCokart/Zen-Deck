import { allFolders, type SidebarSections } from "./sections";

import { MAX_DECK_ESSENTIALS } from "@browser-deck/deck/shared/types";

/** Zen's essentials grid holds at most 4 columns by 3 rows. */
export const MAX_ESSENTIALS = MAX_DECK_ESSENTIALS;

/** Columns for the essentials grid: one per tile, up to 4 (Zen). */
export function essentialColumns(tiles: number): number {
  return Math.min(Math.max(tiles, 1), 4);
}

/** Where a dragged row is let go. */
export type DropTarget =
  /** On a row: the dragged tab goes just above it, in that row's section. */
  | { kind: "before"; id: string }
  /** On a row's lower half: just below it, in that row's section. */
  | { kind: "after"; id: string }
  /** On a folder's header: a tab goes into the folder; a folder goes before it. */
  | { kind: "folder"; folderId: string }
  /** Empty space in the pinned section: last loose pin. */
  | { kind: "pinnedEnd" }
  /** On the divider: first normal tab. */
  | { kind: "normalStart" }
  /** Below the normal tabs: last normal tab. */
  | { kind: "normalEnd" }
  /** The essentials row: before that essential, or last (Zen's essentials). */
  | { kind: "essentials"; beforeId?: string };

export type DropPlan =
  | { kind: "folder"; folderId: string; ids: string[] }
  /** `arrangeDeckTabs`: loose pins above the divider, normal tabs below. */
  | { kind: "arrange"; pinned: string[]; normal: string[] }
  /** `placeDeckEssential` (one tab) or `setDeckTabsEssential` (a picked block). */
  | { kind: "essential"; ids: string[]; beforeId?: string }
  /** `placeDeckFolder`. */
  | { kind: "placeFolder"; folderId: string; pinned: boolean; beforeFolderId?: string };

/**
 * What is being dragged: a tab (by Deck id) or a whole folder. A picked block
 * dragged by one of its rows carries `ids`: every picked tab, in list order.
 */
export type Dragged =
  | { kind: "tab"; id: string; ids?: readonly string[] }
  | { kind: "folder"; id: string };

const ids = (tabs: { domId?: string }[]) => tabs.flatMap((tab) => (tab.domId ? [tab.domId] : []));

/** What dropping `dragged` on `target` asks of Deck, or null for nothing. */
export function dropPlan(sections: SidebarSections, dragged: Dragged, target: DropTarget): DropPlan | null {
  return dragged.kind === "folder"
    ? folderDropPlan(sections, dragged.id, target)
    : tabDropPlan(sections, dragged, target);
}

/**
 * A folder lands in the section it is dropped in: before the folder whose
 * header it is dropped on, first among the normal folders on the divider,
 * else last in that section.
 */
function folderDropPlan(sections: SidebarSections, id: string, target: DropTarget): DropPlan | null {
  const place = (pinned: boolean, beforeFolderId?: string): DropPlan => ({
    kind: "placeFolder",
    folderId: id,
    pinned,
    ...(beforeFolderId ? { beforeFolderId } : {}),
  });
  switch (target.kind) {
    case "essentials":
      return null;
    case "folder": {
      if (target.folderId === id) return null;
      const pinned = sections.pinnedFolders.some((entry) => entry.folder.id === target.folderId);
      return place(pinned, target.folderId);
    }
    case "pinnedEnd":
      return place(true);
    case "normalStart": {
      const first = sections.normalFolders.find((entry) => entry.folder.id !== id);
      return place(false, first?.folder.id);
    }
    case "normalEnd":
      return place(false);
    case "before":
    case "after": {
      const inPinned =
        ids(sections.pinned).includes(target.id) ||
        sections.pinnedFolders.some((entry) => ids(entry.tabs).includes(target.id));
      const owner = allFolders(sections).find((entry) => ids(entry.tabs).includes(target.id));
      if (owner?.folder.id === id) return null;
      return place(inPinned);
    }
  }
}

function tabDropPlan(
  sections: SidebarSections,
  dragged: Dragged & { kind: "tab" },
  target: DropTarget,
): DropPlan | null {
  const draggedIds = dragged.ids?.length ? [...dragged.ids] : [dragged.id];
  const isDragged = (id: string) => draggedIds.includes(id);
  if (target.kind === "essentials") {
    if (target.beforeId && isDragged(target.beforeId)) return null;
    const essentialIds = ids(sections.essentials);
    const fresh = draggedIds.filter((id) => !essentialIds.includes(id)).length;
    if (sections.essentials.length + fresh > MAX_ESSENTIALS) return null;
    return {
      kind: "essential",
      ids: draggedIds,
      ...(target.beforeId ? { beforeId: target.beforeId } : {}),
    };
  }
  if (target.kind === "folder") return { kind: "folder", folderId: target.folderId, ids: draggedIds };
  if ((target.kind === "before" || target.kind === "after") && isDragged(target.id)) return null;

  const pinned = ids(sections.pinned).filter((id) => !isDragged(id));
  const normal = ids(sections.normal).filter((id) => !isDragged(id));
  switch (target.kind) {
    case "pinnedEnd":
      pinned.push(...draggedIds);
      break;
    case "normalStart":
      normal.unshift(...draggedIds);
      break;
    case "normalEnd":
      normal.push(...draggedIds);
      break;
    case "before":
    case "after": {
      const folder = allFolders(sections).find((entry) => ids(entry.tabs).includes(target.id));
      if (folder) return { kind: "folder", folderId: folder.folder.id, ids: draggedIds };
      const list = pinned.includes(target.id) ? pinned : normal.includes(target.id) ? normal : null;
      if (!list) return null;
      list.splice(
        list.indexOf(target.id) + (target.kind === "after" ? 1 : 0),
        0,
        ...draggedIds,
      );
      break;
    }
  }
  return { kind: "arrange", pinned, normal };
}
