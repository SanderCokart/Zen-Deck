import { describe, expect, it, vi } from "vitest";
import {
  flattenForgeGroupLeaves,
  organizeForgeIssueTabs,
} from "./forge-tab-organize-service";
import type { TabInfo } from "@browser-deck/deck/shared/types";

function tab(partial: Partial<TabInfo> & Pick<TabInfo, "id" | "url">): TabInfo {
  return {
    title: "Untitled",
    favIconUrl: "",
    windowId: 1,
    ...partial,
  };
}

describe("flattenForgeGroupLeaves", () => {
  it("names each leaf with its path because Chrome cannot nest groups", () => {
    expect(
      flattenForgeGroupLeaves([
        {
          name: "app",
          tabIds: [],
          children: [
            { name: "Issues", tabIds: [1], children: [] },
            {
              name: "MRs",
              tabIds: [],
              children: [{ name: "main", tabIds: [2], children: [] }],
            },
          ],
        },
      ]),
    ).toEqual([
      { name: "app / Issues", tabIds: [1] },
      { name: "app / MRs / main", tabIds: [2] },
    ]);
  });
});

describe("organizeForgeIssueTabs", () => {
  it("groups movable tabs into flattened Chrome tab groups", async () => {
    const groupTabs = vi.fn(async (tabIds: number[], _name: string) => ({
      groupsCreated: 1,
      groupIds: [],
      tabsMoved: tabIds.length,
    }));

    const result = await organizeForgeIssueTabs({
      groupTabs,
      mode: "tree",
      tabs: [
        tab({
          id: 1,
          url: "https://gitlab.com/acme/app/-/issues/4",
          customLabel: "ISSUE: #4 - Login",
        }),
        tab({
          id: 2,
          url: "https://gitlab.com/acme/app/-/merge_requests/8",
          customLabel: "MR: #4 - !8 - Login",
          forgeTargetBranch: "main",
        }),
        tab({
          id: 3,
          url: "https://gitlab.com/acme/app/-/issues/9",
          essential: true,
        }),
      ],
    });

    expect(groupTabs.mock.calls.map((call) => [call[1], call[0]])).toEqual([
      ["app / Issues", [1]],
      ["app / MRs / main", [2]],
    ]);
    expect(result).toEqual({ foldersCreated: 2, tabsMoved: 2, skipped: 1 });
  });

  it("returns zeros when there are no forge tabs to place", async () => {
    const groupTabs = vi.fn(async (_tabIds: number[], _name: string) => ({ groupsCreated: 0, tabsMoved: 0, groupIds: [] }));
    await expect(
      organizeForgeIssueTabs({
        groupTabs,
        mode: "tree",
        tabs: [tab({ id: 1, url: "https://example.com" })],
      }),
    ).resolves.toEqual({ foldersCreated: 0, tabsMoved: 0, skipped: 0 });
    expect(groupTabs).not.toHaveBeenCalled();
  });

  it("only places the tabs named in tabIds", async () => {
    const groupTabs = vi.fn(async (tabIds: number[], _name: string) => ({
      groupsCreated: 1,
      groupIds: [],
      tabsMoved: tabIds.length,
    }));
    const result = await organizeForgeIssueTabs({
      groupTabs,
      mode: "tree",
      tabIds: [1],
      tabs: [
        tab({ id: 1, url: "https://gitlab.com/acme/app/-/issues/4" }),
        tab({
          id: 2,
          url: "https://gitlab.com/acme/app/-/merge_requests/8",
          forgeTargetBranch: "main",
        }),
      ],
    });
    expect(groupTabs).toHaveBeenCalledWith([1], "app / Issues");
    expect(groupTabs).not.toHaveBeenCalledWith([2], expect.anything());
    expect(result.tabsMoved).toBe(1);
  });

  it("pins every movable forge tab", async () => {
    const pinTabs = vi.fn(async (tabIds: number[]) => tabIds.length);
    const groupTabs = vi.fn(async (_tabIds: number[], _name: string) => ({ groupsCreated: 0, tabsMoved: 0, groupIds: [] }));
    const result = await organizeForgeIssueTabs({
      groupTabs,
      pinTabs,
      mode: "pin",
      tabs: [
        tab({ id: 1, url: "https://gitlab.com/acme/app/-/issues/4" }),
        tab({
          id: 2,
          url: "https://gitlab.com/acme/app/-/merge_requests/8",
          forgeTargetBranch: "main",
        }),
      ],
    });
    expect(pinTabs).toHaveBeenCalledWith([1, 2]);
    expect(groupTabs).not.toHaveBeenCalled();
    expect(result).toEqual({ foldersCreated: 0, tabsMoved: 2, skipped: 0 });
  });

  it("moves groups into Issues, then requests, then issue folders", async () => {
    let nextGroup = 1;
    const groupTabs = vi.fn(async (tabIds: number[], _name: string) => ({
      groupsCreated: 1,
      tabsMoved: tabIds.length,
      groupIds: [nextGroup++],
    }));
    const moveGroups = vi.fn(async () => undefined);
    await organizeForgeIssueTabs({
      groupTabs,
      moveGroups,
      mode: "byIssue",
      tabs: [
        tab({ id: 1, url: "https://github.com/acme/ui/issues/9", customLabel: "ISSUE: #9" }),
        tab({
          id: 2,
          url: "https://github.com/acme/ui/pull/8",
          customLabel: "PR: #4 - !8 - Login",
        }),
        tab({
          id: 3,
          url: "https://github.com/acme/ui/issues/4",
          customLabel: "ISSUE: #4 - Login",
        }),
        tab({ id: 4, url: "https://github.com/acme/ui/pull/11", customLabel: "PR: Chore" }),
      ],
    });
    expect(groupTabs.mock.calls.map((call) => call[1])).toEqual([
      "ui / Issues",
      "ui / Pull requests",
      "ui / #4 Login",
    ]);
    expect(moveGroups).toHaveBeenCalledWith([1, 2, 3]);
  });
});
