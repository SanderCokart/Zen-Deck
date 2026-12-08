import { describe, expect, it } from "vitest";
import {
  chromeGroupTitle,
  folderFromChromeGroup,
  overlayFoldersFromChromeGroups,
} from "./tab-groups";

describe("chromeGroupTitle", () => {
  it("trims and caps the name Chrome will show on the strip", () => {
    expect(chromeGroupTitle("  app / Issues  ")).toBe("app / Issues");
    expect(chromeGroupTitle("x".repeat(90)).length).toBe(80);
  });
});

describe("overlayFoldersFromChromeGroups", () => {
  it("lists this window's groups as overlay folders", () => {
    expect(
      overlayFoldersFromChromeGroups(
        [
          { id: 12, title: "app / Issues", windowId: 1, collapsed: true },
          { id: 13, title: "other", windowId: 2 },
        ],
        1,
      ),
    ).toEqual([
      {
        id: "12",
        name: "app / Issues",
        spaceId: "1",
        spaceName: "",
        collapsed: true,
      },
    ]);
  });
});

describe("folderFromChromeGroup", () => {
  it("skips ungrouped tabs", () => {
    expect(folderFromChromeGroup(-1, new Map())).toBeUndefined();
    expect(folderFromChromeGroup(undefined, new Map())).toBeUndefined();
  });

  it("uses the Chrome group id as the folder id", () => {
    expect(folderFromChromeGroup(12, new Map([[12, "Work"]]))).toEqual({
      folderId: "12",
      folderName: "Work",
    });
  });
});
