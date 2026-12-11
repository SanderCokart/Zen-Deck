import { loadBookmarkFolder, type BookmarkNode, type BookmarkPort } from "./stash-forge-bookmarks";

/**
 * The bookmark space each window last switched to. The space folder is the
 * source of truth: closing one of its pinned tabs from Deck deletes the
 * bookmark too. Window ids do not survive a restart, so after one no space
 * is active until the user switches again.
 */
export const ACTIVE_SPACES_KEY = "chromeDeckActiveSpaces";

/** Per window: the space, and the bookmark URL each of its tabs opened from. */
type ActiveSpace = { spaceId: string; tabUrls: Record<string, string> };
type ActiveSpaces = Record<string, ActiveSpace>;

export type ActiveSpaceStorage = {
  get: () => Promise<ActiveSpaces>;
  set: (value: ActiveSpaces) => Promise<void>;
};

export function chromeActiveSpaceStorage(): ActiveSpaceStorage {
  return {
    get: async () => {
      const raw = (await browser.storage.local.get(ACTIVE_SPACES_KEY))[ACTIVE_SPACES_KEY];
      if (!raw || typeof raw !== "object") return {};
      // Older builds stored a bare space id.
      return Object.fromEntries(
        Object.entries(raw as Record<string, unknown>).flatMap(([windowId, value]) =>
          typeof value === "string"
            ? [[windowId, { spaceId: value, tabUrls: {} }]]
            : value && typeof value === "object" && "spaceId" in value
              ? [[windowId, value as ActiveSpace]]
              : [],
        ),
      );
    },
    set: (value) => browser.storage.local.set({ [ACTIVE_SPACES_KEY]: value }),
  };
}

export async function getActiveSpace(
  storage: ActiveSpaceStorage,
  windowId: number,
): Promise<string | undefined> {
  return (await storage.get())[String(windowId)]?.spaceId;
}

export async function setActiveSpace(
  storage: ActiveSpaceStorage,
  windowId: number,
  spaceId: string | undefined,
  tabUrls: Record<number, string> = {},
): Promise<void> {
  const all = await storage.get();
  if (spaceId === undefined) delete all[String(windowId)];
  else all[String(windowId)] = { spaceId, tabUrls: { ...tabUrls } };
  await storage.set(all);
}

function sameUrl(a: string, b: string): boolean {
  return a === b || a.replace(/\/$/, "") === b.replace(/\/$/, "");
}

/** Bookmark ids in the folder (any depth) that point at one of `urls`. */
export function bookmarksForUrls(folder: BookmarkNode, urls: readonly string[]): string[] {
  const wanted = urls.filter(Boolean);
  const ids: string[] = [];
  const walk = (node: BookmarkNode) => {
    if (node.url) {
      if (wanted.some((url) => sameUrl(node.url!, url))) ids.push(node.id);
      return;
    }
    for (const child of node.children ?? []) walk(child);
  };
  walk(folder);
  return ids;
}

/**
 * A pinned tab of the window's active space was closed for good: drop its
 * bookmark. Matched by the URL the tab opened from (sites redirect, e.g.
 * GitHub issue → pull), else the pin's stored URL or the live URL.
 * Returns the removed ids.
 */
export async function removeClosedPinFromActiveSpace(options: {
  windowId: number;
  tabId: number;
  urls: readonly string[];
  storage: ActiveSpaceStorage;
  bookmarks: BookmarkPort;
  removeBookmark: (id: string) => Promise<void>;
}): Promise<string[]> {
  const active = (await options.storage.get())[String(options.windowId)];
  if (!active) return [];
  const { spaceId } = active;
  const folder = await loadBookmarkFolder(options.bookmarks, spaceId).catch(() => undefined);
  if (!folder) return [];
  const openedFrom = active.tabUrls[String(options.tabId)];
  const ids = bookmarksForUrls(folder, openedFrom ? [openedFrom] : options.urls);
  for (const id of ids) await options.removeBookmark(id);
  if (ids.length > 0) {
    console.info("[chrome-deck] removed closed pin from space", { spaceId, bookmarkIds: ids });
  }
  return ids;
}
