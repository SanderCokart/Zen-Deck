import type { OverlayFolderInfo, TabInfo } from "@browser-deck/deck/shared/messaging/protocol";

export type SidebarFolder = { folder: OverlayFolderInfo; tabs: TabInfo[] };

/** The side panel's sections, as Zen's sidebar shows them. */
export type SidebarSections = {
  essentials: TabInfo[];
  /** Pins outside any folder. */
  pinned: TabInfo[];
  /** Folders above the divider; their tabs are pins. */
  pinnedFolders: SidebarFolder[];
  /** Folders below the divider; their tabs are normal tabs. */
  normalFolders: SidebarFolder[];
  /** Normal tabs outside any folder. */
  normal: TabInfo[];
};

/** Every folder, pinned ones first. */
export function allFolders(sections: SidebarSections): SidebarFolder[] {
  return [...sections.pinnedFolders, ...sections.normalFolders];
}

/**
 * Splits the window's rows (already in Deck order: essentials, the space's
 * pins, normal tabs) into sections. Every folder of the space is listed, even
 * an empty one, in the order Deck keeps them, in its own section.
 */
export function sidebarSections(tabs: TabInfo[], folders: OverlayFolderInfo[]): SidebarSections {
  const byFolder = new Map(folders.map((folder) => [folder.id, [] as TabInfo[]]));
  const sections: SidebarSections = {
    essentials: [],
    pinned: [],
    pinnedFolders: [],
    normalFolders: [],
    normal: [],
  };
  for (const tab of tabs) {
    if (tab.essential) sections.essentials.push(tab);
    else if (tab.folderId && byFolder.has(tab.folderId)) byFolder.get(tab.folderId)!.push(tab);
    else if (tab.pinned) sections.pinned.push(tab);
    else sections.normal.push(tab);
  }
  for (const folder of folders) {
    const entry = { folder, tabs: byFolder.get(folder.id)! };
    (folder.pinned === false ? sections.normalFolders : sections.pinnedFolders).push(entry);
  }
  return sections;
}

/** The page's own title. */
export function pageTitle(tab: TabInfo): string {
  return tab.title || tab.url || "Untitled";
}

/** The title a row shows: the user's own name first. */
export function rowTitle(tab: TabInfo): string {
  return tab.customLabel?.trim() || pageTitle(tab);
}

/**
 * A named pin shows its name while it is at its pinned page (or unloaded).
 * Browsed elsewhere, it shows the live title, and the name on hover (Zen).
 */
export function rowLabels(tab: TabInfo): { main: string; hover?: string } {
  const name = tab.customLabel?.trim();
  if (!name) return { main: pageTitle(tab) };
  const atPin = !tab.pinnedUrl || tab.url === tab.pinnedUrl || tab.loaded === false;
  return atPin ? { main: name } : { main: pageTitle(tab), hover: name };
}
