import { useRef } from "preact/hooks";
import { Reorder } from "motion/react";
import type { SearchItemGroup } from "../../model/ranking";
import { isCurrentTab, tabFolderKey } from "../../model/tab-folder-collapse";
import { TabFolderHeader } from "./TabFolderHeader";
import { TabSearchRow } from "./TabSearchRow";
import { entryTextClass } from "../lib/styles";
import type { DisplaySettings } from "../../../settings/model/display-settings";
import { statusRowClass } from "../../../status/ui/traffic-light";
import { isTodoRowAction, useRowDrag } from "../../../todos/ui/hooks/useRowDrag";
import {
  formatSpaceDisplayTitle,
  isEssentialTab,
  tabKey,
  type SearchItem,
  type TabInfo,
  type TabTimer,
  type TabTodo,
  type TrafficLight,
  type TabKey,
} from "../../../../shared/types";
import { tabListId } from "../../model/list-multi-select";
import { cn } from "@browser-deck/ui/cn";

export interface SearchResultsListProps {
  groups: SearchItemGroup[];
  /** Position of each item in the flat result list, for selection and refs. */
  itemIndices: Map<SearchItem, number>;
  selectedIndex: number;
  /** True while another overlay column owns the keyboard, so no result row looks selected. */
  navigateForge: boolean;
  displaySettings: DisplaySettings;
  /** Folders whose rows are folded away, by `tabFolderKey`; empty while a query is active. */
  collapsedFolders: ReadonlySet<string>;
  onToggleFolder: (key: string) => void;
  timers: Map<TabKey, TabTimer>;
  todos: Map<TabKey, TabTodo>;
  statuses: Map<TabKey, TrafficLight>;
  timerTabId: TabKey | null;
  /** The tab whose status menu is open, if any. */
  statusMenuTabId: TabKey | null;
  registerOption: (index: number, element: HTMLLIElement | null) => void;
  onActivate: (item: SearchItem) => void;
  onSelect?: (index: number) => void;
  /** When false, a row click selects only. Enter still activates. Default true. */
  clickOpensTab?: boolean;
  /** Ctrl/Shift pick set; a false return means the click was pick-only. */
  pickedIds?: ReadonlySet<string>;
  onListClick?: (tab: TabInfo, event: MouseEvent) => boolean;
  onReorder?: (ids: string[]) => void;
  /**
   * Deck owns the tabs: the loose list gets Zen's pinned/normal divider, and
   * a drag reports both sides. Dragging across the divider pins or unpins.
   */
  onArrange?: (pinned: string[], normal: string[]) => void;
  onOpenTab?: (tab: TabInfo) => void;
  onCloseTab?: (tab: TabInfo) => void;
  /** Right-click on a tab row; spaces have no menu. */
  onContextMenu: (tab: TabInfo, event: MouseEvent) => void;
  onFolderContextMenu?: (folder: { id: string; name: string }, event: MouseEvent) => void;
  onToggleTodo: (tabId: TabKey) => void;
  onToggleTimerForm: (tabId: TabKey) => void;
  onOpenTimerPopup: (tabId: TabKey) => void;
  onSetTimer: (tabId: TabKey, endAt: number, repeat?: TabTimer["repeat"]) => void;
  onClearTimer: (tabId: TabKey) => void;
  onOpenStatusMenu: (tab: TabInfo, anchor: DOMRect) => void;
}

/** Numbered by CSS counter (the list resets it), so no header text changes. */
const sectionHeaderClass = "zs-section-label";

function deckIdsForTabs(items: SearchItem[]): string[] | undefined {
  const tabs = items.filter((item) => item.kind === "tab");
  const ids = tabs.map((item) => item.data.domId);
  if (ids.length === 0 || ids.some((id) => !id)) return undefined;
  return ids as string[];
}

/** Renders the (possibly folder-nested) tab and space results. */
export function SearchResultsList(props: SearchResultsListProps) {
  return <>{renderGroups({ ...props, onDraggingChange: () => undefined }, props.groups, 0)}</>;
}

type ListProps = SearchResultsListProps & { onDraggingChange: (dragging: boolean) => void };

/** The divider's value among the dragged ids. */
const PIN_DIVIDER = "deck:divider";

function renderTabList(props: ListProps, tabs: SearchItem[], testId: string) {
  const listClass = "m-0 flex list-none flex-col gap-[var(--zen-tab-gap)] p-0";
  const onArrange = props.onArrange;
  const arrangeIds = onArrange
    ? (deckIdsForTabs(tabs) ?? (tabs.length === 0 ? [] : undefined))
    : undefined;
  if (onArrange && arrangeIds) {
    const isPin = (item: SearchItem) => item.kind === "tab" && item.data.pinned === true;
    const pins = tabs.filter(isPin);
    const rest = tabs.filter((item) => !isPin(item));
    const domId = (item: SearchItem) => (item.kind === "tab" ? item.data.domId : undefined);
    const values = [...pins.map(domId), PIN_DIVIDER, ...rest.map(domId)] as string[];
    return (
      <Reorder.Group
        as="ul"
        axis="y"
        values={values}
        onReorder={(next: string[]) => {
          const at = next.indexOf(PIN_DIVIDER);
          onArrange(next.slice(0, at), next.slice(at + 1));
        }}
        className={listClass}
        data-testid={testId}
      >
        {pins.map((item) => renderItem(props, item, true, domId(item)))}
        <Reorder.Item
          as="li"
          value={PIN_DIVIDER}
          layout="position"
          dragListener={false}
          className="zs-pin-divider my-[2px] h-px shrink-0 bg-[var(--zen-divider,currentColor)] opacity-20"
          data-testid="zen-pin-divider"
          role="separator"
          aria-label="Pinned above, tabs below"
        />
        {rest.map((item) => renderItem(props, item, true, domId(item)))}
      </Reorder.Group>
    );
  }
  const ids = props.onReorder ? deckIdsForTabs(tabs) : undefined;
  if (!ids || !props.onReorder) {
    return (
      <ul class={listClass} data-testid={testId}>
        {tabs.map((item) => renderItem(props, item))}
      </ul>
    );
  }
  return (
    <Reorder.Group
      as="ul"
      axis="y"
      values={ids}
      onReorder={props.onReorder}
      className={listClass}
      data-testid={testId}
    >
      {tabs.map((item) =>
        renderItem(props, item, true, item.kind === "tab" ? item.data.domId : undefined),
      )}
    </Reorder.Group>
  );
}

function renderGroups(
  props: ListProps,
  groups: SearchItemGroup[],
  level: number,
  /** A closed panel is drawing this group, so it must not repeat the current-tab row. */
  suppressKeep = false,
) {
  return groups.map((group, groupIndex) => {
    if (group.folderId === undefined) {
      const spaces = group.items.filter((item) => item.kind === "space");
      const essentialTabs = group.items.filter(
        (item) => item.kind === "tab" && isEssentialTab(item.data),
      );
      const tabs = group.items.filter((item) => item.kind === "tab" && !isEssentialTab(item.data));

      return (
        <section key={`ungrouped-${level}-${groupIndex}`} class="contents">
          {spaces.length > 0 && (
            <li class="min-w-0" data-testid="zen-space-section">
              <div class={sectionHeaderClass}>Spaces</div>
              <ul
                class="m-0 grid list-none grid-cols-3 gap-[var(--zen-space-gap)] p-0"
                data-testid="zen-space-grid"
              >
                {spaces.map((item) => renderItem(props, item))}
              </ul>
            </li>
          )}
          {essentialTabs.length > 0 && (
            <li class="min-w-0" data-testid="zen-essential-section">
              <div class={sectionHeaderClass}>Essential tabs</div>
              <ul class="zs-essential-grid" data-testid="zen-essential-grid">
                {essentialTabs.map((item) => renderItem(props, item))}
              </ul>
            </li>
          )}
          {tabs.length > 0 && (
            <li class="min-w-0">
              {/* Under folders, a bare list would read as part of the folder above it. */}
              {level === 0 && groups.some((other) => other.folderId !== undefined) && (
                <div class={sectionHeaderClass} data-testid="zen-ungrouped-heading">
                  Tabs
                </div>
              )}
              {renderTabList(props, tabs, "zen-tab-list")}
            </li>
          )}
        </section>
      );
    }

    const count = countTabs(group);
    const folderKey = tabFolderKey(group.folderId);
    const open = !props.collapsedFolders.has(folderKey);
    const showCurrent =
      !open && !suppressKeep && folderContainsCurrent(group) ? currentBranch(group) : undefined;

    return (
      <li
        key={`${group.folderId}-${level}-${groupIndex}`}
        class={cn(
          "zs-acc min-w-0",
          // A sub-folder follows its siblings by the folder gap; top-level sections are
          // spaced by the list's own section gap.
          level > 0 && "zs-subfolder mt-[var(--zen-folder-gap)]",
        )}
        data-testid="zen-folder-section"
        data-open={open || undefined}
      >
        <TabFolderHeader
          open={open}
          sub={level > 0}
          dim={level > 1}
          count={count}
          onToggle={() => props.onToggleFolder(folderKey)}
          onContextMenu={
            props.onFolderContextMenu
              ? (event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  props.onFolderContextMenu?.(
                    {
                      id: group.folderId!,
                      name: group.folderName ?? "Folder",
                    },
                    event,
                  );
                }
              : undefined
          }
        >
          {group.folderName}
        </TabFolderHeader>
        {showCurrent && (
          <ul class="zs-tree-kids m-0 flex list-none flex-col gap-[var(--zen-tab-gap)]">
            {showCurrent.items.map((item) => renderItem(props, item))}
            {renderGroups(props, showCurrent.children, level + 1)}
          </ul>
        )}
        {/* Stays mounted, like an issue folder, so the height can ease shut. */}
        <div class="zs-acc-panel" role="region" aria-hidden={!open}>
          <div class="zs-acc-clip" inert={!open}>
            <ul class="zs-tree-kids m-0 flex list-none flex-col gap-[var(--zen-tab-gap)]">
              {(showCurrent ? group.items.filter((item) => !isCurrentTab(item)) : group.items).map(
                (item) => renderItem(props, item, open),
              )}
              {renderGroups(props, group.children, level + 1, !open)}
            </ul>
          </div>
        </div>
      </li>
    );
  });
}

/** The current tab, and the sub-folders that lead to it. Everything else stays folded. */
function currentBranch(group: SearchItemGroup): {
  items: SearchItem[];
  children: SearchItemGroup[];
} {
  return {
    items: group.items.filter(isCurrentTab),
    children: group.children.filter(folderContainsCurrent),
  };
}

function folderContainsCurrent(group: SearchItemGroup): boolean {
  return group.items.some(isCurrentTab) || group.children.some(folderContainsCurrent);
}

/** Every tab in a folder, sub-folders included. */
function countTabs(group: SearchItemGroup): number {
  return group.items.length + group.children.reduce((sum, child) => sum + countTabs(child), 0);
}

function itemKey(item: SearchItem): string {
  if (item.kind === "space") {
    return `space:${item.data.id}`;
  }
  return `tab:${item.data.id ?? "none"}:${item.data.domId ?? item.data.url}`;
}

function renderItem(props: ListProps, item: SearchItem, interactive = true, reorderValue?: string) {
  return (
    <SearchResultRow
      key={itemKey(item)}
      props={props}
      item={item}
      interactive={interactive}
      reorderValue={reorderValue}
    />
  );
}

function SearchResultRow({
  props,
  item,
  interactive,
  reorderValue,
}: {
  props: ListProps;
  item: SearchItem;
  interactive: boolean;
  reorderValue?: string;
}) {
  const drag = useRowDrag(props.onDraggingChange);
  const {
    itemIndices,
    selectedIndex,
    navigateForge,
    timers,
    todos,
    timerTabId,
    registerOption,
    onActivate,
    onSelect,
    clickOpensTab = true,
    pickedIds,
    onListClick,
    onOpenTab,
    onCloseTab,
    onContextMenu,
    onToggleTodo,
    onToggleTimerForm,
    onOpenTimerPopup,
    onSetTimer,
    onClearTimer,
    statuses,
    statusMenuTabId,
    onOpenStatusMenu,
  } = props;

  const index = itemIndices.get(item) ?? -1;
  const selected = interactive && index >= 0 && !navigateForge && selectedIndex === index;
  const picked = item.kind === "tab" && (pickedIds?.has(tabListId(item.data)) ?? false);
  const tabId = item.kind === "tab" ? tabKey(item.data) : undefined;
  const live = item.kind === "tab" && item.data.id != null;
  const light = tabId === undefined ? undefined : statuses.get(tabId);
  const rowClass = cn(
    "zen-search-row zs-row flex min-w-0 cursor-pointer",
    item.kind === "space" ? "items-center" : "items-start",
    item.kind === "space"
      ? "[--zen-row-pad-y:var(--zen-space-pad)]"
      : isEssentialTab(item.data)
        ? "[--zen-row-pad-y:var(--zen-essential-pad)]"
        : "[--zen-row-pad-y:var(--zen-tab-pad)]",
    "rounded-[var(--zen-radius)] px-[var(--zen-row-pad)]",
    item.kind === "space" &&
      "min-h-[calc(var(--zen-row-height)*1.1)] justify-center gap-[var(--zen-space-2)] text-center",
    item.kind === "tab" && isEssentialTab(item.data) && "shadow-[inset_0_0_0_1px_var(--zs-hair)]",
    item.kind === "tab" && !live && "opacity-60",
    reorderValue && "cursor-grab",
    item.kind === "space" && item.data.isActive
      ? "bg-[var(--zs-key)] shadow-[var(--zs-key-shadow)]"
      : statusRowClass(light, selected || picked),
    picked && "ring-1 ring-inset ring-[var(--zs-hair)]",
  );

  const skipClick = useRef(false);

  const onRowClick = (event: MouseEvent) => {
    if (skipClick.current) {
      skipClick.current = false;
      event.preventDefault();
      return;
    }
    if (isTodoRowAction(event.target)) return;
    if (reorderValue && drag.consumeClick()) return;
    if (onListClick && item.kind === "tab") {
      const activate = onListClick(item.data, event);
      if (!activate) {
        event.preventDefault();
        onSelect?.(index);
        return;
      }
    }
    if (!clickOpensTab && item.kind === "tab") {
      onSelect?.(index);
      return;
    }
    onActivate(item);
  };

  const onRowPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || isTodoRowAction(event.target)) {
      if (reorderValue) drag.itemProps.onPointerDown(event);
      return;
    }
    if (onListClick && item.kind === "tab" && (event.ctrlKey || event.metaKey || event.shiftKey)) {
      skipClick.current = true;
      event.preventDefault();
      onListClick(item.data, event);
      onSelect?.(index);
      return;
    }
    if (reorderValue) drag.itemProps.onPointerDown(event);
  };

  const body =
    item.kind === "space" ? (
      <>
        <span class="flex size-[var(--zen-icon-lg)] shrink-0 items-center justify-center text-[length:var(--zen-text-base)] leading-none">
          {item.data.icon?.trim() || "◆"}
        </span>
        <span class={cn("zs-row-title", entryTextClass(props.displaySettings.truncateTabTitles))}>
          {formatSpaceDisplayTitle(item.data)}
        </span>
      </>
    ) : (
      <TabSearchRow
        tab={item.data}
        timer={timers.get(tabId ?? -1)}
        isTodo={tabId !== undefined && todos.has(tabId)}
        displaySettings={props.displaySettings}
        light={light}
        statusMenuOpen={tabId !== undefined && statusMenuTabId === tabId}
        onOpenStatusMenu={onOpenStatusMenu}
        timerOpen={timerTabId !== null && timerTabId === tabId}
        truncate={props.displaySettings.truncateTabTitles}
        displayTitle={
          isEssentialTab(item.data) ? item.data.customLabel?.trim() || item.data.title : undefined
        }
        onToggleTodo={onToggleTodo}
        onToggleTimer={onToggleTimerForm}
        onOpenTimerPopup={onOpenTimerPopup}
        onSetTimer={onSetTimer}
        onClearTimer={onClearTimer}
        onOpenTab={onOpenTab}
        onCloseTab={onCloseTab}
      />
    );

  const rowProps = {
    "data-testid": "zen-search-item",
    "data-selected": selected ? ("true" as const) : undefined,
    "data-picked": picked ? ("true" as const) : undefined,
    "data-current":
      item.kind === "tab" && item.data.active === true ? ("true" as const) : undefined,
    "data-timer-open":
      item.kind === "tab" && timerTabId !== null && timerTabId === tabId
        ? ("true" as const)
        : undefined,
    "data-live": item.kind === "tab" ? (live ? "true" : "false") : undefined,
    "data-essential":
      item.kind === "tab" && isEssentialTab(item.data) ? ("true" as const) : undefined,
    "data-status-light": light,
    "data-gap-pad": "",
    role: "option" as const,
    "aria-selected": selected,
    onContextMenu: (event: MouseEvent) => {
      if (item.kind === "tab") onContextMenu(item.data, event);
    },
    onClick: onRowClick,
    onPointerDown: onRowPointerDown,
  };

  const setRef = (element: HTMLLIElement | null) => {
    if (interactive && index >= 0) registerOption(index, element);
  };

  if (reorderValue) {
    return (
      <Reorder.Item
        as="li"
        value={reorderValue}
        layout="position"
        {...drag.itemProps}
        {...rowProps}
        className={rowClass}
        ref={setRef}
      >
        {body}
      </Reorder.Item>
    );
  }

  return (
    <li {...rowProps} class={rowClass} ref={setRef}>
      {body}
    </li>
  );
}
