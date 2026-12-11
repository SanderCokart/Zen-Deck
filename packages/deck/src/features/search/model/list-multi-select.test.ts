import { describe, expect, it } from "vitest";
import {
  clickListItem,
  emptyListSelection,
  forgeListId,
  listClickModifiers,
  tabListId,
  targetListContextMenu,
  type ListSelection,
} from "./list-multi-select";

const ids = ["a", "b", "c", "d"] as const;

function picked(...values: string[]): ListSelection {
  return { ids: new Set(values), anchor: values[0] ?? null };
}

describe("clickListItem", () => {
  it("picks only the clicked tab, anchors on it and asks to activate on a plain click", () => {
    expect(clickListItem(ids, "c", { toggle: false, range: false }, picked("a", "b"))).toEqual({
      selection: { ids: new Set(["c"]), anchor: "c" },
      activate: true,
      activateId: "c",
    });
  });

  it("toggles membership on a ctrl/meta click", () => {
    expect(clickListItem(ids, "b", { toggle: true, range: false }, emptyListSelection())).toEqual({
      selection: { ids: new Set(["b"]), anchor: "b" },
      activate: false,
    });
    expect(clickListItem(ids, "b", { toggle: true, range: false }, picked("b"))).toEqual({
      selection: { ids: new Set(), anchor: "b" },
      activate: false,
    });
  });

  it("selects the inclusive range from the anchor on shift-click", () => {
    expect(
      clickListItem(ids, "d", { toggle: false, range: true }, { ids: new Set(["b"]), anchor: "b" }),
    ).toEqual({
      selection: { ids: new Set(["b", "c", "d"]), anchor: "b" },
      activate: false,
      activateId: "d",
    });
  });

  it("unions the range with the current pick on ctrl+shift", () => {
    expect(
      clickListItem(ids, "d", { toggle: true, range: true }, { ids: new Set(["a"]), anchor: "a" }),
    ).toEqual({
      selection: { ids: new Set(["a", "b", "c", "d"]), anchor: "a" },
      activate: false,
    });
  });

  it("ctrl-clicking a new tab also picks the active tab, which stays active", () => {
    expect(
      clickListItem(ids, "d", { toggle: true, range: false }, emptyListSelection(), "b"),
    ).toEqual({
      selection: { ids: new Set(["d", "b"]), anchor: "d" },
      activate: false,
    });
    // Adding more keeps the active tab picked without moving it.
    expect(
      clickListItem(
        ids,
        "a",
        { toggle: true, range: false },
        { ids: new Set(["b", "d"]), anchor: "d" },
        "b",
      ),
    ).toEqual({
      selection: { ids: new Set(["a", "b", "d"]), anchor: "a" },
      activate: false,
    });
  });

  it("ctrl-clicking the active tab away moves active to the topmost remaining pick", () => {
    // Pick {b(active), c, d}; toggling b off re-activates c, the highest left.
    expect(
      clickListItem(
        ids,
        "b",
        { toggle: true, range: false },
        { ids: new Set(["b", "c", "d"]), anchor: "b" },
        "b",
      ),
    ).toEqual({
      selection: { ids: new Set(["c", "d"]), anchor: "c" },
      activate: false,
      activateId: "c",
    });
  });

  it("the only picked tab cannot be toggled off when it is the active one", () => {
    expect(
      clickListItem(
        ids,
        "b",
        { toggle: true, range: false },
        { ids: new Set(["b"]), anchor: "b" },
        "b",
      ),
    ).toEqual({
      selection: { ids: new Set(["b"]), anchor: "b" },
      activate: false,
    });
  });

  it("shift-click ranges from the active tab when nothing is anchored, and opens the clicked tab", () => {
    expect(clickListItem(ids, "d", { toggle: false, range: true }, emptyListSelection(), "b")).toEqual({
      selection: { ids: new Set(["b", "c", "d"]), anchor: "b" },
      activate: false,
      activateId: "d",
    });
    // No anchor and no active tab in the list: just the clicked tab.
    expect(clickListItem(ids, "c", { toggle: false, range: true }, emptyListSelection())).toEqual({
      selection: { ids: new Set(["c"]), anchor: "c" },
      activate: false,
      activateId: "c",
    });
  });

  it("ctrl-click then shift-click: the range runs from the ctrl-clicked tab", () => {
    // Zen's four-in-a-row: bottom picked, ctrl-click the third, shift-click
    // the first — only the first three stay picked.
    const afterCtrl = clickListItem(
      ids,
      "c",
      { toggle: true, range: false },
      { ids: new Set(["d"]), anchor: "d" },
      "d",
    );
    expect(afterCtrl.selection).toEqual({ ids: new Set(["c", "d"]), anchor: "c" });
    expect(
      clickListItem(ids, "a", { toggle: false, range: true }, afterCtrl.selection, "d"),
    ).toEqual({
      selection: { ids: new Set(["a", "b", "c"]), anchor: "c" },
      activate: false,
      activateId: "a",
    });
  });
});

describe("targetListContextMenu", () => {
  it("keeps a multi-pick when the target is already in it", () => {
    const current = { ids: new Set(["a", "c"]), anchor: "a" };
    expect(targetListContextMenu("c", current)).toEqual(current);
  });

  it("picks only the target when it was not in the set", () => {
    expect(targetListContextMenu("d", picked("a", "c"))).toEqual({
      ids: new Set(["d"]),
      anchor: "d",
    });
  });
});

describe("tabListId", () => {
  it("prefers the Deck UUID", () => {
    expect(tabListId({ id: 3, domId: "deck-a" })).toBe("deck-a");
    expect(tabListId({ id: 3 })).toBe("browser:3");
  });
});

describe("forgeListId", () => {
  it("namespaces by issue URL so two panes stay independent", () => {
    expect(
      forgeListId({ ref: { url: "https://ex/issues/1" }, tab: { id: 3, domId: "deck-a" } }),
    ).toBe("forge:https://ex/issues/1:deck-a");
  });
});

describe("listClickModifiers", () => {
  it("treats meta like ctrl", () => {
    expect(listClickModifiers({ ctrlKey: false, metaKey: true, shiftKey: true })).toEqual({
      toggle: true,
      range: true,
    });
  });
});
