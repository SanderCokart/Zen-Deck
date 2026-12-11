import { describe, expect, it } from "vitest";
import { DECK_STATE_VERSION, parseDeckSession, parseDeckState } from "./schema";
import { ensureSpace } from "./reducer";
import { testContext } from "./test-helpers";

describe("parseDeckState", () => {
  it("returns undefined for nothing stored or a corrupt envelope", () => {
    expect(parseDeckState(undefined)).toBeUndefined();
    expect(parseDeckState({ version: 99, spaces: [], folders: [], tabs: [] })).toBeUndefined();
    expect(parseDeckState("nope")).toBeUndefined();
  });

  it("round-trips a good state", () => {
    const state = {
      version: DECK_STATE_VERSION,
      spaces: [{ id: "s1", name: "Work" }],
      folders: [{ id: "f", spaceId: "s1", name: "Docs", collapsed: false, pinned: true }],
      tabs: [
        { id: "e", url: "https://e.test", title: "E", kind: "essential", pinnedUrl: "https://e.test", lastUsed: 0 },
        {
          id: "p",
          url: "https://p.test/x",
          title: "P",
          kind: "pinned",
          spaceId: "s1",
          folderId: "f",
          pinnedUrl: "https://p.test",
          lastUsed: 5,
        },
        { id: "n", url: "https://n.test", title: "N", kind: "normal", spaceId: "s1", lastUsed: 0 },
      ],
      lastSpaceId: "s1",
      closedTabs: [],
    };
    expect(parseDeckState(structuredClone(state))).toEqual(state);
  });

  it("drops bad rows and rows that point at a missing space, keeps the rest", () => {
    const parsed = parseDeckState({
      version: DECK_STATE_VERSION,
      spaces: [{ id: "s1", name: "Work" }, { nope: true }],
      folders: [{ id: "f", spaceId: "gone", name: "Old" }],
      tabs: [
        { id: "a", url: "u", title: "t", kind: "normal", spaceId: "s1" },
        { id: "b", url: "u", title: "t", kind: "normal", spaceId: "gone" },
        { id: "c", url: "u", title: "t", kind: "pinned", spaceId: "s1", folderId: "f" },
        { id: "d", kind: "weird" },
      ],
      lastSpaceId: "gone",
    });
    expect(parsed?.spaces).toEqual([{ id: "s1", name: "Work" }]);
    expect(parsed?.folders).toEqual([]);
    expect(parsed?.tabs.map((tab) => tab.id)).toEqual(["a", "c"]);
    // The dangling folder is dropped from the pin, and a pin always has a pinned URL.
    expect(parsed?.tabs[1]).toEqual({
      id: "c",
      url: "u",
      title: "t",
      kind: "pinned",
      spaceId: "s1",
      pinnedUrl: "u",
      lastUsed: 0,
    });
    expect(parsed?.lastSpaceId).toBeUndefined();
  });

  it("strips fields a kind does not keep", () => {
    const parsed = parseDeckState({
      version: DECK_STATE_VERSION,
      spaces: [{ id: "s1", name: "Work" }],
      folders: [{ id: "f", spaceId: "s1", name: "Docs" }],
      tabs: [
        { id: "n", url: "u", title: "t", kind: "normal", spaceId: "s1", folderId: "f", pinnedUrl: "x" },
        { id: "e", url: "u", title: "t", kind: "essential", spaceId: "s1", folderId: "f" },
      ],
    });
    expect(parsed?.tabs).toEqual([
      { id: "n", url: "u", title: "t", kind: "normal", spaceId: "s1", lastUsed: 0 },
      { id: "e", url: "u", title: "t", kind: "essential", pinnedUrl: "u", lastUsed: 0 },
    ]);
  });

  it("a normal tab keeps its folder when the folder sits below the divider", () => {
    const parsed = parseDeckState({
      version: DECK_STATE_VERSION,
      spaces: [{ id: "s1", name: "Work" }],
      folders: [{ id: "g", spaceId: "s1", name: "Later", pinned: false }],
      tabs: [{ id: "n", url: "u", title: "t", kind: "normal", spaceId: "s1", folderId: "g" }],
    });
    expect(parsed?.tabs[0]?.folderId).toBe("g");
  });
});

describe("ensureSpace", () => {
  it("gives an empty state one space and leaves others alone", () => {
    const ctx = testContext()();
    const state = ensureSpace(
      { version: DECK_STATE_VERSION, spaces: [], folders: [], tabs: [] },
      ctx,
    );
    expect(state.spaces).toEqual([{ id: "new-1", name: "Default" }]);
    expect(state.lastSpaceId).toBe("new-1");
    expect(ensureSpace(state, ctx)).toBe(state);
  });
});

describe("parseDeckSession", () => {
  it("keeps a good session and starts empty on garbage", () => {
    const session = {
      links: { a: { chromeTabId: 1, windowId: 2 } },
      windows: { "2": { spaceId: "s1", activeChromeTabId: 1 } },
      placeholders: { "9": { deckTabId: "a", windowId: 3 } },
      focusedWindowId: 2,
    };
    expect(parseDeckSession(session)).toEqual(session);
    expect(parseDeckSession({ links: { a: { chromeTabId: -1, windowId: 2 } } })).toEqual({
      links: {},
      windows: {},
      placeholders: {},
    });
  });
});
