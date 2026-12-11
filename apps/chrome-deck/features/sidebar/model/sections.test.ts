import { describe, expect, it } from "vitest";
import type { OverlayFolderInfo, TabInfo } from "@browser-deck/deck/shared/messaging/protocol";
import { rowTitle, sidebarSections } from "./sections";

const row = (domId: string, extra: Partial<TabInfo> = {}): TabInfo => ({
  id: null,
  domId,
  title: domId,
  url: `https://x.test/${domId}`,
  favIconUrl: "",
  windowId: 1,
  ...extra,
});
const folder = (id: string): OverlayFolderInfo => ({
  id,
  name: id,
  spaceId: "s1",
  spaceName: "Default",
  collapsed: false,
});

describe("sidebarSections", () => {
  it("splits essentials, loose pins, folders and normal tabs, keeping order", () => {
    const sections = sidebarSections(
      [
        row("e", { essential: true }),
        row("p1", { pinned: true }),
        row("pf", { pinned: true, folderId: "f1" }),
        row("p2", { pinned: true }),
        row("n1"),
        row("nf", { folderId: "f2" }),
        row("n2"),
      ],
      [folder("f1"), { ...folder("f2"), pinned: false }],
    );
    const ids = (tabs: TabInfo[]) => tabs.map((tab) => tab.domId);
    expect(ids(sections.essentials)).toEqual(["e"]);
    expect(ids(sections.pinned)).toEqual(["p1", "p2"]);
    expect(sections.pinnedFolders.map((entry) => [entry.folder.id, ids(entry.tabs)])).toEqual([["f1", ["pf"]]]);
    expect(sections.normalFolders.map((entry) => [entry.folder.id, ids(entry.tabs)])).toEqual([["f2", ["nf"]]]);
    expect(ids(sections.normal)).toEqual(["n1", "n2"]);
  });

  it("a pin whose folder is gone stays a loose pin", () => {
    const sections = sidebarSections([row("p", { pinned: true, folderId: "gone" })], []);
    expect(sections.pinned.map((tab) => tab.domId)).toEqual(["p"]);
  });
});

describe("rowTitle", () => {
  it("prefers the user's label, then the title, then the address", () => {
    expect(rowTitle(row("a", { customLabel: "Mine" }))).toBe("Mine");
    expect(rowTitle(row("a", { title: "" }))).toBe("https://x.test/a");
  });
});
