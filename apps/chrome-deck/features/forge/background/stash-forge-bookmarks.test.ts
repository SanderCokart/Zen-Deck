import { describe, expect, it } from "vitest";
import {
  collectHttpBookmarks,
  ensureChromeDeckBookmarkFolder,
  listChromeDeckSpaces,
  stashForgeTabsInBookmarks,
  type BookmarkNode,
  type BookmarkPort,
} from "./stash-forge-bookmarks";
import type { TabInfo } from "@browser-deck/deck/shared/types";

function tab(partial: Partial<TabInfo> & Pick<TabInfo, "id" | "url">): TabInfo {
  return {
    title: "Untitled",
    favIconUrl: "",
    windowId: 1,
    ...partial,
  };
}

function memoryBookmarks(initial: BookmarkNode[]): BookmarkPort & { nodes: Map<string, BookmarkNode> } {
  let seq = 10;
  const nodes = new Map<string, BookmarkNode>();
  const index = (node: BookmarkNode) => {
    nodes.set(node.id, node);
    for (const child of node.children ?? []) index(child);
  };
  for (const node of initial) index(node);

  return {
    nodes,
    getTree: async () => initial,
    getChildren: async (id) => nodes.get(id)?.children ?? [],
    create: async ({ parentId, title, url }) => {
      const created: BookmarkNode = { id: String(++seq), title, url, children: url ? undefined : [] };
      nodes.set(created.id, created);
      const parent = nodes.get(parentId);
      if (parent) {
        parent.children = parent.children ?? [];
        parent.children.push(created);
      }
      return created;
    },
  };
}

describe("ensureChromeDeckBookmarkFolder", () => {
  it("reuses an existing Chrome Deck folder", async () => {
    const bookmarks = memoryBookmarks([
      {
        id: "0",
        title: "",
        children: [
          {
            id: "1",
            title: "Bar",
            children: [{ id: "deck", title: "Chrome Deck", children: [] }],
          },
        ],
      },
    ]);
    await expect(ensureChromeDeckBookmarkFolder(bookmarks)).resolves.toBe("deck");
  });

  it("creates Chrome Deck under the bookmarks bar when missing", async () => {
    const bookmarks = memoryBookmarks([
      { id: "0", title: "", children: [{ id: "1", title: "Bar", children: [] }] },
    ]);
    const id = await ensureChromeDeckBookmarkFolder(bookmarks);
    expect(bookmarks.nodes.get(id)?.title).toBe("Chrome Deck");
    expect(bookmarks.nodes.get("1")?.children?.some((child) => child.id === id)).toBe(true);
  });
});

describe("listChromeDeckSpaces", () => {
  it("lists named folders under Chrome Deck", async () => {
    const bookmarks = memoryBookmarks([
      {
        id: "0",
        title: "",
        children: [
          {
            id: "1",
            title: "Bar",
            children: [
              {
                id: "deck",
                title: "Chrome Deck",
                children: [
                  { id: "s1", title: "Sprint 12", children: [] },
                  { id: "link", title: "skip", url: "https://example.com" },
                ],
              },
            ],
          },
        ],
      },
    ]);
    await expect(listChromeDeckSpaces(bookmarks)).resolves.toEqual([
      { id: "s1", name: "Sprint 12" },
    ]);
  });
});

describe("collectHttpBookmarks", () => {
  it("flattens nested bookmark URLs", () => {
    expect(
      collectHttpBookmarks({
        id: "s",
        title: "Sprint",
        children: [
          { id: "a", title: "Issue", url: "https://gitlab.com/acme/app/-/issues/4" },
          {
            id: "nested",
            title: "old",
            children: [{ id: "b", title: "MR", url: "https://gitlab.com/acme/app/-/merge_requests/8" }],
          },
        ],
      }),
    ).toEqual([
      { title: "Issue", url: "https://gitlab.com/acme/app/-/issues/4" },
      { title: "MR", url: "https://gitlab.com/acme/app/-/merge_requests/8" },
    ]);
  });
});

describe("stashForgeTabsInBookmarks", () => {
  it("writes issues and pull requests flat under a named space", async () => {
    const bookmarks = memoryBookmarks([
      {
        id: "0",
        title: "",
        children: [{ id: "1", title: "Bar", children: [{ id: "deck", title: "Chrome Deck", children: [] }] }],
      },
    ]);
    const result = await stashForgeTabsInBookmarks({
      bookmarks,
      name: "Sprint 12",
      tabs: [
        tab({
          id: 1,
          url: "https://gitlab.com/acme/app/-/issues/4",
          customLabel: "ISSUE: #4 - Login",
        }),
        tab({
          id: 2,
          url: "https://gitlab.com/acme/app/-/merge_requests/8",
          customLabel: "MR: #4 - !8 - Login",
          forgeTargetBranch: "main",
        }),
      ],
    });
    expect(result.bookmarksCreated).toBe(2);
    expect(result.foldersCreated).toBe(1);
    const stash = bookmarks.nodes.get("deck")?.children?.[0];
    expect(stash?.title).toBe("Sprint 12");
    expect(stash?.children?.map((child) => child.title)).toEqual([
      "ISSUE: #4 - Login",
      "MR: #4 - !8 - Login → main",
    ]);
    expect(stash?.children?.map((child) => child.url)).toEqual([
      "https://gitlab.com/acme/app/-/issues/4",
      "https://gitlab.com/acme/app/-/merge_requests/8",
    ]);
    const urls = [...bookmarks.nodes.values()].flatMap((node) => (node.url ? [node.url] : []));
    expect(urls).toEqual([
      "https://gitlab.com/acme/app/-/issues/4",
      "https://gitlab.com/acme/app/-/merge_requests/8",
    ]);
  });

  it("does not duplicate a stash name", async () => {
    const bookmarks = memoryBookmarks([
      {
        id: "0",
        title: "",
        children: [
          {
            id: "1",
            title: "Bar",
            children: [
              {
                id: "deck",
                title: "Chrome Deck",
                children: [{ id: "old", title: "Sprint 12", children: [] }],
              },
            ],
          },
        ],
      },
    ]);
    await stashForgeTabsInBookmarks({
      bookmarks,
      name: "Sprint 12",
      tabs: [tab({ id: 1, url: "https://gitlab.com/acme/app/-/issues/4" })],
    });
    expect(bookmarks.nodes.get("deck")?.children?.map((child) => child.title)).toEqual([
      "Sprint 12",
      "Sprint 12 (2)",
    ]);
  });

  it("asks GitHub for a missing PR target before writing the bookmark name", async () => {
    const bookmarks = memoryBookmarks([
      {
        id: "0",
        title: "",
        children: [{ id: "1", title: "Bar", children: [{ id: "deck", title: "Chrome Deck", children: [] }] }],
      },
    ]);
    await stashForgeTabsInBookmarks({
      bookmarks,
      name: "UI",
      fetchTargetBranch: async (url) => {
        expect(url).toBe("https://github.com/shadcn-ui/ui/pull/13076");
        return "main";
      },
      tabs: [
        tab({
          id: 1,
          url: "https://github.com/shadcn-ui/ui/pull/13076",
          customLabel:
            "PR: #12860 - !13076 - fix(ui): prevent long text overflow in dialog, alert-dialog, alert, field, and label (#12860)",
        }),
      ],
    });
    const stash = bookmarks.nodes.get("deck")?.children?.[0];
    expect(stash?.children?.[0]?.title).toMatch(/ → main$/);
  });
});
