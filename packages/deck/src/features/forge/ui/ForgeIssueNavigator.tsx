import { ForgeLabelChips } from "./components/ForgeLabelChips";
import type { ComponentChildren } from "preact";
import { useMemo } from "preact/hooks";
import {
  FORGE_NAVIGATOR_PREFIXES,
  FORGE_ISSUE_SORT_OPTIONS,
  TODO_NAVIGATOR_PREFIXES,
  groupForgeIssueEntries,
  type ForgeIssueSortMode,
} from "../../search/model/ranking";
import {
  FORGE_TODOS_GROUP_KEY,
  forgeBranchKey,
  forgeIssuesKey,
  forgeProjectKey,
  isCurrentForgeEntry,
} from "../model/forge-collapse";
import type { ForgeKindCounts, ForgeKindFilter } from "../model/forge-filter";
import { ForgeRowLine } from "./components/ForgeRowLine";
import { PrefixHint } from "../../search/ui/components/PrefixHint";
import { TabActions } from "../../search/ui/components/TabActions";
import { TagChips } from "../../tags/ui/TagButton";
import type { DisplaySettings } from "../../settings/model/display-settings";
import { tabActionFlags } from "../../settings/model/complexity";
import { forgeListId } from "../../search/model/list-multi-select";
import type { ForgeIssueEntry } from "../model/forge-label";
import { countMovableForgeTabs, type ForgeOrganizeMode } from "../model/forge-tab-organize";
import {
  forgeBranchFolderName,
  forgeProjectHomeUrl,
  forgeRequestsFolderName,
  formatForgePlatform,
} from "../model/forge-label";
import { TimerForm } from "../../timers/ui/TimerForm";
import { statusRowClass } from "../../status/ui/traffic-light";
import {
  tabKey,
  type TabInfo,
  type TabTimer,
  type TabTodo,
  type TrafficLight,
  type TabKey,
} from "../../../shared/types";
import { cn } from "@browser-deck/ui/cn";
import { CollapseAllButton } from "@browser-deck/ui/primitives/CollapseAllButton";
import { TreeNode } from "@browser-deck/ui/primitives/TreeNode";
import { Segmented } from "@browser-deck/ui/primitives/Segmented";
import { ChevronDownIcon } from "@browser-deck/ui/primitives/ChevronDownIcon";
import { scrollIntoViewWhen } from "@browser-deck/ui/lib/scroll-into-view";
import { OrganizeForgeMenu } from "./components/OrganizeForgeMenu";
import { tooltipTriggerProps, useTooltip } from "@browser-deck/ui/primitives/Tooltip";

/** What sets the sort select's width: its padding (room for the chevron) and type. */
const SORT_TEXT_CLASS =
  "pr-[calc(var(--zen-icon-sm)+var(--zen-space-4))] pl-[var(--zen-space-3)] text-[length:var(--zen-text-sm)] tracking-[0.04em] uppercase";

export { TAG_BASE_CLASS, TAG_CLASS } from "./components/ForgeRowLine";

export function ForgeIssueNavigator({
  entries,
  truncate,
  sortMode,
  keyboardEntries,
  kindFilter,
  kindCounts,
  onKindFilterChange,
  collapsed,
  onToggleGroup,
  allCollapsed = false,
  onToggleAll,
  selectedIndex,
  onActivate,
  onListClick,
  pickedIds,
  onOpenProject,
  onSelect,
  onSortChange,
  onContextMenu,
  timers,
  todos,
  timerTabId,
  onToggleTodo,
  onToggleTimerForm,
  onOpenTimerPopup,
  onSetTimer,
  onClearTimer,
  statuses,
  statusMenuTabId,
  onOpenStatusMenu,
  displaySettings,
  onOrganize,
  onStashInBookmarks,
  chromeLayout = false,
  onConfirmOrganizeChange,
  onFilterRef,
  showTodoTab = false,
  todoCount = 0,
  todoPane = false,
  onShowTodos,
  todosPane,
  todoClear,
}: {
  entries: ForgeIssueEntry[];
  truncate: boolean;
  sortMode: ForgeIssueSortMode;
  /** The entries in arrow-key order: only the visible ones, so collapsed groups have no index. */
  keyboardEntries: ForgeIssueEntry[];
  kindFilter: ForgeKindFilter;
  /** What the query left, per kind, before `kindFilter` narrows it. */
  kindCounts: ForgeKindCounts;
  onKindFilterChange: (filter: ForgeKindFilter) => void;
  /** Keys of the collapsed groups; see `forge-collapse.ts`. */
  collapsed: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  /** True when every project and folder is collapsed. */
  allCollapsed?: boolean;
  /** Collapses every group, or expands them when they already are. Left out, no button. */
  onToggleAll?: () => void;
  selectedIndex: number;
  onActivate: (entry: ForgeIssueEntry) => void;
  /** Ctrl/Shift pick; a false return means the click was pick-only. */
  onListClick?: (entry: ForgeIssueEntry, event: MouseEvent) => boolean;
  pickedIds?: ReadonlySet<string>;
  /** Opens the repository homepage for this project. */
  onOpenProject?: (url: string) => void;
  onSelect: (index: number) => void;
  onSortChange: (mode: ForgeIssueSortMode) => void;
  /** Right-click on an entry opens the context menu for its tab. */
  onContextMenu: (tab: TabInfo, event: MouseEvent) => void;
  timers: Map<TabKey, TabTimer>;
  todos: Map<TabKey, TabTodo>;
  /** The tab whose timer form is open, if any. */
  timerTabId: TabKey | null;
  onToggleTodo: (tabId: TabKey) => void;
  onToggleTimerForm: (tabId: TabKey) => void;
  onOpenTimerPopup: (tabId: TabKey) => void;
  onSetTimer: (tabId: TabKey, endAt: number, repeat?: TabTimer["repeat"]) => void;
  onClearTimer: (tabId: TabKey) => void;
  statuses: Map<TabKey, TrafficLight>;
  /** The tab whose status menu is open, if any. */
  statusMenuTabId: TabKey | null;
  onOpenStatusMenu: (tab: TabInfo, anchor: DOMRect) => void;
  displaySettings?: DisplaySettings;
  onOrganize?: (mode: ForgeOrganizeMode) => void;
  onStashInBookmarks?: (name: string) => void;
  chromeLayout?: boolean;
  onConfirmOrganizeChange?: (confirm: boolean) => void;
  /** Right-click on an entry's number: filter strictly to it (`ref:`). */
  onFilterRef?: (ref: string) => void;
  /**
   * Stacked overlay: All / Issues / Requests / Todos share this pane, todos
   * with `!` / `#` in the header. All shows todos above the tree. The Todos
   * tab is only the list.
   */
  showTodoTab?: boolean;
  todoCount?: number;
  todoPane?: boolean;
  onShowTodos?: () => void;
  todosPane?: ComponentChildren;
  /** Clear., pinned next to Organize on a stacked overlay so the toolbar does not jump. */
  todoClear?: ComponentChildren;
}) {
  const providers = useMemo(() => groupForgeIssueEntries(entries, sortMode), [entries, sortMode]);
  const showTodosInAll = showTodoTab && kindFilter === "all" && Boolean(todosPane);
  const headTools = useTooltip();
  const headToolsDisabled = todoPane;
  // Index once instead of an indexOf scan per rendered row.
  const entryIndices = useMemo(
    () => new Map(keyboardEntries.map((entry, index) => [entry, index])),
    [keyboardEntries],
  );
  const count =
    kindFilter === "issues"
      ? kindCounts.issues
      : kindFilter === "requests"
        ? kindCounts.requests
        : kindCounts.all;
  const prefixes = showTodoTab
    ? ([...FORGE_NAVIGATOR_PREFIXES, ...TODO_NAVIGATOR_PREFIXES] as const)
    : FORGE_NAVIGATOR_PREFIXES;
  type SideTab = ForgeKindFilter | "todos";
  const sideTab: SideTab = todoPane ? "todos" : kindFilter;

  const renderEntries = (groupEntries: readonly ForgeIssueEntry[]) => (
    <div class="flex min-w-0 flex-col gap-[var(--zen-issue-gap)]">
      {groupEntries.map((entry) => {
        const entryIndex = entryIndices.get(entry) ?? -1;
        // A collapsed entry has no keyboard index; -1 must not match "nothing selected".
        const selected = entryIndex >= 0 && selectedIndex === entryIndex;
        const picked = pickedIds?.has(forgeListId(entry)) ?? false;
        const tabId = tabKey(entry.tab);
        const timer = timers.get(tabId ?? -1);
        const timerOpen = tabId !== undefined && timerTabId === tabId;
        const light = tabId === undefined ? undefined : statuses.get(tabId);
        const isTodo = todos.has(tabId ?? -1);
        return (
          <div
            key={`${entry.ref.url}:${entry.tab.id ?? entry.tab.domId ?? entry.title}`}
            class={cn(
              "zs-row flex w-full max-w-full min-w-0 flex-col rounded-[var(--zen-radius)]",
              "[--zen-row-pad-y:var(--zen-issue-pad)]",
              statusRowClass(light, selected || picked),
              picked && "ring-1 ring-[var(--zs-hair)] ring-inset",
            )}
            data-testid="zen-issue-entry"
            data-issue-url={entry.ref.url}
            data-status-light={light}
            data-issue-selected={selected ? "true" : undefined}
            data-picked={picked ? "true" : undefined}
            data-current={isCurrentForgeEntry(entry) ? "true" : undefined}
            data-timer-open={timerOpen ? "true" : undefined}
            data-gap-pad=""
            ref={scrollIntoViewWhen(selected)}
            onContextMenu={(event) => onContextMenu(entry.tab, event)}
          >
            <ForgeRowLine
              tab={entry.tab}
              entry={entry}
              truncate={truncate}
              current={isCurrentForgeEntry(entry)}
              timer={timer}
              showTimer={displaySettings?.timers !== false}
              todoDot={isTodo}
              onActivate={(event) => {
                if (onListClick && !onListClick(entry, event)) {
                  event.preventDefault();
                  onSelect(entryIndex);
                  return;
                }
                onActivate(entry);
              }}
              onFocus={() => onSelect(entryIndex)}
              onFilterRef={onFilterRef}
            />
            {/* The tags get a line of their own under the whole row. */}
            <TagChips
              tab={entry.tab}
              class="px-[var(--zen-row-pad)] pb-[var(--zen-space-2)]"
              trailing={
                displaySettings?.forgeLabels ? (
                  <ForgeLabelChips labels={entry.tab.forgeLabels} />
                ) : undefined
              }
            />
            <TabActions
              tags
              tab={entry.tab}
              timer={timer}
              timerOpen={timerOpen}
              isTodo={isTodo}
              light={light}
              statusMenuOpen={tabId !== undefined && statusMenuTabId === tabId}
              onOpenStatusMenu={onOpenStatusMenu}
              onToggleTodo={onToggleTodo}
              onToggleTimer={onToggleTimerForm}
              onOpenTimerPopup={onOpenTimerPopup}
              actions={displaySettings ? tabActionFlags(displaySettings) : undefined}
            />
            {timerOpen && displaySettings?.timers !== false && tabId !== undefined && (
              <div class="px-[var(--zen-row-pad)] pb-[var(--zen-space-2)]">
                <TimerForm
                  compact
                  timer={timer}
                  onSet={(endAt, repeat) => onSetTimer(tabId, endAt, repeat)}
                  onClear={() => onClearTimer(tabId)}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
      <aside class="zs-card flex min-h-0 min-w-0 flex-1 flex-col p-[var(--zen-space-5)]">
        <div class="zs-head">
          <PrefixHint
            prefixes={prefixes}
            column={showTodoTab ? "issues, requests and todos" : "issues and requests"}
          />
          <strong class="min-w-0 truncate font-[inherit] font-medium">Issues and requests</strong>
          <span
            class={cn(
              "flex min-w-0 flex-1 items-center gap-[var(--zen-space-3)]",
              headToolsDisabled && "opacity-40",
            )}
            data-testid="zen-forge-head-tools"
            {...(headToolsDisabled ? tooltipTriggerProps(headTools) : {})}
          >
            <span
              class={cn(
                "flex min-w-0 flex-1 items-center",
                headToolsDisabled && "pointer-events-none",
              )}
            >
              {onToggleAll || todoPane ? (
                <span class="zs-head-split">
                  <span class="zs-head-rule" aria-hidden="true" />
                  <CollapseAllButton
                    collapsed={allCollapsed}
                    onToggle={onToggleAll ?? (() => undefined)}
                    disabled={headToolsDisabled}
                    testId="zen-collapse-issues"
                  />
                  <span class="zs-head-rule" aria-hidden="true" />
                </span>
              ) : (
                <span class="zs-head-rule" aria-hidden="true" />
              )}
            </span>
            <span class="text-zen-danger flex shrink-0 items-center gap-[var(--zen-space-1)]">
              {/* The hidden labels share the select's grid cell, so it is as wide as the longest. */}
              <span class="relative inline-grid items-center">
                {FORGE_ISSUE_SORT_OPTIONS.map((option) => (
                  <span
                    key={option.value}
                    aria-hidden="true"
                    class={cn(
                      SORT_TEXT_CLASS,
                      "invisible col-start-1 row-start-1 h-0 overflow-hidden border-x border-transparent whitespace-nowrap",
                    )}
                  >
                    {option.label}
                  </span>
                ))}
                <select
                  class={cn(
                    SORT_TEXT_CLASS,
                    "zs-key text-zen-danger hover:text-zen-text col-start-1 row-start-1 h-[var(--zen-mini-key)] w-full appearance-none py-0 font-[inherit] leading-none",
                  )}
                  aria-label="Change issue sorting"
                  data-testid="zen-forge-sort"
                  value={sortMode}
                  onChange={(event) =>
                    onSortChange(event.currentTarget.value as ForgeIssueSortMode)
                  }
                >
                  {FORGE_ISSUE_SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon class="pointer-events-none absolute right-[var(--zen-space-2)] h-[var(--zen-icon-sm)] w-[var(--zen-icon-sm)]" />
              </span>
              <span aria-hidden="true">· {count}</span>
            </span>
          </span>
        </div>
        <div class="mb-[var(--zen-space-5)] grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-[var(--zen-space-2)]">
          <Segmented<SideTab>
            class="min-w-0"
            label="Show"
            value={sideTab}
            onChange={(value) => {
              if (value === "todos") {
                onShowTodos?.();
                return;
              }
              onKindFilterChange(value);
            }}
            options={[
              { value: "all", label: "All", count: kindCounts.all },
              { value: "issues", label: "Issues", count: kindCounts.issues },
              { value: "requests", label: "Requests", count: kindCounts.requests },
              ...(showTodoTab
                ? ([{ value: "todos" as const, label: "Todos", count: todoCount }] as const)
                : []),
            ]}
          />
          {(todoClear || onOrganize) && (
            <span class="flex shrink-0 items-center gap-[var(--zen-space-2)]">
              {todoClear}
              {onOrganize && (
                <OrganizeForgeMenu
                  tabCount={countMovableForgeTabs(entries)}
                  confirm={displaySettings?.confirmOrganizeForgeTabs !== false}
                  onOrganize={onOrganize}
                  onStashInBookmarks={onStashInBookmarks}
                  chromeLayout={chromeLayout}
                  onConfirmChange={onConfirmOrganizeChange}
                />
              )}
            </span>
          )}
        </div>
        {todoPane ? (
          todosPane
        ) : (
          <div class="zen-scroll min-h-0 min-w-0 flex-1 cursor-text overflow-x-hidden overflow-y-auto">
            {showTodosInAll ? (
              <div class="mb-[var(--zen-space-5)] min-w-0 shrink-0">
                <TreeNode
                  data-testid="zen-all-todos"
                  label="Todos"
                  open={!collapsed.has(FORGE_TODOS_GROUP_KEY)}
                  onToggle={() => onToggleGroup(FORGE_TODOS_GROUP_KEY)}
                  count={todoCount}
                >
                  {todosPane}
                </TreeNode>
              </div>
            ) : undefined}
            {providers.length === 0 ? (
              showTodosInAll ? undefined : (
                <p class="text-zen-muted m-0 py-[var(--zen-space-3)] text-center text-[length:var(--zen-text-sm)]">
                  No matching issues or requests.
                </p>
              )
            ) : (
              <div class="flex min-w-0 flex-col gap-[var(--zen-space-5)]">
                {providers.map(({ platform, projects }) => {
                  return (
                    <section key={platform} class="min-w-0">
                      <div class="flex min-w-0 flex-col gap-[var(--zen-space-5)]">
                        {projects.map((project) => {
                          const folderPrefix = forgeRequestsFolderName(platform);
                          const folders = [
                            ...(project.issues.length > 0
                              ? [
                                  {
                                    key: forgeIssuesKey(platform, project.projectLabel),
                                    label: "Issues",
                                    chip: undefined,
                                    entries: project.issues,
                                  },
                                ]
                              : []),
                            ...project.branches.map((branch) => ({
                              key: forgeBranchKey(
                                platform,
                                project.projectLabel,
                                branch.targetBranch,
                              ),
                              label: folderPrefix,
                              chip: branch.targetBranch
                                ? `→ ${branch.targetBranch}`
                                : forgeBranchFolderName(),
                              entries: branch.requests,
                            })),
                          ];
                          const projectKey = forgeProjectKey(platform, project.projectLabel);
                          const projectOpen = !collapsed.has(projectKey);
                          const homeRef =
                            project.issues[0]?.ref ?? project.branches[0]?.requests[0]?.ref;
                          const homeUrl = homeRef ? forgeProjectHomeUrl(homeRef) : undefined;
                          // Closed, the project still shows the current entry, and only
                          // it, under its folder's header, as a closed tab folder does.
                          const peekFolders = projectOpen
                            ? []
                            : folders.filter((folder) => folder.entries.some(isCurrentForgeEntry));
                          const renderFolder = (
                            folder: (typeof folders)[number],
                            inPeek = false,
                          ) => {
                            const open = !inPeek && !collapsed.has(folder.key);
                            const current = open ? [] : folder.entries.filter(isCurrentForgeEntry);
                            return (
                              <TreeNode
                                key={folder.key}
                                data-testid="zen-issue-folder"
                                label={folder.label}
                                chip={folder.chip}
                                open={open}
                                // Drawn closed inside a closed project: opening it opens the project.
                                onToggle={() => onToggleGroup(inPeek ? projectKey : folder.key)}
                                count={folder.entries.length}
                                peek={current.length > 0 ? renderEntries(current) : undefined}
                              >
                                {renderEntries(
                                  current.length > 0
                                    ? folder.entries.filter((entry) => !isCurrentForgeEntry(entry))
                                    : folder.entries,
                                )}
                              </TreeNode>
                            );
                          };
                          return (
                            <TreeNode
                              key={project.projectLabel}
                              prefix={`${formatForgePlatform(platform)} · `}
                              label={project.projectLabel}
                              open={projectOpen}
                              onToggle={() => onToggleGroup(projectKey)}
                              onOpen={
                                onOpenProject && homeUrl ? () => onOpenProject(homeUrl) : undefined
                              }
                              openLabel={homeUrl ? `Open ${project.projectLabel}` : undefined}
                              count={folders.reduce(
                                (total, folder) => total + folder.entries.length,
                                0,
                              )}
                              peek={
                                peekFolders.length > 0
                                  ? peekFolders.map((folder) => renderFolder(folder, true))
                                  : undefined
                              }
                              led
                            >
                              {folders
                                .filter((folder) => !peekFolders.includes(folder))
                                .map((folder) => renderFolder(folder))}
                            </TreeNode>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
