import { describe, expect, it } from "vitest";
import {
  parseContentCommand,
  parseExtensionRequest,
  parseExtensionSuccess,
  parseStoredTimer,
  parseStoredTimers,
} from "./protocol";

describe("parseExtensionRequest", () => {
  it("accepts a getTabs request", () => {
    expect(parseExtensionRequest({ type: "getTabs" })).toEqual({ type: "getTabs" });
  });

  it("accepts a getSnapshot request", () => {
    expect(parseExtensionRequest({ type: "getSnapshot", anchorTabId: 3 })).toEqual({
      type: "getSnapshot",
      anchorTabId: 3,
    });
  });

  it("rejects a missing space id", () => {
    expect(() => parseExtensionRequest({ type: "switchSpace" })).toThrow();
  });

  it("accepts an http(s) openUrl and rejects other schemes", () => {
    expect(
      parseExtensionRequest({ type: "openUrl", url: "https://duckduckgo.com/?q=tabs" }),
    ).toEqual({
      type: "openUrl",
      url: "https://duckduckgo.com/?q=tabs",
    });
    expect(() => parseExtensionRequest({ type: "openUrl", url: "javascript:alert(1)" })).toThrow();
  });

  it("accepts tab command batches", () => {
    expect(parseExtensionRequest({ type: "reloadTabs", tabIds: [1, 2] })).toEqual({
      type: "reloadTabs",
      tabIds: [1, 2],
    });
    expect(parseExtensionRequest({ type: "openTabs", tabIds: [1, 2] })).toEqual({
      type: "openTabs",
      tabIds: [1, 2],
    });
    expect(parseExtensionRequest({ type: "groupTabs", tabIds: [1], name: "  Work  " })).toEqual({
      type: "groupTabs",
      tabIds: [1],
      name: "Work",
    });
    expect(() => parseExtensionRequest({ type: "sleepTabs", tabIds: [] })).toThrow();
    expect(() => parseExtensionRequest({ type: "reloadTabs" })).toThrow();
    expect(
      parseExtensionRequest({ type: "reloadTabs", tabIds: [], deckTabIds: ["deck-a"] }),
    ).toEqual({
      type: "reloadTabs",
      tabIds: [],
      deckTabIds: ["deck-a"],
    });
    expect(
      parseExtensionRequest({ type: "sleepTabs", tabIds: [3], deckTabIds: ["deck-b"] }),
    ).toEqual({
      type: "sleepTabs",
      tabIds: [3],
      deckTabIds: ["deck-b"],
    });
  });

  it("accepts Deck reorder and folder moves", () => {
    expect(parseExtensionRequest({ type: "reorderDeckTabs", ids: ["a", "b"] })).toEqual({
      type: "reorderDeckTabs",
      ids: ["a", "b"],
    });
    expect(
      parseExtensionRequest({ type: "moveDeckTabsToFolder", ids: ["a"], folderId: "work" }),
    ).toEqual({
      type: "moveDeckTabsToFolder",
      ids: ["a"],
      folderId: "work",
    });
    expect(parseExtensionRequest({ type: "setDeckTabsPinned", ids: ["a"], pinned: true })).toEqual({
      type: "setDeckTabsPinned",
      ids: ["a"],
      pinned: true,
    });
    expect(parseExtensionRequest({ type: "closeDeckTabs", ids: ["a", "b"] })).toEqual({
      type: "closeDeckTabs",
      ids: ["a", "b"],
    });
    expect(parseExtensionRequest({ type: "reopenClosedDeckTab" })).toEqual({
      type: "reopenClosedDeckTab",
    });
    expect(parseExtensionRequest({ type: "createDeckFolder", name: "  Work  " })).toEqual({
      type: "createDeckFolder",
      name: "Work",
    });
    expect(
      parseExtensionRequest({ type: "createDeckFolder", name: "Later", pinned: false }),
    ).toEqual({
      type: "createDeckFolder",
      name: "Later",
      pinned: false,
    });
    expect(parseExtensionRequest({ type: "renameDeckFolder", id: "work", name: "Jobs" })).toEqual({
      type: "renameDeckFolder",
      id: "work",
      name: "Jobs",
    });
    expect(parseExtensionRequest({ type: "deleteDeckFolder", id: "work" })).toEqual({
      type: "deleteDeckFolder",
      id: "work",
    });
  });

  it("accepts getTab by Chrome id or Deck id", () => {
    expect(parseExtensionRequest({ type: "getTab", tabId: 3 })).toEqual({
      type: "getTab",
      tabId: 3,
    });
    expect(parseExtensionRequest({ type: "getTab", deckTabId: "deck-1" })).toEqual({
      type: "getTab",
      deckTabId: "deck-1",
    });
  });

  it("accepts organizeForgeIssueTabs modes", () => {
    expect(parseExtensionRequest({ type: "organizeForgeIssueTabs", mode: "tree" })).toEqual({
      type: "organizeForgeIssueTabs",
      mode: "tree",
    });
    expect(parseExtensionRequest({ type: "organizeForgeIssueTabs", mode: "byIssue" })).toEqual({
      type: "organizeForgeIssueTabs",
      mode: "byIssue",
    });
    expect(parseExtensionRequest({ type: "organizeForgeIssueTabs", mode: "pin" })).toEqual({
      type: "organizeForgeIssueTabs",
      mode: "pin",
    });
    expect(() =>
      parseExtensionRequest({ type: "organizeForgeIssueTabs", mode: "nested" }),
    ).toThrow();
  });

  it("accepts a named bookmark stash", () => {
    expect(
      parseExtensionRequest({
        type: "stashForgeTabsInBookmarks",
        name: "Sprint 12",
        tabIds: [1, 2],
      }),
    ).toEqual({
      type: "stashForgeTabsInBookmarks",
      name: "Sprint 12",
      tabIds: [1, 2],
    });
  });

  it("accepts Chrome Deck bookmark space messages", () => {
    expect(parseExtensionRequest({ type: "listChromeDeckSpaces" })).toEqual({
      type: "listChromeDeckSpaces",
    });
    expect(
      parseExtensionRequest({
        type: "switchChromeDeckSpace",
        spaceId: "folder-1",
        mode: "byIssue",
      }),
    ).toEqual({
      type: "switchChromeDeckSpace",
      spaceId: "folder-1",
      mode: "byIssue",
    });
  });
});

describe("parseExtensionSuccess", () => {
  it("parses tab lists with missing optional fields", () => {
    expect(
      parseExtensionSuccess("getTabs", [
        { id: 1, title: "Home", url: "https://example.com", windowId: 1 },
      ]),
    ).toEqual([
      {
        id: 1,
        title: "Home",
        url: "https://example.com",
        favIconUrl: "",
        windowId: 1,
      },
    ]);
  });

  it("parses a search snapshot", () => {
    expect(
      parseExtensionSuccess("getSnapshot", {
        tabs: [{ id: 1, title: "Home", url: "https://example.com", windowId: 1 }],
        spaces: [{ id: "space-a" }],
        timers: [{ timerId: "t1", tabId: 1, endAt: 1 }],
      }),
    ).toEqual({
      tabs: [
        {
          id: 1,
          title: "Home",
          url: "https://example.com",
          favIconUrl: "",
          windowId: 1,
        },
      ],
      spaces: [{ id: "space-a", name: "", isActive: false }],
      timers: [{ timerId: "t1", tabId: 1, endAt: 1, originalLabel: "", title: "", url: "" }],
      statuses: [],
      tags: [],
    });
  });

  it("parses the todos of a tab list", () => {
    expect(parseExtensionSuccess("getTodos", [{ tabId: 1, status: "todo" }])).toEqual([
      { tabId: 1, status: "todo" },
    ]);
  });
});

describe("parseContentCommand", () => {
  it("accepts toggleOmnibar", () => {
    expect(parseContentCommand({ type: "toggleOmnibar", anchorTabId: 2 })).toEqual({
      type: "toggleOmnibar",
      anchorTabId: 2,
    });
  });

  it("ignores unknown content messages", () => {
    expect(parseContentCommand({ type: "getTabs" })).toBeUndefined();
  });
});

describe("parseStoredTimers", () => {
  it("keeps valid timers and drops malformed entries", () => {
    expect(
      parseStoredTimers({
        "1": { tabId: 1, endAt: 9, originalLabel: "A", title: "Tab" },
        bad: { tabId: "nope" },
      }),
    ).toEqual({
      "1": { tabId: 1, endAt: 9, originalLabel: "A", title: "Tab", url: "" },
    });
  });

  it("parses a single stored timer", () => {
    expect(parseStoredTimer({ tabId: 2, endAt: 11, originalLabel: "B", title: "Docs" })).toEqual({
      tabId: 2,
      endAt: 11,
      originalLabel: "B",
      title: "Docs",
      url: "",
    });
    expect(parseStoredTimer({ tabId: "nope" })).toBeUndefined();
  });
});
