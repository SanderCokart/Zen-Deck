import { describe, expect, it, vi } from "vitest";
import { createSnapshotComposer, tabInfoAt, toTabInfo, withCustomLabels } from "./snapshot";

describe("toTabInfo", () => {
  it("marks the anchor tab active and fills empty title and pending url", () => {
    const tab = {
      id: 4,
      windowId: 1,
      title: "",
      pendingUrl: "https://docs.example",
      favIconUrl: undefined,
      pinned: true,
      lastAccessed: 99,
    };
    expect(toTabInfo(tab, tab)).toEqual({
      id: 4,
      title: "Untitled",
      url: "https://docs.example",
      favIconUrl: "",
      windowId: 1,
      pinned: true,
      lastOpenedAt: 99,
      active: true,
    });
  });

  it("leaves other tabs inactive when the anchor is a different tab", () => {
    const tab = { id: 4, windowId: 1, title: "Docs", url: "https://docs.example" };
    expect(toTabInfo(tab, { id: 8 }).active).toBe(false);
  });
});

describe("withCustomLabels", () => {
  it("paints stored names onto matching tab ids", () => {
    const tab = {
      id: 4,
      title: "Docs",
      url: "https://docs.example",
      favIconUrl: "",
      windowId: 1,
    };
    expect(withCustomLabels([tab], [{ tabId: 4, value: "Handbook" }])).toEqual([
      { ...tab, customLabel: "Handbook" },
    ]);
  });

  it("leaves tabs without a stored name unchanged", () => {
    const tab = {
      id: 4,
      title: "Docs",
      url: "https://docs.example",
      favIconUrl: "",
      windowId: 1,
    };
    expect(withCustomLabels([tab], [{ tabId: 9, value: "Other" }])).toEqual([tab]);
  });
});

describe("tabInfoAt", () => {
  it("returns the snapshot row, including fields compose did not invent", () => {
    const row = {
      id: 4,
      title: "Docs",
      url: "https://docs.example",
      favIconUrl: "",
      windowId: 1,
      folderId: "12",
      folderName: "Work",
    };
    expect(tabInfoAt([row], 4)).toEqual(row);
    expect(tabInfoAt([row], 9)).toBeUndefined();
  });
});

describe("toTabInfo groups", () => {
  it("paints a Chrome tab group as a folder", () => {
    const tab = {
      id: 4,
      windowId: 1,
      title: "Docs",
      url: "https://docs.example",
      groupId: 12,
    };
    expect(toTabInfo(tab, tab, new Map([[12, "Work"]]))).toMatchObject({
      folderId: "12",
      folderName: "Work",
    });
  });
});

describe("createSnapshotComposer", () => {
  const tab = {
    id: 4,
    title: "Docs",
    url: "https://docs.example",
    favIconUrl: "",
    windowId: 1,
  };

  it("returns tabs with empty lists when nothing has provided sources", async () => {
    const snapshot = createSnapshotComposer();
    await expect(snapshot.compose([tab])).resolves.toEqual({
      tabs: [tab],
      spaces: [],
      timers: [],
      statuses: [],
      tags: [],
    });
    await expect(snapshot.getTodos([4])).resolves.toEqual([]);
    await expect(snapshot.getFolders()).resolves.toEqual([]);
  });

  it("asks list sources for the usable tab ids, not a copied snapshot", async () => {
    const getTimers = vi.fn(async () => [
      { timerId: "t1", tabId: 4, endAt: 99, originalLabel: "", title: "Docs", url: "" },
    ]);
    const getStatuses = vi.fn(async () => [{ tabId: 4, light: "red" as const }]);
    const getTags = vi.fn(async () => [{ tabId: 4, tagIds: ["later"] }]);
    const snapshot = createSnapshotComposer({
      getTimers,
      getStatuses,
      getTags,
    });

    const payload = await snapshot.compose([
      tab,
      { id: null, title: "Unknown", url: "", favIconUrl: "", windowId: 1 },
    ]);

    expect(getTimers).toHaveBeenCalledWith([4], []);
    expect(getStatuses).toHaveBeenCalledWith([4], []);
    expect(getTags).toHaveBeenCalledWith([4], []);
    expect(payload.timers).toHaveLength(1);
    expect(payload.statuses).toEqual([{ tabId: 4, light: "red" }]);
    expect(payload.tags).toEqual([{ tabId: 4, tagIds: ["later"] }]);
  });

  it("asks for an unloaded Deck tab's extras by its Deck id", async () => {
    const getStatuses = vi.fn(async () => [{ tabId: 0, domId: "d1", light: "green" as const }]);
    const snapshot = createSnapshotComposer({ getStatuses });
    const unloaded = {
      id: null,
      title: "Mail",
      url: "",
      favIconUrl: "",
      windowId: 1,
      domId: "d1",
      deckOwned: true,
    };
    const payload = await snapshot.compose([tab, unloaded]);
    expect(getStatuses).toHaveBeenCalledWith([4], ["d1"]);
    expect(payload.statuses).toEqual([{ tabId: 0, domId: "d1", light: "green" }]);
  });

  it("always reports no spaces, even on a window with tabs", async () => {
    const snapshot = createSnapshotComposer();
    await expect(snapshot.compose([tab])).resolves.toMatchObject({ spaces: [] });
  });

  it("paints provided labels onto the tab rows", async () => {
    const snapshot = createSnapshotComposer({
      getLabels: async () => [{ tabId: 4, value: "Handbook" }],
    });
    await expect(snapshot.compose([tab])).resolves.toMatchObject({
      tabs: [{ id: 4, customLabel: "Handbook" }],
    });
  });

  it("paints remembered MR/PR target branches onto the tab rows", async () => {
    const pr = {
      ...tab,
      title: "feat(registry): add @motionmart",
      url: "https://github.com/shadcn-ui/ui/pull/13069",
    };
    const snapshot = createSnapshotComposer({
      getTargetBranches: async () => ({
        "github.com/shadcn-ui/ui/pull_request/13069": { branch: "main", savedAt: 1 },
      }),
    });
    await expect(snapshot.compose([pr])).resolves.toMatchObject({
      tabs: [{ id: 4, forgeTargetBranch: "main" }],
    });
  });

  it("picks up lists provided after the composer exists", async () => {
    const snapshot = createSnapshotComposer();
    snapshot.provide({
      getTimers: async () => [
        { timerId: "t1", tabId: 4, endAt: 99, originalLabel: "", title: "Docs", url: "" },
      ],
      getTodos: async () => [{ tabId: 4, status: "todo" }],
    });

    await expect(snapshot.compose([tab])).resolves.toMatchObject({
      timers: [{ timerId: "t1", tabId: 4 }],
    });
    await expect(snapshot.getTodos([4])).resolves.toEqual([{ tabId: 4, status: "todo" }]);
  });
});
