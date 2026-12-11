import type { SidebarSections } from "./sections";

/** Where a dragged row is let go. */
export type DropTarget =
  /** On a row: the dragged tab goes just above it, in that row's section. */
  | { kind: "before"; id: string }
  /** On a folder's header: into the folder (pinning it). */
  | { kind: "folder"; folderId: string }
  /** Empty space in the pinned section: last loose pin. */
  | { kind: "pinnedEnd" }
  /** On the divider: first normal tab. */
  | { kind: "normalStart" }
  /** Below the normal tabs: last normal tab. */
  | { kind: "normalEnd" };

export type DropPlan =
  | { kind: "folder"; folderId: string }
  /** `arrangeDeckTabs`: loose pins above the divider, normal tabs below. */
  | { kind: "arrange"; pinned: string[]; normal: string[] };

const ids = (tabs: { domId?: string }[]) => tabs.flatMap((tab) => (tab.domId ? [tab.domId] : []));

/** What dropping Deck tab `dragged` on `target` asks of Deck, or null for nothing. */
export function dropPlan(sections: SidebarSections, dragged: string, target: DropTarget): DropPlan | null {
  if (ids(sections.essentials).includes(dragged)) return null;
  if (target.kind === "folder") return { kind: "folder", folderId: target.folderId };
  if (target.kind === "before" && target.id === dragged) return null;

  const pinned = ids(sections.pinned).filter((id) => id !== dragged);
  const normal = ids(sections.normal).filter((id) => id !== dragged);
  switch (target.kind) {
    case "pinnedEnd":
      pinned.push(dragged);
      break;
    case "normalStart":
      normal.unshift(dragged);
      break;
    case "normalEnd":
      normal.push(dragged);
      break;
    case "before": {
      const folder = sections.folders.find((entry) => ids(entry.tabs).includes(target.id));
      if (folder) return { kind: "folder", folderId: folder.folder.id };
      const list = pinned.includes(target.id) ? pinned : normal.includes(target.id) ? normal : null;
      if (!list) return null;
      list.splice(list.indexOf(target.id), 0, dragged);
      break;
    }
  }
  return { kind: "arrange", pinned, normal };
}
