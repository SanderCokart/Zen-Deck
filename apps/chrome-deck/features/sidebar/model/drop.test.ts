import { describe, expect, it } from "vitest";
import type { TabInfo } from "@browser-deck/deck/shared/messaging/protocol";
import { sidebarSections } from "./sections";
import { dropPlan } from "./drop";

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
  [{ id: "f1", name: "F", spaceId: "s1", spaceName: "Default", collapsed: false }],
);

describe("dropPlan", () => {
  it("dropping a normal tab on a pin pins it just above that pin", () => {
    expect(dropPlan(sections, "n2", { kind: "before", id: "p2" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "n2", "p2"],
      normal: ["n1"],
    });
  });

  it("dropping a pin on the divider makes it the first normal tab", () => {
    expect(dropPlan(sections, "p1", { kind: "normalStart" })).toEqual({
      kind: "arrange",
      pinned: ["p2"],
      normal: ["p1", "n1", "n2"],
    });
  });

  it("reorders within the normal tabs", () => {
    expect(dropPlan(sections, "n2", { kind: "before", id: "n1" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "p2"],
      normal: ["n2", "n1"],
    });
  });

  it("a folder header or a row inside a folder moves the tab into that folder", () => {
    expect(dropPlan(sections, "n1", { kind: "folder", folderId: "f1" })).toEqual({ kind: "folder", folderId: "f1" });
    expect(dropPlan(sections, "n1", { kind: "before", id: "pf" })).toEqual({ kind: "folder", folderId: "f1" });
  });

  it("a folder pin dropped in the pinned space leaves its folder", () => {
    expect(dropPlan(sections, "pf", { kind: "pinnedEnd" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "p2", "pf"],
      normal: ["n1", "n2"],
    });
  });

  it("essentials and drops on itself do nothing", () => {
    expect(dropPlan(sections, "e", { kind: "normalEnd" })).toBeNull();
    expect(dropPlan(sections, "n1", { kind: "before", id: "n1" })).toBeNull();
  });
});
