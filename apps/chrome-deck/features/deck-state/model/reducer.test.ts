/**
 * The stories of `.agents/deck-state-plan.md`, as reducer tests. Chrome tab
 * ids are 100+, window ids are small numbers.
 */
import { describe, expect, it } from "vitest";
import { isPlaceholderUrl, reduceDeck, spaceTabs } from "./reducer";
import {
  essential,
  folder,
  ids,
  model,
  normal,
  pinned,
  run,
  space,
  testContext,
} from "./test-helpers";

const ctx = testContext();

describe("story 3: opening a tab", () => {
  it("creates the Chrome tab for an unloaded tab, then links it", () => {
    const start = model({ tabs: [normal("a", "s1")] });
    const { model: after, perEvent } = run(start, [
      { type: "open", deckTabId: "a", windowId: 1 },
      { type: "linked", deckTabId: "a", chromeTabId: 100, windowId: 1 },
    ]);
    expect(perEvent[0]).toEqual([
      { kind: "createTab", deckTabId: "a", windowId: 1, url: "https://x.test/a", active: true },
    ]);
    expect(after.session.links.a).toEqual({ chromeTabId: 100, windowId: 1 });
    expect(after.state.tabs[0]?.lastUsed).toBeGreaterThan(0);
  });

  it("focuses a loaded tab instead of creating another", () => {
    const start = model({ tabs: [normal("a", "s1")], links: { a: 100 } });
    const { effects } = run(start, [{ type: "open", deckTabId: "a", windowId: 1 }]);
    expect(effects).toEqual([{ kind: "activateTab", chromeTabId: 100, windowId: 1 }]);
  });

  it("opens a pin at the URL it was unloaded at", () => {
    const start = model({ tabs: [pinned("p", "s1", 0, { url: "https://x.test/p/moved" })] });
    const { effects } = run(start, [{ type: "open", deckTabId: "p", windowId: 1 }]);
    expect(effects[0]).toMatchObject({ kind: "createTab", url: "https://x.test/p/moved" });
  });

  it("switches the window to the tab's space under the hood", () => {
    const start = model({ spaces: [space("s1"), space("s2")], tabs: [normal("b", "s2")] });
    const { model: after, effects } = run(start, [{ type: "open", deckTabId: "b", windowId: 1 }]);
    expect(after.session.windows["1"]).toEqual({ spaceId: "s2" });
    expect(after.state.lastSpaceId).toBe("s2");
    expect(effects).toEqual([
      { kind: "createTab", deckTabId: "b", windowId: 1, url: "https://x.test/b", active: true },
    ]);
  });

  it("does nothing for a tab that no longer exists", () => {
    const start = model();
    expect(
      reduceDeck(start, { type: "open", deckTabId: "gone", windowId: 1 }, ctx()).effects,
    ).toEqual([]);
  });
});

describe("story 4: Ctrl+W lands where Zen lands", () => {
  const ctrlW = (chromeTabId: number) =>
    ({ type: "closeOrUnload", windowId: 1, chromeTabId, active: true }) as const;

  it("pins A, B loaded, normal N; used N, then A: Ctrl+W on A lands on N", () => {
    const start = model({
      tabs: [pinned("A", "s1", 20), pinned("B", "s1", 5), normal("N", "s1", 10)],
      links: { A: 100, B: 101, N: 102 },
    });
    const { effects, model: after } = run(start, [ctrlW(100)]);
    expect(effects).toEqual([
      { kind: "activateTab", chromeTabId: 102, windowId: 1 },
      { kind: "removeTab", chromeTabId: 100 },
    ]);
    expect(ids(after.state.tabs)).toEqual(["A", "B", "N"]);
    expect(after.session.links.A).toBeUndefined();
  });

  it("pins A, B loaded, normal N; swapped A and B, on A: lands on B", () => {
    const start = model({
      tabs: [pinned("A", "s1", 30), pinned("B", "s1", 20), normal("N", "s1", 10)],
      links: { A: 100, B: 101, N: 102 },
    });
    const { effects } = run(start, [ctrlW(100)]);
    expect(effects[0]).toEqual({ kind: "activateTab", chromeTabId: 101, windowId: 1 });
  });

  it("pins A, B loaded, no normal tabs; used A, then B: Ctrl+W on B lands on A", () => {
    const start = model({
      tabs: [pinned("A", "s1", 10), pinned("B", "s1", 20)],
      links: { A: 100, B: 101 },
    });
    const { effects } = run(start, [ctrlW(101)]);
    expect(effects).toEqual([
      { kind: "activateTab", chromeTabId: 100, windowId: 1 },
      { kind: "removeTab", chromeTabId: 101 },
    ]);
  });

  it("pin A loaded and normal N only; on N: lands on the New Tab page, not A", () => {
    const start = model({
      tabs: [pinned("A", "s1", 10), normal("N", "s1", 20)],
      links: { A: 100, N: 102 },
    });
    const { effects, model: after } = run(start, [ctrlW(102)]);
    expect(effects).toEqual([
      { kind: "openNewTab", windowId: 1 },
      { kind: "removeTab", chromeTabId: 102 },
      { kind: "forgetTab", deckTabId: "N" },
    ]);
    expect(ids(after.state.tabs)).toEqual(["A"]);
  });

  it("one loaded pin, nothing else: lands on the New Tab page", () => {
    const start = model({ tabs: [pinned("A", "s1", 10)], links: { A: 100 } });
    const { effects } = run(start, [ctrlW(100)]);
    expect(effects[0]).toEqual({ kind: "openNewTab", windowId: 1 });
  });

  it("never lands on an unloaded pin", () => {
    const start = model({
      tabs: [pinned("A", "s1", 99), pinned("B", "s1", 10)],
      links: { B: 101 },
    });
    expect(run(start, [ctrlW(101)]).effects[0]).toEqual({ kind: "openNewTab", windowId: 1 });
  });

  it("loads an unloaded normal tab to land on it", () => {
    const start = model({
      tabs: [normal("N1", "s1", 20), normal("N2", "s1", 10)],
      links: { N1: 100 },
    });
    expect(run(start, [ctrlW(100)]).effects[0]).toEqual({
      kind: "createTab",
      deckTabId: "N2",
      windowId: 1,
      url: "https://x.test/N2",
      active: true,
    });
  });

  it("counts a loaded essential as a landing spot after unloading a pin", () => {
    const start = model({
      tabs: [essential("E", 15), pinned("A", "s1", 20)],
      links: { E: 105, A: 100 },
    });
    expect(run(start, [ctrlW(100)]).effects[0]).toEqual({
      kind: "activateTab",
      chromeTabId: 105,
      windowId: 1,
    });
  });

  it("only looks inside the window's space", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [normal("here", "s1", 10), normal("there", "s2", 99)],
      links: { here: 100, there: 200 },
    });
    expect(run(start, [ctrlW(100)]).effects[0]).toEqual({ kind: "openNewTab", windowId: 1 });
  });

  it("spamming Ctrl+W closes the normal tabs one by one and ends on New Tab", () => {
    const start = model({
      tabs: [
        pinned("P", "s1", 1),
        normal("N1", "s1", 30),
        normal("N2", "s1", 20),
        normal("N3", "s1", 10),
      ],
      links: { N1: 101 },
    });
    // Each press: Deck opens the next tab, Chrome reports its id, the next press closes it.
    const { model: after, perEvent } = run(start, [
      ctrlW(101),
      { type: "linked", deckTabId: "N2", chromeTabId: 102, windowId: 1 },
      ctrlW(102),
      { type: "linked", deckTabId: "N3", chromeTabId: 103, windowId: 1 },
      ctrlW(103),
    ]);
    expect(perEvent[0]?.[0]).toMatchObject({ kind: "createTab", deckTabId: "N2" });
    expect(perEvent[2]?.[0]).toMatchObject({ kind: "createTab", deckTabId: "N3" });
    expect(perEvent[4]?.[0]).toEqual({ kind: "openNewTab", windowId: 1 });
    expect(ids(after.state.tabs)).toEqual(["P"]);
  });

  it("does nothing on Deck's New Tab (no Deck tab behind the Chrome tab)", () => {
    const start = model({ tabs: [normal("N", "s1")] });
    expect(run(start, [ctrlW(999)]).effects).toEqual([]);
  });

  it("closing a row that is not on screen does not move focus", () => {
    const start = model({ tabs: [normal("N1", "s1"), normal("N2", "s1")], links: { N2: 102 } });
    const { effects } = run(start, [
      { type: "closeOrUnload", windowId: 1, deckTabId: "N2", active: false },
    ]);
    expect(effects).toEqual([
      { kind: "removeTab", chromeTabId: 102 },
      { kind: "forgetTab", deckTabId: "N2" },
    ]);
  });

  it("closing an unloaded normal row only drops it", () => {
    const start = model({ tabs: [normal("N1", "s1")] });
    const { effects, model: after } = run(start, [
      { type: "closeOrUnload", windowId: 1, deckTabId: "N1", active: false },
    ]);
    expect(effects).toEqual([{ kind: "forgetTab", deckTabId: "N1" }]);
    expect(after.state.tabs).toEqual([]);
  });
});

describe("story 5: closing a tab Chrome's way", () => {
  it("applies the Ctrl+W rule after the fact: normal tabs close", () => {
    const start = model({
      tabs: [normal("N1", "s1", 20), normal("N2", "s1", 10)],
      links: { N1: 101, N2: 102 },
    });
    const { effects, model: after } = run(start, [
      { type: "chromeTabRemoved", chromeTabId: 101, windowClosing: false, wasActive: true },
    ]);
    expect(effects).toEqual([
      { kind: "activateTab", chromeTabId: 102, windowId: 1 },
      { kind: "forgetTab", deckTabId: "N1" },
    ]);
    expect(ids(after.state.tabs)).toEqual(["N2"]);
  });

  it("pins unload, and nothing moves when the tab was in the background", () => {
    const start = model({ tabs: [pinned("P", "s1")], links: { P: 100 } });
    const { effects, model: after } = run(start, [
      { type: "chromeTabRemoved", chromeTabId: 100, windowClosing: false, wasActive: false },
    ]);
    expect(effects).toEqual([]);
    expect(ids(after.state.tabs)).toEqual(["P"]);
    expect(after.session.links).toEqual({});
  });

  it("ignores removals Deck made itself (the link is already gone)", () => {
    const start = model({ tabs: [normal("N", "s1")] });
    expect(
      run(start, [
        { type: "chromeTabRemoved", chromeTabId: 100, windowClosing: false, wasActive: true },
      ]).effects,
    ).toEqual([]);
  });
});

describe("story 6: tabs Deck did not open", () => {
  const changed = (chromeTabId: number, url: string, extra: object = {}) =>
    ({ type: "chromeTabChanged", chromeTabId, windowId: 1, url, title: url, ...extra }) as const;

  it("a link opened from a normal tab lands right after its opener", () => {
    const start = model({ tabs: [normal("a", "s1"), normal("b", "s1")], links: { a: 100 } });
    const { model: after } = run(
      start,
      [changed(150, "https://x.test/new", { openerChromeTabId: 100 })],
      testContext(),
    );
    expect(ids(after.state.tabs)).toEqual(["a", "new-1", "b"]);
    expect(after.session.links["new-1"]).toEqual({ chromeTabId: 150, windowId: 1 });
  });

  it("an external link goes to the top of the normal tabs", () => {
    const start = model({ tabs: [pinned("p", "s1"), normal("a", "s1")] });
    const { model: after } = run(start, [changed(150, "https://x.test/ext")], testContext());
    expect(ids(after.state.tabs)).toEqual(["p", "new-1", "a"]);
    expect(after.state.tabs[1]).toMatchObject({ kind: "normal", spaceId: "s1" });
  });

  it("Deck's New Tab and blank pages are not tabs", () => {
    const start = model();
    for (const url of [
      "chrome://newtab/",
      "about:blank",
      "",
      "chrome-extension://abc/newtab.html",
    ]) {
      expect(isPlaceholderUrl(url)).toBe(true);
      expect(run(start, [changed(150, url)]).model.state.tabs).toEqual([]);
    }
  });

  it("a tab that started blank is adopted once it gets a URL", () => {
    const start = model();
    const { model: after } = run(
      start,
      [changed(150, "about:blank"), changed(150, "https://x.test/later")],
      testContext(),
    );
    expect(after.state.tabs.map((tab) => tab.url)).toEqual(["https://x.test/later"]);
  });

  it("a Chrome tab in a window with no space gives the window one", () => {
    const start = model({ windows: {} });
    const { model: after } = run(
      start,
      [{ ...changed(150, "https://x.test/a"), windowId: 7 }],
      testContext(),
    );
    expect(after.session.windows["7"]).toEqual({ spaceId: "s1" });
    expect(after.state.tabs[0]?.spaceId).toBe("s1");
  });
});

describe("story 7: navigating inside a pin", () => {
  it("the row follows the page and the pinned URL stays", () => {
    const start = model({ tabs: [pinned("p", "s1")], links: { p: 100 } });
    const { model: after } = run(start, [
      {
        type: "chromeTabChanged",
        chromeTabId: 100,
        windowId: 1,
        url: "https://x.test/p/deep",
        title: "Deep",
      },
    ]);
    expect(after.state.tabs[0]).toMatchObject({
      url: "https://x.test/p/deep",
      title: "Deep",
      pinnedUrl: "https://x.test/p",
    });
  });

  it("Reset to pinned URL navigates a loaded pin back", () => {
    const start = model({
      tabs: [pinned("p", "s1", 0, { url: "https://x.test/p/deep" })],
      links: { p: 100 },
    });
    const { effects, model: after } = run(start, [{ type: "resetPinnedUrl", deckTabId: "p" }]);
    expect(effects).toEqual([{ kind: "navigateTab", chromeTabId: 100, url: "https://x.test/p" }]);
    expect(after.state.tabs[0]?.url).toBe("https://x.test/p");
  });

  it("Set current URL as pinned and Edit pinned URL", () => {
    const start = model({ tabs: [pinned("p", "s1", 0, { url: "https://x.test/p/deep" })] });
    const current = run(start, [{ type: "setPinnedUrl", deckTabId: "p" }]).model;
    expect(current.state.tabs[0]?.pinnedUrl).toBe("https://x.test/p/deep");
    const edited = run(start, [
      { type: "setPinnedUrl", deckTabId: "p", url: " https://x.test/q " },
    ]).model;
    expect(edited.state.tabs[0]?.pinnedUrl).toBe("https://x.test/q");
  });
});

describe("story 8: pinning, unpinning, folders", () => {
  it("pinning moves a normal tab to the end of the pins and remembers its URL", () => {
    const start = model({ tabs: [pinned("p", "s1"), normal("a", "s1"), normal("b", "s1")] });
    const { model: after } = run(start, [{ type: "pin", deckTabIds: ["b"] }]);
    expect(after.state.tabs.map((tab) => [tab.id, tab.kind])).toEqual([
      ["p", "pinned"],
      ["a", "normal"],
      ["b", "pinned"],
    ]);
    expect(after.state.tabs[2]?.pinnedUrl).toBe("https://x.test/b");
  });

  it("unpinning puts the tab at the top of the normal tabs, outside its folder", () => {
    const start = model({
      folders: [folder("f", "s1")],
      tabs: [pinned("p", "s1", 0, { folderId: "f" }), normal("a", "s1")],
    });
    const { model: after } = run(start, [{ type: "unpin", deckTabIds: ["p"] }]);
    expect(after.state.tabs[0]).toEqual({
      id: "p",
      url: "https://x.test/p",
      title: "p",
      kind: "normal",
      spaceId: "s1",
      lastUsed: 0,
    });
    expect(ids(after.state.tabs)).toEqual(["p", "a"]);
  });

  it("dragging a normal tab into a folder pins it there, before a given tab", () => {
    const start = model({
      folders: [folder("f", "s1")],
      tabs: [
        pinned("p1", "s1", 0, { folderId: "f" }),
        pinned("p2", "s1", 0, { folderId: "f" }),
        normal("a", "s1"),
      ],
    });
    const { model: after } = run(start, [
      {
        type: "move",
        deckTabIds: ["a"],
        to: { section: "pinned", spaceId: "s1", folderId: "f", beforeId: "p2" },
      },
    ]);
    expect(ids(after.state.tabs)).toEqual(["p1", "a", "p2"]);
    expect(after.state.tabs[1]).toMatchObject({ kind: "pinned", folderId: "f" });
  });

  it("dragging onto the essentials makes an essential that every space shows", () => {
    const start = model({ spaces: [space("s1"), space("s2")], tabs: [normal("a", "s1")] });
    const { model: after } = run(start, [
      { type: "move", deckTabIds: ["a"], to: { section: "essentials" } },
    ]);
    expect(after.state.tabs[0]).toMatchObject({ kind: "essential", pinnedUrl: "https://x.test/a" });
    expect(after.state.tabs[0]?.spaceId).toBeUndefined();
    expect(ids(spaceTabs(after.state, "s2"))).toEqual(["a"]);
  });

  it("refuses a folder from another space", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      folders: [folder("f2", "s2")],
      tabs: [normal("a", "s1")],
    });
    const { model: after } = run(start, [
      { type: "move", deckTabIds: ["a"], to: { section: "pinned", spaceId: "s1", folderId: "f2" } },
    ]);
    expect(after.state.tabs[0]?.kind).toBe("normal");
  });

  it("deleting a folder deletes its tabs, closing their Chrome tabs; the window on one lands", () => {
    const start = model({
      folders: [folder("f", "s1")],
      tabs: [
        pinned("p", "s1", 0, { folderId: "f" }),
        pinned("q", "s1", 0, { folderId: "f" }),
        normal("n", "s1", 5),
      ],
      links: { p: 100, n: 102 },
      active: { 1: 100 },
    });
    const { model: after, effects } = run(start, [{ type: "deleteFolder", folderId: "f" }]);
    expect(after.state.folders).toEqual([]);
    expect(after.state.tabs.map((tab) => tab.id)).toEqual(["n"]);
    expect(effects).toContainEqual({ kind: "activateTab", chromeTabId: 102, windowId: 1 });
    expect(effects).toContainEqual({ kind: "removeTab", chromeTabId: 100 });
    expect(after.session.links.p).toBeUndefined();
  });

  it("creates, renames and collapses folders, rejecting blank names", () => {
    const { model: after } = run(
      model(),
      [
        { type: "createFolder", spaceId: "s1", name: "  Work   stuff " },
        { type: "createFolder", spaceId: "s1", name: "   " },
        { type: "renameFolder", folderId: "new-1", name: "Work" },
        { type: "toggleFolder", folderId: "new-1" },
      ],
      testContext(),
    );
    expect(after.state.folders).toEqual([
      { id: "new-1", spaceId: "s1", name: "Work", collapsed: true, pinned: true },
    ]);
  });

  it("a folder made below the divider starts in the normal section", () => {
    const { model: after } = run(
      model(),
      [{ type: "createFolder", spaceId: "s1", name: "Later", pinned: false }],
      testContext(),
    );
    expect(after.state.folders).toEqual([
      { id: "new-1", spaceId: "s1", name: "Later", collapsed: false, pinned: false },
    ]);
  });

  it("moving a loaded tab to another space leaves its Chrome tab where it is", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [normal("a", "s1")],
      links: { a: 100 },
      windows: { 1: "s1", 2: "s2" },
    });
    const { effects, model: after } = run(start, [
      { type: "move", deckTabIds: ["a"], to: { section: "normal", spaceId: "s2" } },
    ]);
    expect(effects).toEqual([]);
    expect(after.state.tabs[0]?.spaceId).toBe("s2");
    expect(after.session.links.a).toEqual({ chromeTabId: 100, windowId: 1 });
  });
});

describe("story 9: switching space", () => {
  it("unloads nothing and focuses the space's last-used tab", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [normal("a", "s1", 50), normal("b", "s2", 10), pinned("c", "s2", 20)],
      links: { a: 100, c: 102 },
    });
    const { effects, model: after } = run(start, [
      { type: "switchSpace", windowId: 1, spaceId: "s2" },
    ]);
    expect(effects).toEqual([{ kind: "activateTab", chromeTabId: 102, windowId: 1 }]);
    expect(after.session.links.a).toEqual({ chromeTabId: 100, windowId: 1 });
    expect(after.session.windows["1"]?.spaceId).toBe("s2");
  });

  it("an empty space shows Deck's New Tab", () => {
    const start = model({ spaces: [space("s1"), space("s2")] });
    expect(run(start, [{ type: "switchSpace", windowId: 1, spaceId: "s2" }]).effects).toEqual([
      { kind: "openNewTab", windowId: 1 },
    ]);
  });

  it("coming back to a space lands on the essential that was on screen when it was left", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [essential("yt", 100), pinned("issue", "s1", 50)],
      links: { yt: 100 },
      windows: { 1: "s1" },
      active: { 1: 100 },
    });
    const { perEvent, model: after } = run(start, [
      { type: "switchSpace", windowId: 1, spaceId: "s2" },
      { type: "switchSpace", windowId: 1, spaceId: "s1" },
    ]);
    expect(perEvent[0]).toEqual([{ kind: "openNewTab", windowId: 1 }]);
    // Not the space's most recent tab (the issue): the essential we left on.
    expect(perEvent[1]).toEqual([{ kind: "activateTab", chromeTabId: 100, windowId: 1 }]);
    expect(after.session.windows["1"]?.activeBySpace?.s1).toBe("yt");
  });

  it("coming back to a space lands on its tab again, not its most recent tab", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [normal("a", "s1", 10), normal("b", "s1", 99)],
      links: { a: 100, b: 101 },
      windows: { 1: "s1" },
      active: { 1: 100 },
    });
    const { perEvent } = run(start, [
      { type: "switchSpace", windowId: 1, spaceId: "s2" },
      { type: "switchSpace", windowId: 1, spaceId: "s1" },
    ]);
    expect(perEvent[1]).toEqual([{ kind: "activateTab", chromeTabId: 100, windowId: 1 }]);
  });

  it("a tab clicked on Chrome's strip is remembered for its space", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [normal("a", "s1", 10), normal("b", "s2", 20)],
      links: { a: 100, b: 200 },
      windows: { 1: "s1" },
      active: { 1: 100 },
    });
    const { perEvent } = run(start, [
      { type: "chromeTabActivated", chromeTabId: 200, windowId: 1 },
      { type: "chromeTabActivated", chromeTabId: 100, windowId: 1 },
      { type: "switchSpace", windowId: 1, spaceId: "s2" },
    ]);
    expect(perEvent[2]).toEqual([{ kind: "activateTab", chromeTabId: 200, windowId: 1 }]);
  });

  it("a remembered tab deleted while away falls back to the space's most recent tab", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [normal("a", "s1", 10), normal("b", "s1", 99)],
      links: { a: 100, b: 101 },
      windows: { 1: "s1" },
      active: { 1: 100 },
    });
    const { perEvent } = run(start, [
      { type: "switchSpace", windowId: 1, spaceId: "s2" },
      { type: "removeTabs", deckTabIds: ["a"] },
      { type: "switchSpace", windowId: 1, spaceId: "s1" },
    ]);
    expect(perEvent[2]).toEqual([{ kind: "activateTab", chromeTabId: 101, windowId: 1 }]);
  });

  it("a space left on a New Tab comes back on a New Tab, not its pin", () => {
    // Space 1: an unloaded pin, the user on a New Tab (Chrome tab 500, not a Deck tab).
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [pinned("yt", "s1", 0)],
      active: { 1: 500 },
    });
    const { effects } = run(start, [
      { type: "switchSpace", windowId: 1, spaceId: "s2" },
      { type: "switchSpace", windowId: 1, spaceId: "s1" },
    ]);
    expect(effects).toEqual([
      { kind: "openNewTab", windowId: 1 },
      { kind: "openNewTab", windowId: 1 },
    ]);
  });

  it("switching to the space already shown does nothing", () => {
    expect(run(model(), [{ type: "switchSpace", windowId: 1, spaceId: "s1" }]).effects).toEqual([]);
  });

  it("clicking another space's tab on Chrome's strip switches the window to that space", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [normal("a", "s1"), normal("b", "s2")],
      links: { a: 100, b: 200 },
    });
    const { model: after, effects } = run(start, [
      { type: "chromeTabActivated", chromeTabId: 200, windowId: 1 },
    ]);
    expect(effects).toEqual([]);
    expect(after.session.windows["1"]?.spaceId).toBe("s2");
    expect(after.state.tabs[1]?.lastUsed).toBeGreaterThan(0);
  });

  it("activating an essential keeps the window's space", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [essential("e")],
      links: { e: 100 },
    });
    const { model: after } = run(start, [
      { type: "chromeTabActivated", chromeTabId: 100, windowId: 1 },
    ]);
    expect(after.session.windows["1"]?.spaceId).toBe("s1");
  });

  it("creates a space and switches the window to it", () => {
    const { model: after } = run(
      model(),
      [{ type: "createSpace", name: "Work", windowId: 1 }],
      testContext(),
    );
    expect(after.state.spaces.map((s) => s.name)).toEqual(["s1", "Work"]);
    expect(after.session.windows["1"]).toEqual({ spaceId: "new-1" });
  });

  it("deleting a space removes its tabs and moves its window to another space", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [normal("a", "s1"), pinned("b", "s2")],
      links: { b: 200 },
      windows: { 1: "s2" },
    });
    const { model: after, effects } = run(start, [{ type: "deleteSpace", spaceId: "s2" }]);
    expect(effects).toContainEqual({ kind: "removeTab", chromeTabId: 200 });
    expect(effects).toContainEqual({ kind: "forgetTab", deckTabId: "b" });
    expect(ids(after.state.tabs)).toEqual(["a"]);
    expect(after.session.windows["1"]?.spaceId).toBe("s1");
  });

  it("the last space cannot be deleted", () => {
    expect(run(model(), [{ type: "deleteSpace", spaceId: "s1" }]).model.state.spaces).toHaveLength(
      1,
    );
  });
});

describe("story 10: closing a window", () => {
  it("unloads every tab in it and removes nothing", () => {
    const start = model({
      tabs: [normal("a", "s1"), pinned("p", "s1")],
      links: { a: 100, p: 101 },
    });
    const closing = run(start, [
      { type: "chromeTabRemoved", chromeTabId: 100, windowClosing: true, wasActive: true },
      { type: "windowClosed", windowId: 1 },
    ]);
    expect(closing.effects).toEqual([]);
    expect(ids(closing.model.state.tabs)).toEqual(["a", "p"]);
    expect(closing.model.session).toEqual({ links: {}, windows: {}, placeholders: {} });
  });
});

describe("story 11: two windows, one state", () => {
  it("a new window shows the last space used, even when another window shows it", () => {
    const start = model({ spaces: [space("s1"), space("s2")] });
    const { model: after } = run(start, [{ type: "windowOpened", windowId: 2 }]);
    expect(after.session.windows["2"]).toEqual({ spaceId: "s1" });
    expect(after.state.spaces).toHaveLength(2);
  });

  it("the first window after a restart gets the last space used", () => {
    const start = model({ spaces: [space("s1"), space("s2")], windows: {} });
    start.state.lastSpaceId = "s2";
    expect(run(start, [{ type: "windowOpened", windowId: 9 }]).model.session.windows["9"]).toEqual({
      spaceId: "s2",
    });
  });

  it("both windows can show one space without moving anything", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [normal("a", "s1", 10), normal("b", "s2", 10)],
      links: { a: 100, b: 200 },
      linkWindows: { b: 2 },
      windows: { 1: "s1", 2: "s2" },
      active: { 1: 100, 2: 200 },
    });
    const { model: after, effects } = run(start, [
      { type: "switchSpace", windowId: 2, spaceId: "s1" },
    ]);
    expect(after.session.windows["1"]?.spaceId).toBe("s1");
    expect(after.session.windows["2"]?.spaceId).toBe("s1");
    // s1's last-used tab is on screen in window 1, so window 2 takes it and 1 gets a placeholder.
    expect(effects).toEqual([
      { kind: "createPlaceholder", deckTabId: "a", windowId: 1, chromeTabId: 100, active: true },
      { kind: "moveTabs", chromeTabIds: [100], windowId: 2 },
      { kind: "activateTab", chromeTabId: 100, windowId: 2 },
      { kind: "focusWindow", windowId: 2 },
    ]);
  });

  const shared = () =>
    model({
      tabs: [normal("a", "s1", 20), normal("b", "s1", 10)],
      links: { a: 100, b: 101 },
      linkWindows: { b: 2 },
      windows: { 1: "s1", 2: "s1" },
      active: { 1: 100, 2: 101 },
      focused: 2,
    });

  it("opening a tab that is on screen in the other window moves it here and leaves a placeholder", () => {
    const { model: after, effects } = run(shared(), [
      { type: "open", deckTabId: "a", windowId: 2 },
      { type: "placeholderLinked", deckTabId: "a", chromeTabId: 900, windowId: 1 },
    ]);
    expect(effects).toEqual([
      { kind: "createPlaceholder", deckTabId: "a", windowId: 1, chromeTabId: 100, active: true },
      { kind: "moveTabs", chromeTabIds: [100], windowId: 2 },
      { kind: "activateTab", chromeTabId: 100, windowId: 2 },
      { kind: "focusWindow", windowId: 2 },
    ]);
    expect(after.session.links.a).toEqual({ chromeTabId: 100, windowId: 2 });
    expect(after.session.placeholders).toEqual({ 900: { deckTabId: "a", windowId: 1 } });
    expect(after.session.windows["1"]?.activeChromeTabId).toBe(900);
  });

  it("a tab live in the other window's background leaves a background placeholder there", () => {
    const start = shared();
    start.session.windows["1"] = { spaceId: "s1", activeChromeTabId: 555 };
    const { effects, model: after } = run(start, [
      { type: "open", deckTabId: "a", windowId: 2 },
      { type: "placeholderLinked", deckTabId: "a", chromeTabId: 900, windowId: 1, active: false },
    ]);
    expect(effects[0]).toEqual({
      kind: "createPlaceholder",
      deckTabId: "a",
      windowId: 1,
      chromeTabId: 100,
      active: false,
    });
    // Window 1 keeps showing what it showed.
    expect(after.session.windows["1"]?.activeChromeTabId).toBe(555);
    expect(after.session.placeholders["900"]).toEqual({ deckTabId: "a", windowId: 1 });
  });

  it("YouTube in A, Google in B: swapping both ways leaves each window a stale copy of the other", () => {
    const start = model({
      tabs: [normal("yt", "s1"), normal("g", "s1")],
      links: { yt: 100, g: 200 },
      linkWindows: { g: 2 },
      windows: { 1: "s1", 2: "s1" },
      active: { 1: 100, 2: 200 },
      focused: 2,
    });
    const { model: after } = run(start, [
      // Alt+F in B, pick YouTube: A keeps a stale YouTube.
      { type: "open", deckTabId: "yt", windowId: 2 },
      { type: "placeholderLinked", deckTabId: "yt", chromeTabId: 901, windowId: 1, active: true },
      // Focus A: YouTube goes back to A; B gets a stale YouTube on screen.
      { type: "windowFocused", windowId: 1 },
      { type: "placeholderLinked", deckTabId: "yt", chromeTabId: 902, windowId: 2, active: true },
      // Alt+F in A, pick Google (in B's background): B keeps a stale Google.
      { type: "open", deckTabId: "g", windowId: 1 },
      { type: "placeholderLinked", deckTabId: "g", chromeTabId: 903, windowId: 2, active: false },
    ]);
    expect(after.state.tabs.map((tab) => tab.id)).toEqual(["yt", "g"]);
    expect(after.session.links).toEqual({
      yt: { chromeTabId: 100, windowId: 1 },
      g: { chromeTabId: 200, windowId: 1 },
    });
    expect(after.session.placeholders).toEqual({
      902: { deckTabId: "yt", windowId: 2 },
      903: { deckTabId: "g", windowId: 2 },
    });
    expect(after.session.windows["2"]?.activeChromeTabId).toBe(902);
  });

  it("focusing the window with the placeholder pulls the live tab back, and the other window gets one", () => {
    const { model: after, perEvent } = run(shared(), [
      { type: "open", deckTabId: "a", windowId: 2 },
      { type: "placeholderLinked", deckTabId: "a", chromeTabId: 900, windowId: 1 },
      { type: "windowFocused", windowId: 1 },
    ]);
    expect(perEvent[2]).toEqual([
      { kind: "createPlaceholder", deckTabId: "a", windowId: 2, chromeTabId: 100, active: true },
      { kind: "moveTabs", chromeTabIds: [100], windowId: 1 },
      { kind: "activateTab", chromeTabId: 100, windowId: 1 },
      { kind: "removeTab", chromeTabId: 900 },
      { kind: "focusWindow", windowId: 1 },
    ]);
    expect(after.session.links.a).toEqual({ chromeTabId: 100, windowId: 1 });
    expect(after.session.placeholders).toEqual({});
  });

  it("Chrome echoing the placeholder Deck opened does not pull the tab back (the bounce)", () => {
    const start = model({
      tabs: [normal("a", "s1")],
      links: { a: 100 },
      windows: { 1: "s1", 2: "s1" },
      active: { 1: 100 },
      // The panel in window 2 is clicked while Deck still thinks window 1 has focus.
      focused: 1,
    });
    const { model: after, perEvent } = run(start, [
      { type: "open", deckTabId: "a", windowId: 2 },
      { type: "placeholderLinked", deckTabId: "a", chromeTabId: 900, windowId: 1 },
      { type: "chromeTabActivated", chromeTabId: 900, windowId: 1 },
      { type: "chromeTabAttached", chromeTabId: 100, windowId: 2 },
      { type: "chromeTabActivated", chromeTabId: 100, windowId: 2 },
    ]);
    expect(perEvent.slice(2).flat()).toEqual([]);
    expect(after.session.links.a).toEqual({ chromeTabId: 100, windowId: 2 });
    expect(after.session.placeholders).toEqual({ 900: { deckTabId: "a", windowId: 1 } });
  });

  it("fast clicks between windows: each focused window takes the tab, even a repeat", () => {
    const start = model({
      tabs: [normal("a", "s1")],
      links: { a: 100 },
      windows: { 1: "s1", 2: "s1" },
      active: { 1: 100, 2: 900 },
      placeholders: { 900: ["a", 2] },
      focused: 1,
    });
    const { model: after, perEvent } = run(start, [
      { type: "windowFocused", windowId: 2 },
      { type: "placeholderLinked", deckTabId: "a", chromeTabId: 901, windowId: 1 },
      { type: "windowFocused", windowId: 1 },
      { type: "placeholderLinked", deckTabId: "a", chromeTabId: 902, windowId: 2 },
      // Window 1 again: the tab is already here, nothing to do.
      { type: "windowFocused", windowId: 1 },
      { type: "windowFocused", windowId: 2 },
      { type: "placeholderLinked", deckTabId: "a", chromeTabId: 903, windowId: 1 },
    ]);
    const pull = ["createPlaceholder", "moveTabs", "activateTab", "removeTab", "focusWindow"];
    expect(perEvent[0]?.map((effect) => effect.kind)).toEqual(pull);
    expect(perEvent[2]?.map((effect) => effect.kind)).toEqual(pull);
    expect(perEvent[4]).toEqual([]);
    expect(perEvent[5]?.map((effect) => effect.kind)).toEqual(pull);
    expect(after.session.links.a).toEqual({ chromeTabId: 100, windowId: 2 });
    expect(after.session.placeholders).toEqual({ 903: { deckTabId: "a", windowId: 1 } });
  });

  it("switching to the placeholder tab on Chrome's strip pulls the live tab here", () => {
    const start = model({
      tabs: [normal("a", "s1"), normal("b", "s1")],
      links: { a: 100, b: 200 },
      linkWindows: { b: 2 },
      windows: { 1: "s1", 2: "s1" },
      active: { 1: 100, 2: 200 },
      placeholders: { 900: ["a", 2] },
      focused: 2,
    });
    const picked = run(start, [{ type: "chromeTabActivated", chromeTabId: 900, windowId: 2 }]);
    expect(picked.effects.map((effect) => effect.kind)).toEqual([
      "createPlaceholder",
      "moveTabs",
      "activateTab",
      "removeTab",
      "focusWindow",
    ]);
  });

  it("closing a normal tab removes it from both windows", () => {
    const start = model({
      tabs: [normal("a", "s1")],
      links: { a: 100 },
      windows: { 1: "s1", 2: "s1" },
      active: { 1: 100, 2: 900 },
      placeholders: { 900: ["a", 2] },
    });
    const { effects, model: after } = run(start, [
      { type: "closeOrUnload", windowId: 1, chromeTabId: 100, active: true },
    ]);
    expect(effects).toEqual([
      { kind: "openNewTab", windowId: 1 },
      { kind: "removeTab", chromeTabId: 100 },
      { kind: "removeTab", chromeTabId: 900 },
      { kind: "forgetTab", deckTabId: "a" },
    ]);
    expect(after.session.placeholders).toEqual({});
  });

  it("an unloaded pin keeps its placeholder elsewhere; focusing that window loads it there", () => {
    const start = model({
      tabs: [pinned("p", "s1")],
      links: { p: 100 },
      windows: { 1: "s1", 2: "s1" },
      active: { 1: 100, 2: 900 },
      placeholders: { 900: ["p", 2] },
      focused: 1,
    });
    const { model: after, perEvent } = run(start, [
      { type: "closeOrUnload", windowId: 1, chromeTabId: 100, active: true },
      { type: "windowFocused", windowId: 2 },
    ]);
    expect(perEvent[0]).toEqual([
      { kind: "openNewTab", windowId: 1 },
      { kind: "removeTab", chromeTabId: 100 },
    ]);
    expect(perEvent[1]).toEqual([
      { kind: "createTab", deckTabId: "p", windowId: 2, url: "https://x.test/p", active: true },
      { kind: "removeTab", chromeTabId: 900 },
    ]);
    expect(after.session.placeholders).toEqual({});
  });

  it("Ctrl+W on a placeholder acts on the tab it stands for", () => {
    const start = model({
      tabs: [normal("a", "s1")],
      links: { a: 100 },
      windows: { 1: "s1", 2: "s1" },
      placeholders: { 900: ["a", 2] },
    });
    const { model: after } = run(start, [
      { type: "closeOrUnload", windowId: 2, chromeTabId: 900, active: true },
    ]);
    expect(after.state.tabs).toEqual([]);
  });

  it("placeholders are never adopted, and go away with their window or when closed", () => {
    const start = model({
      tabs: [normal("a", "s1")],
      links: { a: 100 },
      windows: { 1: "s1", 2: "s1" },
      placeholders: { 900: ["a", 2], 901: ["a", 3] },
    });
    const { model: after } = run(start, [
      {
        type: "chromeTabChanged",
        chromeTabId: 900,
        windowId: 2,
        url: "chrome-extension://abc/stale.html?deck=a",
        title: "a",
      },
      { type: "windowClosed", windowId: 2 },
      { type: "chromeTabRemoved", chromeTabId: 901, windowClosing: false, wasActive: true },
    ]);
    expect(after.state.tabs.map((tab) => tab.id)).toEqual(["a"]);
    expect(after.session.placeholders).toEqual({});
  });
});

describe("story 13: per-tab metadata", () => {
  it("is forgotten only when a tab is closed, never when it unloads", () => {
    const start = model({
      tabs: [pinned("p", "s1"), normal("n", "s1")],
      links: { p: 100, n: 101 },
    });
    const unload = run(start, [
      { type: "closeOrUnload", windowId: 1, chromeTabId: 100, active: false },
    ]);
    expect(unload.effects).not.toContainEqual(expect.objectContaining({ kind: "forgetTab" }));
    const close = run(start, [
      { type: "closeOrUnload", windowId: 1, chromeTabId: 101, active: false },
    ]);
    expect(close.effects).toContainEqual({ kind: "forgetTab", deckTabId: "n" });
  });
});

describe("linking", () => {
  it("a tab closed before Chrome finished creating it is removed again", () => {
    const { effects } = run(model(), [
      { type: "linked", deckTabId: "gone", chromeTabId: 100, windowId: 1 },
    ]);
    expect(effects).toEqual([{ kind: "removeTab", chromeTabId: 100 }]);
  });

  it("never mutates the model it was given", () => {
    const start = model({ tabs: [normal("a", "s1")], links: { a: 100 } });
    const before = structuredClone(start);
    reduceDeck(
      start,
      { type: "closeOrUnload", windowId: 1, chromeTabId: 100, active: true },
      ctx(),
    );
    expect(start).toEqual(before);
  });
});

describe("worker start and Chrome id changes", () => {
  const found = (chromeTabId: number, url: string, active = false) =>
    ({ type: "chromeTabFound", chromeTabId, windowId: 1, url, title: "t", active }) as const;

  it("a tab Chrome restored links to the unloaded Deck tab with its URL", () => {
    const start = model({ tabs: [pinned("p", "s1"), normal("n", "s1")], windows: { 1: "s1" } });
    const { model: after } = run(start, [
      found(100, "https://x.test/p", true),
      found(101, "https://x.test/n"),
    ]);
    expect(after.session.links).toEqual({
      p: { chromeTabId: 100, windowId: 1 },
      n: { chromeTabId: 101, windowId: 1 },
    });
    expect(after.session.windows["1"]?.activeChromeTabId).toBe(100);
    expect(after.state.tabs).toHaveLength(2);
  });

  it("an unknown restored tab is adopted, New Tab pages are not", () => {
    const { model: after } = run(
      model(),
      [found(100, "https://x.test/other"), found(101, "chrome://newtab/")],
      testContext(),
    );
    expect(after.state.tabs.map((tab) => tab.url)).toEqual(["https://x.test/other"]);
  });

  it("a tab already linked is left alone", () => {
    const start = model({ tabs: [normal("n", "s1")], links: { n: 100 } });
    expect(run(start, [found(100, "https://x.test/n")]).model).toEqual(start);
  });

  it("onReplaced moves links, placeholders and the active tab to the new id", () => {
    const start = model({
      tabs: [normal("a", "s1"), normal("b", "s1")],
      links: { a: 100 },
      windows: { 1: "s1", 2: "s1" },
      active: { 1: 100 },
      placeholders: { 900: ["b", 2] },
    });
    const { model: after } = run(start, [
      { type: "chromeTabReplaced", addedChromeTabId: 200, removedChromeTabId: 100 },
      { type: "chromeTabReplaced", addedChromeTabId: 901, removedChromeTabId: 900 },
    ]);
    expect(after.session.links.a).toEqual({ chromeTabId: 200, windowId: 1 });
    expect(after.session.windows["1"]?.activeChromeTabId).toBe(200);
    expect(after.session.placeholders).toEqual({ 901: { deckTabId: "b", windowId: 2 } });
  });

  it("onAttached keeps a dragged tab's window up to date", () => {
    const start = model({
      tabs: [normal("a", "s1")],
      links: { a: 100 },
      placeholders: { 900: ["a", 2] },
    });
    const { model: after } = run(start, [
      { type: "chromeTabAttached", chromeTabId: 100, windowId: 3 },
      { type: "chromeTabAttached", chromeTabId: 900, windowId: 4 },
    ]);
    expect(after.session.links.a).toEqual({ chromeTabId: 100, windowId: 3 });
    expect(after.session.placeholders["900"]).toEqual({ deckTabId: "a", windowId: 4 });
  });

  it("a removed tab counts as active when the session had it on screen", () => {
    const start = model({
      tabs: [normal("a", "s1", 20), normal("b", "s1", 10)],
      links: { a: 100, b: 101 },
      active: { 1: 100 },
    });
    const { effects } = run(start, [
      { type: "chromeTabRemoved", chromeTabId: 100, windowClosing: false },
    ]);
    expect(effects[0]).toEqual({ kind: "activateTab", chromeTabId: 101, windowId: 1 });
  });
});

describe("side panel list actions", () => {
  it("reorder keeps the dragged tabs in their own slots", () => {
    const start = model({
      tabs: [
        pinned("p1", "s1"),
        normal("a", "s1"),
        pinned("p2", "s1"),
        normal("b", "s1"),
        normal("c", "s1"),
      ],
    });
    const { model: after } = run(start, [{ type: "reorder", deckTabIds: ["c", "a", "b"] }]);
    expect(ids(after.state.tabs)).toEqual(["p1", "c", "p2", "a", "b"]);
  });

  it("reorder with an unknown id does nothing", () => {
    const start = model({ tabs: [normal("a", "s1"), normal("b", "s1")] });
    expect(
      ids(run(start, [{ type: "reorder", deckTabIds: ["b", "zz"] }]).model.state.tabs),
    ).toEqual(["a", "b"]);
  });

  it("unload keeps a normal row, removes its Chrome tab, and lands when it was on screen", () => {
    const start = model({
      tabs: [normal("a", "s1", 20), normal("b", "s1", 10)],
      links: { a: 100, b: 101 },
      active: { 1: 100 },
    });
    const { model: after, effects } = run(start, [{ type: "unload", deckTabIds: ["a"] }]);
    expect(ids(after.state.tabs)).toEqual(["a", "b"]);
    expect(after.session.links.a).toBeUndefined();
    expect(effects).toEqual([
      { kind: "activateTab", chromeTabId: 101, windowId: 1 },
      { kind: "removeTab", chromeTabId: 100 },
    ]);
  });

  it("a batch unload lands outside the batch, never reopening a tab it just unloaded", () => {
    const start = model({
      tabs: [normal("a", "s1", 50), normal("b", "s1", 40), normal("c", "s1", 10)],
      links: { a: 100, b: 101, c: 102 },
      active: { 1: 101 },
    });
    const { model: after, effects } = run(start, [{ type: "unload", deckTabIds: ["a", "b"] }]);
    // b was on screen; without the exclusion it would land back on a (the
    // most recent normal tab) and reopen it. It lands on c instead.
    expect(effects).toEqual([
      { kind: "removeTab", chromeTabId: 100 },
      { kind: "activateTab", chromeTabId: 102, windowId: 1 },
      { kind: "removeTab", chromeTabId: 101 },
    ]);
    expect(after.session.links.a).toBeUndefined();
    expect(after.session.links.b).toBeUndefined();
    expect(after.session.links.c).toEqual({ chromeTabId: 102, windowId: 1 });
  });

  it("unloading a background tab moves nothing", () => {
    const start = model({
      tabs: [normal("a", "s1"), normal("b", "s1")],
      links: { a: 100, b: 101 },
      active: { 1: 101 },
    });
    expect(run(start, [{ type: "unload", deckTabIds: ["a"] }]).effects).toEqual([
      { kind: "removeTab", chromeTabId: 100 },
    ]);
  });
});

describe("picking a tab from the New Tab page", () => {
  it("the New Tab page closes once the picked tab is on screen", () => {
    const start = model({ tabs: [normal("a", "s1")] });
    const { effects } = run(start, [
      { type: "open", deckTabId: "a", windowId: 1, replaceChromeTabId: 50 },
    ]);
    expect(effects).toEqual([
      { kind: "createTab", deckTabId: "a", windowId: 1, url: "https://x.test/a", active: true },
      { kind: "removeTab", chromeTabId: 50 },
    ]);
  });

  it("never closes a Deck tab or a placeholder that way", () => {
    const start = model({
      tabs: [normal("a", "s1"), normal("b", "s1")],
      links: { a: 100, b: 101 },
      placeholders: { 900: ["b", 1] },
    });
    for (const replaceChromeTabId of [101, 900]) {
      const { effects } = run(start, [
        { type: "open", deckTabId: "a", windowId: 1, replaceChromeTabId },
      ]);
      expect(effects).toEqual([{ kind: "activateTab", chromeTabId: 100, windowId: 1 }]);
    }
  });
});

describe("the pinned/normal divider", () => {
  const start = () =>
    model({
      folders: [folder("f1", "s1")],
      tabs: [
        pinned("p1", "s1"),
        { ...pinned("pf", "s1"), folderId: "f1" },
        pinned("p2", "s1"),
        normal("n1", "s1"),
        normal("n2", "s1"),
      ],
    });

  it("dragging a normal tab above the divider pins it there, remembering its URL", () => {
    const { model: after } = run(start(), [
      { type: "arrange", spaceId: "s1", pinned: ["p1", "n2", "p2"], normal: ["n1"] },
    ]);
    const n2 = after.state.tabs.find((tab) => tab.id === "n2");
    expect(n2).toMatchObject({ kind: "pinned", pinnedUrl: "https://x.test/n2" });
    const order = (kind: string) =>
      after.state.tabs.filter((tab) => tab.kind === kind && !tab.folderId).map((tab) => tab.id);
    expect(order("pinned")).toEqual(["p1", "n2", "p2"]);
    expect(order("normal")).toEqual(["n1"]);
    // The folder's pin is untouched.
    expect(after.state.tabs.find((tab) => tab.id === "pf")?.folderId).toBe("f1");
  });

  it("dragging a pin below the divider unpins it at that spot", () => {
    const { model: after } = run(start(), [
      { type: "arrange", spaceId: "s1", pinned: ["p2"], normal: ["n1", "p1", "n2"] },
    ]);
    const normals = after.state.tabs.filter((tab) => tab.kind === "normal").map((tab) => tab.id);
    expect(normals).toEqual(["n1", "p1", "n2"]);
    expect(after.state.tabs.find((tab) => tab.id === "p1")?.pinnedUrl).toBeUndefined();
  });

  it("a tab from another space or an essential dragged in joins this space", () => {
    const other = start();
    other.state.spaces.push(space("s2"));
    other.state.tabs.push(normal("x", "s2"), essential("e"));
    const { model: after } = run(other, [
      { type: "arrange", spaceId: "s1", pinned: ["x", "e", "p1"], normal: ["n1"] },
    ]);
    expect(after.state.tabs.find((tab) => tab.id === "x")).toMatchObject({
      kind: "pinned",
      spaceId: "s1",
    });
    expect(after.state.tabs.find((tab) => tab.id === "e")?.kind).toBe("pinned");
  });
});

describe("folders in the normal section", () => {
  const start = () =>
    model({
      folders: [folder("f", "s1")],
      tabs: [pinned("p", "s1", 0, { folderId: "f" }), normal("n", "s1")],
    });

  it("dragging a folder below the divider turns its pins into normal tabs", () => {
    const { model: after } = run(start(), [{ type: "placeFolder", folderId: "f", pinned: false }]);
    expect(after.state.folders[0]?.pinned).toBe(false);
    expect(after.state.tabs.find((tab) => tab.id === "p")).toMatchObject({
      kind: "normal",
      folderId: "f",
    });
    expect(after.state.tabs.find((tab) => tab.id === "p")?.pinnedUrl).toBeUndefined();
  });

  it("a tab filed into a normal folder stays normal, so Ctrl+W closes it for good", () => {
    const { model: after } = run(start(), [
      { type: "placeFolder", folderId: "f", pinned: false },
      { type: "move", deckTabIds: ["n"], to: { section: "pinned", spaceId: "s1", folderId: "f" } },
      { type: "closeOrUnload", deckTabId: "n", windowId: 1, active: false },
    ]);
    expect(after.state.tabs.some((tab) => tab.id === "n")).toBe(false);
  });

  it("dragging it back above pins its tabs again; folders keep the dropped order", () => {
    const two = start();
    two.state.folders.push(folder("g", "s1"));
    const { model: after } = run(two, [
      { type: "placeFolder", folderId: "f", pinned: false },
      { type: "placeFolder", folderId: "f", pinned: true, beforeFolderId: "g" },
    ]);
    expect(after.state.folders.map((row) => row.id)).toEqual(["f", "g"]);
    expect(after.state.tabs.find((tab) => tab.id === "p")).toMatchObject({
      kind: "pinned",
      folderId: "f",
    });
  });

  it("a tab dragged out of a normal folder onto the loose list leaves the folder", () => {
    const { model: after } = run(start(), [
      { type: "placeFolder", folderId: "f", pinned: false },
      { type: "arrange", spaceId: "s1", pinned: [], normal: ["p", "n"] },
    ]);
    expect(after.state.tabs.find((tab) => tab.id === "p")?.folderId).toBeUndefined();
  });
});

describe("pins remember where they were pinned (Zen)", () => {
  it("pinning keeps the current page; closing after browsing goes back to it", () => {
    const start = model({
      tabs: [normal("a", "s1", 0, "https://youtube.com/")],
      links: { a: 100 },
    });
    start.state.tabs[0]!.title = "YouTube";
    start.state.tabs[0]!.favicon = "yt.ico";
    const { model: after } = run(start, [
      { type: "pin", deckTabIds: ["a"] },
      {
        type: "chromeTabChanged",
        chromeTabId: 100,
        windowId: 1,
        url: "https://google.com/",
        title: "Google",
        favicon: "g.ico",
      },
      { type: "closeOrUnload", deckTabId: "a", windowId: 1, active: false },
    ]);
    expect(after.state.tabs[0]).toMatchObject({
      kind: "pinned",
      url: "https://youtube.com/",
      title: "YouTube",
      favicon: "yt.ico",
      pinnedUrl: "https://youtube.com/",
    });
    expect(after.session.links.a).toBeUndefined();
  });

  it("Chrome's × on a pin goes back too; a closing window keeps the page", () => {
    const start = model({ tabs: [pinned("a", "s1")], links: { a: 100 } });
    start.state.tabs[0]!.url = "https://elsewhere.test/";
    const closed = run(start, [
      { type: "chromeTabRemoved", chromeTabId: 100, windowClosing: false },
    ]);
    expect(closed.model.state.tabs[0]?.url).toBe("https://x.test/a");
    const shut = run(start, [{ type: "chromeTabRemoved", chromeTabId: 100, windowClosing: true }]);
    expect(shut.model.state.tabs[0]?.url).toBe("https://elsewhere.test/");
  });

  it("editing the pinned URL of an unloaded pin shows the new page", () => {
    const { model: after } = run(model({ tabs: [pinned("a", "s1")] }), [
      { type: "setPinnedUrl", deckTabId: "a", url: "https://new.test/" },
    ]);
    expect(after.state.tabs[0]).toMatchObject({
      url: "https://new.test/",
      pinnedUrl: "https://new.test/",
    });
  });

  it("any tab can be named; blank clears it; the name survives pin and unpin", () => {
    const named = run(model({ tabs: [pinned("a", "s1")] }), [
      { type: "renameTab", deckTabId: "a", name: "  My   tube " },
    ]).model;
    expect(named.state.tabs[0]?.name).toBe("My tube");
    expect(
      run(named, [{ type: "renameTab", deckTabId: "a", name: " " }]).model.state.tabs[0]?.name,
    ).toBeUndefined();
    const unpinned = run(named, [{ type: "unpin", deckTabIds: ["a"], spaceId: "s1" }]).model;
    expect(unpinned.state.tabs[0]?.name).toBe("My tube");
    const plain = run(model({ tabs: [normal("n", "s1")] }), [
      { type: "renameTab", deckTabId: "n", name: "x" },
    ]).model;
    expect(plain.state.tabs[0]?.name).toBe("x");
  });
});

describe("story 6: links from other apps", () => {
  const ext = (url: string) =>
    ({
      type: "chromeTabChanged",
      chromeTabId: 500,
      windowId: 1,
      url,
      title: "x",
      active: true,
      external: true,
    }) as const;

  it("an unloaded Deck tab with that page takes the new Chrome tab; no duplicate row", () => {
    const start = model({
      tabs: [normal("a", "s1", 0, "https://docs.test/page?utm_source=slack")],
    });
    const { model: after, effects } = run(start, [ext("https://docs.test/page")]);
    expect(after.state.tabs.map((tab) => tab.id)).toEqual(["a"]);
    expect(after.session.links.a).toEqual({ chromeTabId: 500, windowId: 1 });
    expect(effects).toEqual([]);
  });

  it("a loaded one is shown and the new Chrome tab closes", () => {
    const start = model({
      tabs: [normal("a", "s1", 0, "https://docs.test/page")],
      links: { a: 100 },
    });
    const { model: after, effects } = run(start, [ext("https://docs.test/page")]);
    expect(after.state.tabs).toHaveLength(1);
    expect(effects).toEqual([
      { kind: "activateTab", chromeTabId: 100, windowId: 1 },
      { kind: "removeTab", chromeTabId: 500 },
    ]);
  });

  it("no match: a new normal tab at the top; a typed address is never matched", () => {
    const start = model({ tabs: [normal("a", "s1", 0, "https://docs.test/page")] });
    const other = run(start, [ext("https://elsewhere.test/")]).model;
    expect(other.state.tabs[0]?.url).toBe("https://elsewhere.test/");
    const typed = run(start, [{ ...ext("https://docs.test/page"), external: false }]).model;
    expect(typed.state.tabs).toHaveLength(2);
  });
});

describe("remove", () => {
  it("deletes an unloaded pin (what the menu's Close tab now sends for a pin)", () => {
    const start = model({ tabs: [pinned("p", "s1"), normal("a", "s1")] });
    const { model: after } = run(start, [{ type: "removeTabs", deckTabIds: ["p"] }]);
    expect(after.state.tabs.map((tab) => tab.id)).toEqual(["a"]);
  });

  it("closes a loaded pin's Chrome tab and lands the window", () => {
    const start = model({
      tabs: [pinned("p", "s1"), normal("a", "s1")],
      links: { p: 100, a: 101 },
      active: { 1: 100 },
    });
    const { model: after, effects } = run(start, [{ type: "removeTabs", deckTabIds: ["p"] }]);
    expect(effects).toContainEqual({ kind: "removeTab", chromeTabId: 100 });
    expect(after.session.links.p).toBeUndefined();
  });
});

describe("spaces (phase 5)", () => {
  const three = () =>
    model({
      spaces: [space("s1"), space("s2"), space("s3")],
      tabs: [normal("a", "s1"), normal("b", "s2")],
      links: { a: 100 },
      active: { 1: 100 },
    });

  it("steps to the next and previous space, wrapping around", () => {
    const next = run(three(), [{ type: "stepSpace", windowId: 1, step: 1 }]).model;
    expect(next.session.windows["1"]?.spaceId).toBe("s2");
    const back = run(three(), [{ type: "stepSpace", windowId: 1, step: -1 }]).model;
    expect(back.session.windows["1"]?.spaceId).toBe("s3");
  });

  it("sets and clears a space's icon", () => {
    const set = run(three(), [{ type: "setSpaceIcon", spaceId: "s2", icon: " 🚀 " }]).model;
    expect(set.state.spaces[1]?.icon).toBe("🚀");
    const cleared = run(set, [{ type: "setSpaceIcon", spaceId: "s2", icon: "" }]).model;
    expect(cleared.state.spaces[1]?.icon).toBeUndefined();
  });

  it("an essential dragged into the pins joins the space as a pin, keeping its pinned page", () => {
    const start = model({
      tabs: [{ ...essential("e"), pinnedUrl: "https://e.test/" }, normal("a", "s1")],
    });
    const { model: after } = run(start, [
      { type: "arrange", spaceId: "s1", pinned: ["e"], normal: ["a"] },
    ]);
    expect(after.state.tabs.find((tab) => tab.id === "e")).toMatchObject({
      kind: "pinned",
      spaceId: "s1",
      pinnedUrl: "https://e.test/",
    });
  });
});

describe("essentials cap", () => {
  it("takes no more than 12 essentials; ones already there still reorder", () => {
    const essentials = Array.from({ length: 12 }, (_, index) => essential(`e${index}`));
    const start = model({ tabs: [...essentials, normal("a", "s1")] });
    const full = run(start, [
      { type: "move", deckTabIds: ["a"], to: { section: "essentials" } },
    ]).model;
    expect(full.state.tabs.find((tab) => tab.id === "a")?.kind).toBe("normal");
    const reordered = run(start, [
      { type: "move", deckTabIds: ["e5"], to: { section: "essentials", beforeId: "e0" } },
    ]).model;
    expect(reordered.state.tabs[0]?.id).toBe("e5");
  });
});

describe("folders across spaces", () => {
  it("a folder placed in another space takes its tabs along, same section", () => {
    const start = model({
      spaces: [space("s1"), space("s2")],
      folders: [folder("f", "s1")],
      tabs: [pinned("p", "s1", 0, { folderId: "f" }), normal("a", "s1")],
    });
    const { model: after } = run(start, [
      { type: "placeFolder", folderId: "f", pinned: true, spaceId: "s2" },
    ]);
    expect(after.state.folders[0]).toMatchObject({ id: "f", spaceId: "s2" });
    expect(after.state.tabs.find((tab) => tab.id === "p")).toMatchObject({
      kind: "pinned",
      spaceId: "s2",
      folderId: "f",
    });
    expect(after.state.tabs.find((tab) => tab.id === "a")?.spaceId).toBe("s1");
  });
});

describe("story 1: importing Chrome's tabs", () => {
  it("a tab pinned on Chrome's strip becomes a Deck pin and is unpinned in Chrome", () => {
    const { model: after, effects } = run(model({ tabs: [] }), [
      {
        type: "chromeTabFound",
        chromeTabId: 100,
        windowId: 1,
        url: "https://mail.test/",
        title: "Mail",
        active: false,
        pinned: true,
      },
      {
        type: "chromeTabFound",
        chromeTabId: 101,
        windowId: 1,
        url: "https://docs.test/",
        title: "Docs",
        active: true,
      },
    ]);
    expect(after.state.tabs.map((tab) => [tab.url, tab.kind])).toEqual([
      ["https://mail.test/", "pinned"],
      ["https://docs.test/", "normal"],
    ]);
    expect(after.state.tabs[0]?.pinnedUrl).toBe("https://mail.test/");
    expect(effects).toContainEqual({ kind: "unpinChromeTab", chromeTabId: 100 });
  });

  it("pinning a tab on Chrome's strip later makes it a Deck pin", () => {
    const start = model({ tabs: [normal("a", "s1")], links: { a: 100 } });
    const { model: after, effects } = run(start, [{ type: "chromeTabPinned", chromeTabId: 100 }]);
    expect(after.state.tabs[0]?.kind).toBe("pinned");
    expect(effects).toEqual([{ kind: "unpinChromeTab", chromeTabId: 100 }]);
  });
});

describe("reopen closed tab: Deck's own stack", () => {
  it("closing a normal tab remembers it; reopening brings it back and loads it", () => {
    const start = model({ tabs: [normal("a", "s1"), normal("b", "s1")], links: { a: 100, b: 101 } });
    const closed = run(start, [
      { type: "closeOrUnload", windowId: 1, deckTabId: "a", active: false },
    ]);
    expect(ids(closed.model.state.tabs)).toEqual(["b"]);
    expect(closed.model.state.closedTabs?.map((tab) => tab.id)).toEqual(["a"]);

    const { model: after, effects } = run(closed.model, [{ type: "reopenClosedTab", windowId: 1 }]);
    expect(ids(after.state.tabs)).toEqual(["b", "a"]);
    expect(after.state.closedTabs).toEqual([]);
    expect(effects).toContainEqual({
      kind: "createTab",
      deckTabId: "a",
      windowId: 1,
      url: "https://x.test/a",
      active: true,
    });
  });

  it("an unloaded tab deleted outright can still be reopened (Chrome sessions never knew it)", () => {
    const start = model({ tabs: [normal("u", "s1")] });
    const deleted = run(start, [{ type: "removeTabs", deckTabIds: ["u"] }]);
    expect(deleted.model.state.tabs).toEqual([]);
    const { model: after, effects } = run(deleted.model, [
      { type: "reopenClosedTab", windowId: 1 },
    ]);
    expect(ids(after.state.tabs)).toEqual(["u"]);
    expect(effects).toContainEqual(
      expect.objectContaining({ kind: "createTab", deckTabId: "u", url: "https://x.test/u" }),
    );
  });

  it("a removed pin comes back as a pin; unloading one does not enter the stack", () => {
    const start = model({ tabs: [pinned("p", "s1")], links: { p: 100 } });
    const unloaded = run(start, [{ type: "unload", deckTabIds: ["p"] }]);
    expect(unloaded.model.state.closedTabs ?? []).toEqual([]);
    const removed = run(unloaded.model, [{ type: "removeTabs", deckTabIds: ["p"] }]);
    const { model: after } = run(removed.model, [{ type: "reopenClosedTab", windowId: 1 }]);
    expect(after.state.tabs[0]).toMatchObject({ id: "p", kind: "pinned", spaceId: "s1" });
  });

  it("reopening with an empty stack does nothing; a gone space falls back to the window's", () => {
    const empty = run(model({ tabs: [normal("a", "s1")] }), [
      { type: "reopenClosedTab", windowId: 1 },
    ]);
    expect(empty.effects).toEqual([]);
    expect(ids(empty.model.state.tabs)).toEqual(["a"]);

    const start = model({
      spaces: [space("s1"), space("s2")],
      tabs: [normal("a", "s2")],
    });
    const closed = run(start, [
      { type: "removeTabs", deckTabIds: ["a"] },
      { type: "deleteSpace", spaceId: "s2" },
    ]);
    const { model: after } = run(closed.model, [{ type: "reopenClosedTab", windowId: 1 }]);
    expect(after.state.tabs[0]).toMatchObject({ id: "a", kind: "normal", spaceId: "s1" });
  });
});

describe("pin icons", () => {
  it("a pin on its pinned page keeps the icon that loads later, for when it closes", () => {
    const start = model({
      tabs: [pinned("p", "s1", 0, { url: "https://yt.test/", pinnedUrl: "https://yt.test/" })],
      links: { p: 100 },
    });
    const { model: after } = run(start, [
      {
        type: "chromeTabChanged",
        chromeTabId: 100,
        windowId: 1,
        url: "https://yt.test/",
        title: "YT",
        favicon: "https://yt.test/i.ico",
      },
    ]);
    expect(after.state.tabs[0]).toMatchObject({
      pinnedFavicon: "https://yt.test/i.ico",
      pinnedTitle: "YT",
    });
  });
});
