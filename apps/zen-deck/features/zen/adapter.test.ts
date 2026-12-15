import { describe, expect, it, vi } from "vitest";
import { createZenWorkspaceAdapter } from "@/features/zen/adapter";
import type { TabInfo } from "@browser-deck/deck/shared/types";
import { createTabQuery } from "@/features/zen/tabs-query";
import { createTabSwitcher } from "@/features/zen/tabs-switch";

function tab(partial: Partial<TabInfo> & Pick<TabInfo, "id" | "title">): TabInfo {
  return {
    url: "https://example.com",
    favIconUrl: "",
    windowId: 1,
    ...partial,
  };
}

function createFakeAdapter() {
  const tabs = [
    tab({ id: 1, title: "One", workspaceName: "Work" }),
    tab({ id: -1, title: "Essential", domId: "dom-2" }),
  ];
  const spaces = [{ id: "space-a", name: "Work", isActive: true }];

  return createZenWorkspaceAdapter({
    resolveAnchorTabId: async () => 1,
    getZenTabsApi: () => ({
      getAllTabs: async () => tabs,
      getSpaces: async () => spaces,
      getCustomLabels: async () => ({ 1: "Pinned" }),
      activateTab: async (tabId) => tabId === 1,
      activateTabByDomId: async (domId) => domId === "dom-2",
      switchSpace: async (spaceId) => spaceId === "space-a",
      setLabel: async () => true,
      changeLabel: async () => true,
      getDebugInfo: async () => ({ ok: true }),
    }),
    browser: {
      queryTabs: vi.fn(async () => [{ id: 99, title: "Browser only", windowId: 1 }]),
      getTab: vi.fn(async (tabId) => ({
        id: tabId,
        title: "Fallback",
        windowId: 1,
        active: false,
      })),
      focusWindow: vi.fn(async () => undefined),
      activateTab: vi.fn(async () => undefined),
    },
  });
}

describe("createZenWorkspaceAdapter with a fake experiment API", () => {
  it("passes the preferred anchor tab into getAllTabs", async () => {
    const getAllTabs = vi.fn(async () => [tab({ id: 22, title: "Current" })]);
    const workspace = createZenWorkspaceAdapter({
      resolveAnchorTabId: async (preferred) => preferred ?? 1,
      getZenTabsApi: () => ({ getAllTabs }),
      browser: {
        queryTabs: async () => [{ id: 22, title: "Current", windowId: 2 }],
        getTab: async (tabId) => ({ id: tabId, windowId: 2 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
      },
    });

    await workspace.listTabs(22);
    expect(getAllTabs).toHaveBeenCalledWith(22);
  });

  it("fills nested folder paths from the folder list", async () => {
    const getAllTabs = vi.fn(async () => [
      tab({ id: 1, title: "Nested", folderId: "infra", folderName: "Infra" }),
    ]);
    const listFolders = vi.fn(async () => [
      { id: "docs", name: "Docs", spaceId: "s", spaceName: "Work", collapsed: false },
      {
        id: "infra",
        name: "Infra",
        spaceId: "s",
        spaceName: "Work",
        parentId: "docs",
        collapsed: false,
      },
    ]);
    const workspace = createZenWorkspaceAdapter({
      resolveAnchorTabId: async () => 1,
      getZenTabsApi: () => ({ getAllTabs, listFolders }),
      browser: {
        queryTabs: async () => [{ id: 1, title: "Nested", windowId: 1 }],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
      },
    });

    await expect(workspace.listTabs()).resolves.toEqual([
      expect.objectContaining({
        folderPath: [
          { id: "docs", name: "Docs" },
          { id: "infra", name: "Infra" },
        ],
      }),
    ]);
  });

  it("lists Zen tabs instead of falling back to browser.tabs", async () => {
    const workspace = createFakeAdapter();
    const { queryTabs } = createTabQuery(workspace);
    await expect(queryTabs()).resolves.toEqual([
      expect.objectContaining({ id: 1, title: "One", active: true }),
      expect.objectContaining({ id: -1, title: "Essential", active: false }),
    ]);
  });

  it("activates a tab by extension id so a shared DOM id cannot hit another window", async () => {
    const activateTab = vi.fn(async () => true);
    const activateTabByDomId = vi.fn(async () => true);
    const workspace = createZenWorkspaceAdapter({
      resolveAnchorTabId: async (preferred) => preferred ?? 7,
      getZenTabsApi: () => ({
        activateTab,
        activateTabByDomId,
      }),
      browser: {
        queryTabs: async () => [],
        getTab: async (tabId) => ({ id: tabId, windowId: 2 }),
        focusWindow: vi.fn(async () => undefined),
        activateTab: vi.fn(async () => undefined),
      },
    });

    await workspace.activateTab(7, "tab-1", 7);
    expect(activateTab).toHaveBeenCalledWith(7, 7);
    expect(activateTabByDomId).not.toHaveBeenCalled();
  });

  it("activates a tab by DOM id through the fake API", async () => {
    const workspace = createFakeAdapter();
    const { switchToTab } = createTabSwitcher(workspace);
    await expect(switchToTab(undefined, "dom-2")).resolves.toBeUndefined();
  });

  it("throws when the fake space switch fails", async () => {
    const workspace = createFakeAdapter();
    const { switchToSpace } = createTabSwitcher(workspace);
    await expect(switchToSpace("missing")).rejects.toThrow("Could not switch space");
  });
});

describe("createZenWorkspaceAdapter browser fallback", () => {
  it("uses browser.tabs when zenTabs is missing", async () => {
    const activateTab = vi.fn(async () => undefined);
    const focusWindow = vi.fn(async () => undefined);
    const queryTabs = vi.fn(async () => [
      { id: 5, title: "Local", url: "https://x.test", windowId: 2 },
    ]);
    const workspace = createZenWorkspaceAdapter({
      getZenTabsApi: () => undefined,
      resolveAnchorTabId: async () => 5,
      browser: {
        queryTabs,
        getTab: async (tabId) => ({ id: tabId, title: "Local", windowId: 2, active: true }),
        focusWindow,
        activateTab,
      },
    });

    await expect(workspace.listTabs()).resolves.toEqual([
      expect.objectContaining({ id: 5, title: "Local", active: true, customLabel: "" }),
    ]);
    expect(queryTabs).toHaveBeenCalledWith({ windowId: 2 });
    await workspace.activateTab(5);
    expect(focusWindow).toHaveBeenCalledWith(2);
    expect(activateTab).toHaveBeenCalledWith(5);
  });

  it("falls back to browser.tabs when getAllTabs throws", async () => {
    const workspace = createZenWorkspaceAdapter({
      getZenTabsApi: () => ({
        getAllTabs: async () => {
          throw new Error("zen down");
        },
      }),
      resolveAnchorTabId: async () => 8,
      logDebugInfo: async () => undefined,
      browser: {
        queryTabs: async () => [{ id: 8, title: "Recovered", windowId: 1 }],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
      },
    });

    await expect(workspace.listTabs()).resolves.toEqual([
      expect.objectContaining({ id: 8, title: "Recovered" }),
    ]);
  });

  it("keeps the original page title when Zen overwrites the visible label", async () => {
    const workspace = createZenWorkspaceAdapter({
      getZenTabsApi: () => ({
        getAllTabs: async () => [
          {
            id: 1,
            title: "Epic",
            customLabel: "Epic",
            url: "https://example.com",
            favIconUrl: "",
            windowId: 1,
          },
        ],
      }),
      resolveAnchorTabId: async () => 1,
      browser: {
        queryTabs: async () => [
          { id: 1, title: "Follow-up of empty search state", windowId: 1, lastAccessed: 42 },
        ],
        getTab: async (tabId) => ({
          id: tabId,
          title: "Follow-up of empty search state",
          windowId: 1,
        }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
      },
    });

    await expect(workspace.listTabs()).resolves.toEqual([
      expect.objectContaining({
        id: 1,
        title: "Follow-up of empty search state",
        customLabel: "Epic",
        lastOpenedAt: 42,
      }),
    ]);
  });
});

describe("listSelectedTabs", () => {
  it("returns selected tabs from the experiment API", async () => {
    const workspace = createZenWorkspaceAdapter({
      resolveAnchorTabId: async () => 2,
      getZenTabsApi: () => ({
        getSelectedTabs: async () => [
          tab({ id: 1, title: "Issue", url: "https://github.com/a/b/issues/1" }),
          tab({ id: 2, title: "PR", url: "https://github.com/a/b/pull/2" }),
        ],
        getCustomLabels: async () => ({}),
      }),
      browser: {
        queryTabs: vi.fn(async () => [
          { id: 1, title: "Issue", windowId: 1 },
          { id: 2, title: "PR", windowId: 1, lastAccessed: 9 },
        ]),
        getTab: vi.fn(async (tabId) => ({ id: tabId, windowId: 1 })),
        focusWindow: vi.fn(async () => undefined),
        activateTab: vi.fn(async () => undefined),
      },
    });

    await expect(workspace.listSelectedTabs()).resolves.toEqual([
      expect.objectContaining({ id: 1, title: "Issue", active: false }),
      expect.objectContaining({ id: 2, title: "PR", active: true, lastOpenedAt: 9 }),
    ]);
  });

  it("lists highlighted tabs in the anchor tab's window", async () => {
    const queryTabs = vi.fn(async (queryInfo?: { highlighted?: boolean; windowId?: number }) => {
      if (queryInfo?.highlighted) {
        return [
          { id: 3, title: "A", url: "https://github.com/a/b/issues/3", windowId: 2 },
          { id: 4, title: "B", url: "https://gitlab.com/a/b/-/issues/4", windowId: 2 },
        ];
      }
      return [];
    });
    const workspace = createZenWorkspaceAdapter({
      getZenTabsApi: () => undefined,
      resolveAnchorTabId: async () => 3,
      browser: {
        queryTabs,
        getTab: async (tabId) => ({ id: tabId, windowId: 2 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
      },
    });

    await expect(workspace.listSelectedTabs()).resolves.toEqual([
      expect.objectContaining({ id: 3, title: "A", active: true }),
      expect.objectContaining({ id: 4, title: "B", active: false }),
    ]);
    expect(queryTabs).toHaveBeenCalledWith({ highlighted: true, windowId: 2 });
    expect(queryTabs).not.toHaveBeenCalledWith({ highlighted: true });
  });
});

describe("current tab after a switch made in the browser", () => {
  it("marks the anchor window's active tab, not the stale anchor", async () => {
    const workspace = createZenWorkspaceAdapter({
      // The window-hosted omnibar still anchors to the tab it was last shown over.
      resolveAnchorTabId: async (preferred) => preferred ?? 1,
      getZenTabsApi: () => ({
        getAllTabs: async () => [
          tab({ id: 1, title: "Old", active: false }),
          tab({ id: 2, title: "New", active: true }),
        ],
      }),
      browser: {
        queryTabs: async () => [
          { id: 1, windowId: 1, active: false },
          { id: 2, windowId: 1, active: true },
          { id: 3, windowId: 7, active: true },
        ],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
      },
    });

    await expect(workspace.listTabs(1)).resolves.toEqual([
      expect.objectContaining({ id: 1, active: false }),
      expect.objectContaining({ id: 2, active: true }),
    ]);
  });

  it("does the same without the Zen experiment", async () => {
    const workspace = createZenWorkspaceAdapter({
      resolveAnchorTabId: async (preferred) => preferred ?? 1,
      getZenTabsApi: () => undefined,
      browser: {
        queryTabs: async () => [
          { id: 1, title: "Old", windowId: 1, active: false },
          { id: 2, title: "New", windowId: 1, active: true },
        ],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
      },
    });

    await expect(workspace.listTabs(1)).resolves.toEqual([
      expect.objectContaining({ id: 1, active: false }),
      expect.objectContaining({ id: 2, active: true }),
    ]);
  });

  it("shows no current tab when Zen has selected its hidden empty tab", async () => {
    const workspace = createZenWorkspaceAdapter({
      resolveAnchorTabId: async (preferred) => preferred ?? 1,
      getZenTabsApi: () => ({
        // getAllTabs leaves out the zen-empty-tab, so no listed tab is selected.
        getAllTabs: async () => [
          tab({ id: 1, title: "Unloaded", active: false }),
          tab({ id: 2, title: "Also unloaded", active: false }),
        ],
      }),
      browser: {
        queryTabs: async () => [
          { id: 1, windowId: 1, active: false },
          { id: 2, windowId: 1, active: false },
          { id: 9, url: "about:blank", windowId: 1, active: true },
        ],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
      },
    });

    const tabs = await workspace.listTabs(1);
    expect(tabs.some((item) => item.active)).toBe(false);
  });

  it("shows no current tab when the window reports no active tab", async () => {
    const workspace = createZenWorkspaceAdapter({
      resolveAnchorTabId: async (preferred) => preferred ?? 1,
      getZenTabsApi: () => ({
        getAllTabs: async () => [tab({ id: 1, title: "Unloaded" })],
      }),
      browser: {
        queryTabs: async () => [{ id: 1, windowId: 1, active: false }],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
      },
    });

    await expect(workspace.listTabs(1)).resolves.toEqual([
      expect.objectContaining({ id: 1, active: false }),
    ]);
  });
});

describe("reload, sleep, group and named space", () => {
  it("reloads each tab through the host", async () => {
    const reloadTab = vi.fn(async () => undefined);
    const workspace = createZenWorkspaceAdapter({
      browser: {
        queryTabs: async () => [],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
        createTab: async () => ({ id: 1, windowId: 1 }),
        removeTab: async () => undefined,
        reloadTab,
        discardTabs: async () => undefined,
      },
    });
    await workspace.reloadTabs([3, 4]);
    expect(reloadTab).toHaveBeenCalledWith(3);
    expect(reloadTab).toHaveBeenCalledWith(4);
  });

  it("wakes discarded tabs together, then switches to the last one", async () => {
    const reloadTab = vi.fn(async () => undefined);
    const activateTab = vi.fn(async () => undefined);
    const getTab = vi.fn(async (tabId: number) => ({
      id: tabId,
      windowId: 1,
      discarded: tabId === 3 || tabId === 5,
    }));
    const workspace = createZenWorkspaceAdapter({
      getZenTabsApi: () => undefined,
      browser: {
        queryTabs: async () => [],
        getTab,
        focusWindow: async () => undefined,
        activateTab,
        createTab: async () => ({ id: 1, windowId: 1 }),
        removeTab: async () => undefined,
        reloadTab,
        discardTabs: async () => undefined,
      },
    });
    await workspace.openTabs([3, 4, 5]);
    expect(reloadTab).toHaveBeenCalledWith(3);
    expect(reloadTab).toHaveBeenCalledWith(5);
    expect(reloadTab).not.toHaveBeenCalledWith(4);
    expect(activateTab).toHaveBeenCalledTimes(1);
    expect(activateTab).toHaveBeenCalledWith(5);
  });

  it("sleeps tabs through discard, and reports when that is missing", async () => {
    const discardTabs = vi.fn(async () => undefined);
    const workspace = createZenWorkspaceAdapter({
      getZenTabsApi: () => undefined,
      browser: {
        queryTabs: async () => [],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
        createTab: async () => ({ id: 1, windowId: 1 }),
        removeTab: async () => undefined,
        reloadTab: async () => undefined,
        discardTabs,
      },
    });
    await workspace.sleepTabs([8, 9]);
    expect(discardTabs).toHaveBeenCalledWith([8, 9]);

    const activateTab = vi.fn(async () => undefined);
    const discardAfterSwitch = vi.fn(async () => undefined);
    const switching = createZenWorkspaceAdapter({
      getZenTabsApi: () => undefined,
      browser: {
        queryTabs: async () => [
          { id: 1, windowId: 1, active: true },
          { id: 2, windowId: 1 },
          { id: 3, windowId: 1 },
        ],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab,
        createTab: async () => ({ id: 1, windowId: 1 }),
        removeTab: async () => undefined,
        reloadTab: async () => undefined,
        discardTabs: discardAfterSwitch,
      },
    });
    await switching.sleepTabs([1, 2]);
    expect(discardAfterSwitch).toHaveBeenNthCalledWith(1, [2]);
    expect(activateTab).toHaveBeenCalledWith(3);
    expect(discardAfterSwitch).toHaveBeenNthCalledWith(2, [1]);

    const activatePastEssential = vi.fn(async () => undefined);
    const createTabPastEssential = vi.fn(async () => ({ id: 9, windowId: 1 }));
    const selectEmptyPastEssential = vi.fn(async () => true);
    const discardPastEssential = vi.fn(async () => undefined);
    const skipEssential = createZenWorkspaceAdapter({
      resolveAnchorTabId: async () => 1,
      getZenTabsApi: () => ({
        getAllTabs: async () => [
          tab({ id: 1, title: "Current", active: true, windowId: 1 }),
          tab({ id: 2, title: "Gemini", essential: true, windowId: 1 }),
        ],
        getCustomLabels: async () => ({}),
        activateTab: async () => true,
        selectEmptyTab: selectEmptyPastEssential,
        switchSpace: async () => true,
        setLabel: async () => true,
        changeLabel: async () => true,
        getDebugInfo: async () => ({ ok: true }),
      }),
      browser: {
        queryTabs: async () => [
          { id: 1, windowId: 1, active: true },
          { id: 2, windowId: 1 },
        ],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: activatePastEssential,
        createTab: createTabPastEssential,
        removeTab: async () => undefined,
        reloadTab: async () => undefined,
        discardTabs: discardPastEssential,
      },
    });
    await skipEssential.sleepTabs([1]);
    expect(activatePastEssential).not.toHaveBeenCalled();
    expect(createTabPastEssential).not.toHaveBeenCalled();
    expect(selectEmptyPastEssential).toHaveBeenCalledWith(1);
    expect(discardPastEssential).toHaveBeenCalledWith([1]);

    // A leftover tab in another folder or space must not be woken when Zen's
    // empty tab can take the selection.
    const activateLeftover = vi.fn(async () => undefined);
    const selectEmptyFirst = vi.fn(async () => true);
    const preferEmpty = createZenWorkspaceAdapter({
      getZenTabsApi: () => ({ selectEmptyTab: selectEmptyFirst }),
      browser: {
        queryTabs: async () => [
          { id: 1, windowId: 1, active: true },
          { id: 5, windowId: 1 },
        ],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: activateLeftover,
        createTab: async () => ({ id: 9, windowId: 1 }),
        removeTab: async () => undefined,
        reloadTab: async () => undefined,
        discardTabs: async () => undefined,
      },
    });
    await preferEmpty.sleepTabs([1]);
    expect(selectEmptyFirst).toHaveBeenCalledWith(1);
    expect(activateLeftover).not.toHaveBeenCalled();

    const createTab = vi.fn(async () => ({ id: 9, windowId: 1 }));
    const selectEmpty = vi.fn(async () => true);
    const discardAll = vi.fn(async () => undefined);
    const onlySleeping = createZenWorkspaceAdapter({
      getZenTabsApi: () => ({
        selectEmptyTab: selectEmpty,
      }),
      browser: {
        queryTabs: async () => [
          { id: 1, windowId: 1, active: true },
          { id: 2, windowId: 1 },
        ],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
        createTab,
        removeTab: async () => undefined,
        reloadTab: async () => undefined,
        discardTabs: discardAll,
      },
    });
    await onlySleeping.sleepTabs([1, 2]);
    expect(discardAll).toHaveBeenNthCalledWith(1, [2]);
    expect(createTab).not.toHaveBeenCalled();
    expect(selectEmpty).toHaveBeenCalledWith(1);
    expect(discardAll).toHaveBeenNthCalledWith(2, [1]);

    const unavailable = createZenWorkspaceAdapter({
      getZenTabsApi: () => undefined,
      browser: {
        queryTabs: async () => [],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
        createTab: async () => ({ id: 1, windowId: 1 }),
        removeTab: async () => undefined,
        reloadTab: async () => undefined,
        discardTabs: async () => {
          throw new Error("Sleep is not available in this browser");
        },
      },
    });
    await expect(unavailable.sleepTabs([1])).rejects.toThrow("Sleep is not available");
  });

  it("moves tabs into an existing folder of that name, else creates one", async () => {
    const moveTabsToFolder = vi.fn(async () => 1);
    const createFolder = vi.fn(async () => "new-folder");
    const listed = [tab({ id: 1, title: "One", workspaceId: "s1" })];
    const workspace = createZenWorkspaceAdapter({
      resolveAnchorTabId: async () => 1,
      getZenTabsApi: () => ({
        getAllTabs: async () => listed,
        getSpaces: async () => [{ id: "s1", name: "Work", isActive: true }],
        getCustomLabels: async () => ({}),
        listFolders: async () => [
          {
            id: "docs",
            name: "Docs",
            spaceId: "s1",
            spaceName: "Work",
            collapsed: false,
          },
        ],
        moveTabsToFolder,
        createFolder,
        activateTab: async () => true,
        switchSpace: async () => true,
        setLabel: async () => true,
        changeLabel: async () => true,
        getDebugInfo: async () => ({ ok: true }),
      }),
      browser: {
        queryTabs: async () => [{ id: 1, windowId: 1 }],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
        createTab: async () => ({ id: 1, windowId: 1 }),
        removeTab: async () => undefined,
        reloadTab: async () => undefined,
        discardTabs: async () => undefined,
      },
    });
    await workspace.groupTabs([1], "Docs");
    expect(moveTabsToFolder).toHaveBeenCalledWith([1], "docs");
    expect(createFolder).not.toHaveBeenCalled();
    await workspace.groupTabs([1], "New");
    expect(createFolder).toHaveBeenCalledWith("New", "s1", [], "", 1);
    expect(moveTabsToFolder).toHaveBeenCalledWith([1], "new-folder");
  });

  it("skips essentials and groups the rest by space", async () => {
    const moveTabsToFolder = vi.fn(async () => 1);
    const createFolder = vi.fn(async (name: string, spaceId: string) => `${spaceId}:${name}`);
    const workspace = createZenWorkspaceAdapter({
      resolveAnchorTabId: async () => 1,
      getZenTabsApi: () => ({
        getAllTabs: async () => [
          tab({ id: 1, title: "Docs", workspaceId: "s1" }),
          tab({ id: 2, title: "Google", essential: true, workspaceId: "s1" }),
          tab({ id: 3, title: "Mail", workspaceId: "s2" }),
        ],
        getSpaces: async () => [
          { id: "s1", name: "Work", isActive: true },
          { id: "s2", name: "Home", isActive: false },
        ],
        getCustomLabels: async () => ({}),
        listFolders: async () => [],
        moveTabsToFolder,
        createFolder,
        activateTab: async () => true,
        switchSpace: async () => true,
        setLabel: async () => true,
        changeLabel: async () => true,
        getDebugInfo: async () => ({ ok: true }),
      }),
      browser: {
        queryTabs: async () => [
          { id: 1, windowId: 1 },
          { id: 2, windowId: 1 },
          { id: 3, windowId: 1 },
        ],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
        createTab: async () => ({ id: 1, windowId: 1 }),
        removeTab: async () => undefined,
        reloadTab: async () => undefined,
        discardTabs: async () => undefined,
      },
    });
    await workspace.groupTabs([1, 2, 3], "Google 2");
    expect(createFolder).toHaveBeenCalledWith("Google 2", "s1", [], "", 1);
    expect(createFolder).toHaveBeenCalledWith("Google 2", "s2", [], "", 1);
    expect(moveTabsToFolder).toHaveBeenCalledWith([1], "s1:Google 2");
    expect(moveTabsToFolder).toHaveBeenCalledWith([3], "s2:Google 2");
    expect(moveTabsToFolder).not.toHaveBeenCalledWith(
      expect.arrayContaining([2]),
      expect.anything(),
    );
  });

  it("moves tabs into a named space, creating it when needed", async () => {
    const createSpace = vi.fn(async () => "space-new");
    const moveTabsToSpace = vi.fn(async () => 1);
    const workspace = createZenWorkspaceAdapter({
      resolveAnchorTabId: async () => 1,
      getZenTabsApi: () => ({
        getAllTabs: async () => [tab({ id: 1, title: "One" })],
        getSpaces: async () => [{ id: "s1", name: "Work", isActive: true }],
        getCustomLabels: async () => ({}),
        createSpace,
        moveTabsToSpace,
        activateTab: async () => true,
        switchSpace: async () => true,
        setLabel: async () => true,
        changeLabel: async () => true,
        getDebugInfo: async () => ({ ok: true }),
      }),
      browser: {
        queryTabs: async () => [{ id: 1, windowId: 1 }],
        getTab: async (tabId) => ({ id: tabId, windowId: 1 }),
        focusWindow: async () => undefined,
        activateTab: async () => undefined,
        createTab: async () => ({ id: 1, windowId: 1 }),
        removeTab: async () => undefined,
        reloadTab: async () => undefined,
        discardTabs: async () => undefined,
      },
    });
    await workspace.moveTabsToNamedSpace([1], "Work");
    expect(moveTabsToSpace).toHaveBeenCalledWith([1], "s1");
    expect(createSpace).not.toHaveBeenCalled();
    await workspace.moveTabsToNamedSpace([1], "Personal");
    expect(createSpace).toHaveBeenCalled();
    expect(moveTabsToSpace).toHaveBeenCalledWith([1], "space-new");
  });
});
