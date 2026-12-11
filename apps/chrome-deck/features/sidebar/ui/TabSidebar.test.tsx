import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TabInfo } from "@browser-deck/deck/shared/messaging/protocol";
import { SPACE_HOVER_MS, TabSidebar } from "./TabSidebar";

const row = (domId: string, extra: Partial<TabInfo> = {}): TabInfo => ({
  id: null,
  domId,
  title: `Title ${domId}`,
  url: `https://x.test/${domId}`,
  favIconUrl: "",
  windowId: 1,
  ...extra,
});

/**
 * The test DOM has no `ondragstart`-style properties, so Preact listens for
 * the prop's own casing there ("DragStart"); a browser gets "dragstart".
 */
function dragEvent(name: "dragstart" | "dragover" | "drop"): string {
  if (`on${name}` in document.createElement("li")) return name;
  return { dragstart: "DragStart", dragover: "DragOver", drop: "Drop" }[name];
}

/**
 * The divider decides the section by side: above the line pins, below it
 * unpins. The test DOM's rect is all zeroes, so clientY −1 is above its
 * middle and 1 is below.
 */
const dividerEl = (root: HTMLElement) =>
  root.querySelector<HTMLElement>('[data-testid="cd-divider"]')!;

async function dividerEvent(
  root: HTMLElement,
  name: "dragover" | "drop",
  side: "above" | "below",
) {
  await act(async () => {
    dividerEl(root).dispatchEvent(
      new MouseEvent(dragEvent(name), {
        bubbles: true,
        cancelable: true,
        clientY: side === "above" ? -1 : 1,
      }),
    );
  });
}

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) render(null, root);
  root?.remove();
  root = undefined;
});

async function mount(tabs: TabInfo[], timers: unknown[] = []) {
  const sent: Record<string, unknown>[] = [];
  const folderRows: Record<string, unknown>[] = [
    { id: "f1", name: "Work", spaceId: "s1", spaceName: "Default", collapsed: false },
  ];
  const spaceRows: Record<string, unknown>[] = [
    { id: "s1", name: "Default", isActive: true },
    { id: "s2", name: "Home", icon: "🏠", isActive: false },
  ];
  const sendMessage = vi.fn(async (message: Record<string, unknown>) => {
    sent.push(message);
    switch (message.type) {
      case "getTabs":
        return tabs;
      case "getFolders":
        return folderRows;
      case "createDeckFolder":
        return { id: "f-new" };
      case "getSnapshot":
        return { tabs, spaces: [], timers, statuses: [], tags: [] };
      case "getTodos":
        return [];
      case "getSpaces":
        return spaceRows;
      default:
        return undefined;
    }
  });
  const listeners: ((message: unknown) => void)[] = [];
  const bookmarkCreates: Record<string, unknown>[] = [];
  const restoredSessions: string[] = [];
  Object.assign(globalThis, {
    browser: {
      runtime: {
        sendMessage,
        onMessage: {
          addListener: vi.fn((listener: (message: unknown) => void) => listeners.push(listener)),
          removeListener: vi.fn(),
        },
      },
      windows: {
        getCurrent: async () => ({ id: 1 }),
      },
      tabs: {
        create: vi.fn(async () => ({ id: 99 })),
      },
      bookmarks: {
        getTree: async () => [{ children: [{ id: "1", title: "Bookmarks bar", children: [] }] }],
        create: vi.fn(async (node: Record<string, unknown>) => {
          bookmarkCreates.push(node);
          return { id: node.parentId === "1" ? "new-folder" : `bm-${bookmarkCreates.length}`, ...node };
        }),
      },
      sessions: {
        getRecentlyClosed: async () => [{ tab: { sessionId: "sess-1" } }],
        restore: vi.fn(async (sessionId: string) => {
          restoredSessions.push(sessionId);
        }),
      },
    },
  });
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  root = document.createElement("div");
  document.body.appendChild(root);
  await act(async () => {
    render(<TabSidebar />, root!);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const notify = async () => {
    await act(async () => {
      for (const listener of listeners) listener({ type: "snapshotChanged" });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };
  /** Swaps the listed tabs, as a space switch does, and tells the sidebar. */
  const showTabs = async (next: TabInfo[]) => {
    tabs.splice(0, tabs.length, ...next);
    await notify();
  };
  const showSpaces = async (next: Record<string, unknown>[]) => {
    spaceRows.splice(0, spaceRows.length, ...next);
    await notify();
  };
  const showFolders = async (next: Record<string, unknown>[]) => {
    folderRows.splice(0, folderRows.length, ...next);
    await notify();
  };
  return { root, sent, showTabs, showSpaces, showFolders, bookmarkCreates, restoredSessions };
}

describe("TabSidebar", () => {
  it("lists pins, folders and normal tabs, unloaded ones dimmed, and nothing else", async () => {
    const { root } = await mount([
      row("p", { pinned: true }),
      row("pf", { pinned: true, folderId: "f1" }),
      row("n", { id: 7, active: true, loaded: true }),
      row("u", { loaded: false }),
    ]);
    const text = root.textContent ?? "";
    for (const title of ["Title p", "Title pf", "Title n", "Title u", "Work", "New Tab", "Default"]) {
      expect(text).toContain(title);
    }
    expect(root.querySelector("input")).toBeNull();
    const unloaded = [...root.querySelectorAll(".cd-row")].find((el) => el.textContent?.includes("Title u"));
    expect(unloaded?.getAttribute("data-unloaded")).toBe("true");
  });

  it("a click opens by Deck id; × on a normal tab closes it", async () => {
    const { root, sent } = await mount([row("n", { id: 7 })]);
    const rowEl = [...root.querySelectorAll<HTMLElement>(".cd-row")].find((el) => el.textContent?.includes("Title n"))!;
    await act(async () => rowEl.click());
    expect(sent).toContainEqual({ type: "switchTab", domId: "n", tabId: 7, senderWindowId: undefined });
    await act(async () => rowEl.querySelector<HTMLButtonElement>(".cd-close")!.click());
    expect(sent.some((message) => message.type === "closeDeckTabs")).toBe(true);
  });

  it("a pin row's hover button wears the unload icon; a normal row's wears ×", async () => {
    const { root } = await mount([
      row("p", { pinned: true, loaded: true }),
      row("n", { id: 7 }),
    ]);
    const pinButton = findRow(root, "p").querySelector(".cd-close")!;
    const normalButton = findRow(root, "n").querySelector(".cd-close")!;
    expect(pinButton.getAttribute("aria-label")).toBe("Unload tab");
    expect(pinButton.querySelector("circle")).not.toBeNull();
    expect(normalButton.querySelector("circle")).toBeNull();
    expect(normalButton.getAttribute("aria-label")).toBe("Close tab");
  });

  it("right-click opens the shared tab menu, with Pin", async () => {
    const { root, sent } = await mount([row("n", { id: 7 })]);
    const rowEl = [...root.querySelectorAll<HTMLElement>(".cd-row")].find((el) => el.textContent?.includes("Title n"))!;
    await act(async () => {
      rowEl.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 }));
    });
    expect(root.querySelector('[data-testid="zen-tab-context-menu"]')).not.toBeNull();
    await act(async () => root.querySelector<HTMLButtonElement>('[data-testid="zen-pin-tab-menu"]')!.click());
    expect(sent).toContainEqual(expect.objectContaining({ type: "setDeckTabsPinned", ids: ["n"], pinned: true }));
  });

  it("dragging a normal tab: dropping above the divider line pins it, with no drop areas appearing", async () => {
    const { root, sent } = await mount([row("n1"), row("n2")]);
    const rowEl = [...root.querySelectorAll<HTMLElement>(".cd-row")].find((el) => el.textContent?.includes("Title n2"))!;
    await act(async () => {
      rowEl.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    expect(root.querySelector(".cd-pin-zone")).toBeNull();
    await dividerEvent(root, "dragover", "above");
    expect(dividerEl(root).getAttribute("data-over")).toBe("pin");
    await dividerEvent(root, "drop", "above");
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "arrangeDeckTabs", pinned: ["n2"], normal: ["n1"] }),
    );
  });

  it("dragging a pin: dropping below the divider line unpins it", async () => {
    const { root, sent } = await mount([row("p", { pinned: true }), row("n1")]);
    const pinEl = [...root.querySelectorAll<HTMLElement>(".cd-row")].find((el) => el.textContent?.includes("Title p"))!;
    await act(async () => {
      pinEl.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    expect(root.querySelector(".cd-pin-zone")).toBeNull();
    await dividerEvent(root, "dragover", "below");
    expect(dividerEl(root).getAttribute("data-over")).toBe("normal");
    await dividerEvent(root, "drop", "below");
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "arrangeDeckTabs", pinned: [], normal: ["p", "n1"] }),
    );
  });

  it("dropping on the New Tab row (dead space below the line) unpins, by side of the line", async () => {
    const { root, sent } = await mount([row("p", { pinned: true }), row("n1")]);
    const pinEl = [...root.querySelectorAll<HTMLElement>(".cd-row")].find((el) =>
      el.textContent?.includes("Title p"),
    )!;
    await act(async () => {
      pinEl.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    // Below the line the divider shows as the target; no block overlays the list.
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-new-tab")!
        .dispatchEvent(
          new MouseEvent(dragEvent("dragover"), { bubbles: true, cancelable: true, clientY: 1 }),
        );
    });
    expect(dividerEl(root).getAttribute("data-over")).toBe("normal");
    expect(root.querySelector(".cd-divider-block")).toBeNull();
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-new-tab")!
        .dispatchEvent(
          new MouseEvent(dragEvent("drop"), { bubbles: true, cancelable: true, clientY: 1 }),
        );
    });
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "arrangeDeckTabs", pinned: [], normal: ["p", "n1"] }),
    );
  });

  it("dropping on the space name (where essentials would sit) makes the tab an essential", async () => {
    const { root, sent } = await mount([row("n1")]);
    await act(async () => {
      root
        .querySelector<HTMLElement>("li.cd-row")!
        .dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-space-name")!
        .dispatchEvent(
          new MouseEvent(dragEvent("dragover"), { bubbles: true, cancelable: true, clientY: -1 }),
        );
    });
    // Hovering the area made the essentials pseudo-space appear.
    expect(root.querySelector('[data-testid="cd-essential-slot"]')).not.toBeNull();
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-space-name")!
        .dispatchEvent(
          new MouseEvent(dragEvent("drop"), { bubbles: true, cancelable: true, clientY: -1 }),
        );
    });
    expect(sent).toContainEqual(expect.objectContaining({ type: "placeDeckEssential", id: "n1" }));
  });

  it("the space bar: a dot or the icon per space, switch on click, + adds one", async () => {
    const { root, sent } = await mount([row("n1")]);
    const buttons = [...root.querySelectorAll<HTMLElement>('[data-testid="cd-space"]')];
    expect(buttons).toHaveLength(2);
    expect(buttons[0]!.querySelector(".cd-space-dot")).not.toBeNull();
    expect(buttons[1]!.textContent).toBe("🏠");
    await act(async () => buttons[1]!.click());
    expect(sent).toContainEqual({ type: "switchSpace", spaceId: "s2" });
    await act(async () => root.querySelector<HTMLElement>('[data-testid="cd-space-add"]')!.click());
    const input = root.querySelector<HTMLInputElement>(".zs-dialog-field")!;
    expect(input.value).toBe("Space 3");
    await act(async () => {
      input.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(sent).toContainEqual({ type: "createDeckSpace", name: "Space 3" });
  });

  it("right-click on a space: change icon, rename, delete", async () => {
    const { root } = await mount([row("n1")]);
    const space = root.querySelector<HTMLElement>('[data-testid="cd-space"]')!;
    await act(async () => {
      space.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    });
    const menu = root.querySelector('[data-testid="cd-space-menu"]')!;
    expect(menu.textContent).toContain("Change icon");
    expect(menu.textContent).toContain("Rename");
    expect(menu.textContent).toContain("Delete space");
  });

  it("dragging a tab: the essential slot only appears while hovering the essentials area; dropping there makes it one", async () => {
    const { root, sent } = await mount([row("p", { pinned: true }), row("n1")]);
    expect(root.querySelector('[data-testid="cd-essential-slot"]')).toBeNull();
    const rowEl = [...root.querySelectorAll<HTMLElement>(".cd-row")].find((el) => el.textContent?.includes("Title n1"))!;
    await act(async () => {
      rowEl.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    // Merely starting the drag shows nothing (no layout shift) — not even the grid.
    expect(root.querySelector('[data-testid="cd-essential-slot"]')).toBeNull();
    expect(root.querySelector('[data-testid="cd-essentials"]')).toBeNull();
    await dividerEvent(root, "dragover", "above");
    expect(root.querySelector('[data-testid="cd-essential-slot"]')).toBeNull();
    // Hovering where essentials live (over the space name) makes the pseudo-space.
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-space-name")!
        .dispatchEvent(new Event(dragEvent("dragover"), { bubbles: true, cancelable: true }));
    });
    const slot = root.querySelector<HTMLElement>('[data-testid="cd-essential-slot"]')!;
    expect(slot).not.toBeNull();
    expect(slot.getAttribute("data-hot")).toBe("true");
    await act(async () => {
      slot.dispatchEvent(new Event(dragEvent("drop"), { bubbles: true, cancelable: true }));
    });
    expect(sent).toContainEqual(expect.objectContaining({ type: "placeDeckEssential", id: "n1" }));
  });

  it("a tab held over another space's icon switches there; let go on it, it moves there", async () => {
    const { root, sent } = await mount([row("n1"), row("n2")]);
    const rowEl = [...root.querySelectorAll<HTMLElement>(".cd-row")].find((el) => el.textContent?.includes("Title n1"))!;
    await act(async () => {
      rowEl.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    const home = root.querySelectorAll<HTMLElement>('[data-testid="cd-space"]')[1]!;
    vi.useFakeTimers();
    try {
      await act(async () => {
        home.dispatchEvent(new Event(dragEvent("dragover"), { bubbles: true, cancelable: true }));
      });
      expect(home.getAttribute("data-hot")).toBe("true");
      expect(sent).not.toContainEqual({ type: "switchSpace", spaceId: "s2" });
      await act(async () => {
        vi.advanceTimersByTime(SPACE_HOVER_MS);
      });
      expect(sent).toContainEqual({ type: "switchSpace", spaceId: "s2" });
    } finally {
      vi.useRealTimers();
    }
    await act(async () => {
      home.dispatchEvent(new Event(dragEvent("drop"), { bubbles: true, cancelable: true }));
    });
    expect(sent).toContainEqual({ type: "moveDeckTabsToSpace", ids: ["n1"], spaceId: "s2" });
  });

  it("a tab brought over from another space can land above or below the line", async () => {
    const { root, sent, showTabs } = await mount([row("n1")]);
    const rowEl = root.querySelector<HTMLElement>("li.cd-row")!;
    await act(async () => {
      rowEl.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    await showTabs([row("p", { pinned: true }), row("m1")]);
    await dividerEvent(root, "drop", "above");
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "arrangeDeckTabs", pinned: ["p", "n1"], normal: ["m1"] }),
    );
  });

  it("with no essentials, the slot spans the row and says what it is for", async () => {
    const { root } = await mount([row("n1")]);
    await act(async () => {
      root.querySelector<HTMLElement>("li.cd-row")!.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-space-name")!
        .dispatchEvent(new Event(dragEvent("dragover"), { bubbles: true, cancelable: true }));
    });
    const grid = root.querySelector<HTMLElement>('[data-testid="cd-essentials"]')!;
    expect(grid.style.gridTemplateColumns).toContain("repeat(1");
    expect(root.querySelector('[data-testid="cd-essential-slot"]')?.textContent).toContain(
      "Drop to add to essentials",
    );
  });

  it("a folder dropped on another space's icon moves there", async () => {
    const { root, sent } = await mount([row("pf", { pinned: true, folderId: "f1" })]);
    const head = root.querySelector<HTMLElement>(".cd-folder-head")!;
    await act(async () => {
      head.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    const home = root.querySelectorAll<HTMLElement>('[data-testid="cd-space"]')[1]!;
    await act(async () => {
      home.dispatchEvent(new Event(dragEvent("dragover"), { bubbles: true, cancelable: true }));
    });
    await act(async () => {
      home.dispatchEvent(new Event(dragEvent("drop"), { bubbles: true, cancelable: true }));
    });
    expect(sent).toContainEqual({ type: "moveDeckFolderToSpace", id: "f1", spaceId: "s2" });
  });

  const findRow = (root: HTMLElement, domId: string) =>
    [...root.querySelectorAll<HTMLElement>(".cd-row")].find((el) =>
      el.textContent?.includes(`Title ${domId}`),
    )!;

  const modifiedClick = async (el: HTMLElement, init: MouseEventInit) => {
    await act(async () => {
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init }));
    });
  };

  it("ctrl-click picks a tab without opening it; ctrl-click again drops it", async () => {
    const { root, sent } = await mount([row("n1"), row("n2")]);
    const first = findRow(root, "n1");
    await modifiedClick(first, { ctrlKey: true });
    expect(first.getAttribute("data-picked")).toBe("true");
    expect(sent.some((message) => message.type === "switchTab")).toBe(false);
    await modifiedClick(first, { ctrlKey: true });
    expect(first.getAttribute("data-picked")).toBeNull();
  });

  it("shift-click picks the range from the last ctrl-clicked tab and opens the clicked tab; a plain click then clears and opens", async () => {
    const { root, sent } = await mount([row("n1"), row("n2"), row("n3")]);
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    await modifiedClick(findRow(root, "n3"), { shiftKey: true });
    for (const domId of ["n1", "n2", "n3"]) {
      expect(findRow(root, domId).getAttribute("data-picked")).toBe("true");
    }
    // The shift-clicked tab opens (and becomes the active one) without clearing the range.
    expect(sent).toContainEqual(expect.objectContaining({ type: "switchTab", domId: "n3" }));
    await act(async () => findRow(root, "n2").click());
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "switchTab", domId: "n2" }),
    );
    expect(findRow(root, "n1").getAttribute("data-picked")).toBeNull();
  });

  it("right-clicking a picked tab offers bulk pin for the whole pick", async () => {
    const { root, sent } = await mount([row("n1"), row("n2"), row("n3")]);
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    await modifiedClick(findRow(root, "n3"), { shiftKey: true });
    await act(async () => {
      findRow(root, "n2").dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 }),
      );
    });
    expect(root.querySelector('[data-testid="zen-pin-tab-menu"]')).toBeNull();
    await act(async () =>
      root.querySelector<HTMLButtonElement>('[data-testid="zen-pin-tabs-menu"]')!.click(),
    );
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "setDeckTabsPinned", ids: ["n1", "n2", "n3"], pinned: true }),
    );
  });

  it("bulk Close closes picked normal tabs and removes picked pins outright", async () => {
    const { root, sent } = await mount([row("p", { pinned: true }), row("n1"), row("n2")]);
    await modifiedClick(findRow(root, "p"), { ctrlKey: true });
    await modifiedClick(findRow(root, "n1"), { shiftKey: true });
    await act(async () => {
      findRow(root, "n1").dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 }),
      );
    });
    await act(async () =>
      root.querySelector<HTMLButtonElement>('[data-testid="zen-close-tabs-menu"]')!.click(),
    );
    expect(sent).toContainEqual(expect.objectContaining({ type: "removeDeckTabs", ids: ["p"] }));
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "closeDeckTabs", ids: ["n1"] }),
    );
    expect(findRow(root, "n2").getAttribute("data-picked")).toBeNull();
  });

  it("right-clicking a tab outside the pick drops the pick and menus only that tab", async () => {
    const { root } = await mount([row("n1"), row("n2")]);
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    await act(async () => {
      findRow(root, "n2").dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 }),
      );
    });
    expect(root.querySelector('[data-testid="zen-pin-tab-menu"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="zen-pin-tabs-menu"]')).toBeNull();
    expect(findRow(root, "n1").getAttribute("data-picked")).toBeNull();
  });

  it("opening a tab anchors it: a later shift-click ranges only between the two", async () => {
    const { root } = await mount([
      row("e", { essential: true, pinned: true }),
      row("n1"),
      row("n2"),
      row("n3"),
    ]);
    const essentials = root.querySelector(".cd-essential")!;
    await act(async () => findRow(root, "n2").click());
    await modifiedClick(findRow(root, "n3"), { shiftKey: true });
    expect(findRow(root, "n2").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n3").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n1").getAttribute("data-picked")).toBeNull();
    expect(essentials.getAttribute("data-picked")).toBeNull();
  });

  it("shift-click with nothing clicked yet picks just that tab, not everything above it", async () => {
    const { root } = await mount([row("n1"), row("n2"), row("n3")]);
    await modifiedClick(findRow(root, "n3"), { shiftKey: true });
    expect(findRow(root, "n3").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n1").getAttribute("data-picked")).toBeNull();
    expect(findRow(root, "n2").getAttribute("data-picked")).toBeNull();
  });

  it("the active tab stays picked: ctrl-clicking another tab picks both, ctrl-clicking the active one away opens the topmost remaining pick", async () => {
    const { root, sent } = await mount([
      row("n1"),
      row("n2", { active: true, id: 2 }),
      row("n3"),
    ]);
    await modifiedClick(findRow(root, "n3"), { ctrlKey: true });
    expect(findRow(root, "n2").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n3").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n1").getAttribute("data-picked")).toBeNull();
    expect(sent.some((message) => message.type === "switchTab")).toBe(false);
    await modifiedClick(findRow(root, "n2"), { ctrlKey: true });
    expect(findRow(root, "n2").getAttribute("data-picked")).toBeNull();
    expect(findRow(root, "n3").getAttribute("data-picked")).toBe("true");
    expect(sent).toContainEqual(expect.objectContaining({ type: "switchTab", domId: "n3" }));
  });

  it("ctrl-clicking the only picked active tab does not drop it", async () => {
    const { root, sent } = await mount([row("n1", { active: true, id: 1 }), row("n2")]);
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    expect(findRow(root, "n1").getAttribute("data-picked")).toBe("true");
    expect(sent.some((message) => message.type === "switchTab")).toBe(false);
    expect(findRow(root, "n2").getAttribute("data-picked")).toBeNull();
  });

  it("ctrl-clicking an essential tile picks it without opening it", async () => {
    const { root, sent } = await mount([
      row("e", { essential: true, pinned: true }),
      row("n1"),
    ]);
    const tile = root.querySelector<HTMLElement>(".cd-essential")!;
    await modifiedClick(tile, { ctrlKey: true });
    expect(tile.getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n1").getAttribute("data-picked")).toBeNull();
    expect(sent.some((message) => message.type === "switchTab")).toBe(false);
  });

  it("shift-clicking from a picked essential picks the range down from it", async () => {
    const { root } = await mount([
      row("e", { essential: true }),
      row("p1", { pinned: true }),
      row("n1"),
      row("n2"),
    ]);
    await modifiedClick(root.querySelector<HTMLElement>(".cd-essential")!, { ctrlKey: true });
    await modifiedClick(findRow(root, "n1"), { shiftKey: true });
    expect(root.querySelector(".cd-essential")?.getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "p1").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n1").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n2").getAttribute("data-picked")).toBeNull();
  });

  it("bulk Close with an essential picked deletes it and closes the normal tab", async () => {
    const { root, sent } = await mount([
      row("e", { essential: true }),
      row("p1", { pinned: true }),
      row("n1"),
    ]);
    await modifiedClick(root.querySelector<HTMLElement>(".cd-essential")!, { ctrlKey: true });
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-essential")!
        .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 }));
    });
    await act(async () =>
      root.querySelector<HTMLButtonElement>('[data-testid="zen-close-tabs-menu"]')!.click(),
    );
    expect(sent).toContainEqual(expect.objectContaining({ type: "removeDeckTabs", ids: ["e"] }));
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "closeDeckTabs", ids: ["n1"] }),
    );
  });

  it("right-clicking a single essential offers Move to folder", async () => {
    const { root, sent } = await mount([row("e", { essential: true, id: 9 }), row("n1")]);
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-essential")!
        .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 }));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const move = [...root.querySelectorAll<HTMLButtonElement>("[role='menuitem']")].find((el) =>
      el.textContent?.includes("Move to folder"),
    )!;
    expect(move).toBeTruthy();
    await act(async () => move.click());
    const folderItem = [
      ...root.querySelectorAll<HTMLButtonElement>("[data-testid='zen-tab-folder-menu'] [role='menuitem']"),
    ].find((el) => el.textContent?.includes("Work"))!;
    expect(folderItem).toBeTruthy();
    await act(async () => folderItem.click());
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "moveDeckTabsToFolder", ids: ["e"], folderId: "f1" }),
    );
  });

  it("dragging a block picked from an essential tile to the tabs area unpins the block", async () => {
    const { root, sent } = await mount([
      row("e", { essential: true }),
      row("p1", { pinned: true }),
      row("n1"),
    ]);
    await modifiedClick(root.querySelector<HTMLElement>(".cd-essential")!, { ctrlKey: true });
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-essential")!
        .dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    await dividerEvent(root, "drop", "below");
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "arrangeDeckTabs", pinned: ["p1"], normal: ["e", "n1"] }),
    );
  });

  it("dragging a picked row drags the whole pick: dropping above the divider pins them all", async () => {
    const { root, sent } = await mount([row("n1"), row("n2"), row("n3")]);
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    await modifiedClick(findRow(root, "n2"), { shiftKey: true });
    await act(async () => {
      findRow(root, "n2").dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    expect(findRow(root, "n1").getAttribute("data-dragging")).toBe("true");
    expect(findRow(root, "n3").getAttribute("data-dragging")).toBeNull();
    await dividerEvent(root, "drop", "above");
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "arrangeDeckTabs", pinned: ["n1", "n2"], normal: ["n3"] }),
    );
  });

  it("dragging a picked block onto a folder header files every picked tab there", async () => {
    const { root, sent } = await mount([
      row("p", { pinned: true }),
      row("n1"),
      row("n2"),
    ]);
    await modifiedClick(findRow(root, "p"), { ctrlKey: true });
    await modifiedClick(findRow(root, "n1"), { shiftKey: true });
    await act(async () => {
      findRow(root, "n1").dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    const head = root.querySelector<HTMLElement>(".cd-folder-head")!;
    await act(async () => {
      head.dispatchEvent(new Event(dragEvent("drop"), { bubbles: true, cancelable: true }));
    });
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "moveDeckTabsToFolder", ids: ["p", "n1"], folderId: "f1" }),
    );
  });

  it("letting go of a picked block on a space icon moves every picked tab there", async () => {
    const { root, sent } = await mount([row("n1"), row("n2"), row("n3")]);
    await modifiedClick(findRow(root, "n2"), { ctrlKey: true });
    await modifiedClick(findRow(root, "n3"), { shiftKey: true });
    await act(async () => {
      findRow(root, "n3").dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    const home = root.querySelectorAll<HTMLElement>('[data-testid="cd-space"]')[1]!;
    await act(async () => {
      home.dispatchEvent(new Event(dragEvent("drop"), { bubbles: true, cancelable: true }));
    });
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "moveDeckTabsToSpace", ids: ["n2", "n3"], spaceId: "s2" }),
    );
  });

  it("dragging an essential: the divider line takes both sides, no areas appear", async () => {
    const { root } = await mount([
      row("e1", { essential: true }),
      row("p1", { pinned: true }),
      row("n1"),
    ]);
    const tile = root.querySelector<HTMLElement>(".cd-essential")!;
    await act(async () => {
      tile.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    expect(root.querySelector(".cd-pin-zone")).toBeNull();
    await dividerEvent(root, "dragover", "above");
    expect(dividerEl(root).getAttribute("data-over")).toBe("pin");
    await dividerEvent(root, "dragover", "below");
    expect(dividerEl(root).getAttribute("data-over")).toBe("normal");
  });

  it("dropping an essential below the divider line makes it the first normal tab", async () => {
    const { root, sent } = await mount([
      row("e1", { essential: true }),
      row("p1", { pinned: true }),
      row("n1"),
    ]);
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-essential")!
        .dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    await dividerEvent(root, "drop", "below");
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "arrangeDeckTabs", pinned: ["p1"], normal: ["e1", "n1"] }),
    );
  });

  it("a second essential dragged out after the first still moves, to either area", async () => {
    const { root, sent, showTabs } = await mount([
      row("e1", { essential: true }),
      row("e2", { essential: true }),
      row("p1", { pinned: true }),
      row("n1"),
    ]);
    const tile = (index: number) => root.querySelectorAll<HTMLElement>(".cd-essential")[index]!;
    // First essential out, to the pins.
    await act(async () => {
      tile(0).dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    await dividerEvent(root, "drop", "above");
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "arrangeDeckTabs", pinned: ["p1", "e1"], normal: ["n1"] }),
    );
    // As the snapshot then reads: e1 a pin, e2 the only essential left.
    await showTabs([
      row("e2", { essential: true }),
      row("p1", { pinned: true }),
      row("e1", { pinned: true }),
      row("n1"),
    ]);
    await act(async () => {
      tile(0).dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    await dividerEvent(root, "drop", "below");
    expect(sent).toContainEqual(
      expect.objectContaining({
        type: "arrangeDeckTabs",
        pinned: ["p1", "e1"],
        normal: ["e2", "n1"],
      }),
    );
  });

  it("Clear at the divider removes every unpinned tab and leaves pins, folders and essentials", async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    try {
      const { root, sent } = await mount([
        row("e", { essential: true }),
        row("p", { pinned: true }),
        row("pf", { pinned: true, folderId: "f1" }),
        row("n1"),
        row("n2"),
      ]);
      await act(async () =>
        root.querySelector<HTMLButtonElement>('[data-testid="cd-clear-tabs"]')!.click(),
      );
      expect(confirm).toHaveBeenCalledWith(expect.stringContaining("2 unpinned tabs"));
      expect(sent).toContainEqual(
        expect.objectContaining({ type: "removeDeckTabs", ids: ["n1", "n2"] }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("no Clear button when there is nothing below the line to clear", async () => {
    const { root } = await mount([row("p", { pinned: true }), row("pf", { pinned: true, folderId: "f1" })]);
    expect(root.querySelector('[data-testid="cd-clear-tabs"]')).toBeNull();
  });

  it("declining the Clear confirm keeps every tab", async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    try {
      const { root, sent } = await mount([row("n1")]);
      await act(async () =>
        root.querySelector<HTMLButtonElement>('[data-testid="cd-clear-tabs"]')!.click(),
      );
      expect(sent.some((message) => message.type === "removeDeckTabs")).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  const openSidebarMenu = async (root: HTMLElement) => {
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-tail")!
        .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 }));
    });
    return root.querySelector<HTMLElement>('[data-testid="cd-sidebar-menu"]')!;
  };

  const menuItem = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('[data-testid="cd-sidebar-menu"] button')].find(
      (el) => el.textContent?.trim() === label,
    )!;

  /** Types into the open text prompt and submits it, letting the async work settle. */
  const submitTextPrompt = async (root: HTMLElement, value: string) => {
    const input = root.querySelector<HTMLInputElement>(".zs-dialog-field")!;
    await act(async () => {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      input.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };

  it("right-clicking the sidebar background opens its menu, in order, with dividers", async () => {
    const { root } = await mount([row("n1")]);
    const menu = await openSidebarMenu(root);
    const labels = [...menu.querySelectorAll("button")].map((el) => el.textContent?.trim());
    expect(labels).toEqual([
      "Close sidebar",
      "New tab",
      "New folder",
      "Reload selected tabs",
      "Bookmark selected tabs",
      "Select all tabs",
      "Reopen closed tab",
    ]);
    expect(menu.querySelectorAll('[role="separator"]')).toHaveLength(2);
    // Nothing picked: reload and bookmark have nothing to act on.
    expect(menuItem(root, "Reload selected tabs").disabled).toBe(true);
    expect(menuItem(root, "Bookmark selected tabs").disabled).toBe(true);
  });

  it("right-clicking a row still opens the tab menu, not the sidebar menu", async () => {
    const { root } = await mount([row("n1")]);
    await act(async () => {
      findRow(root, "n1").dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 }),
      );
    });
    expect(root.querySelector('[data-testid="cd-sidebar-menu"]')).toBeNull();
    expect(root.querySelector('[data-testid="zen-tab-context-menu"]')).not.toBeNull();
  });

  it("sidebar menu: Select all picks every row, then Reload and Bookmark act on the pick", async () => {
    const { root, sent, bookmarkCreates } = await mount([
      row("n1", { id: 7 }),
      row("n2", { id: 8 }),
    ]);
    await openSidebarMenu(root);
    await act(async () => menuItem(root, "Select all tabs").click());
    expect(findRow(root, "n1").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n2").getAttribute("data-picked")).toBe("true");

    await openSidebarMenu(root);
    await act(async () => menuItem(root, "Reload selected tabs").click());
    expect(sent).toContainEqual(expect.objectContaining({ type: "reloadTabs", tabIds: [7, 8] }));

    await openSidebarMenu(root);
    await act(async () => menuItem(root, "Bookmark selected tabs").click());
    await submitTextPrompt(root, "Trips");
    expect(bookmarkCreates[0]).toEqual(expect.objectContaining({ parentId: "1", title: "Trips" }));
    expect(bookmarkCreates.slice(1)).toEqual([
      expect.objectContaining({ parentId: "new-folder", title: "Title n1", url: "https://x.test/n1" }),
      expect.objectContaining({ parentId: "new-folder", title: "Title n2", url: "https://x.test/n2" }),
    ]);
  });

  it("sidebar menu: New folder takes the section of the side it was clicked on", async () => {
    const { root, sent } = await mount([row("n1")]);
    const createFolder = async (name: string) => {
      const input = root.querySelector<HTMLInputElement>(".zs-dialog-field")!;
      await act(async () => {
        input.value = name;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => {
        input.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };
    // Above the divider (clientY -1 against the zero-height test rect): pinned.
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-space-name")!
        .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: -1 }));
    });
    await act(async () => menuItem(root, "New folder").click());
    await createFolder("Above");
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "createDeckFolder", name: "Above", pinned: true }),
    );
    // Below the divider: a normal folder.
    await act(async () => {
      root
        .querySelector<HTMLElement>(".cd-tail")!
        .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 1 }));
    });
    await act(async () => menuItem(root, "New folder").click());
    await createFolder("Below");
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "createDeckFolder", name: "Below", pinned: false }),
    );
  });

  it("sidebar menu: New folder asks for a name and creates the folder", async () => {
    const { root, sent } = await mount([row("n1")]);
    await openSidebarMenu(root);
    await act(async () => menuItem(root, "New folder").click());
    const input = root.querySelector<HTMLInputElement>(".zs-dialog-field")!;
    await act(async () => {
      input.value = "Trips";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      input.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(sent).toContainEqual(expect.objectContaining({ type: "createDeckFolder", name: "Trips" }));
  });

  it("sidebar menu: Reopen closed tab asks Deck for its last closed tab", async () => {
    const { root, sent } = await mount([row("n1")]);
    await openSidebarMenu(root);
    await act(async () => {
      menuItem(root, "Reopen closed tab").click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(sent).toContainEqual(expect.objectContaining({ type: "reopenClosedDeckTab" }));
  });

  it("sidebar menu: Close sidebar closes the panel page", async () => {
    const close = vi.spyOn(window, "close").mockImplementation(() => {});
    try {
      const { root } = await mount([row("n1")]);
      await openSidebarMenu(root);
      await act(async () => menuItem(root, "Close sidebar").click());
      expect(close).toHaveBeenCalled();
    } finally {
      close.mockRestore();
    }
  });

  it("clicking empty space below the tabs clears the pick", async () => {
    const { root, sent } = await mount([row("n1"), row("n2")]);
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    expect(findRow(root, "n1").getAttribute("data-picked")).toBe("true");
    await act(async () => root.querySelector<HTMLElement>(".cd-tail")!.click());
    expect(findRow(root, "n1").getAttribute("data-picked")).toBeNull();
    expect(sent.some((message) => message.type === "switchTab")).toBe(false);
  });

  it("Clear sits on the divider line, not in a row below it", async () => {
    const { root } = await mount([row("n1")]);
    expect(root.querySelector('[data-testid="cd-divider"] [data-testid="cd-clear-tabs"]')).not.toBeNull();
    expect(root.querySelector(".cd-clear-row")).toBeNull();
  });

  const tabMenuItem = (root: HTMLElement, testid: string) =>
    root.querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`)!;

  const rightClickRow = async (root: HTMLElement, domId: string) => {
    await act(async () => {
      findRow(root, domId).dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 }),
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };

  it("right-clicking a picked tab offers Reload and Bookmark for the whole pick", async () => {
    const { root, sent, bookmarkCreates } = await mount([
      row("n1", { id: 7 }),
      row("n2", { id: 8 }),
    ]);
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    await modifiedClick(findRow(root, "n2"), { ctrlKey: true });
    await rightClickRow(root, "n2");
    await act(async () => tabMenuItem(root, "zen-reload-tabs-menu").click());
    expect(sent).toContainEqual(expect.objectContaining({ type: "reloadTabs", tabIds: [7, 8] }));

    await rightClickRow(root, "n1");
    await act(async () => tabMenuItem(root, "zen-bookmark-tabs-menu").click());
    await submitTextPrompt(root, "Trips");
    expect(bookmarkCreates[0]).toEqual(expect.objectContaining({ parentId: "1", title: "Trips" }));
    expect(bookmarkCreates.slice(1)).toEqual([
      expect.objectContaining({ title: "Title n1", url: "https://x.test/n1" }),
      expect.objectContaining({ title: "Title n2", url: "https://x.test/n2" }),
    ]);
  });

  it("right-clicking a picked tab: Move to folder files the whole pick there", async () => {
    const { root, sent } = await mount([row("n1"), row("n2")]);
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    await modifiedClick(findRow(root, "n2"), { ctrlKey: true });
    await rightClickRow(root, "n1");
    const move = [...root.querySelectorAll<HTMLButtonElement>("[role='menuitem']")].find((el) =>
      el.textContent?.includes("Move to folder"),
    )!;
    await act(async () => move.click());
    const folderItem = [
      ...root.querySelectorAll<HTMLButtonElement>("[data-testid='zen-tab-folder-menu'] [role='menuitem']"),
    ].find((el) => el.textContent?.includes("Work"))!;
    await act(async () => folderItem.click());
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "moveDeckTabsToFolder", ids: ["n1", "n2"], folderId: "f1" }),
    );
  });

  it("right-clicking a picked tab: New folder… creates a folder and files the pick straight into it", async () => {
    const { root, sent } = await mount([row("n1"), row("n2")]);
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    await modifiedClick(findRow(root, "n2"), { ctrlKey: true });
    await rightClickRow(root, "n1");
    const move = [...root.querySelectorAll<HTMLButtonElement>("[role='menuitem']")].find((el) =>
      el.textContent?.includes("Move to folder"),
    )!;
    await act(async () => move.click());
    await act(async () => tabMenuItem(root, "zen-new-folder-menu").click());
    const input = root.querySelector<HTMLInputElement>(".zs-dialog-field")!;
    await act(async () => {
      input.value = "Trips";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      input.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(sent).toContainEqual(expect.objectContaining({ type: "createDeckFolder", name: "Trips" }));
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "moveDeckTabsToFolder", ids: ["n1", "n2"], folderId: "f-new" }),
    );
  });

  it("folder menu: select all in folder, unload all tabs, delete all tabs", async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    try {
      const { root, sent } = await mount([
        row("pf1", { pinned: true, folderId: "f1", id: 7 }),
        row("pf2", { pinned: true, folderId: "f1" }),
        row("n1"),
      ]);
      const openFolderMenu = async () => {
        await act(async () => {
          root
            .querySelector<HTMLElement>(".cd-folder-head")!
            .dispatchEvent(
              new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }),
            );
        });
      };
      const item = (label: string) =>
        [...root.querySelectorAll<HTMLButtonElement>("[role='menuitem']")].find(
          (el) => el.textContent?.trim() === label,
        )!;

      await openFolderMenu();
      expect(item("Select all in folder")).toBeTruthy();
      expect(item("Unload all tabs")).toBeTruthy();
      expect(item("Delete all tabs")).toBeTruthy();
      await act(async () => item("Select all in folder").click());
      expect(findRow(root, "pf1").getAttribute("data-picked")).toBe("true");
      expect(findRow(root, "pf2").getAttribute("data-picked")).toBe("true");
      expect(findRow(root, "n1").getAttribute("data-picked")).toBeNull();

      await openFolderMenu();
      await act(async () => item("Unload all tabs").click());
      expect(sent).toContainEqual(expect.objectContaining({ type: "sleepTabs", tabIds: [7] }));

      await openFolderMenu();
      await act(async () => item("Delete all tabs").click());
      expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Delete all 2 tabs"));
      expect(sent).toContainEqual(
        expect.objectContaining({ type: "removeDeckTabs", ids: ["pf1", "pf2"] }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("bookmarking offers every URL, whatever the scheme", async () => {
    const { root, bookmarkCreates } = await mount([
      row("f", { id: 3, url: "ftp://files.test/report.pdf" }),
    ]);
    await act(async () => {
      findRow(root, "f").dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 }),
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => tabMenuItem(root, "zen-bookmark-tab-menu").click());
    await submitTextPrompt(root, "Files");
    expect(bookmarkCreates[0]).toEqual(expect.objectContaining({ parentId: "1", title: "Files" }));
    expect(bookmarkCreates.slice(1)).toEqual([
      expect.objectContaining({ title: "Title f", url: "ftp://files.test/report.pdf" }),
    ]);
  });

  const key = async (init: KeyboardEventInit) => {
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init }));
    });
  };

  it("Delete closes picked normal tabs and removes picked pins; Escape clears the pick", async () => {
    const { root, sent } = await mount([
      row("p", { pinned: true }),
      row("n1"),
      row("n2"),
    ]);
    await modifiedClick(findRow(root, "p"), { ctrlKey: true });
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    await key({ key: "Delete" });
    expect(sent).toContainEqual(expect.objectContaining({ type: "closeDeckTabs", ids: ["n1"] }));
    expect(sent).toContainEqual(expect.objectContaining({ type: "removeDeckTabs", ids: ["p"] }));
    expect(findRow(root, "p").getAttribute("data-picked")).toBeNull();

    await modifiedClick(findRow(root, "n2"), { ctrlKey: true });
    expect(findRow(root, "n2").getAttribute("data-picked")).toBe("true");
    await key({ key: "Escape" });
    expect(findRow(root, "n2").getAttribute("data-picked")).toBeNull();
  });

  it("Ctrl+A selects every visible tab; Backspace does what Delete does", async () => {
    const { root, sent } = await mount([row("n1"), row("n2")]);
    await key({ key: "a", ctrlKey: true });
    expect(findRow(root, "n1").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n2").getAttribute("data-picked")).toBe("true");
    await key({ key: "Backspace" });
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "closeDeckTabs", ids: ["n1", "n2"] }),
    );
  });

  it("arrow keys move the cursor row and Enter opens it plainly", async () => {
    const { root, sent } = await mount([row("n1"), row("n2"), row("n3")]);
    await key({ key: "ArrowDown" });
    expect(findRow(root, "n1").getAttribute("data-cursor")).toBe("true");
    await key({ key: "ArrowDown" });
    expect(findRow(root, "n2").getAttribute("data-cursor")).toBe("true");
    expect(findRow(root, "n1").getAttribute("data-cursor")).toBeNull();
    await key({ key: "Enter" });
    expect(sent).toContainEqual(expect.objectContaining({ type: "switchTab", domId: "n2" }));
    expect(findRow(root, "n2").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n1").getAttribute("data-picked")).toBeNull();
    await key({ key: "ArrowUp" });
    expect(findRow(root, "n1").getAttribute("data-cursor")).toBe("true");
  });

  it("each space keeps its own pick; switching shows nothing picked, coming back restores it", async () => {
    const s1Tabs = () => [row("e", { essential: true }), row("n1"), row("n2")];
    const { root, showTabs, showSpaces } = await mount(s1Tabs());
    const tile = () => root.querySelector<HTMLElement>(".cd-essential")!;
    await modifiedClick(tile(), { ctrlKey: true });
    await modifiedClick(findRow(root, "n1"), { ctrlKey: true });
    expect(tile().getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n1").getAttribute("data-picked")).toBe("true");

    // Switch to s2: its list shows no pick, essentials included.
    await showSpaces([
      { id: "s1", name: "Default", isActive: false },
      { id: "s2", name: "Home", icon: "🏠", isActive: true },
    ]);
    await showTabs([row("e", { essential: true }), row("m1")]);
    expect(tile().getAttribute("data-picked")).toBeNull();
    expect(findRow(root, "m1").getAttribute("data-picked")).toBeNull();

    await modifiedClick(findRow(root, "m1"), { ctrlKey: true });
    expect(findRow(root, "m1").getAttribute("data-picked")).toBe("true");

    // Back in s1 the first pick is as it was; s2 kept its own, unseen.
    await showSpaces([
      { id: "s1", name: "Default", isActive: true },
      { id: "s2", name: "Home", icon: "🏠", isActive: false },
    ]);
    await showTabs(s1Tabs());
    expect(tile().getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n1").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "n2").getAttribute("data-picked")).toBeNull();
  });

  it("picks inside a shut folder stay picked and still count for bulk actions", async () => {
    const { root, sent, showFolders } = await mount([
      row("pf1", { pinned: true, folderId: "f1" }),
      row("pf2", { pinned: true, folderId: "f1" }),
      row("n1"),
    ]);
    await modifiedClick(findRow(root, "pf1"), { ctrlKey: true });
    await modifiedClick(findRow(root, "pf2"), { ctrlKey: true });
    const shut = [{ id: "f1", name: "Work", spaceId: "s1", spaceName: "Default", collapsed: true }];
    const open = [{ id: "f1", name: "Work", spaceId: "s1", spaceName: "Default", collapsed: false }];
    await showFolders(shut);
    // The rows are hidden behind the shut folder…
    expect(root.textContent).not.toContain("Title pf1");
    // …and reopening shows them still picked.
    await showFolders(open);
    expect(findRow(root, "pf1").getAttribute("data-picked")).toBe("true");
    expect(findRow(root, "pf2").getAttribute("data-picked")).toBe("true");
    // Shut again, Delete still acts on the unseen pick.
    await showFolders(shut);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Delete" }));
    });
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "removeDeckTabs", ids: ["pf1", "pf2"] }),
    );
  });

  it("an essential not live here offers Reload and Unload by Deck id; an unloaded one only Reload", async () => {
    const { root, sent } = await mount([
      row("e", { essential: true, loaded: true }),
      row("n1"),
    ]);
    const rightClickTile = async () => {
      await act(async () => {
        root
          .querySelector<HTMLElement>(".cd-essential")!
          .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 }));
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };
    await rightClickTile();
    expect(root.querySelector('[data-testid="zen-reload-menu"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="zen-unload-menu"]')).not.toBeNull();
    await act(async () => tabMenuItem(root, "zen-unload-menu").click());
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "sleepTabs", tabIds: [], deckTabIds: ["e"] }),
    );
    await rightClickTile();
    await act(async () => tabMenuItem(root, "zen-reload-menu").click());
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "reloadTabs", tabIds: [], deckTabIds: ["e"] }),
    );
  });

  it("shows a tab's timer counting down, also on an unloaded tab", async () => {
    const endAt = Date.now() + 5 * 60_000;
    const { root } = await mount(
      [row("pa", { pinned: true })],
      [{ timerId: "t", tabId: 0, domId: "pa", endAt, originalLabel: "", title: "", url: "" }],
    );
    expect(root.querySelector('[data-testid="cd-timer"]')?.textContent).toMatch(/[45]/);
  });
});
