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

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) render(null, root);
  root?.remove();
  root = undefined;
});

async function mount(tabs: TabInfo[], timers: unknown[] = []) {
  const sent: Record<string, unknown>[] = [];
  const sendMessage = vi.fn(async (message: Record<string, unknown>) => {
    sent.push(message);
    switch (message.type) {
      case "getTabs":
        return tabs;
      case "getFolders":
        return [{ id: "f1", name: "Work", spaceId: "s1", spaceName: "Default", collapsed: false }];
      case "getSnapshot":
        return { tabs, spaces: [], timers, statuses: [], tags: [] };
      case "getTodos":
        return [];
      case "getSpaces":
        return [
          { id: "s1", name: "Default", isActive: true },
          { id: "s2", name: "Home", icon: "🏠", isActive: false },
        ];
      default:
        return undefined;
    }
  });
  const listeners: ((message: unknown) => void)[] = [];
  Object.assign(globalThis, {
    browser: {
      runtime: {
        sendMessage,
        onMessage: {
          addListener: vi.fn((listener: (message: unknown) => void) => listeners.push(listener)),
          removeListener: vi.fn(),
        },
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
  /** Swaps the listed tabs, as a space switch does, and tells the sidebar. */
  const showTabs = async (next: TabInfo[]) => {
    tabs.splice(0, tabs.length, ...next);
    await act(async () => {
      for (const listener of listeners) listener({ type: "snapshotChanged" });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };
  return { root, sent, showTabs };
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

  it("dragging a normal tab shows the pin area; dropping there pins it", async () => {
    const { root, sent } = await mount([row("n1"), row("n2")]);
    expect(root.querySelector('[data-testid="cd-pin-zone"]')).toBeNull();
    const rowEl = [...root.querySelectorAll<HTMLElement>(".cd-row")].find((el) => el.textContent?.includes("Title n2"))!;
    await act(async () => {
      rowEl.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    const zone = root.querySelector<HTMLElement>('[data-testid="cd-pin-zone"]')!;
    expect(zone.textContent).toContain("Drop to pin");
    await act(async () => {
      zone.dispatchEvent(new Event(dragEvent("dragover"), { bubbles: true, cancelable: true }));
    });
    expect(zone.getAttribute("data-hot")).toBe("true");
    await act(async () => {
      zone.dispatchEvent(new Event(dragEvent("drop"), { bubbles: true, cancelable: true }));
    });
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "arrangeDeckTabs", pinned: ["n2"], normal: ["n1"] }),
    );
    expect(root.querySelector('[data-testid="cd-pin-zone"]')).toBeNull();
  });

  it("dragging a pin offers Drop to unpin instead, never Drop to pin", async () => {
    const { root, sent } = await mount([row("p", { pinned: true }), row("n1")]);
    const pinEl = [...root.querySelectorAll<HTMLElement>(".cd-row")].find((el) => el.textContent?.includes("Title p"))!;
    await act(async () => {
      pinEl.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    expect(root.querySelector('[data-testid="cd-pin-zone"]')).toBeNull();
    const zone = root.querySelector<HTMLElement>('[data-testid="cd-unpin-zone"]')!;
    expect(zone.textContent).toContain("Drop to unpin");
    await act(async () => {
      zone.dispatchEvent(new Event(dragEvent("dragover"), { bubbles: true, cancelable: true }));
    });
    await act(async () => {
      zone.dispatchEvent(new Event(dragEvent("drop"), { bubbles: true, cancelable: true }));
    });
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "arrangeDeckTabs", pinned: [], normal: ["p", "n1"] }),
    );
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

  it("dragging a tab shows where a new essential would go; dropping there makes it one", async () => {
    const { root, sent } = await mount([row("p", { pinned: true }), row("n1")]);
    expect(root.querySelector('[data-testid="cd-essential-slot"]')).toBeNull();
    const rowEl = [...root.querySelectorAll<HTMLElement>(".cd-row")].find((el) => el.textContent?.includes("Title n1"))!;
    await act(async () => {
      rowEl.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    const slot = root.querySelector<HTMLElement>('[data-testid="cd-essential-slot"]')!;
    expect(slot).not.toBeNull();
    await act(async () => {
      slot.dispatchEvent(new Event(dragEvent("dragover"), { bubbles: true, cancelable: true }));
    });
    expect(slot.getAttribute("data-hot")).toBe("true");
    await act(async () => {
      slot.dispatchEvent(new Event(dragEvent("drop"), { bubbles: true, cancelable: true }));
    });
    expect(sent).toContainEqual({ type: "placeDeckEssential", id: "n1" });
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
    const { root, showTabs } = await mount([row("n1")]);
    const rowEl = root.querySelector<HTMLElement>("li.cd-row")!;
    await act(async () => {
      rowEl.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
    });
    await showTabs([row("p", { pinned: true }), row("m1")]);
    expect(root.querySelector('[data-testid="cd-pin-zone"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="cd-unpin-zone"]')?.textContent).toContain("Drop in tabs");
  });

  it("with no essentials, the slot spans the row and says what it is for", async () => {
    const { root } = await mount([row("n1")]);
    await act(async () => {
      root.querySelector<HTMLElement>("li.cd-row")!.dispatchEvent(new Event(dragEvent("dragstart"), { bubbles: true }));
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

  it("shows a tab's timer counting down, also on an unloaded tab", async () => {
    const endAt = Date.now() + 5 * 60_000;
    const { root } = await mount(
      [row("pa", { pinned: true })],
      [{ timerId: "t", tabId: 0, domId: "pa", endAt, originalLabel: "", title: "", url: "" }],
    );
    expect(root.querySelector('[data-testid="cd-timer"]')?.textContent).toMatch(/[45]/);
  });
});
