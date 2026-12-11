import { describe, expect, it } from "vitest";
import type { TabInfo } from "@browser-deck/deck/shared/messaging/protocol";
import { sidebarSections } from "./sections";
import { dropPlan, essentialColumns, MAX_ESSENTIALS } from "./drop";

const row = (domId: string, extra: Partial<TabInfo> = {}): TabInfo => ({
  id: null,
  domId,
  title: domId,
  url: "",
  favIconUrl: "",
  windowId: 1,
  ...extra,
});
const sections = sidebarSections(
  [
    row("e", { essential: true }),
    row("p1", { pinned: true }),
    row("p2", { pinned: true }),
    row("pf", { pinned: true, folderId: "f1" }),
    row("n1"),
    row("n2"),
  ],
  [
    { id: "f1", name: "F", spaceId: "s1", spaceName: "Default", collapsed: false },
    { id: "g1", name: "G", spaceId: "s1", spaceName: "Default", collapsed: false, pinned: false },
  ],
);

describe("dropPlan", () => {
  it("dropping a normal tab on a pin pins it just above that pin", () => {
    expect(dropPlan(sections, { kind: "tab", id: "n2" }, { kind: "before", id: "p2" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "n2", "p2"],
      normal: ["n1"],
    });
  });

  it("dropping a pin on the divider makes it the first normal tab", () => {
    expect(dropPlan(sections, { kind: "tab", id: "p1" }, { kind: "normalStart" })).toEqual({
      kind: "arrange",
      pinned: ["p2"],
      normal: ["p1", "n1", "n2"],
    });
  });

  it("reorders within the normal tabs", () => {
    expect(dropPlan(sections, { kind: "tab", id: "n2" }, { kind: "before", id: "n1" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "p2"],
      normal: ["n2", "n1"],
    });
  });

  it("a folder header or a row inside a folder moves the tab into that folder", () => {
    expect(dropPlan(sections, { kind: "tab", id: "n1" }, { kind: "folder", folderId: "f1" })).toEqual({ kind: "folder", folderId: "f1", ids: ["n1"] });
    expect(dropPlan(sections, { kind: "tab", id: "n1" }, { kind: "before", id: "pf" })).toEqual({ kind: "folder", folderId: "f1", ids: ["n1"] });
  });

  it("a folder pin dropped in the pinned space leaves its folder", () => {
    expect(dropPlan(sections, { kind: "tab", id: "pf" }, { kind: "pinnedEnd" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "p2", "pf"],
      normal: ["n1", "n2"],
    });
  });

  it("a drop on itself does nothing", () => {
    expect(dropPlan(sections, { kind: "tab", id: "n1" }, { kind: "before", id: "n1" })).toBeNull();
  });
});

describe("dragging a folder", () => {
  const folderDrop = (target: Parameters<typeof dropPlan>[2]) => dropPlan(sections, { kind: "folder", id: "f1" }, target);

  it("onto the divider or the normal tabs moves it below the divider", () => {
    expect(folderDrop({ kind: "normalStart" })).toEqual({
      kind: "placeFolder",
      folderId: "f1",
      pinned: false,
      beforeFolderId: "g1",
    });
    expect(folderDrop({ kind: "before", id: "n1" })).toEqual({ kind: "placeFolder", folderId: "f1", pinned: false });
    expect(folderDrop({ kind: "normalEnd" })).toEqual({ kind: "placeFolder", folderId: "f1", pinned: false });
  });

  it("onto another folder's header goes before it, in that folder's section", () => {
    expect(folderDrop({ kind: "folder", folderId: "g1" })).toEqual({
      kind: "placeFolder",
      folderId: "f1",
      pinned: false,
      beforeFolderId: "g1",
    });
  });

  it("onto the pins keeps it pinned; onto itself does nothing", () => {
    expect(folderDrop({ kind: "before", id: "p1" })).toEqual({ kind: "placeFolder", folderId: "f1", pinned: true });
    expect(folderDrop({ kind: "folder", folderId: "f1" })).toBeNull();
    expect(folderDrop({ kind: "before", id: "pf" })).toBeNull();
  });
});

describe("dropping on a row's lower half", () => {
  it("puts the top pin below the other pin, still pinned", () => {
    expect(dropPlan(sections, { kind: "tab", id: "p1" }, { kind: "after", id: "p2" })).toEqual({
      kind: "arrange",
      pinned: ["p2", "p1"],
      normal: ["n1", "n2"],
    });
  });

  it("puts a normal tab after the last normal tab", () => {
    expect(dropPlan(sections, { kind: "tab", id: "n1" }, { kind: "after", id: "n2" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "p2"],
      normal: ["n2", "n1"],
    });
  });
});

describe("essentials", () => {
  const withEssentials = () =>
    sidebarSections(
      [
        row("e1", { essential: true, pinned: true }),
        row("e2", { essential: true, pinned: true }),
        row("p1", { pinned: true }),
        row("n1"),
      ],
      [],
    );

  it("a tab dropped on the essentials row becomes the last essential", () => {
    expect(dropPlan(withEssentials(), { kind: "tab", id: "n1" }, { kind: "essentials" })).toEqual({
      kind: "essential",
      ids: ["n1"],
    });
  });

  it("dropped on an essential, it goes before it; essentials reorder the same way", () => {
    expect(
      dropPlan(withEssentials(), { kind: "tab", id: "p1" }, { kind: "essentials", beforeId: "e1" }),
    ).toEqual({ kind: "essential", ids: ["p1"], beforeId: "e1" });
    expect(
      dropPlan(withEssentials(), { kind: "tab", id: "e2" }, { kind: "essentials", beforeId: "e1" }),
    ).toEqual({ kind: "essential", ids: ["e2"], beforeId: "e1" });
  });

  it("an essential dragged into the pins becomes a pin there; folders never become essentials", () => {
    expect(dropPlan(withEssentials(), { kind: "tab", id: "e1" }, { kind: "pinnedEnd" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "e1"],
      normal: ["n1"],
    });
    expect(dropPlan(withEssentials(), { kind: "folder", id: "f" }, { kind: "essentials" })).toBeNull();
  });
});

describe("dragging a picked block", () => {
  const block = (id: string, ids: string[]) => ({ kind: "tab" as const, id, ids });

  it("dropped below the divider, every picked tab unpins together, in pick order", () => {
    expect(dropPlan(sections, block("p2", ["p1", "p2"]), { kind: "normalEnd" })).toEqual({
      kind: "arrange",
      pinned: [],
      normal: ["n1", "n2", "p1", "p2"],
    });
  });

  it("dropped above the divider, every picked tab pins together", () => {
    expect(dropPlan(sections, block("n2", ["n1", "n2"]), { kind: "pinnedEnd" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "p2", "n1", "n2"],
      normal: [],
    });
  });

  it("inserted as one block before and after a row", () => {
    expect(dropPlan(sections, block("n2", ["n1", "n2"]), { kind: "before", id: "p2" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "n1", "n2", "p2"],
      normal: [],
    });
    expect(dropPlan(sections, block("n1", ["n1", "n2"]), { kind: "after", id: "p1" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "n1", "n2", "p2"],
      normal: [],
    });
  });

  it("a mixed pick dropped on a folder header files every tab there", () => {
    expect(dropPlan(sections, block("n1", ["p1", "n1"]), { kind: "folder", folderId: "f1" })).toEqual(
      { kind: "folder", folderId: "f1", ids: ["p1", "n1"] },
    );
    expect(dropPlan(sections, block("n1", ["p1", "n1"]), { kind: "before", id: "pf" })).toEqual({
      kind: "folder",
      folderId: "f1",
      ids: ["p1", "n1"],
    });
  });

  it("dropping the block on one of its own rows does nothing", () => {
    expect(dropPlan(sections, block("n1", ["n1", "n2"]), { kind: "before", id: "n2" })).toBeNull();
  });

  it("a picked block dropped on the essentials row becomes essentials together, room permitting", () => {
    const withEssentials = sidebarSections(
      [row("e1", { essential: true, pinned: true }), row("p1", { pinned: true }), row("n1")],
      [],
    );
    expect(
      dropPlan(withEssentials, block("n1", ["p1", "n1"]), { kind: "essentials", beforeId: "e1" }),
    ).toEqual({ kind: "essential", ids: ["p1", "n1"], beforeId: "e1" });
  });
});

describe("essentials grid", () => {
  it("one column per tile up to four", () => {
    expect([0, 1, 2, 3, 4, 7, 12].map(essentialColumns)).toEqual([1, 1, 2, 3, 4, 4, 4]);
  });

  it("takes no thirteenth essential, but still reorders a full row", () => {
    const full = sidebarSections(
      [
        ...Array.from({ length: MAX_ESSENTIALS }, (_, index) => row(`e${index}`, { essential: true })),
        row("n1"),
      ],
      [],
    );
    expect(dropPlan(full, { kind: "tab", id: "n1" }, { kind: "essentials" })).toBeNull();
    expect(dropPlan(full, { kind: "tab", id: "e3" }, { kind: "essentials", beforeId: "e0" })).toEqual({
      kind: "essential",
      ids: ["e3"],
      beforeId: "e0",
    });
  });
});
