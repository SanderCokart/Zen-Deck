import { describe, expect, it } from "vitest";
import {
  fallbackSpaceName,
  forgetWindowName,
  moveTabsToNamedSpace,
  spacesFromWindows,
  switchSpace,
  type ChromeWindowBits,
  type SpaceNameStore,
} from "./window-spaces";

function names(initial: SpaceNameStore = {}) {
  let stored = { ...initial };
  return {
    loadNames: async () => ({ ...stored }),
    saveNames: async (next: SpaceNameStore) => {
      stored = { ...next };
    },
    snapshot: () => stored,
  };
}

const work: ChromeWindowBits = { id: 10, focused: true, type: "normal" };
const home: ChromeWindowBits = { id: 11, focused: false, type: "normal" };

describe("spacesFromWindows", () => {
  it("names unnamed windows in query order and marks the focused one active", () => {
    expect(spacesFromWindows([work, home])).toEqual([
      { id: "10", name: "Window 1", isActive: true },
      { id: "11", name: "Window 2", isActive: false },
    ]);
  });

  it("prefers a stored name over the fallback", () => {
    expect(spacesFromWindows([work, home], { "11": "Personal" })).toEqual([
      { id: "10", name: "Window 1", isActive: true },
      { id: "11", name: "Personal", isActive: false },
    ]);
  });
});

describe("fallbackSpaceName", () => {
  it("is one-based", () => {
    expect(fallbackSpaceName(0)).toBe("Window 1");
    expect(fallbackSpaceName(2)).toBe("Window 3");
  });
});

describe("switchSpace", () => {
  it("focuses the window whose id is the space id", async () => {
    const focused: number[] = [];
    await switchSpace("11", {
      updateWindow: async (id, info) => {
        if (info.focused) focused.push(id);
      },
    });
    expect(focused).toEqual([11]);
  });

  it("refuses a non-numeric space id", async () => {
    await expect(switchSpace("work")).rejects.toThrow("Could not switch space.");
  });
});

describe("moveTabsToNamedSpace", () => {
  it("moves into the window that already has that name", async () => {
    const moved: { tabIds: number[]; windowId: number }[] = [];
    await moveTabsToNamedSpace([4, 5], "Personal", {
      listWindows: async () => [work, home],
      ...names({ "11": "Personal" }),
      moveTabs: async (tabIds, windowId) => {
        moved.push({ tabIds, windowId });
      },
    });
    expect(moved).toEqual([{ tabIds: [4, 5], windowId: 11 }]);
  });

  it("creates a window, stores the name, and drops the leftover new tab", async () => {
    const store = names();
    const removed: number[] = [];
    await moveTabsToNamedSpace([4], "Research", {
      listWindows: async () => [work],
      ...store,
      createWindow: async () => ({ id: 20, tabs: [{ id: 99 }] }),
      moveTabs: async () => undefined,
      removeTab: async (tabId) => {
        removed.push(tabId);
      },
    });
    expect(store.snapshot()["20"]).toBe("Research");
    expect(removed).toEqual([99]);
  });
});

describe("forgetWindowName", () => {
  it("drops the stored name for a closed window", async () => {
    const store = names({ "11": "Personal", "10": "Work" });
    await forgetWindowName(11, store);
    expect(store.snapshot()).toEqual({ "10": "Work" });
  });
});
