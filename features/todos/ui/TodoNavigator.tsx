import { useMemo, useState } from "preact/hooks";
import { Reorder } from "motion/react";
import type { ForgeIssueEntry } from "@/features/forge/model/forge-label";
import { ForgeRowLine } from "@/features/forge/ui/components/ForgeRowLine";
import { ForgeRowMeta } from "@/features/forge/ui/components/ForgeRowMeta";
import { PrefixHint } from "@/features/search/ui/components/PrefixHint";
import { TabActions } from "@/features/search/ui/components/TabActions";
import { buildForgeIssueEntries, TODO_NAVIGATOR_PREFIXES } from "@/features/search/model/ranking";
import type { DisplaySettings } from "@/features/settings/model/display-settings";
import { tabActionFlags } from "@/features/settings/model/complexity";
import { TimerForm } from "@/features/timers/ui/TimerForm";
import type { CustomTodo } from "@/features/todos/model/custom-todo";
import { CustomTodoRow } from "@/features/todos/ui/components/CustomTodoRow";
import { TodoClearMenu } from "@/features/todos/ui/components/TodoClearMenu";
import { isTodoRowAction, useRowDrag } from "@/features/todos/ui/hooks/useRowDrag";
import { statusRowClass } from "@/features/status/ui/traffic-light";
import {
  tabBrowserId,
  tabBrowserIds,
  type TabInfo,
  type TabTimer,
  type TrafficLight,
} from "@/shared/types";
import { cn } from "@/shared/ui/cn";
import { scrollIntoViewWhen } from "@/shared/ui/lib/scroll-into-view";

/**
 * The third overlay column: tabs marked as todo. A row looks like an issue row
 * (kind tag, ref, title, then the target branch and tags underneath) and has
 * the same keys as a tab row; its todo key marks it done. Clicking a row
 * switches to its tab and right-clicking opens the tab context menu. An issue
 * or request marked as todo is listed here, and also stays in the issue
 * navigator when "Remove todos from Issues and Requests" is off.
 * The header's "Clear" menu marks every todo, or every todo of one status
 * color, done after a confirmation, and can close those tabs as well. Only
 * rendered while there is at least one todo.
 */

/** Stands in for a custom todo handler when the column is given none. */
const noop = () => {};
const NO_TIMERS: Map<number, TabTimer> = new Map();

/** The same row as an issue in the issue navigator, so a todo looks like one. */
function todoRowClass(light: TrafficLight | undefined, selected: boolean, grab = false): string {
  return cn(
    "zs-row flex w-full max-w-full min-w-0 shrink-0 flex-col rounded-[var(--zen-radius)]",
    "[--zen-row-pad-y:var(--zen-issue-pad)]",
    statusRowClass(light, selected),
    grab && "cursor-grab",
  );
}

/** What a todo row needs to draw its keys and timer form, shared by every row. */
interface TodoRowContext {
  truncate: boolean;
  statuses: Map<number, TrafficLight>;
  statusMenuTabId: number | null;
  timers: Map<number, TabTimer>;
  timerTabId: number | null;
  displaySettings?: DisplaySettings;
  onDone: (tab: TabInfo) => void;
  onOpenStatusMenu: (tab: TabInfo, anchor: DOMRect) => void;
  onToggleTimerForm: (tabId: number) => void;
  onOpenTimerPopup: (tabId: number) => void;
  onSetTimer: (tabId: number, endAt: number, repeat?: TabTimer["repeat"]) => void;
  onClearTimer: (tabId: number) => void;
  onFilterRef?: (ref: string) => void;
}

function TodoRowBody({
  tab,
  entry,
  context,
  onActivate,
  onSelect,
}: {
  tab: TabInfo;
  /** Set when the tab is an issue, MR or PR: the row then gets its tag, ref and target. */
  entry?: ForgeIssueEntry;
  context: TodoRowContext;
  onActivate: (tab: TabInfo) => void;
  onSelect: () => void;
}) {
  const tabId = tabBrowserId(tab);
  const light = tabId === undefined ? undefined : context.statuses.get(tabId);
  const timer = tabId === undefined ? undefined : context.timers.get(tabId);
  const timerOpen = tabId !== undefined && context.timerTabId === tabId;
  const timersOn = context.displaySettings?.timers !== false;
  return (
    <>
      <ForgeRowLine
        tab={tab}
        entry={entry}
        truncate={context.truncate}
        current={tab.active === true}
        timer={timer}
        showTimer={timersOn}
        onActivate={() => onActivate(tab)}
        onFocus={onSelect}
        onFilterRef={context.onFilterRef}
      />
      <ForgeRowMeta tab={tab} targetBranch={entry?.targetBranch} targetTestId="zen-todo-target">
        <TabActions
          tags
          variant="icons"
          tab={tab}
          timer={timer}
          timerOpen={timerOpen}
          isTodo
          light={light}
          statusMenuOpen={tabId !== undefined && context.statusMenuTabId === tabId}
          onOpenStatusMenu={context.onOpenStatusMenu}
          onToggleTodo={() => context.onDone(tab)}
          onToggleTimer={context.onToggleTimerForm}
          onOpenTimerPopup={context.onOpenTimerPopup}
          actions={context.displaySettings ? tabActionFlags(context.displaySettings) : undefined}
        />
      </ForgeRowMeta>
      {timerOpen && timersOn && tabId !== undefined && (
        <div class="px-[var(--zen-row-pad)] pb-[var(--zen-space-2)]">
          <TimerForm
            compact
            timer={timer}
            onSet={(endAt, repeat) => context.onSetTimer(tabId, endAt, repeat)}
            onClear={() => context.onClearTimer(tabId)}
          />
        </div>
      )}
    </>
  );
}

function ReorderTodoRow({
  tab,
  entry,
  index,
  selected,
  context,
  onActivate,
  onSelect,
  onContextMenu,
  onDraggingChange,
}: {
  tab: TabInfo;
  entry?: ForgeIssueEntry;
  index: number;
  selected: boolean;
  context: TodoRowContext;
  onActivate: (tab: TabInfo) => void;
  onSelect: (index: number) => void;
  onContextMenu: (tab: TabInfo, event: MouseEvent) => void;
  onDraggingChange: (dragging: boolean) => void;
}) {
  const drag = useRowDrag(onDraggingChange);
  const tabId = tabBrowserId(tab);
  const light = tabId === undefined ? undefined : context.statuses.get(tabId);
  return (
    <Reorder.Item
      as="div"
      value={tabId}
      // Reorder only the slot; interpolating height stretched the timer form.
      layout="position"
      {...drag.itemProps}
      onClick={(event: MouseEvent) => {
        if (isTodoRowAction(event.target)) return;
        if (drag.consumeClick()) return;
        onActivate(tab);
      }}
      className={todoRowClass(light, selected, true)}
      data-testid="zen-todo-row"
      data-status-light={light}
      data-todo-selected={selected ? "true" : undefined}
      data-current={tab.active === true ? "true" : undefined}
      data-gap-pad=""
      onContextMenu={(event: MouseEvent) => onContextMenu(tab, event)}
      ref={scrollIntoViewWhen(selected)}
    >
      <TodoRowBody
        tab={tab}
        entry={entry}
        context={context}
        onActivate={(next) => {
          if (drag.consumeClick()) return;
          onActivate(next);
        }}
        onSelect={() => onSelect(index)}
      />
    </Reorder.Item>
  );
}

export function TodoNavigator({
  tabs,
  allTabs = tabs,
  statuses,
  statusMenuTabId,
  truncate,
  selectedIndex,
  onActivate,
  onSelect,
  onDone,
  onClear,
  onOpenStatusMenu,
  onContextMenu,
  onReorder,
  customTodos = [],
  allCustomTodos,
  renameCustomId = null,
  onRenameCustomTodo,
  onSetCustomTodoTimer,
  onDeleteCustomTodo,
  onReorderCustomTodos = noop,
  customStatusMenuId = null,
  onOpenCustomStatusMenu = noop,
  timers = NO_TIMERS,
  timerTabId = null,
  onToggleTimerForm = noop,
  onOpenTimerPopup = noop,
  onSetTimer = noop,
  onClearTimer = noop,
  displaySettings,
  onFilterRef,
  embedded = false,
  fill = true,
}: {
  /** The rows to list: every todo, or the ones an "@" query matches. */
  tabs: TabInfo[];
  /** Every todo, whatever the query; the count and the "Clear" menu act on these. */
  allTabs?: TabInfo[];
  statuses: Map<number, TrafficLight>;
  /** The tab whose status menu is open, if any. */
  statusMenuTabId: number | null;
  truncate: boolean;
  selectedIndex: number;
  onActivate: (tab: TabInfo) => void;
  onSelect: (index: number) => void;
  onDone: (tab: TabInfo) => void;
  /** Marks these todo tabs done. `close` also closes the tabs. */
  onClear: (tabIds: number[], close: boolean) => void;
  /** Opens the status menu under the button at `anchor`. */
  onOpenStatusMenu: (tab: TabInfo, anchor: DOMRect) => void;
  onContextMenu: (tab: TabInfo, event: MouseEvent) => void;
  /** Motion Reorder callback with the new tab-id order. Left out while filtering. */
  onReorder?: (tabIds: number[]) => void;
  /** Todos that live in storage rather than on a tab. New ones come from the header field. */
  customTodos?: CustomTodo[];
  /** Every custom todo, whatever the query; the "Clear" menu acts on these. */
  allCustomTodos?: CustomTodo[];
  /** Enter from search opens this custom todo's title for renaming. */
  renameCustomId?: string | null;
  onRenameCustomTodo?: (id: string, title: string) => void;
  onSetCustomTodoTimer?: (
    id: string,
    endAt: number | undefined,
    repeat?: CustomTodo["repeat"],
  ) => void;
  /** Motion Reorder callback with the new custom todo id order. */
  onReorderCustomTodos?: (ids: string[]) => void;
  /** The custom todo whose status menu is open, if any. */
  customStatusMenuId?: string | null;
  onOpenCustomStatusMenu?: (id: string, anchor: DOMRect) => void;
  /** A custom todo is removed by "Mark as done". */
  onDeleteCustomTodo?: (id: string) => void;
  timers?: Map<number, TabTimer>;
  /** The tab whose timer form is open, if any. */
  timerTabId?: number | null;
  onToggleTimerForm?: (tabId: number) => void;
  onOpenTimerPopup?: (tabId: number) => void;
  onSetTimer?: (tabId: number, endAt: number, repeat?: TabTimer["repeat"]) => void;
  onClearTimer?: (tabId: number) => void;
  /** Which row keys show, and whether issue tabs get their tag and ref. */
  displaySettings?: DisplaySettings;
  /** Right-click on an issue or request number: filter strictly to it (`ref:`). */
  onFilterRef?: (ref: string) => void;
  /**
   * Inside the issues pane on a narrow overlay: no card chrome and no
   * `@ Todos` title, because those already live on the shared header.
   */
  embedded?: boolean;
  /**
   * Grow and scroll inside the pane. Off when the list sits at the top of
   * All, so the shared issues scroll owns the column.
   */
  fill?: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  const clearCustom = allCustomTodos ?? customTodos;
  const reorderIds = tabBrowserIds(tabs);
  const detectForge = displaySettings?.detectForgeIssues !== false;
  const forgeEntries = useMemo(
    () =>
      detectForge
        ? new Map(buildForgeIssueEntries(tabs).map((entry) => [entry.tab, entry]))
        : new Map<TabInfo, ForgeIssueEntry>(),
    [detectForge, tabs],
  );
  const rowContext: TodoRowContext = {
    truncate,
    statuses,
    statusMenuTabId,
    timers,
    timerTabId,
    displaySettings,
    onDone,
    onOpenStatusMenu,
    onToggleTimerForm,
    onOpenTimerPopup,
    onSetTimer,
    onClearTimer,
    onFilterRef,
  };
  const canReorder = onReorder !== undefined && reorderIds.length === tabs.length;

  const listClass = cn(
    "cursor-text flex min-h-0 min-w-0 flex-col gap-[var(--zen-todo-gap)] overflow-x-hidden",
    fill ? "zen-scroll flex-1 overflow-y-auto" : "overflow-visible",
  );
  const groupClass = "flex min-w-0 shrink-0 flex-col gap-[var(--zen-todo-gap)]";

  const rows = tabs.map((tab, index) => {
    const selected = selectedIndex === index;
    const tabId = tabBrowserId(tab);
    const light = tabId === undefined ? undefined : statuses.get(tabId);
    const entry = forgeEntries.get(tab);
    if (canReorder && tabId !== undefined) {
      return (
        <ReorderTodoRow
          key={tabId}
          tab={tab}
          entry={entry}
          index={index}
          selected={selected}
          context={rowContext}
          onActivate={onActivate}
          onSelect={onSelect}
          onContextMenu={onContextMenu}
          onDraggingChange={setDragging}
        />
      );
    }
    return (
      <div
        key={tab.id ?? tab.domId ?? tab.url}
        class={todoRowClass(light, selected)}
        data-testid="zen-todo-row"
        data-status-light={light}
        data-todo-selected={selected ? "true" : undefined}
        data-current={tab.active === true ? "true" : undefined}
        data-gap-pad=""
        ref={scrollIntoViewWhen(selected)}
        onContextMenu={(event) => onContextMenu(tab, event)}
        onClick={(event) => {
          if (isTodoRowAction(event.target)) return;
          onActivate(tab);
        }}
      >
        <TodoRowBody
          tab={tab}
          entry={entry}
          context={rowContext}
          onActivate={onActivate}
          onSelect={() => onSelect(index)}
        />
      </div>
    );
  });

  return (
    <aside
      class={cn(
        "flex min-h-0 min-w-0 flex-col",
        fill && "flex-1",
        !embedded && "zs-card p-[var(--zen-space-5)]",
        dragging && "select-none",
      )}
      data-testid="zen-todo-column"
      data-dragging={dragging ? "true" : undefined}
    >
      {!embedded && (
        <div class="zs-head">
          <PrefixHint prefixes={TODO_NAVIGATOR_PREFIXES} column="todos" />
          <strong class="min-w-0 truncate font-[inherit] font-medium">Todos</strong>
          <span class="zs-head-rule" aria-hidden="true" />
          <span class="flex shrink-0 items-center gap-[var(--zen-space-2)]">
            <span class="text-zen-danger">{allTabs.length + clearCustom.length} to do</span>
            <TodoClearMenu
              tabs={allTabs}
              statuses={statuses}
              customTodos={clearCustom}
              onClear={onClear}
              onDeleteCustomTodo={onDeleteCustomTodo}
            />
          </span>
        </div>
      )}
      {/* One scroll area: tab todos, then custom todos, each reordered within its own group. */}
      <div class={cn(listClass, dragging && "select-none")} data-testid="zen-todo-list">
        {tabs.length === 0 && customTodos.length === 0 && (
          <p class="text-zen-muted m-0 py-[var(--zen-space-3)] text-center text-[length:var(--zen-text-sm)]">
            No matching todos.
          </p>
        )}
        {canReorder ? (
          <Reorder.Group
            as="div"
            axis="y"
            values={reorderIds}
            onReorder={onReorder}
            className={groupClass}
            data-testid="zen-todo-tab-list"
          >
            {rows}
          </Reorder.Group>
        ) : (
          rows
        )}
        {tabs.length > 0 && customTodos.length > 0 && (
          <hr
            class="border-zen-line mx-[var(--zen-space-3)] my-[var(--zen-space-3)] shrink-0 border-0 border-t border-solid"
            data-testid="zen-todo-divider"
          />
        )}
        {customTodos.length > 0 && (
          <Reorder.Group
            as="div"
            axis="y"
            values={customTodos.map((todo) => todo.id)}
            onReorder={onReorderCustomTodos}
            className={groupClass}
            data-testid="zen-custom-todo-list"
          >
            {customTodos.map((todo, index) => (
              <CustomTodoRow
                key={todo.id}
                todo={todo}
                truncate={truncate}
                selected={selectedIndex === tabs.length + index}
                startRename={renameCustomId === todo.id}
                statusMenuOpen={customStatusMenuId === todo.id}
                onRename={onRenameCustomTodo ?? noop}
                onSetTimer={onSetCustomTodoTimer ?? noop}
                onDelete={onDeleteCustomTodo ?? noop}
                onOpenStatusMenu={onOpenCustomStatusMenu}
                onSelect={() => onSelect(tabs.length + index)}
                onDraggingChange={setDragging}
              />
            ))}
          </Reorder.Group>
        )}
      </div>
    </aside>
  );
}
