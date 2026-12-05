import { render, type ComponentProps } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseForgeUrl, type ForgeIssueEntry } from "@/features/forge/model/forge-label";
import { ForgeIssueNavigator } from "@/features/forge/ui/ForgeIssueNavigator";
import { TagContext, type TagContextValue } from "@/features/tags/ui/TagContext";
import type { TabInfo } from "@/shared/types";

const roots: HTMLElement[] = [];

afterEach(() => {
  vi.useRealTimers();
  for (const root of roots.splice(0)) {
    render(null, root);
    root.remove();
  }
});

function entry(tabId: number, url: string, title: string): ForgeIssueEntry {
  const ref = parseForgeUrl(url);
  if (!ref) throw new Error(`Not a forge URL: ${url}`);
  const tab: TabInfo = { id: tabId, title, url, favIconUrl: "", windowId: 1 };
  return { ref, tab, title, projectLabel: ref.projectPath };
}

function tagContext(): TagContextValue {
  return {
    tags: [{ id: "tag-1", name: "Urgent", color: "red" }],
    tabTags: new Map([[1, ["tag-1"]]]),
    menuTabId: null,
    toggleMenu: vi.fn(),
    removeFromTab: vi.fn(),
  };
}

function mount(
  entries: ForgeIssueEntry[],
  tags: TagContextValue | null,
  extra: Partial<ComponentProps<typeof ForgeIssueNavigator>> = {},
) {
  const root = document.createElement("div");
  root.setAttribute("data-zen-ui", "");
  document.body.appendChild(root);
  roots.push(root);
  const props: ComponentProps<typeof ForgeIssueNavigator> = {
    entries,
    truncate: true,
    sortMode: "asc",
    keyboardEntries: entries,
    kindFilter: "all",
    kindCounts: { all: entries.length, issues: entries.length, requests: 0 },
    onKindFilterChange: vi.fn(),
    collapsed: new Set(),
    onToggleGroup: vi.fn(),
    selectedIndex: -1,
    onActivate: vi.fn(),
    onSelect: vi.fn(),
    onSortChange: vi.fn(),
    onContextMenu: vi.fn(),
    timers: new Map(),
    todos: new Map(),
    timerTabId: null,
    onToggleTodo: vi.fn(),
    onToggleTimerForm: vi.fn(),
    onOpenTimerPopup: vi.fn(),
    onSetTimer: vi.fn(),
    onClearTimer: vi.fn(),
    statuses: new Map(),
    statusMenuTabId: null,
    onOpenStatusMenu: vi.fn(),
    ...extra,
  };
  render(
    <TagContext.Provider value={tags}>
      <ForgeIssueNavigator {...props} />
    </TagContext.Provider>,
    root,
  );
  return root;
}

function issue() {
  return entry(1, "https://gitlab.com/group/project/-/issues/42", "Fix the login");
}

describe("ForgeIssueNavigator tags", () => {
  it("renders the tag key and chips on an issue row", () => {
    const root = mount([issue()], tagContext());
    const row = root.querySelector("[data-testid='zen-issue-entry']");
    expect(row).toBeTruthy();
    expect(row!.querySelector("[data-testid='zen-tag-button']")).toBeTruthy();
    expect(row!.querySelector("[data-testid='zen-tag-chips']")?.textContent).toContain("Urgent");
  });

  it("opens the tag menu for the row's tab", () => {
    const context = tagContext();
    const root = mount([issue()], context);
    root.querySelector<HTMLButtonElement>("[data-testid='zen-tag-button']")!.click();
    expect(context.toggleMenu).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1 }),
      expect.anything(),
    );
  });

  it("shows no tag UI while the Tags feature is off", () => {
    const root = mount([issue()], null);
    expect(root.querySelector("[data-testid='zen-issue-entry']")).toBeTruthy();
    expect(root.querySelector("[data-testid='zen-tag-button']")).toBeNull();
  });

  it("puts icon actions on the left of the second line, without a request target", () => {
    const request = {
      ...entry(1, "https://gitlab.com/group/project/-/merge_requests/7", "Fix checkout"),
      targetBranch: "main",
    };
    const root = mount([request], tagContext());
    const row = root.querySelector("[data-testid='zen-issue-entry']")!;
    const meta = row.querySelector(".zs-row-meta")!;
    expect(row.querySelector(".zs-row-line")?.nextElementSibling).toBe(meta);
    expect(meta.querySelector("[data-testid='zen-todo-target']")).toBeNull();
    expect(meta.querySelector("[data-testid='zen-forge-target']")).toBeNull();
    const actions = meta.querySelector("[data-testid='zen-tab-actions']")!;
    expect(meta.firstElementChild).toBe(actions);
    expect(actions.hasAttribute("data-inline")).toBe(true);
    expect(actions.querySelector(".zs-key")).toBeNull();
    expect(actions.querySelector("[data-testid='zen-todo-button']")).toBeTruthy();
  });
});

describe("ForgeIssueNavigator compact todo tab", () => {
  it("adds Todos to All / Issues / Requests and @ to the header", () => {
    const onShowTodos = vi.fn();
    const root = mount([issue()], null, {
      showTodoTab: true,
      todoCount: 2,
      onShowTodos,
      todosPane: <p data-testid="zen-todo-pane-stub">Todos here</p>,
    });

    expect([...root.querySelectorAll("[role='radio']")].map((tab) => tab.textContent)).toEqual([
      "All1",
      "Issues1",
      "Requests0",
      "Todos2",
    ]);
    expect(root.querySelector("[data-testid='zen-prefix-hint']")?.textContent).toBe("! / # / @ - ");
    expect(root.querySelector("[data-testid='zen-all-todos']")?.textContent).toContain(
      "Todos here",
    );

    [...root.querySelectorAll<HTMLButtonElement>("[role='radio']")]
      .find((tab) => tab.textContent?.includes("Todos"))!
      .click();
    expect(onShowTodos).toHaveBeenCalled();
  });

  it("keeps Clear and Organize beside the tabs on Todos", () => {
    const onOrganize = vi.fn();
    const root = mount([issue()], null, {
      showTodoTab: true,
      todoCount: 1,
      todoPane: true,
      onOrganize,
      todoClear: (
        <button type="button" data-testid="zen-todo-clear">
          Clear…
        </button>
      ),
      todosPane: <p data-testid="zen-todo-pane-stub">Todos here</p>,
    });

    const tools = root.querySelector("[data-testid='zen-todo-clear']")!.parentElement!;
    expect(tools.querySelector("[data-testid='zen-organize-forge']")).toBeTruthy();
    expect(root.querySelector("[data-testid='zen-todo-clear']")?.nextElementSibling).toBe(
      tools.querySelector("[data-testid='zen-organize-forge-wrap']"),
    );
  });

  it("replaces the issue tree with the todo pane while Todos is selected", () => {
    const root = mount([issue()], null, {
      showTodoTab: true,
      todoCount: 1,
      todoPane: true,
      todosPane: <p data-testid="zen-todo-pane-stub">Todos here</p>,
    });

    expect(root.querySelector("[data-testid='zen-issue-entry']")).toBeNull();
    expect(root.querySelector("[data-testid='zen-todo-pane-stub']")?.textContent).toBe(
      "Todos here",
    );
    expect(root.querySelector("[role='radio'][aria-checked='true']")?.textContent).toBe("Todos1");
  });

  it("keeps collapse all, sort and count on Todos, disabled, with a hover card", async () => {
    vi.useFakeTimers();
    const onToggleAll = vi.fn();
    const onSortChange = vi.fn();
    const root = mount([issue()], null, {
      showTodoTab: true,
      todoCount: 1,
      todoPane: true,
      onToggleAll,
      onSortChange,
      todosPane: <p data-testid="zen-todo-pane-stub">Todos here</p>,
    });

    const collapse = root.querySelector<HTMLButtonElement>("[data-testid='zen-collapse-issues']")!;
    const sort = root.querySelector<HTMLSelectElement>("[data-testid='zen-forge-sort']")!;
    expect(collapse.disabled).toBe(true);
    expect(sort.disabled).toBe(true);
    expect(root.querySelector("[data-testid='zen-forge-head-tools']")?.textContent).toContain(
      "· 1",
    );

    collapse.click();
    sort.dispatchEvent(new Event("change", { bubbles: true }));
    expect(onToggleAll).not.toHaveBeenCalled();
    expect(onSortChange).not.toHaveBeenCalled();

    root
      .querySelector("[data-testid='zen-forge-head-tools']")!
      .dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    await vi.runAllTimersAsync();
    const card = root.querySelector("[data-testid='zen-hover-card']");
    expect(card?.textContent).toContain("not available in the todo list");
    expect(card?.textContent).toContain("reorder");
    expect(card?.querySelector(".zs-tip-ch")).toBeNull();
    vi.useRealTimers();
  });

  it("puts todos above the issue tree while All is selected", () => {
    const root = mount([issue()], null, {
      showTodoTab: true,
      todoCount: 1,
      kindFilter: "all",
      todosPane: <p data-testid="zen-todo-pane-stub">Todos here</p>,
    });

    const block = root.querySelector("[data-testid='zen-all-todos']")!;
    const row = root.querySelector("[data-testid='zen-issue-entry']")!;
    expect(block.textContent).toContain("Todos here");
    expect(block.querySelector(".zs-tree-trigger")?.getAttribute("aria-expanded")).toBe("true");
    expect(block.textContent).toContain("Todos");
    expect(Boolean(block.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(
      true,
    );
    expect(root.querySelector("[role='radio'][aria-checked='true']")?.textContent).toBe("All1");
  });

  it("collapses the Todos group in All", () => {
    const onToggleGroup = vi.fn();
    const open = mount([issue()], null, {
      showTodoTab: true,
      todoCount: 2,
      todosPane: <p data-testid="zen-todo-pane-stub">Todos here</p>,
      onToggleGroup,
    });
    open
      .querySelector<HTMLButtonElement>("[data-testid='zen-all-todos'] .zs-tree-trigger")!
      .click();
    expect(onToggleGroup).toHaveBeenCalledWith("todos");

    const closed = mount([issue()], null, {
      showTodoTab: true,
      todoCount: 2,
      collapsed: new Set(["todos"]),
      todosPane: <p data-testid="zen-todo-pane-stub">Todos here</p>,
    });
    expect(
      closed
        .querySelector("[data-testid='zen-all-todos'] .zs-tree-trigger")
        ?.getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("hides todos on Issues and Requests", () => {
    const root = mount([issue()], null, {
      showTodoTab: true,
      kindFilter: "issues",
      todosPane: <p data-testid="zen-todo-pane-stub">Todos here</p>,
    });
    expect(root.querySelector("[data-testid='zen-all-todos']")).toBeNull();
    expect(root.querySelector("[data-testid='zen-todo-pane-stub']")).toBeNull();
  });
});
