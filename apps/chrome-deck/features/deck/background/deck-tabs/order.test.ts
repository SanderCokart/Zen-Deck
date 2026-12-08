import { describe, expect, it } from "vitest";
import { moveDeckTabsToFolder, reorderDeckTabs } from "./order";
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
