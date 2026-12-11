import type { TabInfo } from "../../../shared/types";

/** The bookmarks surface the bookmark prompt needs; both apps' extension pages have it. */
export interface BookmarkTabsApi {
  getTree(): Promise<unknown>;
  create(node: { parentId?: string; title?: string; url?: string }): Promise<{ id: string }>;
}

type BookmarkNode = {
  id?: string;
  title?: string;
  url?: string;
  children?: BookmarkNode[];
};

function barChildren(tree: unknown): BookmarkNode[] {
  const roots = Array.isArray(tree) ? (tree as BookmarkNode[]) : [];
  const bar =
    roots[0]?.children?.find((child) => child.id === "1") ?? roots[0]?.children?.[0];
  return bar?.children ?? [];
}

function barId(tree: unknown): string {
  const roots = Array.isArray(tree) ? (tree as BookmarkNode[]) : [];
  return roots[0]?.children?.find((child) => child.id === "1")?.id ?? roots[0]?.children?.[0]?.id ?? "1";
}

/**
 * Bookmark `tabs` into a folder named `name` in the bookmarks bar, reusing a
 * same-named folder when one is already there. Every tab with a URL is
 * offered, whatever its scheme; a URL the browser refuses is skipped.
 * Returns how many bookmarks were actually created.
 */
export async function bookmarkTabs(
  api: BookmarkTabsApi,
  name: string,
  tabs: readonly TabInfo[],
): Promise<number> {
  const title = name.trim();
  if (!title) return 0;
  const tree = await api.getTree();
  const existing = barChildren(tree).find((child) => !child.url && child.title === title);
  const folderId = existing?.id ?? (await api.create({ parentId: barId(tree), title })).id;
  let added = 0;
  for (const tab of tabs) {
    if (!tab.url) continue;
    try {
      await api.create({
        parentId: folderId,
        title: tab.customLabel?.trim() || tab.title || tab.url,
        url: tab.url,
      });
      added += 1;
    } catch {
      // A scheme the bookmarks API will not store (e.g. chrome://) is skipped.
    }
  }
  return added;
}
