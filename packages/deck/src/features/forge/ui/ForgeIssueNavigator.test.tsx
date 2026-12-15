import { render, type ComponentProps } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseForgeUrl, type ForgeIssueEntry } from "../model/forge-label";
import { ForgeIssueNavigator } from "./ForgeIssueNavigator";
import { TagContext, type TagContextValue } from "../../tags/ui/TagContext";
import type { TabInfo } from "../../../shared/types";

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

describe("ForgeIssueNavigator tags", () => {
  const issue = () => entry(1, "https://gitlab.com/group/project/-/issues/42", "Fix the login");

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

describe("ForgeIssueNavigator pin unpinned", () => {
  const mixed = () => {
    const unpinned = entry(1, "https://gitlab.com/group/project/-/issues/42", "Fix the login");
    const pinnedEntry = entry(2, "https://gitlab.com/group/project/-/issues/43", "Pin me not");
    pinnedEntry.tab.pinned = true;
    return [unpinned, pinnedEntry];
  };

  it("marks only the unpinned row and badges the pin-all button with its count", () => {
    const onPinUnpinnedForgeEntries = vi.fn();
    const root = mount(mixed(), null, { onPinUnpinnedForgeEntries });
    const rows = root.querySelectorAll("[data-testid='zen-issue-entry']");
    expect(rows[0]?.querySelector("[data-testid='zen-unpinned-mark']")).toBeTruthy();
    expect(rows[1]?.querySelector("[data-testid='zen-unpinned-mark']")).toBeNull();
    const button = root.querySelector<HTMLButtonElement>("[data-testid='zen-pin-unpinned-forge']")!;
    expect(button.textContent).toContain("1");
    button.click();
    expect(onPinUnpinnedForgeEntries).toHaveBeenCalledOnce();
  });

  it("hides the button when every entry is pinned", () => {
    const [, pinnedEntry] = mixed();
    const root = mount([pinnedEntry!], null, { onPinUnpinnedForgeEntries: vi.fn() });
    expect(root.querySelector("[data-testid='zen-pin-unpinned-forge']")).toBeNull();
    expect(root.querySelector("[data-testid='zen-unpinned-mark']")).toBeNull();
  });

  it("shows no marks or button without the pin callback (Zen)", () => {
    const root = mount(mixed(), null);
    expect(root.querySelector("[data-testid='zen-pin-unpinned-forge']")).toBeNull();
    expect(root.querySelector("[data-testid='zen-unpinned-mark']")).toBeNull();
  });
});

describe("ForgeIssueNavigator groupByIssue", () => {
  it("lists unmatched issues, unmatched requests, then per-issue groups", () => {
    const lone = entry(1, "https://gitlab.com/group/project/-/issues/1", "Lone issue");
    const issue = entry(2, "https://gitlab.com/group/project/-/issues/2", "Fix login");
    const mr = entry(3, "https://gitlab.com/group/project/-/merge_requests/8", "Login fix");
    mr.tab.customLabel = "MR: #2 - !8 - Fix login";
    const stray = entry(4, "https://gitlab.com/group/project/-/merge_requests/9", "Stray MR");
    const root = mount([lone, issue, mr, stray], null, { groupByIssue: true });
    const titles = [...root.querySelectorAll("[data-testid='zen-issue-entry']")].map(
      (row) => row.querySelector("[data-testid='zen-issue-activate']")?.textContent ?? "",
    );
    const order = ["#1", "!9", "#2", "!8"].map((ref) =>
      titles.findIndex((text) => text.includes(ref)),
    );
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(root.textContent).toContain("Merge requests");
    expect(root.textContent).toContain("#2");
  });

  it("keeps the tree grouping by default", () => {
    const lone = entry(1, "https://gitlab.com/group/project/-/issues/1", "Lone issue");
    const root = mount([lone], null);
    expect(root.textContent).toContain("Issues");
    expect(root.textContent).not.toContain("#1 Lone issue");
  });

  it("toggles grouping from the fork button only when wired", () => {
    const onToggleGrouping = vi.fn();
    const lone = entry(1, "https://gitlab.com/group/project/-/issues/1", "Lone issue");
    const root = mount([lone], null, { groupByIssue: true, onToggleGrouping });
    const button = root.querySelector<HTMLButtonElement>(
      "[data-testid='zen-forge-grouping-toggle']",
    )!;
    expect(button.getAttribute("aria-pressed")).toBe("true");
    button.click();
    expect(onToggleGrouping).toHaveBeenCalledOnce();

    const bare = mount([lone], null);
    expect(bare.querySelector("[data-testid='zen-forge-grouping-toggle']")).toBeNull();
  });
});
