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
  it("clears the pick and asks to activate on a plain click", () => {
    expect(clickListItem(ids, "c", { toggle: false, range: false }, picked("a", "b"))).toEqual({
      selection: emptyListSelection(),
      activate: true,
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
