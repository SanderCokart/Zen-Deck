import { describe, expect, it } from "vitest";
import {
  closableDeckTabIds,
  findDeckTabByBrowserTabId,
  moveDeckTabsToFolder,
  removeDeckTabs,
  reorderDeckTabs,
  setDeckTabsPinned,
} from "./order";
import type { DeckWindowTree } from "./schema";

const tree: DeckWindowTree = {
  windowId: 1,
  folders: [{ id: "work", name: "Work", sortIndex: 0, windowId: 1 }],
  tabs: [
    { id: "a", url: "https://a.example", title: "A", deckPinned: false, sortIndex: 0, windowId: 1 },
    {
      id: "b",
      url: "https://b.example",
      title: "B",
      deckPinned: false,
      sortIndex: 1,
      windowId: 1,
      folderId: "work",
    },
    { id: "c", url: "https://c.example", title: "C", deckPinned: false, sortIndex: 2, windowId: 1 },
  ],
};

describe("reorderDeckTabs", () => {
  it("rewrites sortIndex to the given id order and appends omitted ids", () => {
    expect(reorderDeckTabs(tree, ["c", "a"]).tabs.map((tab) => [tab.id, tab.sortIndex])).toEqual([
      ["c", 0],
      ["a", 1],
      ["b", 2],
    ]);
  });
});

describe("moveDeckTabsToFolder", () => {
  it("assigns and clears folderId", () => {
    expect(
      moveDeckTabsToFolder(tree, ["a", "c"], "work").tabs.map((tab) => [tab.id, tab.folderId]),
    ).toEqual([
      ["a", "work"],
      ["b", "work"],
      ["c", "work"],
    ]);
    expect(moveDeckTabsToFolder(tree, ["b"], undefined).tabs.map((tab) => tab.folderId)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("ignores an unknown folder id", () => {
    expect(moveDeckTabsToFolder(tree, ["a"], "missing")).toEqual(tree);
  });
});

describe("setDeckTabsPinned", () => {
  it("sets deckPinned on the named rows", () => {
    expect(setDeckTabsPinned(tree, ["a", "c"], true).tabs.map((tab) => tab.deckPinned)).toEqual([
      true,
      false,
      true,
    ]);
  });
});

describe("removeDeckTabs", () => {
  it("drops rows and reindexes", () => {
    expect(removeDeckTabs(tree, ["b"]).tabs.map((tab) => [tab.id, tab.sortIndex])).toEqual([
      ["a", 0],
      ["c", 1],
    ]);
  });
});

describe("closableDeckTabIds", () => {
  it("omits Deck-pinned rows", () => {
    const pinned = {
      ...tree,
      tabs: tree.tabs.map((tab) => (tab.id === "a" ? { ...tab, deckPinned: true } : tab)),
    };
    expect(closableDeckTabIds(pinned, ["a", "b"])).toEqual(["b"]);
  });
});

describe("findDeckTabByBrowserTabId", () => {
  it("finds the Deck row for a live Chrome id", () => {
    const windows = [
      {
        ...tree,
        tabs: tree.tabs.map((tab) => (tab.id === "b" ? { ...tab, browserTabId: 2 } : tab)),
      },
    ];
    expect(findDeckTabByBrowserTabId(windows, 2)?.id).toBe("b");
  });
});
