import { describe, expect, it, vi } from "vitest";
import {
  bookmarksForUrls,
  getActiveSpace,
  removeClosedPinFromActiveSpace,
  setActiveSpace,
  type ActiveSpaceStorage,
} from "./active-space";
import type { BookmarkNode, BookmarkPort } from "./stash-forge-bookmarks";

function memoryStorage(): ActiveSpaceStorage {
  let value: Awaited<ReturnType<ActiveSpaceStorage["get"]>> = {};
  return {
    get: async () => ({ ...value }),
    set: async (next) => {
      value = { ...next };
    },
  };
}

const space: BookmarkNode = {
  id: "space",
  title: "Sprint",
  children: [
    { id: "a", title: "A", url: "https://example.com/a" },
    {
      id: "group",
      title: "Group",
      children: [{ id: "b", title: "B", url: "https://example.com/b/" }],
    },
  ],
};

function port(): BookmarkPort {
  const byId: Record<string, BookmarkNode[]> = {
    space: space.children!,
    group: space.children![1]!.children!,
  };
  return {
    getTree: async () => [],
    getChildren: async (id) => byId[id] ?? [],
    create: async () => ({ id: "x", title: "" }),
  };
}

describe("active space", () => {
  it("remembers and clears the space per window", async () => {
    const storage = memoryStorage();
    await setActiveSpace(storage, 1, "space");
    await setActiveSpace(storage, 2, "other");
    expect(await getActiveSpace(storage, 1)).toBe("space");
    await setActiveSpace(storage, 1, undefined);
    expect(await getActiveSpace(storage, 1)).toBeUndefined();
    expect(await getActiveSpace(storage, 2)).toBe("other");
  });

  it("finds bookmarks at any depth, ignoring a trailing slash", () => {
    expect(bookmarksForUrls(space, ["https://example.com/b"])).toEqual(["b"]);
    expect(bookmarksForUrls(space, ["https://example.com/a/", ""])).toEqual(["a"]);
    expect(bookmarksForUrls(space, ["https://example.com/c"])).toEqual([]);
  });

  it("removes the closed pin's bookmark from the window's active space", async () => {
    const storage = memoryStorage();
    await setActiveSpace(storage, 7, "space");
    const removeBookmark = vi.fn(async () => undefined);
    const removed = await removeClosedPinFromActiveSpace({
      windowId: 7,
      tabId: 1,
      urls: ["https://example.com/b/", "https://example.com/b/?tab=files"],
      storage,
      bookmarks: port(),
      removeBookmark,
    });
    expect(removed).toEqual(["b"]);
    expect(removeBookmark).toHaveBeenCalledWith("b");
  });

  it("matches the bookmark the tab opened from, even after a redirect", async () => {
    const storage = memoryStorage();
    await setActiveSpace(storage, 7, "space", { 42: "https://example.com/a" });
    const removeBookmark = vi.fn(async () => undefined);
    const removed = await removeClosedPinFromActiveSpace({
      windowId: 7,
      tabId: 42,
      urls: ["https://example.com/redirected"],
      storage,
      bookmarks: port(),
      removeBookmark,
    });
    expect(removed).toEqual(["a"]);
  });

  it("leaves bookmarks alone when the window has no active space", async () => {
    const removeBookmark = vi.fn(async () => undefined);
    const removed = await removeClosedPinFromActiveSpace({
      windowId: 7,
      tabId: 1,
      urls: ["https://example.com/a"],
      storage: memoryStorage(),
      bookmarks: port(),
      removeBookmark,
    });
    expect(removed).toEqual([]);
    expect(removeBookmark).not.toHaveBeenCalled();
  });
});
