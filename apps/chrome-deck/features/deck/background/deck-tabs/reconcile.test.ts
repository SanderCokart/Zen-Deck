import { describe, expect, it } from "vitest";
import { emptyDeckTabStore } from "./schema";
import { reconcileDeckTabs, type LiveBrowserTab } from "./reconcile";
import type { DeckTab, DeckTabStore } from "./store";

function ids(): () => string {
  let n = 0;
  return () => `id-${++n}`;
}

function live(partial: Partial<LiveBrowserTab> & Pick<LiveBrowserTab, "id" | "windowId">): LiveBrowserTab {
  return {
    url: partial.url ?? `https://t${partial.id}.example`,
    title: partial.title ?? `Tab ${partial.id}`,
    favIconUrl: partial.favIconUrl,
    id: partial.id,
    windowId: partial.windowId,
  };
}

function row(partial: Partial<DeckTab> & Pick<DeckTab, "id" | "sortIndex" | "windowId">): DeckTab {
  return {
    url: partial.url ?? "https://old.example",
    title: partial.title ?? "Old",
    deckPinned: partial.deckPinned ?? false,
    folderId: partial.folderId,
    favicon: partial.favicon,
    browserTabId: partial.browserTabId,
    id: partial.id,
    sortIndex: partial.sortIndex,
    windowId: partial.windowId,
  };
}

function store(tabs: DeckTab[]): DeckTabStore {
  const windows = new Map<number, DeckTab[]>();
  for (const tab of tabs) {
    const list = windows.get(tab.windowId) ?? [];
    list.push(tab);
    windows.set(tab.windowId, list);
  }
  return {
    version: 1,
    windows: [...windows.entries()].map(([windowId, list]) => ({
      windowId,
      tabs: list,
      folders: [],
    })),
  };
}

describe("reconcileDeckTabs", () => {
  it("creates Deck rows for live tabs in first-seen order", () => {
    const next = reconcileDeckTabs(
      emptyDeckTabStore(),
      [live({ id: 10, windowId: 1, title: "Mail" }), live({ id: 11, windowId: 1, title: "Docs" })],
      ids(),
    );
    expect(next.windows[0]?.tabs.map((tab) => [tab.browserTabId, tab.title, tab.sortIndex])).toEqual(
      [
        [10, "Mail", 0],
        [11, "Docs", 1],
      ],
    );
    expect(next.windows[0]?.tabs.every((tab) => tab.id.startsWith("id-"))).toBe(true);
  });

  it("keeps Deck order and refreshes a still-linked live tab", () => {
    const next = reconcileDeckTabs(
      store([
        row({ id: "docs", sortIndex: 0, windowId: 1, browserTabId: 2, title: "Docs", url: "https://docs.example" }),
        row({ id: "mail", sortIndex: 1, windowId: 1, browserTabId: 1, title: "Mail", url: "https://mail.example" }),
      ]),
      [
        live({ id: 1, windowId: 1, title: "Mail now", url: "https://mail.example/inbox" }),
        live({ id: 2, windowId: 1, title: "Docs now", url: "https://docs.example/new" }),
      ],
      ids(),
    );
    expect(next.windows[0]?.tabs.map((tab) => [tab.id, tab.browserTabId, tab.title, tab.sortIndex])).toEqual([
      ["docs", 2, "Docs now", 0],
      ["mail", 1, "Mail now", 1],
    ]);
  });

  it("keeps a Deck pin's stored URL when the live tab navigates", () => {
    const next = reconcileDeckTabs(
      store([
        row({
          id: "mail",
          sortIndex: 0,
          windowId: 1,
          browserTabId: 1,
          deckPinned: true,
          url: "https://mail.example/",
          title: "Mail",
        }),
      ]),
      [live({ id: 1, windowId: 1, url: "https://mail.example/inbox", title: "Inbox" })],
      ids(),
    );
    expect(next.windows[0]?.tabs[0]).toMatchObject({
      id: "mail",
      url: "https://mail.example/",
      title: "Inbox",
      browserTabId: 1,
    });
  });

  it("clears browserTabId when a Chrome tab closes and keeps the row", () => {
    const next = reconcileDeckTabs(
      store([row({ id: "docs", sortIndex: 0, windowId: 1, browserTabId: 2, url: "https://docs.example", title: "Docs" })]),
      [],
      ids(),
    );
    expect(next.windows[0]?.tabs).toEqual([
      row({ id: "docs", sortIndex: 0, windowId: 1, url: "https://docs.example", title: "Docs" }),
    ]);
  });

  it("rebinds a leftover row by url after a restart", () => {
    const next = reconcileDeckTabs(
      store([row({ id: "docs", sortIndex: 0, windowId: 1, browserTabId: 99, url: "https://docs.example", title: "Docs" })]),
      [live({ id: 4, windowId: 1, url: "https://docs.example", title: "Docs" })],
      ids(),
    );
    expect(next.windows[0]?.tabs[0]).toMatchObject({ id: "docs", browserTabId: 4, sortIndex: 0 });
  });

  it("does not invent a new row for about:blank leftovers", () => {
    const next = reconcileDeckTabs(
      store([row({ id: "blank", sortIndex: 0, windowId: 1, url: "about:blank", title: "New Tab" })]),
      [live({ id: 8, windowId: 1, url: "about:blank", title: "New Tab" })],
      ids(),
    );
    expect(next.windows[0]?.tabs.map((tab) => tab.id).sort()).toEqual(["blank", "id-1"]);
    expect(next.windows[0]?.tabs.find((tab) => tab.id === "blank")?.browserTabId).toBeUndefined();
  });

  it("moves a linked row when Chrome attaches it to another window", () => {
    const next = reconcileDeckTabs(
      store([row({ id: "docs", sortIndex: 0, windowId: 1, browserTabId: 2, url: "https://docs.example", title: "Docs" })]),
      [live({ id: 2, windowId: 7, url: "https://docs.example", title: "Docs" })],
      ids(),
    );
    expect(next.windows.find((tree) => tree.windowId === 1)?.tabs).toEqual([]);
    expect(next.windows.find((tree) => tree.windowId === 7)?.tabs).toMatchObject([
      { id: "docs", windowId: 7, browserTabId: 2 },
    ]);
  });
});
