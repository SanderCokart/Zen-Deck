import { describe, expect, it } from "vitest";
import { deckTabToTabInfo, deckTabsToTabInfo } from "./to-tab-info";
import type { DeckTab, DeckWindowTree } from "./schema";

const tab: DeckTab = {
  id: "deck-docs",
  url: "https://docs.example",
  title: "Docs",
  favicon: "https://docs.example/icon.png",
  deckPinned: true,
  folderId: "work",
  sortIndex: 1,
  browserTabId: 4,
  windowId: 1,
};

const tree: DeckWindowTree = {
  windowId: 1,
  folders: [{ id: "work", name: "Work", sortIndex: 0, windowId: 1 }],
  tabs: [
    { ...tab, sortIndex: 1 },
    {
      id: "deck-mail",
      url: "https://mail.example",
      title: "Mail",
      deckPinned: false,
      sortIndex: 0,
      windowId: 1,
    },
  ],
};

describe("deckTabToTabInfo", () => {
  it("puts the Deck id on domId and the live Chrome id on id", () => {
    expect(
      deckTabToTabInfo(tab, tree.folders, { id: 4, windowId: 1, title: "Docs now", url: "https://docs.example/n" }, { id: 4 }),
    ).toEqual({
      id: 4,
      domId: "deck-docs",
      title: "Docs now",
      url: "https://docs.example/n",
      favIconUrl: "https://docs.example/icon.png",
      windowId: 1,
      folderId: "work",
      folderName: "Work",
      pinned: true,
      lastOpenedAt: undefined,
      active: true,
    });
  });

  it("leaves id null when the row is unattached", () => {
    const closed = { ...tab, browserTabId: undefined };
    expect(deckTabToTabInfo(closed, tree.folders).id).toBeNull();
    expect(deckTabToTabInfo(closed, tree.folders).domId).toBe("deck-docs");
  });
});

describe("deckTabsToTabInfo", () => {
  it("lists rows in Deck sort order", () => {
    expect(deckTabsToTabInfo(tree, []).map((row) => row.domId)).toEqual(["deck-mail", "deck-docs"]);
  });
});
