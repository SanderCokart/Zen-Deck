import { describe, expect, it, vi } from "vitest";
import { leaveChromeDeckSpace, switchChromeDeckSpace } from "./chrome-deck-spaces";
import type { BookmarkNode, BookmarkPort } from "./stash-forge-bookmarks";

function memoryBookmarks(initial: BookmarkNode[]): BookmarkPort {
  const nodes = new Map<string, BookmarkNode>();
  const index = (node: BookmarkNode) => {
    nodes.set(node.id, node);
    for (const child of node.children ?? []) index(child);
  };
  for (const node of initial) index(node);
  return {
    getTree: async () => initial,
    getChildren: async (id) => nodes.get(id)?.children ?? [],
    create: async () => ({ id: "unused", title: "" }),
  };
}

describe("switchChromeDeckSpace", () => {
  it("opens the space, groups tabs, and closes every other tab", async () => {
    const bookmarks = memoryBookmarks([
      {
        id: "space",
        title: "Sprint 12",
        children: [
          { id: "a", title: "ISSUE: #4", url: "https://gitlab.com/acme/app/-/issues/4" },
          { id: "b", title: "MR: !8", url: "https://gitlab.com/acme/app/-/merge_requests/8" },
        ],
      },
    ]);
    let nextId = 10;
    const created: { id: number; url?: string }[] = [];
    const tabs = {
      query: vi.fn(async () => [{ id: 1, url: "https://news.example" }, { id: 2, url: "chrome://newtab/" }]),
      create: vi.fn(async ({ url }: { url?: string }) => {
        const tab = { id: nextId++, url, windowId: 7 };
        created.push(tab);
        return tab;
      }),
      remove: vi.fn(async () => undefined),
      ungroup: vi.fn(async () => undefined),
      unpin: vi.fn(async () => undefined),
    };
    const groupTabs = vi.fn(async (tabIds: number[], _name: string) => ({
      groupsCreated: 1,
      groupIds: [],
      tabsMoved: tabIds.length,
    }));
    const pinTabs = vi.fn(async () => 0);

    const result = await switchChromeDeckSpace({
      spaceId: "space",
      mode: "tree",
      windowId: 7,
      bookmarks,
      tabs,
      groupTabs,
      pinTabs,
    });

    expect(tabs.create.mock.calls.map((call) => call[0].url)).toEqual([
      "https://gitlab.com/acme/app/-/issues/4",
      "https://gitlab.com/acme/app/-/merge_requests/8",
    ]);
    expect(tabs.remove).toHaveBeenCalledWith([1, 2]);
    expect(tabs.ungroup).toHaveBeenCalled();
    expect(tabs.unpin).toHaveBeenCalled();
    expect(pinTabs).not.toHaveBeenCalled();
    expect(groupTabs).toHaveBeenCalled();
    expect(result.tabsOpened).toBe(2);
    expect(result.foldersCreated).toBeGreaterThan(0);
  });

  it("pins the space and keeps a new-tab page", async () => {
    const bookmarks = memoryBookmarks([
      {
        id: "space",
        title: "Pins",
        children: [{ id: "a", title: "Issue", url: "https://gitlab.com/acme/app/-/issues/4" }],
      },
    ]);
    let nextId = 20;
    const tabs = {
      query: vi.fn(async () => [{ id: 1, url: "https://news.example" }]),
      create: vi.fn(async ({ url }: { url?: string }) => ({ id: nextId++, url, windowId: 7 })),
      remove: vi.fn(async () => undefined),
      ungroup: vi.fn(async () => undefined),
      unpin: vi.fn(async () => undefined),
    };
    const result = await switchChromeDeckSpace({
      spaceId: "space",
      mode: "pin",
      windowId: 7,
      bookmarks,
      tabs,
      groupTabs: async () => ({ groupsCreated: 0, tabsMoved: 0, groupIds: [] }),
      pinTabs: async (ids) => ids.length,
    });
    expect(tabs.create).toHaveBeenCalledTimes(2);
    expect(tabs.remove).toHaveBeenCalledWith([1]);
    expect(result.tabsOpened).toBe(1);
    expect(result.tabsMoved).toBe(1);
  });

  it("groups restored MRs by the target encoded in the bookmark title", async () => {
    const bookmarks = memoryBookmarks([
      {
        id: "space",
        title: "Sprint 12",
        children: [
          { id: "a", title: "ISSUE: #4", url: "https://gitlab.com/acme/app/-/issues/4" },
          {
            id: "b",
            title: "MR: !8 - Login → develop",
            url: "https://gitlab.com/acme/app/-/merge_requests/8",
          },
        ],
      },
    ]);
    let nextId = 30;
    const groupTabs = vi.fn(async (tabIds: number[], _name: string) => ({
      groupsCreated: 1,
      groupIds: [],
      tabsMoved: tabIds.length,
    }));
    await switchChromeDeckSpace({
      spaceId: "space",
      mode: "tree",
      windowId: 7,
      bookmarks,
      tabs: {
        query: vi.fn(async () => []),
        create: vi.fn(async ({ url }: { url?: string }) => ({ id: nextId++, url, windowId: 7 })),
        remove: vi.fn(async () => undefined),
        ungroup: vi.fn(async () => undefined),
        unpin: vi.fn(async () => undefined),
      },
      groupTabs,
      pinTabs: async () => 0,
    });
    expect(groupTabs.mock.calls.map((call) => call[1])).toEqual([
      "app / Issues",
      "app / MRs / develop",
    ]);
  });

  it("looks up a missing GitHub PR target when the bookmark name has none", async () => {
    const bookmarks = memoryBookmarks([
      {
        id: "space",
        title: "UI",
        children: [
          {
            id: "a",
            title:
              "PR: #12860 - !13076 - fix(ui): prevent long text overflow in dialog, alert-dialog, alert, field, and label (#12860)",
            url: "https://github.com/shadcn-ui/ui/pull/13076",
          },
        ],
      },
    ]);
    const groupTabs = vi.fn(async (tabIds: number[], _name: string) => ({
      groupsCreated: 1,
      tabsMoved: tabIds.length,
      groupIds: [1],
    }));
    await switchChromeDeckSpace({
      spaceId: "space",
      mode: "tree",
      windowId: 7,
      bookmarks,
      tabs: {
        query: vi.fn(async () => []),
        create: vi.fn(async ({ url }: { url?: string }) => ({ id: 40, url, windowId: 7 })),
        remove: vi.fn(async () => undefined),
        ungroup: vi.fn(async () => undefined),
        unpin: vi.fn(async () => undefined),
      },
      groupTabs,
      pinTabs: async () => 0,
      fetchTargetBranch: async () => "main",
    });
    expect(groupTabs.mock.calls.map((call) => call[1])).toEqual(["ui / PRs / main"]);
  });

  it("reuses open space tabs and only re-applies layout", async () => {
    const bookmarks = memoryBookmarks([
      {
        id: "space",
        title: "Sprint 12",
        children: [
          { id: "a", title: "ISSUE: #4", url: "https://gitlab.com/acme/app/-/issues/4" },
          { id: "b", title: "MR: !8", url: "https://gitlab.com/acme/app/-/merge_requests/8" },
        ],
      },
    ]);
    const tabs = {
      query: vi.fn(async () => [
        { id: 4, url: "https://gitlab.com/acme/app/-/issues/4", windowId: 7 },
        { id: 8, url: "https://gitlab.com/acme/app/-/merge_requests/8", windowId: 7 },
        { id: 1, url: "https://news.example", windowId: 7 },
      ]),
      create: vi.fn(async ({ url }: { url?: string }) => ({ id: 99, url, windowId: 7 })),
      remove: vi.fn(async () => undefined),
      ungroup: vi.fn(async () => undefined),
      unpin: vi.fn(async () => undefined),
    };
    const groupTabs = vi.fn(async (tabIds: number[], _name: string) => ({
      groupsCreated: 1,
      groupIds: [],
      tabsMoved: tabIds.length,
    }));

    const result = await switchChromeDeckSpace({
      spaceId: "space",
      mode: "byIssue",
      windowId: 7,
      bookmarks,
      tabs,
      groupTabs,
      pinTabs: async () => 0,
    });

    expect(tabs.create).not.toHaveBeenCalled();
    expect(tabs.remove).toHaveBeenCalledWith([1]);
    expect(tabs.ungroup).toHaveBeenCalledWith([4, 8]);
    expect(tabs.unpin).toHaveBeenCalledWith([4, 8]);
    expect(groupTabs).toHaveBeenCalled();
    expect(result.tabsOpened).toBe(0);
  });
});


describe("leaveChromeDeckSpace", () => {
  function tabPort(initial: { id: number; url: string; pinned?: boolean }[]) {
    let tabs = [...initial];
    let next = 100;
    const port = {
      query: vi.fn(async () => tabs.map((tab) => ({ ...tab, windowId: 1 }))),
      create: vi.fn(async () => {
        const tab = { id: next++, url: "chrome://newtab/" };
        tabs.push(tab);
        return tab;
      }),
      remove: vi.fn(async (ids: number[]) => {
        tabs = tabs.filter((tab) => !ids.includes(tab.id));
      }),
      ungroup: vi.fn(async () => undefined),
      unpin: vi.fn(async () => undefined),
    };
    return { port, left: () => tabs };
  }

  it("keeps one New Tab and forgets, unpins and closes the rest", async () => {
    const { port, left } = tabPort([
      { id: 1, url: "https://example.com/pin", pinned: true },
      { id: 2, url: "https://example.com/a" },
      { id: 3, url: "chrome://newtab/" },
    ]);
    const forgetPins = vi.fn(async () => undefined);
    const result = await leaveChromeDeckSpace({ windowId: 1, tabs: port, forgetPins });
    expect(result).toEqual({ tabsClosed: 2 });
    expect(forgetPins).toHaveBeenCalledWith([1, 2]);
    expect(port.unpin).toHaveBeenCalledWith([1]);
    expect(port.create).not.toHaveBeenCalled();
    expect(left().map((tab) => tab.id)).toEqual([3]);
  });

  it("opens a New Tab when the window has none", async () => {
    const { port, left } = tabPort([{ id: 1, url: "https://example.com/pin", pinned: true }]);
    await leaveChromeDeckSpace({ windowId: 1, tabs: port, forgetPins: async () => undefined });
    expect(left().map((tab) => tab.url)).toEqual(["chrome://newtab/"]);
  });
});
