import { render, type ComponentProps } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TagContext, type TagContextValue } from "@/features/tags/ui/TagContext";
import type { CustomTodo } from "@/features/todos/model/custom-todo";
import { TodoNavigator } from "@/features/todos/ui/TodoNavigator";
import type { TabInfo } from "@/shared/types";

const motionReorder = vi.hoisted(() => ({
  onCustomReorder: undefined as ((ids: unknown[]) => void) | undefined,
}));

// Motion's Reorder needs a DOM it cannot get in jsdom; a plain list keeps the same markup.
vi.mock("motion/react", async () => {
  const { h } = await import("preact");
  return {
    useDragControls: () => ({
      start: () => undefined,
      cancel: () => undefined,
      stop: () => undefined,
    }),
    Reorder: {
      Group: (props: {
        children?: unknown;
        as?: string;
        className?: string;
        class?: string;
        onReorder?: (ids: unknown[]) => void;
        "data-testid"?: string;
      }) => {
        if (props["data-testid"] === "zen-custom-todo-list") {
          motionReorder.onCustomReorder = props.onReorder;
        }
        return h(
          props.as ?? "div",
          { class: props.class ?? props.className, "data-testid": props["data-testid"] },
          props.children as never,
        );
      },
      Item: (props: {
        children?: unknown;
        as?: string;
        className?: string;
        class?: string;
        "data-testid"?: string;
      }) =>
        h(
          props.as ?? "div",
          { class: props.class ?? props.className, "data-testid": props["data-testid"] },
          props.children as never,
        ),
    },
  };
});

const roots: HTMLElement[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    render(null, root);
    root.remove();
  }
});

function tab(id: number, title = `Tab ${id}`): TabInfo {
  return { id, title, url: `https://example.com/${id}`, favIconUrl: "", windowId: 1 };
}

function customTodo(id: string, overrides: Partial<CustomTodo> = {}): CustomTodo {
  return { id, title: `Custom ${id}`, createdAt: Date.now() - 60_000, ...overrides };
}

/** A tag context in which tab 1 carries one tag, so tag UI would show if rendered. */
function tagContext(): TagContextValue {
  return {
    tags: [{ id: "tag-1", name: "Urgent", color: "red" }],
    tabTags: new Map([[1, ["tag-1"]]]),
    menuTabId: null,
    toggleMenu: vi.fn(),
    removeFromTab: vi.fn(),
  };
}

type NavigatorProps = ComponentProps<typeof TodoNavigator>;

function mount(overrides: Partial<NavigatorProps> = {}, tags: TagContextValue | null = null) {
  const root = document.createElement("div");
  document.body.appendChild(root);
  roots.push(root);
  const props: NavigatorProps = {
    tabs: [],
    allTabs: [],
    statuses: new Map(),
    statusMenuTabId: null,
    truncate: true,
    selectedIndex: -1,
    onActivate: vi.fn(),
    onSelect: vi.fn(),
    onDone: vi.fn(),
    onClear: vi.fn(),
    onOpenStatusMenu: vi.fn(),
    onContextMenu: vi.fn(),
    ...overrides,
  };
  render(
    <TagContext.Provider value={tags}>
      <TodoNavigator {...props} />
    </TagContext.Provider>,
    root,
  );
  return root;
}

function typeInto(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function pressKey(element: Element, key: string) {
  element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

function customRows(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>("[data-testid='zen-custom-todo-row']")];
}

function onlyCustomRow(root: HTMLElement): HTMLElement {
  const rows = customRows(root);
  expect(rows).toHaveLength(1);
  return rows[0]!;
}

describe("TodoNavigator custom todos", () => {
  it("has no field of its own; new todos come from the header field", () => {
    const root = mount({ customTodos: [customTodo("a")] });
    expect(root.querySelector("input[aria-label='New todo']")).toBeNull();
  });

  it("drops the @ title when embedded in the issues pane", () => {
    const root = mount({ customTodos: [customTodo("a")], embedded: true });
    expect(root.querySelector("[data-testid='zen-prefix-hint']")).toBeNull();
    expect(root.querySelector("[data-testid='zen-todo-clear']")).toBeNull();
  });

  it("drops Clear when the list sits at the top of All", () => {
    const root = mount({ customTodos: [customTodo("a")], embedded: true, fill: false });
    expect(root.querySelector("[data-testid='zen-todo-clear']")).toBeNull();
    expect(root.querySelector("[data-testid='zen-custom-todo-row']")).toBeTruthy();
  });

  it("renders a row per custom todo with its title", () => {
    const root = mount({
      customTodos: [customTodo("a", { title: "Write report" }), customTodo("b", { title: "Call" })],
    });
    const rows = customRows(root);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain("Write report");
    expect(rows[1]!.textContent).toContain("Call");
  });

  it("deletes a custom todo when it is marked as done", () => {
    const onDeleteCustomTodo = vi.fn();
    const root = mount({ customTodos: [customTodo("a")], onDeleteCustomTodo });

    onlyCustomRow(root)
      .querySelector<HTMLButtonElement>("[data-testid='zen-custom-todo-done-button']")!
      .click();

    expect(onDeleteCustomTodo).toHaveBeenCalledWith("a");
  });

  it("lists custom todos in the same scroll area as tab todos", () => {
    const tabs = [tab(1)];
    const root = mount({ tabs, allTabs: tabs, customTodos: [customTodo("a")] });
    const list = root.querySelector("[data-testid='zen-todo-list']")!;
    expect(list.querySelector("[data-testid='zen-todo-row']")).toBeTruthy();
    expect(list.querySelector("[data-testid='zen-custom-todo-row']")).toBeTruthy();
    expect(list.querySelector("[data-testid='zen-todo-divider']")).toBeTruthy();
  });

  it("draws no divider when only one kind of todo is listed", () => {
    const root = mount({ customTodos: [customTodo("a")] });
    expect(root.querySelector("[data-testid='zen-todo-divider']")).toBeNull();
  });

  it("opens the status menu from a custom todo and tints the row by its status", () => {
    const onOpenCustomStatusMenu = vi.fn();
    const root = mount({
      customTodos: [customTodo("a", { status: "orange" })],
      onOpenCustomStatusMenu,
    });
    const row = onlyCustomRow(root);
    expect(row.getAttribute("class")).toContain("bg-orange-500/15");
    row.querySelector<HTMLButtonElement>("[data-testid='zen-custom-todo-status-button']")!.click();
    expect(onOpenCustomStatusMenu).toHaveBeenCalledWith("a", expect.anything());
  });

  it("reorders custom todos by id", () => {
    const onReorderCustomTodos = vi.fn();
    mount({ customTodos: [customTodo("a"), customTodo("b")], onReorderCustomTodos });
    motionReorder.onCustomReorder?.(["b", "a"]);
    expect(onReorderCustomTodos).toHaveBeenCalledWith(["b", "a"]);
  });

  it("renames a custom todo from an inline input on Enter", async () => {
    const onRenameCustomTodo = vi.fn();
    const root = mount({
      customTodos: [customTodo("a", { title: "Old title" })],
      onRenameCustomTodo,
    });

    onlyCustomRow(root)
      .querySelector<HTMLButtonElement>("[data-testid='zen-custom-todo-title']")!
      .click();
    await vi.waitFor(() =>
      expect(
        onlyCustomRow(root).querySelector("input[type='text'], input:not([type])"),
      ).toBeTruthy(),
    );
    const input = onlyCustomRow(root).querySelector<HTMLInputElement>(
      "input[type='text'], input:not([type])",
    )!;
    typeInto(input, "New title");
    pressKey(input, "Enter");

    await vi.waitFor(() => expect(onRenameCustomTodo).toHaveBeenCalledWith("a", "New title"));
  });

  it("cancels a rename on Escape", async () => {
    const onRenameCustomTodo = vi.fn();
    const root = mount({
      customTodos: [customTodo("a", { title: "Old title" })],
      onRenameCustomTodo,
    });

    onlyCustomRow(root)
      .querySelector<HTMLButtonElement>("[data-testid='zen-custom-todo-title']")!
      .click();
    await vi.waitFor(() =>
      expect(
        onlyCustomRow(root).querySelector("input[type='text'], input:not([type])"),
      ).toBeTruthy(),
    );
    const input = onlyCustomRow(root).querySelector<HTMLInputElement>(
      "input[type='text'], input:not([type])",
    )!;
    typeInto(input, "Discarded");
    pressKey(input, "Escape");

    await vi.waitFor(() =>
      expect(
        onlyCustomRow(root).querySelector("[data-testid='zen-custom-todo-title']"),
      ).toBeTruthy(),
    );
    expect(onRenameCustomTodo).not.toHaveBeenCalled();
    expect(onlyCustomRow(root).textContent).toContain("Old title");
  });

  it("sets a timer from a typed duration", async () => {
    const onSetCustomTodoTimer = vi.fn();
    const root = mount({ customTodos: [customTodo("a")], onSetCustomTodoTimer });

    onlyCustomRow(root).querySelector<HTMLButtonElement>("[aria-label='Set timer']")!.click();
    await vi.waitFor(() =>
      expect(onlyCustomRow(root).querySelector("input[aria-label='Timer duration']")).toBeTruthy(),
    );
    const input = onlyCustomRow(root).querySelector<HTMLInputElement>(
      "input[aria-label='Timer duration']",
    )!;
    const before = Date.now();
    typeInto(input, "25m");
    pressKey(input, "Enter");

    await vi.waitFor(() => expect(onSetCustomTodoTimer).toHaveBeenCalledTimes(1));
    const [id, endAt] = onSetCustomTodoTimer.mock.calls[0]! as [string, number];
    expect(id).toBe("a");
    expect(endAt).toBeGreaterThanOrEqual(before + 24 * 60_000);
    expect(endAt).toBeLessThanOrEqual(Date.now() + 26 * 60_000);
  });

  it("does not set a timer from input it cannot read", async () => {
    const onSetCustomTodoTimer = vi.fn();
    const root = mount({ customTodos: [customTodo("a")], onSetCustomTodoTimer });

    onlyCustomRow(root).querySelector<HTMLButtonElement>("[aria-label='Set timer']")!.click();
    await vi.waitFor(() =>
      expect(onlyCustomRow(root).querySelector("input[aria-label='Timer duration']")).toBeTruthy(),
    );
    const input = onlyCustomRow(root).querySelector<HTMLInputElement>(
      "input[aria-label='Timer duration']",
    )!;
    typeInto(input, "banana");
    pressKey(input, "Enter");

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(onSetCustomTodoTimer).not.toHaveBeenCalled();
  });

  it("shows a countdown for a running timer and clears it", () => {
    const onSetCustomTodoTimer = vi.fn();
    const root = mount({
      customTodos: [customTodo("a", { endAt: Date.now() + 25 * 60_000 })],
      onSetCustomTodoTimer,
    });
    const row = onlyCustomRow(root);

    expect(row.textContent).toMatch(/2[45]\s*m/);
    const clear = row.querySelector<HTMLButtonElement>("[aria-label='Clear timer']");
    expect(clear).toBeTruthy();
    clear!.click();

    expect(onSetCustomTodoTimer).toHaveBeenCalledWith("a", undefined);
  });

  it("counts tab todos and custom todos together in the header", () => {
    const tabs = [tab(1)];
    const root = mount({
      tabs,
      allTabs: tabs,
      customTodos: [customTodo("a"), customTodo("b")],
    });
    expect(root.querySelector("[data-testid='zen-todo-column']")?.textContent).toContain("3 to do");
  });

  it("renders the column with custom todos and no tab todos", () => {
    const root = mount({ tabs: [], allTabs: [], customTodos: [customTodo("a")] });
    expect(root.querySelector("[data-testid='zen-todo-column']")).toBeTruthy();
    expect(customRows(root)).toHaveLength(1);
    expect(root.querySelectorAll("[data-testid='zen-todo-row']")).toHaveLength(0);
  });

  it("counts custom todos in the Clear menu", async () => {
    const root = mount({
      customTodos: [customTodo("a"), customTodo("b", { status: "red" })],
    });
    const clear = root.querySelector<HTMLButtonElement>("[data-testid='zen-todo-clear']")!;
    expect(clear.querySelector("svg")).toBeTruthy();
    expect(clear.textContent).toBe("");
    clear.click();
    const all = await vi.waitFor(() => {
      const button = root.querySelector("[data-testid='zen-todo-clear-done-all']");
      expect(button?.textContent).toContain("2");
      return button;
    });
    expect(all).toBeTruthy();
    expect(root.querySelector("[data-testid='zen-todo-clear-done-red']")?.textContent).toContain(
      "1",
    );
  });
});

describe("TodoNavigator tags", () => {
  it("shows the tag key and chips on tab todo rows", () => {
    const tabs = [tab(1)];
    const root = mount({ tabs, allTabs: tabs }, tagContext());
    const row = root.querySelector("[data-testid='zen-todo-row']");
    expect(row?.querySelector("[data-testid='zen-tag-button']")).toBeTruthy();
    expect(row?.querySelector("[data-testid='zen-tag-chip']")?.textContent).toContain("Urgent");
  });

  it("draws a request todo with its target before the icon actions", () => {
    const request: TabInfo = {
      ...tab(1, "MR: !7 - Fix checkout"),
      url: "https://gitlab.com/acme/shop/-/merge_requests/7",
      forgeTargetBranch: "master",
    };
    const root = mount({ tabs: [request], allTabs: [request] }, tagContext());
    const row = root.querySelector("[data-testid='zen-todo-row']")!;
    expect(row.querySelector(".zs-row-line")?.textContent).toContain("MR!7Fix checkout");
    const meta = row.querySelector(".zs-row-meta")!;
    const target = meta.querySelector("[data-testid='zen-todo-target']");
    expect(target?.textContent).toBe("→ master");
    expect(target?.nextElementSibling?.getAttribute("data-testid")).toBe("zen-tab-actions");
    expect(meta.querySelector("[data-testid='zen-tag-chip']")).toBeTruthy();
  });
});
