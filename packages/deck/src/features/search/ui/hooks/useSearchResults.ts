import { useMemo } from "preact/hooks";
import {
  countForgeEntriesByKind,
  filterForgeEntriesByKind,
  type ForgeKindFilter,
} from "../../../forge/model/forge-filter";
import {
  openedForgeCollapsed,
  visibleForgeEntries,
  type ForgeCollapsedSet,
} from "../../../forge/model/forge-collapse";
import {
  bestForgeNavigatorIndex,
  buildForgeIssueEntries,
  buildSearchDocuments,
  buildSearchItems,
  excludePinnedSearchSources,
  filterSearchDocuments,
  queryHasFilterTerms,
  filterTodoTabs,
  groupForgeIssueEntries,
  groupSearchItems,
  parseForgeNavigatorQuery,
  parseTodoNavigatorQuery,
  pinnedFirst,
  rankForgeIssueEntries,
  type ForgeIssueSortMode,
} from "../../model/ranking";
import type { ForgeIssueEntry } from "../../../forge/model/forge-label";
import { activeCollapsedFolders, isUnderCollapsedFolder } from "../../model/tab-folder-collapse";
import type { DisplaySettings } from "../../../settings/model/display-settings";
import { layoutHasIssueColumns, type SearchLayout } from "../types";
import { applyTodoOrder, collectTodoTabs } from "../../../todos/model/todo";
import {
  parseTagQuery,
  resolveTagFilter,
  tabMatchesTagFilter,
} from "../../../tags/model/tag-query";
import type { TagDefinition } from "../../../tags/model/tags";
import {
  filterTabsByOperators,
  operatorsActive,
  parseQueryOperators,
} from "../../model/query-operators";
import {
  commandIgnoresEssentials,
  commandReskinsTabPane,
  parseSearchCommand,
  type SearchCommand,
} from "../../model/search-command";
import {
  isEssentialTab,
  tabKey,
  type SpaceInfo,
  type TabInfo,
  type TabTodo,
  type TrafficLight,
  type TabKey,
} from "../../../../shared/types";

export interface UseSearchResultsOptions {
  tabs: TabInfo[];
  spaces: SpaceInfo[];
  essentialNames: Record<string, string>;
  todos: Map<TabKey, TabTodo>;
  displaySettings: DisplaySettings;
  layout: SearchLayout;
  query: string;
  forgeSortMode: ForgeIssueSortMode;
  /** Saved todo-column tab IDs; missing IDs keep tab-list order. */
  todoOrder?: readonly TabKey[];
  /** Which kinds of issue-navigator entry are listed. */
  forgeKindFilter?: ForgeKindFilter;
  /** Keys of the navigator groups the user collapsed; their entries leave the keyboard order. */
  forgeCollapsed?: ForgeCollapsedSet;
  /** Collapsed tab folders, by `tabFolderKey`; ignored while a query is active. */
  tabFolderCollapsed?: ReadonlySet<string>;
  /** Tag definitions and per-tab tag IDs, for `tag:` terms. Without them `tag:` filters nothing out. */
  tags?: readonly TagDefinition[];
  tabTags?: ReadonlyMap<TabKey, readonly string[]>;
  /** Tab ids with a running timer, for `timer:` / `is:timer`. */
  timers?: ReadonlySet<TabKey>;
  /** Traffic lights, for `status:`. */
  statuses?: ReadonlyMap<TabKey, TrafficLight>;
  /** Keep snapshot order (Deck) instead of bubbling essentials/spaces. */
  preserveTabOrder?: boolean;
  /** Chrome Deck: the navigator groups by issue (unmatched first, then per-issue sections). */
  groupByIssue?: boolean;
}

/**
 * Everything derived from the raw snapshot plus the current query: the labelled
 * tab list, the forge entries, the ranked/filtered result set and its grouping.
 */
/** A stable empty set, so an absent prop does not rebuild every memo. */
const NO_COLLAPSED_FOLDERS: ReadonlySet<string> = new Set();
const NO_TAGS: readonly TagDefinition[] = [];
const NO_TAG_QUERY = { rest: "", names: [] as string[] };
const NO_TAB_TAGS: ReadonlyMap<TabKey, readonly string[]> = new Map();
const NO_TIMERS: ReadonlySet<TabKey> = new Set();
const NO_STATUSES: ReadonlyMap<TabKey, TrafficLight> = new Map();

export function useSearchResults({
  tabs,
  spaces,
  essentialNames,
  todos,
  displaySettings,
  layout,
  query: rawQuery,
  forgeSortMode,
  forgeKindFilter = "all",
  forgeCollapsed,
  tabFolderCollapsed,
  todoOrder = [],
  tags,
  tabTags = NO_TAB_TAGS,
  timers = NO_TIMERS,
  statuses = NO_STATUSES,
  preserveTabOrder = false,
  groupByIssue = false,
}: UseSearchResultsOptions) {
  const commandQuery = useMemo(() => parseSearchCommand(rawQuery), [rawQuery]);
  const operatorQuery = useMemo(() => parseQueryOperators(commandQuery.rest), [commandQuery.rest]);
  const command: SearchCommand | null = commandQuery.command;
  const operators = operatorQuery.operators;
  const queryForTags = operatorQuery.rest;
  // `tag:` terms come out of the query first; the rest searches as usual, and
  // the tags narrow the tab list and the issue navigator (not the todo column).
  // Without tags (the feature is off) `tag:` is ordinary text.
  const tagQuery = useMemo(
    () => (tags === undefined ? NO_TAG_QUERY : parseTagQuery(queryForTags)),
    [queryForTags, tags],
  );
  // A bare `tag:` still being typed is not searched for as text.
  const query =
    tags !== undefined && /(^|\s)tag:/i.test(queryForTags) ? tagQuery.rest : queryForTags;
  const tagFilter = useMemo(
    () => resolveTagFilter(tags ?? NO_TAGS, tagQuery.names),
    [tagQuery.names, tags],
  );
  const passesTagFilter = useMemo(
    () =>
      tagFilter === null
        ? undefined
        : (tab: TabInfo) => {
            const tabId = tabKey(tab);
            return tabId !== undefined && tabMatchesTagFilter(tabTags.get(tabId), tagFilter);
          },
    [tabTags, tagFilter],
  );
  // Essential tabs carry an extension-local name rather than a Zen label.
  const renamedTabs = useMemo(
    () =>
      tabs.map((tab) => {
        const essentialName = tab.domId ? essentialNames[tab.domId] : undefined;
        return essentialName ? { ...tab, customLabel: essentialName } : tab;
      }),
    [essentialNames, tabs],
  );

  const operatorContext = useMemo(
    () => ({
      todos: new Set(todos.keys()),
      timers,
      statuses,
    }),
    [statuses, timers, todos],
  );

  const labeledTabs = useMemo(
    () => filterTabsByOperators(renamedTabs, operators, operatorContext),
    [operatorContext, operators, renamedTabs],
  );

  // Computed over every tab regardless of the setting, so `visibleTabs` can
  // reuse it instead of re-parsing each tab's URL one array at a time.
  const allForgeEntries = useMemo(() => buildForgeIssueEntries(labeledTabs), [labeledTabs]);

  const taggedForgeEntries = useMemo(() => {
    if (!displaySettings.detectForgeIssues) return [];
    return passesTagFilter
      ? allForgeEntries.filter((entry) => passesTagFilter(entry.tab))
      : allForgeEntries;
  }, [allForgeEntries, displaySettings.detectForgeIssues, passesTagFilter]);

  // When `filterTodosFromForgeTree` is on, an issue or request marked as todo
  // leaves the Issues and Requests trees and lists under Todos. All still
  // counts it. When the setting is off, the row stays in the tree as a copy.
  const hideTodoForgeEntries =
    displaySettings.todos && displaySettings.filterTodosFromForgeTree && todos.size > 0;
  const isHiddenForgeTodo = (entry: ForgeIssueEntry) =>
    hideTodoForgeEntries && todos.has(tabKey(entry.tab) ?? -1);

  const forgeIssueEntries = useMemo(() => {
    if (!hideTodoForgeEntries) return taggedForgeEntries;
    return taggedForgeEntries.filter((entry) => !isHiddenForgeTodo(entry));
  }, [hideTodoForgeEntries, taggedForgeEntries, todos]);

  const visibleTabs = useMemo(() => {
    let taggedTabs = passesTagFilter ? labeledTabs.filter(passesTagFilter) : labeledTabs;
    // Leave Tabs: a todo lives under Todos, not in the overlay tab list. A `>`
    // command still sees those tabs, or `>close *` could never reach them.
    if (
      layoutHasIssueColumns(layout) &&
      displaySettings.todos &&
      displaySettings.filterTodosFromTabs &&
      todos.size > 0 &&
      command === null
    ) {
      taggedTabs = taggedTabs.filter((tab) => !todos.has(tabKey(tab) ?? -1));
    }
    // A `>` command acts on the Tabs pane, so issue and request tabs the tree
    // normally takes out of it stay in, or `>close *` could never reach them.
    if (!layoutHasIssueColumns(layout) || !displaySettings.forgeTree || command !== null) {
      return taggedTabs;
    }
    // Detected issue/request tabs live in the navigator, not the tab list
    // (with detection off they are ordinary tabs and stay).
    const hiddenTabs = new Set(
      (displaySettings.detectForgeIssues ? allForgeEntries : []).map((entry) => entry.tab),
    );
    return hiddenTabs.size === 0 ? taggedTabs : taggedTabs.filter((tab) => !hiddenTabs.has(tab));
  }, [allForgeEntries, command, displaySettings, labeledTabs, layout, passesTagFilter, todos]);

  // "@" sends the keyboard to the todo column; the rest of the query still
  // filters the tab list and the issue navigator, as "!" and "#" do.
  const todoNavigatorQuery = useMemo(() => parseTodoNavigatorQuery(query), [query]);

  const forgeNavigatorQuery = useMemo(
    () =>
      todoNavigatorQuery.active
        ? { active: false, filterQuery: todoNavigatorQuery.filterQuery }
        : parseForgeNavigatorQuery(query),
    [query, todoNavigatorQuery],
  );

  /** `#` and `!` pick a kind; otherwise the All / Issues / Requests control does. */
  const effectiveKindFilter: ForgeKindFilter = forgeNavigatorQuery.kind ?? forgeKindFilter;

  const forgeTreeCollapsed = useMemo(
    () =>
      openedForgeCollapsed(
        forgeCollapsed ?? new Set(),
        forgeNavigatorQuery.active ? effectiveKindFilter : undefined,
      ),
    [effectiveKindFilter, forgeCollapsed, forgeNavigatorQuery.active],
  );

  /** Every todo tab, whatever the query; decides whether the column is shown at all. */
  const allTodoTabs = useMemo(
    () => applyTodoOrder(collectTodoTabs(labeledTabs, todos), todoOrder),
    [labeledTabs, todoOrder, todos],
  );

  const todoTabs = useMemo(
    () =>
      todoNavigatorQuery.active
        ? filterTodoTabs(allTodoTabs, todoNavigatorQuery.filterQuery)
        : allTodoTabs,
    [allTodoTabs, todoNavigatorQuery],
  );

  const rankedForgeIssueEntries = useMemo(
    () => rankForgeIssueEntries(forgeIssueEntries, forgeNavigatorQuery.filterQuery),
    [forgeIssueEntries, forgeNavigatorQuery.filterQuery],
  );

  const filteredForgeIssueEntries = useMemo(
    () =>
      forgeNavigatorQuery.filterQuery.trim()
        ? rankedForgeIssueEntries.map(({ entry }) => entry)
        : forgeIssueEntries,
    [forgeIssueEntries, forgeNavigatorQuery.filterQuery, rankedForgeIssueEntries],
  );

  // The current tab's issue stays in the navigator as well as in the strip under
  // the search bar, as a normal current tab stays in its folder.
  const restBeforeKind = filteredForgeIssueEntries;

  const restBeforeKindAll = useMemo(() => {
    if (!forgeNavigatorQuery.filterQuery.trim()) return taggedForgeEntries;
    return rankForgeIssueEntries(taggedForgeEntries, forgeNavigatorQuery.filterQuery).map(
      ({ entry }) => entry,
    );
  }, [forgeNavigatorQuery.filterQuery, taggedForgeEntries]);

  // The kind tabs count what the query left, before the kind filter narrows it.
  // All includes todos; Issues and Requests omit them while they are moved out.
  const forgeKindCounts = useMemo(
    () => countForgeEntriesByKind(restBeforeKindAll, isHiddenForgeTodo),
    [hideTodoForgeEntries, restBeforeKindAll, todos],
  );

  const listedForgeIssueEntries = useMemo(
    () => filterForgeEntriesByKind(restBeforeKind, effectiveKindFilter),
    [effectiveKindFilter, restBeforeKind],
  );

  /** The tab the overlay was opened over, whatever the query or filters. */
  const currentTab = useMemo(() => labeledTabs.find((tab) => tab.active === true), [labeledTabs]);

  const currentTabForgeEntry = useMemo(
    () => (currentTab ? taggedForgeEntries.find((entry) => entry.tab === currentTab) : undefined),
    [currentTab, taggedForgeEntries],
  );

  /** The listed entries grouped into provider, project and branch, in the chosen sort. */
  const forgeProviderGroups = useMemo(
    () => groupForgeIssueEntries(listedForgeIssueEntries, forgeSortMode),
    [forgeSortMode, listedForgeIssueEntries],
  );

  // What the arrow keys walk: the visible entries only, so a hidden or
  // collapsed one can never be selected.
  const navigatorEntries = useMemo(
    () => visibleForgeEntries(forgeProviderGroups, forgeTreeCollapsed, groupByIssue),
    [forgeProviderGroups, forgeTreeCollapsed, groupByIssue],
  );

  const bestForgeIndex = useMemo(
    () =>
      bestForgeNavigatorIndex(
        navigatorEntries,
        rankedForgeIssueEntries,
        forgeNavigatorQuery.filterQuery,
      ),
    [forgeNavigatorQuery.filterQuery, navigatorEntries, rankedForgeIssueEntries],
  );

  // A navigator prefix hands the keyboard to another column; the rest of the
  // query still filters the tab list.
  const effectiveQuery =
    forgeNavigatorQuery.active || todoNavigatorQuery.active
      ? forgeNavigatorQuery.filterQuery
      : query;

  const listedForgeTabs = useMemo(
    () => new Set(listedForgeIssueEntries.map((entry) => entry.tab)),
    [listedForgeIssueEntries],
  );

  const searchable = useMemo(() => {
    const forgeTabs =
      forgeNavigatorQuery.active && !displaySettings.forgeTree
        ? visibleTabs.filter((tab) => listedForgeTabs.has(tab))
        : visibleTabs;
    const searchable = excludePinnedSearchSources(forgeTabs, spaces, {
      excludeSpaces: displaySettings.hideSpacesInOverlay,
      excludeEssentials: displaySettings.hideEssentialsInOverlay,
      query: effectiveQuery,
    });
    const tabs =
      command && commandIgnoresEssentials(command.name)
        ? searchable.tabs.filter((tab) => !isEssentialTab(tab))
        : searchable.tabs;
    if (command && commandReskinsTabPane(command.name)) {
      return { tabs, spaces: [] };
    }
    return { ...searchable, tabs };
  }, [
    command,
    displaySettings,
    effectiveQuery,
    forgeNavigatorQuery.active,
    listedForgeTabs,
    spaces,
    visibleTabs,
  ]);

  const searchDocuments = useMemo(
    () => buildSearchDocuments(buildSearchItems(searchable.tabs, searchable.spaces)),
    [searchable],
  );

  const filtered = useMemo(() => {
    const matches = filterSearchDocuments(searchDocuments, effectiveQuery);
    if (queryHasFilterTerms(effectiveQuery) || preserveTabOrder) {
      return matches;
    }
    return { items: pinnedFirst(matches.items), bestExactWordCount: 0 };
  }, [effectiveQuery, preserveTabOrder, searchDocuments]);

  // What a query matched, and the part of it the list shows: rows under a collapsed
  // folder stay in the folder's count but are not rows, so no key can select them.
  // The current tab is the exception and stays selectable in its folder.
  const matchedItems = filtered.items;
  const collapsedFolders = useMemo(
    () =>
      activeCollapsedFolders(tabFolderCollapsed ?? NO_COLLAPSED_FOLDERS, {
        query:
          operatorsActive(operators) || command !== null ? `${effectiveQuery} x` : effectiveQuery,
        groupFolders: displaySettings.groupFolders,
      }),
    [command, displaySettings.groupFolders, effectiveQuery, operators, tabFolderCollapsed],
  );
  const items = useMemo(
    () =>
      collapsedFolders.size === 0
        ? matchedItems
        : matchedItems.filter(
            (item) =>
              !isUnderCollapsedFolder(item, collapsedFolders, displaySettings.groupSubfolders),
          ),
    [collapsedFolders, displaySettings.groupSubfolders, matchedItems],
  );
  const bestTabWordCount = filtered.bestExactWordCount;
  // A `>` command acts on the Tabs pane, so an issue match must not take the
  // keyboard: the command would find no selected tab and fall back to the current one.
  const bestForgeWordCount = useMemo(() => {
    if (command !== null || !forgeNavigatorQuery.filterQuery.trim()) {
      return 0;
    }
    return rankedForgeIssueEntries.reduce((max, entry) => Math.max(max, entry.words), 0);
  }, [command, forgeNavigatorQuery.filterQuery, rankedForgeIssueEntries]);

  // Position of each item in the flat list, so rows can look up their index
  // without an indexOf scan per row while rendering nested groups.
  const itemIndices = useMemo(() => new Map(items.map((item, index) => [item, index])), [items]);

  const itemGroups = useMemo(
    () =>
      groupSearchItems(matchedItems, {
        groupFolders:
          command !== null && commandReskinsTabPane(command.name)
            ? false
            : displaySettings.groupFolders,
        groupSubfolders: displaySettings.groupSubfolders,
      }),
    [command, displaySettings.groupFolders, displaySettings.groupSubfolders, matchedItems],
  );

  return {
    command,
    operators,
    /** The `tag:` names in the query; empty when it has none. */
    tagNames: tagQuery.names,
    labeledTabs,
    taggedForgeEntries,
    forgeIssueEntries,
    visibleTabs,
    forgeNavigatorQuery,
    todoNavigatorQuery,
    allTodoTabs,
    todoTabs,
    rankedForgeIssueEntries,
    listedForgeIssueEntries,
    effectiveKindFilter,
    forgeTreeCollapsed,
    currentTab,
    currentTabForgeEntry,
    forgeKindCounts,
    forgeProviderGroups,
    navigatorEntries,
    bestForgeIndex,
    items,
    matchedItems,
    collapsedFolders,
    bestTabWordCount,
    bestForgeWordCount,
    itemIndices,
    itemGroups,
  };
}
