import { render, type ComponentProps } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseForgeUrl, type ForgeIssueEntry } from "@/features/forge/model/forge-label";
import { ForgeIssueNavigator } from "@/features/forge/ui/ForgeIssueNavigator";
import { TagContext, type TagContextValue } from "@/features/tags/ui/TagContext";
import type { TabInfo } from "@/shared/types";

const roots: HTMLElement[] = [];

afterEach(() => {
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
    expect(root.querySelector("[data-testid='zen-todo-pane-stub']")).toBeNull();

    [...root.querySelectorAll<HTMLButtonElement>("[role='radio']")]
      .find((tab) => tab.textContent?.includes("Todos"))!
      .click();
    expect(onShowTodos).toHaveBeenCalled();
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
});
