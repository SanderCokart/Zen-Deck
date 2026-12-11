import { describe, expect, it } from "vitest";
import { deckFolderInfos, deckTabInfos } from "./snapshot";
import { essential, folder, model, normal, pinned, space } from "../model/test-helpers";

describe("deckTabInfos", () => {
  const start = () =>
    model({
      spaces: [space("s1"), space("s2")],
      folders: [folder("f1", "s1")],
      tabs: [
        normal("n1", "s1"),
        pinned("p1", "s1"),
        { ...pinned("p2", "s1"), folderId: "f1" },
        essential("e1"),
        normal("other", "s2"),
        normal("n2", "s1"),
      ],
      links: { n1: 100, p1: 101, n2: 102 },
      linkWindows: { n2: 2 },
      windows: { 1: "s1", 2: "s1" },
      active: { 1: 100 },
    });

  it("lists essentials, then the space's pins, then normal tabs, in stored order", () => {
    expect(deckTabInfos(start(), 1).map((row) => row.domId)).toEqual(["e1", "p1", "p2", "n1", "n2"]);
  });

  it("gives a Chrome id only to tabs live in this window", () => {
    const rows = deckTabInfos(start(), 1);
    expect(rows.map((row) => row.id)).toEqual([null, 101, null, 100, null]);
    expect(deckTabInfos(start(), 2).find((row) => row.domId === "n2")?.id).toBe(102);
  });

  it("marks kinds, folders and the tab on screen", () => {
    const rows = deckTabInfos(start(), 1);
    expect(rows[0]).toMatchObject({ domId: "e1", essential: true });
    expect(rows[2]).toMatchObject({ domId: "p2", pinned: true, folderId: "f1", folderName: "f1" });
    expect(rows.filter((row) => row.active).map((row) => row.domId)).toEqual(["n1"]);
  });

  it("a window showing a placeholder marks the tab it stands for", () => {
    const withPlaceholder = start();
    withPlaceholder.session.placeholders["900"] = { deckTabId: "n2", windowId: 1 };
    withPlaceholder.session.windows["1"] = { spaceId: "s1", activeChromeTabId: 900 };
    const rows = deckTabInfos(withPlaceholder, 1);
    expect(rows.filter((row) => row.active).map((row) => row.domId)).toEqual(["n2"]);
  });

  it("lists the space's folders", () => {
    expect(deckFolderInfos(start(), 1)).toEqual([
      { id: "f1", name: "f1", spaceId: "s1", spaceName: "s1", collapsed: false, pinned: true },
    ]);
  });
});
