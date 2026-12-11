import { describe, expect, it } from "vitest";
import { canRenameTab } from "./types";
import type { TabInfo } from "./types";

const tab = (extra: Partial<TabInfo>): TabInfo => ({
  id: null,
  title: "t",
  url: "https://x.test/",
  favIconUrl: "",
  windowId: 1,
  ...extra,
});

describe("canRenameTab", () => {
  it("a Chrome Deck tab can be renamed by its Deck id, loaded or not, pinned or not", () => {
    expect(canRenameTab(tab({ deckOwned: true, domId: "d" }))).toBe(true);
    expect(canRenameTab(tab({ deckOwned: true, domId: "d", pinned: true }))).toBe(true);
    expect(canRenameTab(tab({ deckOwned: true }))).toBe(false);
  });

  it("other rows still need a browser tab id", () => {
    expect(canRenameTab(tab({ domId: "d" }))).toBe(false);
    expect(canRenameTab(tab({ id: 3 }))).toBe(true);
  });
});
