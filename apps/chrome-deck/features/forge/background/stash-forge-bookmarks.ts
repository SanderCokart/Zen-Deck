import { buildForgeIssueEntries } from "@browser-deck/deck/features/search/model/ranking";
import {
  CHROME_DECK_BOOKMARK_ROOT_TITLE,
  countMovableForgeTabs,
  forgeIssueBookmarksFlat,
  uniqueChildTitle,
  type ForgeBookmarkDraft,
} from "@browser-deck/deck/features/forge/model/forge-tab-organize";
import { forgeRequestKeyForUrl } from "@browser-deck/deck/features/forge/model/target-branch";
import type { ChromeDeckSpace } from "@browser-deck/deck/shared/types";
import type { StashForgeTabsInBookmarksResult, TabInfo } from "@browser-deck/deck/shared/types";
import { tabBrowserId } from "@browser-deck/deck/shared/types";

export async function withFetchedTargetBranches(
  tabs: TabInfo[],
  fetchTargetBranch?: (url: string) => Promise<string | undefined>,
): Promise<TabInfo[]> {
  if (!fetchTargetBranch) return tabs;
  return Promise.all(
    tabs.map(async (tab) => {
      if (tab.forgeTargetBranch || !tab.url || forgeRequestKeyForUrl(tab.url) === undefined) {
        return tab;
      }
      const branch = await fetchTargetBranch(tab.url);
      return branch ? { ...tab, forgeTargetBranch: branch } : tab;
    }),
  );
}

export type BookmarkNode = {
  id: string;
  title: string;
  url?: string;
  children?: BookmarkNode[];
};

export type BookmarkPort = {
  getTree: () => Promise<BookmarkNode[]>;
  getChildren: (id: string) => Promise<BookmarkNode[]>;
  create: (node: { parentId: string; title: string; url?: string }) => Promise<BookmarkNode>;
};

function findFolderByTitle(nodes: BookmarkNode[], title: string): BookmarkNode | undefined {
  for (const node of nodes) {
    if (!node.url && node.title === title) return node;
    if (node.children) {
      const hit = findFolderByTitle(node.children, title);
      if (hit) return hit;
    }
  }
  return undefined;
}

/** Prefer the bookmarks bar, then the first child of the root. */
function defaultParentId(tree: BookmarkNode[]): string {
  const root = tree[0];
  const bar = root?.children?.find((child) => child.id === "1") ?? root?.children?.[0];
  return bar?.id ?? root?.id ?? "1";
}

export async function ensureChromeDeckBookmarkFolder(bookmarks: BookmarkPort): Promise<string> {
  const tree = await bookmarks.getTree();
  const existing = findFolderByTitle(tree, CHROME_DECK_BOOKMARK_ROOT_TITLE);
  if (existing) return existing.id;
  const created = await bookmarks.create({
    parentId: defaultParentId(tree),
    title: CHROME_DECK_BOOKMARK_ROOT_TITLE,
  });
  return created.id;
}

async function writeDrafts(
  bookmarks: BookmarkPort,
  parentId: string,
  drafts: readonly ForgeBookmarkDraft[],
): Promise<{ foldersCreated: number; bookmarksCreated: number }> {
  let foldersCreated = 0;
  let bookmarksCreated = 0;
  for (const draft of drafts) {
    if (draft.url) {
      await bookmarks.create({ parentId, title: draft.title, url: draft.url });
      bookmarksCreated += 1;
      continue;
    }
    const folder = await bookmarks.create({ parentId, title: draft.title });
    foldersCreated += 1;
    if (draft.children && draft.children.length > 0) {
      const nested = await writeDrafts(bookmarks, folder.id, draft.children);
      foldersCreated += nested.foldersCreated;
      bookmarksCreated += nested.bookmarksCreated;
    }
  }
  return { foldersCreated, bookmarksCreated };
}

export async function stashForgeTabsInBookmarks(options: {
  tabs: TabInfo[];
  name: string;
  tabIds?: number[];
  bookmarks: BookmarkPort;
  fetchTargetBranch?: (url: string) => Promise<string | undefined>;
}): Promise<StashForgeTabsInBookmarksResult> {
  const tabs = await withFetchedTargetBranches(options.tabs, options.fetchTargetBranch);
  const allowed = options.tabIds ? new Set(options.tabIds) : undefined;
  const entries = buildForgeIssueEntries(tabs).filter((entry) => {
    if (!allowed) return true;
    const id = tabBrowserId(entry.tab);
    return id !== undefined && allowed.has(id);
  });
  const skipped = entries.length - countMovableForgeTabs(entries);
  const tabMap = new Map(
    tabs.flatMap((tab) => {
      const id = tabBrowserId(tab);
      return id === undefined ? [] : [[id, tab] as const];
    }),
  );
  const drafts = forgeIssueBookmarksFlat(entries, tabMap);
  if (drafts.length === 0) {
    return { foldersCreated: 0, bookmarksCreated: 0, skipped };
  }

  const rootId = await ensureChromeDeckBookmarkFolder(options.bookmarks);
  const siblings = await options.bookmarks.getChildren(rootId);
  const stashName = uniqueChildTitle(
    options.name,
    siblings.filter((node) => !node.url).map((node) => node.title),
  );
  const stash = await options.bookmarks.create({ parentId: rootId, title: stashName });
  const written = await writeDrafts(options.bookmarks, stash.id, drafts);
  return {
    foldersCreated: written.foldersCreated + 1,
    bookmarksCreated: written.bookmarksCreated,
    skipped,
  };
}

export async function listChromeDeckSpaces(bookmarks: BookmarkPort): Promise<ChromeDeckSpace[]> {
  const tree = await bookmarks.getTree();
  const root = findFolderByTitle(tree, CHROME_DECK_BOOKMARK_ROOT_TITLE);
  if (!root) return [];
  const children = root.children ?? (await bookmarks.getChildren(root.id));
  return children.filter((node) => !node.url).map((node) => ({ id: node.id, name: node.title }));
}

export function collectHttpBookmarks(node: BookmarkNode): { title: string; url: string }[] {
  const pages: { title: string; url: string }[] = [];
  const seen = new Set<string>();
  const walk = (item: BookmarkNode) => {
    if (item.url) {
      try {
        const parsed = new URL(item.url);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return;
      } catch {
        return;
      }
      if (seen.has(item.url)) return;
      seen.add(item.url);
      pages.push({ title: item.title || item.url, url: item.url });
      return;
    }
    for (const child of item.children ?? []) walk(child);
  };
  walk(node);
  return pages;
}

export async function loadBookmarkFolder(
  bookmarks: BookmarkPort,
  id: string,
): Promise<BookmarkNode | undefined> {
  const children = await bookmarks.getChildren(id);
  const nested: BookmarkNode[] = [];
  for (const child of children) {
    if (child.url) {
      nested.push(child);
      continue;
    }
    const folder = await loadBookmarkFolder(bookmarks, child.id);
    nested.push(folder ?? child);
  }
  return { id, title: "", children: nested };
}

export function chromeBookmarkPort(): BookmarkPort {
  return {
    getTree: () => browser.bookmarks.getTree() as Promise<BookmarkNode[]>,
    getChildren: (id) => browser.bookmarks.getChildren(id) as Promise<BookmarkNode[]>,
    create: (node) => browser.bookmarks.create(node) as Promise<BookmarkNode>,
  };
}
