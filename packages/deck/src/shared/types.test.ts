import { describe, expect, it } from "vitest";
import { itemKey, splitTabKeys, tabKey, tabRef, type TabInfo } from "./types";

const row = (fields: Partial<TabInfo>): TabInfo => ({
  id: null,
  title: "T",
  url: "https://t.example",
  favIconUrl: "",
  windowId: 1,
  ...fields,
});

describe("tab keys", () => {
  it("is the browser id, else a Chrome Deck tab's Deck id", () => {
    expect(tabKey(row({ id: 4, domId: "d4", deckOwned: true }))).toBe(4);
    expect(tabKey(row({ domId: "d4", deckOwned: true }))).toBe("d4");
    // A Zen row without a browser id (an essential) has no key, as before.
    expect(tabKey(row({ domId: "zen-1" }))).toBeUndefined();
  });

  it("matches snapshot items, and names the tab in messages", () => {
    expect(itemKey({ tabId: 4 })).toBe(4);
    expect(itemKey({ tabId: 0, domId: "d4" })).toBe("d4");
    expect(tabRef(4)).toEqual({ tabId: 4 });
    expect(tabRef("d4")).toEqual({ deckTabId: "d4" });
    expect(splitTabKeys([4, "d4"])).toEqual({ tabIds: [4], deckTabIds: ["d4"] });
    expect(splitTabKeys([4])).toEqual({ tabIds: [4] });
  });
});
