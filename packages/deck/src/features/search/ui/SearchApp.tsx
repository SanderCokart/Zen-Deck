import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  FORGE_GROUP_BY_ISSUE_KEY,
  forgeFolderKeyFor,
  forgeTreeKeys,
  nearestCollapsedGroup,
  groupToCollapse,
  visibleForgeEntries,
} from "../../forge/model/forge-collapse";
import type { ForgeKindFilter } from "../../forge/model/forge-filter";
import { ForgeIssueNavigator } from "../../forge/ui/ForgeIssueNavigator";
import { useForgeCollapse, useStoredCollapse } from "../../forge/ui/useForgeCollapse";
import { useStoredValue, type StoredStateCache } from "@browser-deck/ui/hooks/useStoredValue";
import { useComplexitySetup } from "./hooks/useComplexitySetup";
import {
  collectTabFolderKeys,
  TAB_FOLDER_COLLAPSED_STORAGE_KEY,
} from "../model/tab-folder-collapse";
import {
  buildForgeIssueEntries,
  filterCustomTodos,
  parseTodoNavigatorQuery,
  type ForgeIssueSortMode,
} from "../model/ranking";
import { planSearchCommand, type SearchCommandPlan } from "../model/plan-search-command";
import { commandPaneTitle, parseSearchCommand, uniqueCommandNames } from "../model/search-command";
import { pluralize } from "../../../shared/text";
import { parseTodoPhrase } from "../../todos/model/todo-phrase";
import { TodoNavigator } from "../../todos/ui/TodoNavigator";
import { TodoClearMenu } from "../../todos/ui/components/TodoClearMenu";
import { useTodoOrder } from "../../todos/ui/useTodoOrder";
import { listSoonestTimers } from "../../timers/model/dock";
import { TimersDock } from "../../timers/ui/TimersDock";
import { UpcomingTimersStrip } from "../../timers/ui/UpcomingTimersStrip";
import { useTablessTimers } from "../../timers/ui/useTablessTimers";
import {
  TRAFFIC_LIGHT_MENU_SELECTOR,
  TRAFFIC_LIGHT_TRIGGER_SELECTOR,
  TrafficLightMenu,
} from "../../status/ui/TrafficLightMenu";
import { CurrentTabStrip } from "./components/CurrentTabStrip";
import { ActiveTimersPanel } from "./components/ActiveTimersPanel";
import { OmnibarViewPanel } from "./components/OmnibarViewPanel";
import { StatusBar } from "./components/StatusBar";
import { parsePinnedUrl } from "../model/pinned-url";
import { openFromQuery, type SearchEngineId } from "@browser-deck/core/search/web-search";
import { refFilterQuery } from "../model/query-operators";
import { EditPinnedUrlDialog } from "./components/EditPinnedUrlDialog";
import { RenameTabDialog } from "./components/RenameTabDialog";
import { TextPromptDialog } from "./components/TextPromptDialog";
import { SearchInput } from "./components/SearchInput";
import { SearchResultsList } from "./components/SearchResultsList";
import { useListMultiSelect } from "./hooks/useListMultiSelect";
import { forgeListId, tabListId } from "../model/list-multi-select";
import { bookmarkTabs } from "../model/bookmark-tabs";
import { SearchShell } from "./components/SearchShell";
import { clickClearsListPick, handleEmptySpaceMouseDown } from "./lib/empty-space-focus";
import { OVERLAY_STACK_TODOS_QUERY, overlayStacksTodos } from "./lib/overlay-layout";
import { useMediaQuery } from "@browser-deck/ui/hooks/useMediaQuery";
import { TabContextMenu, type TabContextMenuTags } from "./components/TabContextMenu";
import { quickTags } from "../../tags/model/tags";
import { TimerIcon } from "./components/TimerIcon";
import { useCloseOnOutsideClick } from "@browser-deck/ui/hooks/useCloseOnOutsideClick";
import { useDisplaySettings, type DisplaySettingsCache } from "./hooks/useDisplaySettings";
import { saveDisplaySettings } from "../../settings/model/display-settings";
import {
  applyPreset,
  type ComplexityFlags,
  type SearchInteraction,
  type SettingsCapabilities,
  ZEN_SEARCH_INTERACTION,
  ZEN_SETTINGS_CAPABILITIES,
} from "../../settings/model/complexity";
import { ComplexitySetupCard } from "./components/ComplexitySetupCard";
import { ShortcutNotice } from "../../shortcuts/ui/ShortcutNotice";
import type { RequiredShortcut } from "../../shortcuts/model/missing-shortcuts";
import { useOverlayEntrance } from "./hooks/useOverlayEntrance";
import { useEssentialTabNames } from "./hooks/useEssentialTabNames";
import { useSearchNavigation } from "./hooks/useSearchNavigation";
import { useSearchResults } from "./hooks/useSearchResults";
import { useSearchSnapshot, type SearchSnapshotCache } from "./hooks/useSearchSnapshot";
import { useTabRename } from "./hooks/useTabRename";
import { useTimerActions } from "./hooks/useTimerActions";
import { useStatusActions } from "./hooks/useStatusActions";
import { useTodoActions } from "./hooks/useTodoActions";
import { copyText } from "@browser-deck/ui/lib/copy-text";
import { stripTimerPrefixFromTab } from "./lib/format";
import { primaryButtonClass } from "./lib/styles";
import { layoutHasIssueColumns, layoutStaysOpen, type SearchLayout } from "./types";
import { debugError } from "@browser-deck/core/debug";
import { sendExtensionMessage } from "../../../shared/messaging/client";
import type { OmnibarView } from "../../../shared/messaging/protocol";
import {
  isActivatableTab,
  isEssentialTab,
  isPinnedTab,
  itemKey,
  MAX_DECK_ESSENTIALS,
  splitTabKeys,
  tabBrowserId,
  tabKey,
  type TabKey,
  tabBrowserIds,
  type SearchItem,
  type SpaceInfo,
  type TabInfo,
} from "../../../shared/types";
import { tabMatchesForgeProjectHome, type ForgeIssueEntry } from "../../forge/model/forge-label";
import type { ForgeOrganizeMode } from "../../forge/model/forge-tab-organize";
import { cn } from "@browser-deck/ui/cn";
import { CollapseAllButton } from "@browser-deck/ui/primitives/CollapseAllButton";
import { Led } from "@browser-deck/ui/primitives/Led";
import { TipText } from "@browser-deck/ui/primitives/Tooltip";
import { TooltipButton } from "./components/TooltipButton";
import { useSoundEngine } from "@browser-deck/ui/sound/SoundContext";
import { TagContext } from "../../tags/ui/TagContext";
import { TAG_MENU_TRIGGER_SELECTOR } from "../../tags/ui/TagButton";
import { TAG_MENU_SELECTOR, TagMenu } from "../../tags/ui/TagMenu";
import { useTags } from "../../tags/ui/useTags";
import { addTagToQuery } from "../../tags/model/tag-query";
import { searchableTags } from "../../tags/model/searchable-tags";
import { useCustomTodos } from "../../todos/ui/useCustomTodos";
import { resolveQuickAction, type CustomQuickAction } from "../../actions/model/quick-actions";
import { QuickActionContext } from "../../actions/ui/QuickActionContext";
import { useQuickActions } from "../../actions/ui/useQuickActions";

export type { SearchLayout };

type PanelView = Exclude<OmnibarView, { kind: "search" }>;

export interface SearchAppProps {
  onClose: () => void;
  pageJump?: number;
  layout?: SearchLayout;
  /** The overlay view to open on instead of the tab, issue and todo columns. */
  initialView?: OmnibarView;
  /**
   * Outlives this component, so the next mount paints the last snapshot and
   * display settings at once instead of waiting for fresh ones.
   */
  cache?: SearchSessionCache;
  /**
   * Bumped each time the preloaded omnibar is shown. The deck stays mounted;
   * a new value clears the query and focuses the input without a new snapshot.
   */
  reveal?: number;
  /** Bumped when Alt+F toggles an animated overlay off so it exits before hiding. */
  hideRequest?: number;
  /** First-run complexity card; hide flags this app cannot honour. */
  settingsCapabilities?: SettingsCapabilities;
  /** Click-to-open, Deck reorder, Open key, bulk pin/close. */
  searchInteraction?: SearchInteraction;
  /** Commands the user must bind by hand; a bar asks for them while unbound. */
  requiredShortcuts?: readonly RequiredShortcut[];
  /**
   * Overlay open/close whoosh. Chrome Deck's in-page frame leaves this off:
   * its AudioContext stays suspended, so the content script / offscreen
   * document plays those voices instead.
   */
  playOpenTransitionSound?: boolean;
}

export type SearchSessionCache = SearchSnapshotCache & DisplaySettingsCache & StoredStateCache;

export function createSearchSessionCache(): SearchSessionCache {
  return {};
}

/**
 * The search surface: toolbar popup, in-page overlay, or Chrome side panel
 * (issues, requests, todos, timers; no tab list). State lives in the hooks
 * under `hooks/`; this component wires them to the pieces under `components/`.
 */
export function SearchApp({
  onClose,
  pageJump = 5,
  layout = "popup",
  initialView,
  cache,
  reveal,
  hideRequest = 0,
  settingsCapabilities = ZEN_SETTINGS_CAPABILITIES,
  searchInteraction = ZEN_SEARCH_INTERACTION,
  requiredShortcuts,
  playOpenTransitionSound = true,
}: SearchAppProps) {
  const compact = layout === "popup";
  const isSidePanel = layout === "sidepanel";
  const isNewTab = layout === "newtab";
  const staysOpen = layoutStaysOpen(layout);
  const hasIssueColumns = layoutHasIssueColumns(layout);
  // Overlay and side panel swap columns for the timer form; the popup opens a window.
  const swapsViews = hasIssueColumns;
  // A search view is no panel: it only fills in the query.
  const initialQuery = initialView?.kind === "search" ? initialView.query : "";
  const [view, setView] = useState<PanelView | undefined>(
    swapsViews && initialView?.kind !== "search" ? initialView : undefined,
  );

  const [query, setQuery] = useState(initialQuery);
  // Text a tag chip or other control puts in the search field.
  const [queryRequest, setQueryRequest] = useState<{ value: string; id: number } | undefined>();
  const [renameCustomId, setRenameCustomId] = useState<string | null>(null);
  const [closeRequest, setCloseRequest] = useState(0);
  const revealSeen = useRef(reveal);
  const [forgeSortMode, setForgeSortMode] = useState<ForgeIssueSortMode>("asc");
  const todoOrder = useTodoOrder(cache);
  const [forgeKindFilter, setForgeKindFilter] = useState<ForgeKindFilter>("all");
  const [forgeTodosOnly, setForgeTodosOnly] = useState(false);
  // All, Issues and Requests each remember their own collapsed groups.
  const forgeCollapse = useForgeCollapse(forgeKindFilter, cache);
  // Navigator grouping: by issue in Deck-owned mode, by branch (tree) in Zen;
  // the header toggle flips it and the choice is remembered.
  const { value: groupByIssue, set: setGroupByIssue } = useStoredValue<boolean>(
    FORGE_GROUP_BY_ISSUE_KEY,
    (raw) => (typeof raw === "boolean" ? raw : searchInteraction.deckBulkTabActions),
    cache,
    { initial: searchInteraction.deckBulkTabActions, label: "forge grouping" },
  );
  const tabFolderCollapse = useStoredCollapse(TAB_FOLDER_COLLAPSED_STORAGE_KEY, cache);
  const [timerTabId, setTimerTabId] = useState<TabKey | null>(null);
  const [showTimers, setShowTimers] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    tab: TabInfo;
    x: number;
    y: number;
    pickedTabs: TabInfo[];
  } | null>(null);
  const tabPick = useListMultiSelect();
  const forgePick = useListMultiSelect();
  /** Right-click on the tab list's empty space (the list background menu). */
  const [listMenu, setListMenu] = useState<{ x: number; y: number } | null>(null);

  // A tab's status menu has `tabId`; a custom todo's has `customId` instead.
  const [statusMenu, setStatusMenu] = useState<{
    tabId?: TabKey;
    customId?: string;
    x: number;
    y: number;
  } | null>(null);
  const [pinnedUrlDialog, setPinnedUrlDialog] = useState<{
    tab: TabInfo;
    tabId: number | undefined;
    value: string;
    error: string | null;
  } | null>(null);
  const [folderMenu, setFolderMenu] = useState<{
    id: string;
    name: string;
    x: number;
    y: number;
  } | null>(null);
  const [folderPrompt, setFolderPrompt] = useState<{
    mode: "create" | "rename";
    folderId?: string;
    tab?: TabInfo;
    /** A picked set filed into the new folder (create mode). */
    tabs?: readonly TabInfo[];
    /** The section the new folder belongs to; a tab's own section when filing tabs. */
    pinned?: boolean;
    value: string;
    error: string | null;
  } | null>(null);
  const [bookmarkPrompt, setBookmarkPrompt] = useState<{
    tabs: readonly TabInfo[];
    value: string;
    error: string | null;
  } | null>(null);

  const {
    tabs,
    spaces,
    timers,
    todos,
    statuses,
    tabTags,
    loadError,
    loaded: snapshotLoaded,
    setTabs,
    setTimers,
    setTodos,
    settleTodoWrite,
    setStatuses,
    setTabTags,
  } = useSearchSnapshot(cache);
  const { displaySettings, loaded: settingsLoaded, setDisplaySettings } = useDisplaySettings(cache);
  const surfaceSettings = useMemo(
    () =>
      isSidePanel
        ? {
            ...displaySettings,
            detectForgeIssues: true,
            forgeTree: true,
            todos: true,
            timers: true,
          }
        : displaySettings,
    [displaySettings, isSidePanel],
  );
  const { setupDone, completeSetup } = useComplexitySetup();
  const [setupDraft, setSetupDraft] = useState<ComplexityFlags>(() => applyPreset("simple"));
  // First run: the New Tab page is often the first surface people see, so it
  // gets the setup card too, not only the Alt+F overlay.
  const setupInProgress = (layout === "overlay" || isNewTab) && !setupDone;
  const { essentialNames, setEssentialNames } = useEssentialTabNames();
  const sound = useSoundEngine({
    enabled: displaySettings.soundEnabled,
    volume: displaySettings.soundVolume,
  });

  const quickActions = useQuickActions(cache);
  const tagState = useTags({
    cache,
    tabTags,
    setTabTags,
    onLatch: (down) => sound.play(down ? "latch-down" : "latch-up"),
    onOpen: () => {
      setStatusMenu(null);
      setContextMenu(null);
    },
  });
  const timerIds = useMemo(() => new Set(timers.keys()), [timers]);
  const commandNames = useMemo(
    () => ({
      folders: uniqueCommandNames(tabs.map((tab) => tab.folderName)),
      spaces: uniqueCommandNames([
        ...spaces.map((space) => space.name),
        ...tabs.map((tab) => tab.workspaceName),
      ]),
    }),
    [spaces, tabs],
  );
  // `tag:` searches custom tags and, with the setting on, GitHub/GitLab labels.
  const search = useMemo(
    () =>
      searchableTags({
        tabs,
        customTags: displaySettings.tags ? tagState.tags : undefined,
        customTabTags: displaySettings.tags ? tabTags : undefined,
        forgeLabels: displaySettings.forgeLabels,
      }),
    [displaySettings.forgeLabels, displaySettings.tags, tabTags, tabs, tagState.tags],
  );
  const results = useSearchResults({
    tabs,
    spaces,
    essentialNames,
    todos,
    displaySettings: surfaceSettings,
    layout,
    query,
    forgeSortMode,
    forgeKindFilter,
    forgeCollapsed: forgeCollapse.collapsed,
    tabFolderCollapsed: tabFolderCollapse.collapsed,
    todoOrder: todoOrder.order,
    tags: search.tags,
    tabTags: search.tabTags,
    timers: timerIds,
    statuses,
    preserveTabOrder: searchInteraction.preserveTabOrder,
    groupByIssue,
  });

  const listedTabs = useMemo(
    () => results.matchedItems.flatMap((item) => (item.kind === "tab" ? [item.data] : [])),
    [results.matchedItems],
  );
  const tabPickOrder = useMemo(
    () =>
      results.matchedItems.flatMap((item) =>
        item.kind === "tab" && results.itemIndices.has(item) ? [tabListId(item.data)] : [],
      ),
    [results.itemIndices, results.matchedItems],
  );
  const forgePickOrder = useMemo(
    () => results.navigatorEntries.map((entry) => forgeListId(entry)),
    [results.navigatorEntries],
  );
  // The tab on screen: the pick model always keeps it picked in the tab list.
  const activeTabRow = tabs.find((tab) => tab.active);
  const activePickId = activeTabRow ? tabListId(activeTabRow) : undefined;
  /** The pick the list background menu acts on. */
  const listPickedTabs = listedTabs.filter((tab) => tabPick.selection.ids.has(tabListId(tab)));

  const onTimerFormClose = useCallback(() => setTimerTabId(null), []);
  const timerActions = useTimerActions({
    setTimers,
    onTimerFormClose,
  });

  const rename = useTabRename({ essentialNames, setEssentialNames, setTabs });
  const todoActions = useTodoActions({ setTodos, setStatuses, settleTodoWrite });
  const statusActions = useStatusActions({ setStatuses });
  const customTodos = useCustomTodos(cache);
  const tablessTimers = useTablessTimers(cache);
  const closeTagMenu = tagState.closeMenu;
  // Read through a ref so the tag context does not change on every keystroke.
  const latestQuery = useRef(query);
  latestQuery.current = query;
  const tagContext = useMemo(
    () => ({
      ...tagState.context,
      filterByTag: (name: string) => {
        const next = addTagToQuery(latestQuery.current, name);
        setQuery(next);
        setQueryRequest((current) => ({ value: next, id: (current?.id ?? 0) + 1 }));
        navigation.inputRef.current?.focus();
      },
    }),
    // `navigation` is declared further down; its input ref is stable.
    [tagState.context],
  );
  // Right-clicking an issue or request number replaces the query with its `ref:`.
  const filterByRef = useCallback(
    (ref: string) => {
      const next = refFilterQuery(ref);
      if (!next) return;
      sound.play("tick");
      setQuery(next);
      setQueryRequest((current) => ({ value: next, id: (current?.id ?? 0) + 1 }));
      navigation.inputRef.current?.focus();
    },
    // `navigation` is declared further down; its input ref is stable.
    [sound],
  );
  const todoTabs = results.todoTabs;
  const listedCustomTodos = useMemo(
    () =>
      results.todoNavigatorQuery.active
        ? filterCustomTodos(customTodos.todos, results.todoNavigatorQuery.filterQuery)
        : customTodos.todos,
    [customTodos.todos, results.todoNavigatorQuery],
  );

  useCloseOnOutsideClick(contextMenu !== null, "[data-testid='zen-tab-context-menu']", () =>
    setContextMenu(null),
  );

  useCloseOnOutsideClick(listMenu !== null, "[data-testid='zen-list-context-menu']", () =>
    setListMenu(null),
  );

  useCloseOnOutsideClick(folderMenu !== null, "[data-testid='zen-folder-context-menu']", () =>
    setFolderMenu(null),
  );

  useCloseOnOutsideClick(
    statusMenu !== null,
    `${TRAFFIC_LIGHT_MENU_SELECTOR}, ${TRAFFIC_LIGHT_TRIGGER_SELECTOR}`,
    () => setStatusMenu(null),
  );

  useCloseOnOutsideClick(
    tagState.menu !== null,
    `${TAG_MENU_SELECTOR}, ${TAG_MENU_TRIGGER_SELECTOR}`,
    closeTagMenu,
  );

  /** The tab the omnibar or popup was opened over, which the header buttons act on. */
  const currentTabId = useMemo(() => {
    const current = tabs.find((tab) => tab.active === true);
    return current ? tabBrowserId(current) : undefined;
  }, [tabs]);

  // In the overlay the host overrides toggle like the timers; the toolbar
  // popup opens them in their own window and has no pressed state.
  // With no focused tab the view lists every tab's routes, and the button
  // still toggles it.
  const hostsOpen = swapsViews && view?.kind === "hosts" && view.tabId === currentTabId;
  const openHostOverrides = useCallback(
    (tabId: number | undefined) => {
      if (swapsViews) {
        setView({ kind: "hosts", tabId });
        return;
      }
      void sendExtensionMessage({ type: "openHostOverridesPopup", tabId }).catch((error) =>
        debugError("Could not open host overrides:", error),
      );
    },
    [swapsViews],
  );

  const openTimer = useCallback(
    (tabId: TabKey) => {
      if (swapsViews) setView({ kind: "timer", tabId });
      else timerActions.openTimerPopup(tabId);
    },
    [swapsViews, timerActions],
  );

  /** Empty space in the tab list: the list background menu (rows keep their own). */
  const openListContextMenu = (event: MouseEvent) => {
    if (searchInteraction.listBackgroundMenu !== true) return;
    const target = event.target instanceof Element ? event.target : null;
    if (
      target?.closest(
        "[data-testid='zen-search-item'], [data-testid='zen-folder-group'], [role='option'], button, input, [role='menu'], [role='dialog']",
      )
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    setStatusMenu(null);
    closeTagMenu();
    setContextMenu(null);
    setListMenu({ x: event.clientX, y: event.clientY });
    sound.play("open");
  };

  const openContextMenu = useCallback(
    (tab: TabInfo, event: MouseEvent, pickedTabs: TabInfo[] = [tab]) => {
      if (!displaySettings.contextMenu && !searchInteraction.deckBulkTabActions) return;
      event.preventDefault();
      setListMenu(null);
      setStatusMenu(null);
      closeTagMenu();
      setContextMenu({ tab, x: event.clientX, y: event.clientY, pickedTabs });
      sound.play("open");
    },
    [closeTagMenu, displaySettings.contextMenu, searchInteraction.deckBulkTabActions, sound],
  );

  const openTabContextMenu = useCallback(
    (tab: TabInfo, event: MouseEvent) => {
      const pick = tabPick.contextMenu(tabListId(tab));
      openContextMenu(
        tab,
        event,
        listedTabs.filter((item) => pick.ids.has(tabListId(item))),
      );
    },
    [listedTabs, openContextMenu, tabPick],
  );

  const openForgeContextMenu = useCallback(
    (tab: TabInfo, event: MouseEvent) => {
      const entry =
        results.navigatorEntries.find((item) => item.tab === tab) ??
        results.listedForgeIssueEntries.find((item) => item.tab === tab);
      if (!entry) {
        openContextMenu(tab, event);
        return;
      }
      const pick = forgePick.contextMenu(forgeListId(entry));
      const seen = new Set<string>();
      const pickedTabs: TabInfo[] = [];
      for (const item of results.navigatorEntries) {
        if (!pick.ids.has(forgeListId(item))) continue;
        const id = tabListId(item.tab);
        if (seen.has(id)) continue;
        seen.add(id);
        pickedTabs.push(item.tab);
      }
      openContextMenu(tab, event, pickedTabs);
    },
    [forgePick, openContextMenu, results.listedForgeIssueEntries, results.navigatorEntries],
  );

  /** Reload by Chrome id where live here; by Deck id where live elsewhere or unloaded (loads it). */
  const reloadPickedTabs = useCallback((picked: readonly TabInfo[]) => {
    const tabIds = picked.flatMap((tab) => {
      const tabId = tabBrowserId(tab);
      return tabId != null ? [tabId] : [];
    });
    const deckTabIds = picked.flatMap((tab) =>
      tabBrowserId(tab) == null && tab.domId ? [tab.domId] : [],
    );
    if (tabIds.length === 0 && deckTabIds.length === 0) return;
    void sendExtensionMessage({
      type: "reloadTabs",
      tabIds,
      ...(deckTabIds.length > 0 ? { deckTabIds } : {}),
    }).catch((error) => debugError("Could not reload tabs:", error));
  }, []);

  const closeDeckRows = useCallback(
    (picked: readonly TabInfo[]) => {
      tabPick.clear();
      forgePick.clear();
      if (searchInteraction.deckBulkTabActions) {
        const ids = picked.flatMap((item) => (item.domId ? [item.domId] : []));
        if (ids.length > 0) {
          void sendExtensionMessage({ type: "closeDeckTabs", ids }).catch((error) =>
            debugError("Could not close tabs:", error),
          );
          return;
        }
      }
      for (const item of picked) {
        const tabId = tabBrowserId(item);
        if (tabId === undefined) continue;
        void sendExtensionMessage({ type: "closeTab", tabId }).catch((error) =>
          debugError("Could not close tab:", error),
        );
      }
    },
    [forgePick, searchInteraction.deckBulkTabActions, tabPick],
  );

  const toggleStatusMenu = useCallback(
    (tab: TabInfo, anchor: DOMRect) => {
      const tabId = tabKey(tab);
      setContextMenu(null);
      closeTagMenu();
      // The status key latches while its menu is open.
      if (tabId !== undefined) sound.play(statusMenu?.tabId === tabId ? "latch-up" : "latch-down");
      setStatusMenu((current) =>
        tabId === undefined || current?.tabId === tabId
          ? null
          : { tabId, x: anchor.left, y: anchor.bottom + 4 },
      );
    },
    [closeTagMenu, sound, statusMenu],
  );

  const toggleCustomStatusMenu = useCallback(
    (customId: string, anchor: DOMRect) => {
      setContextMenu(null);
      closeTagMenu();
      sound.play(statusMenu?.customId === customId ? "latch-up" : "latch-down");
      setStatusMenu((current) =>
        current?.customId === customId ? null : { customId, x: anchor.left, y: anchor.bottom + 4 },
      );
    },
    [closeTagMenu, sound, statusMenu],
  );

  const requestClose = useCallback(() => {
    if (staysOpen) return;
    if (layout !== "overlay") {
      onClose();
      return;
    }
    setCloseRequest((current) => current + 1);
  }, [layout, onClose, staysOpen]);

  const activateTab = useCallback(
    (tabId: number | undefined, domId: string | undefined, label: string) => {
      void sendExtensionMessage({ type: "switchTab", tabId, domId: domId || undefined })
        .then(requestClose)
        .catch((error) => debugError(`Could not switch ${label}:`, error));
    },
    [requestClose],
  );

  const activateItem = useCallback(
    (item: SearchItem) => {
      if (item.kind === "space") {
        void sendExtensionMessage({ type: "switchSpace", spaceId: item.data.id })
          .then(requestClose)
          .catch((error) => debugError("Could not switch space:", error));
        return;
      }
      if (!isActivatableTab(item.data)) return;
      activateTab(tabBrowserId(item.data), item.data.domId, "tab");
    },
    [activateTab, requestClose],
  );

  const activateForgeEntry = useCallback(
    (entry: ForgeIssueEntry) => {
      if (!isActivatableTab(entry.tab)) return;
      activateTab(tabBrowserId(entry.tab), entry.tab.domId, "issue tab");
    },
    [activateTab],
  );

  const activateTodoTab = useCallback(
    (tab: TabInfo) => {
      if (!isActivatableTab(tab)) return;
      activateTab(tabBrowserId(tab), tab.domId, "todo tab");
    },
    [activateTab],
  );

  const onToggleTodo = useCallback(
    (tabId: TabKey) => {
      const wasTodo = todos.has(tabId);
      sound.play(wasTodo ? "success" : "mark");
      todoActions.setTodo(tabId, wasTodo ? "none" : "todo");
    },
    [sound, todoActions, todos],
  );

  const onToggleTimerForm = useCallback(
    (tabId: TabKey) => {
      if (timerTabId !== tabId) sound.play("open");
      setTimerTabId((current) => (current === tabId ? null : tabId));
    },
    [sound, timerTabId],
  );

  const runCustomQuickAction = useCallback(
    (tab: TabInfo, action: CustomQuickAction) => {
      const tabId = tabBrowserId(tab);
      if (tabId === undefined) return;
      const effect = resolveQuickAction(action.command);
      switch (effect.type) {
        case "setTimer":
          // A timer from a quick action is not tied to a tab, so it does not
          // depend on which row is selected.
          sound.play("mark");
          tablessTimers.add(action.title, effect.endAt);
          return;
        case "invalidTimer":
          sound.play("error");
          return;
        case "openTimer":
          if (isEssentialTab(tab)) openTimer(tabId);
          else onToggleTimerForm(tabId);
          return;
        case "closeTab":
          closeDeckRows([tab]);
          return;
        case "setStatus":
          sound.play("tick");
          statusActions.setStatus(tabId, effect.light);
          return;
        case "toggleTag": {
          const assigned = tabTags.get(tabId)?.includes(effect.tagId) === true;
          sound.play(assigned ? "latch-up" : "latch-down");
          tagState.toggleTag(tabId, effect.tagId);
        }
      }
    },
    [
      closeDeckRows,
      onToggleTimerForm,
      openTimer,
      sound,
      statusActions,
      tabTags,
      tablessTimers,
      tagState,
    ],
  );

  const quickActionContext = useMemo(
    () => ({ config: quickActions.value, run: runCustomQuickAction }),
    [quickActions.value, runCustomQuickAction],
  );

  // Size the overlay to the columns that are actually on screen. Using the
  // detection flag here reserved a second column before any issues existed,
  // so the panel jumped the moment the snapshot arrived.
  const narrowOverlay = useMediaQuery(OVERLAY_STACK_TODOS_QUERY);
  const mergeTodosIntoForge =
    isSidePanel ||
    overlayStacksTodos({
      overlay: layout === "overlay" || isNewTab,
      narrow: narrowOverlay,
      todoColumn: displaySettings.overlayTodoColumn,
    });
  // Keep the issues pane when every issue is a todo, so the stacked All /
  // Issues / Requests / Todos control does not collapse into the old column.
  const showForgeColumn =
    surfaceSettings.forgeTree &&
    (isSidePanel ||
      results.forgeIssueEntries.length > 0 ||
      (mergeTodosIntoForge && results.taggedForgeEntries.length > 0));
  // An empty column stays hidden so the overlay keeps its size; new todos come
  // from the search field (`@` then Shift+Enter).
  const showTodoColumn =
    surfaceSettings.todos && (results.allTodoTabs.length > 0 || customTodos.todos.length > 0);
  const showCurrentTabStrip =
    !isSidePanel &&
    !isNewTab &&
    Boolean(results.currentTab) &&
    !(view?.kind === "timer" || view?.kind === "hosts") &&
    (layout !== "overlay" || displaySettings.fullscreen);
  // Fullscreen overlay: dock when there is a third column. Side panel: dock
  // under the stacked issues/todos so timers stay visible in a narrow pane.
  const showTimersDock =
    surfaceSettings.timers &&
    (timers.size > 0 || tablessTimers.timers.length > 0) &&
    (isSidePanel ||
      ((layout === "overlay" || isNewTab) &&
        (layout === "newtab" || displaySettings.fullscreen) &&
        !mergeTodosIntoForge));
  // Stacked overlay (no timers column): the next timers sit in the NOW-row gap
  // as compact LCD chips instead.
  const showCompactTimers =
    !isSidePanel &&
    layout === "overlay" &&
    displaySettings.fullscreen &&
    surfaceSettings.timers &&
    mergeTodosIntoForge &&
    (timers.size > 0 || tablessTimers.timers.length > 0);
  const compactUpcomingTimers = showCompactTimers
    ? listSoonestTimers([...timers.values()].filter((timer) => itemKey(timer) !== currentTabId))
    : [];
  // Below 2400, todos share the issues pane so they do not eat a third of the
  // overlay. At 2400px and up they get a column when overlayTodoColumn is on.
  const stackTodosWithForge = mergeTodosIntoForge && showForgeColumn && showTodoColumn;
  // All is the default stacked view and lists todos on top. The Todos tab (or
  // an `@` query) is the only way the tree hides.
  const todosOnly =
    stackTodosWithForge &&
    (results.todoNavigatorQuery.active || forgeTodosOnly) &&
    !results.forgeNavigatorQuery.active;
  const includeTodosGroup =
    stackTodosWithForge && results.effectiveKindFilter === "all" && !todosOnly;
  const showRightColumn = (showTodoColumn && !stackTodosWithForge) || showTimersDock;
  const overlayColumns = 1 + (showForgeColumn ? 1 : 0) + (showRightColumn ? 1 : 0);
  const overlayAspect = overlayColumns === 3 ? "2/1" : overlayColumns === 2 ? "3/2" : "1/1";
  const overlayOpen = useOverlayEntrance(
    layout === "overlay",
    settingsLoaded &&
      forgeCollapse.loaded &&
      tabFolderCollapse.loaded &&
      todoOrder.loaded &&
      tagState.loaded &&
      quickActions.loaded &&
      (setupDone ? snapshotLoaded : true),
  );

  const shiftEnterRef = useRef(() => undefined as void);
  const navigation = useSearchNavigation({
    layout,
    query,
    pageJump,
    items: results.items,
    navigatorEntries: results.navigatorEntries,
    todoTabs,
    customTodos: listedCustomTodos,
    forgeNavigatorQuery: results.forgeNavigatorQuery,
    todoNavigatorQuery: results.todoNavigatorQuery,
    bestForgeIndex: results.bestForgeIndex,
    bestTabWordCount: results.bestTabWordCount,
    bestForgeWordCount: results.bestForgeWordCount,
    onClose: () => {
      if (!staysOpen) {
        requestClose();
        return;
      }
      if (view) {
        setView(undefined);
        return;
      }
      if (query) {
        setQuery("");
        setQueryRequest((current) => ({ value: "", id: (current?.id ?? 0) + 1 }));
      }
    },
    onActivateItem: activateItem,
    onActivateForgeEntry: activateForgeEntry,
    onActivateTodoTab: activateTodoTab,
    onActivateCustomTodo: (todo) => setRenameCustomId(todo.id),
    onWebSearch: () => shiftEnterRef.current(),
    focusOnMount: reveal === undefined || reveal > 0,
    onForgeGroupKey: (action, entry, index) => {
      const { collapsed, setCollapsed } = forgeCollapse;
      const providers = results.forgeProviderGroups;
      let key: string | undefined;
      if (action === "collapse") {
        key = entry
          ? groupToCollapse(entry, collapsed, forgeFolderKeyFor(entry, providers, groupByIssue))
          : undefined;
      } else {
        key = nearestCollapsedGroup(providers, collapsed, index, groupByIssue);
      }
      if (!key) return undefined;
      sound.play("tick");
      setCollapsed(key, action === "collapse");
      const next = new Set(collapsed);
      if (action === "collapse") next.add(key);
      else next.delete(key);
      return visibleForgeEntries(providers, next, groupByIssue).length;
    },
  });

  const revealing = reveal !== undefined && reveal !== revealSeen.current;
  const revealedQuery = initialView?.kind === "search" ? initialView.query : "";

  useEffect(() => {
    if (!revealing || reveal === undefined) return;
    revealSeen.current = reveal;
    setQuery(revealedQuery);
    setView(swapsViews && initialView && initialView.kind !== "search" ? initialView : undefined);
    setTimerTabId(null);
    setShowTimers(false);
    setContextMenu(null);
    setListMenu(null);
    setStatusMenu(null);
    closeTagMenu();
    setPinnedUrlDialog(null);
    const frame = requestAnimationFrame(() => {
      const input = navigation.inputRef.current;
      if (input && !input.hasAttribute("inert")) input.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [reveal, initialView, swapsViews, navigation.inputRef]);

  shiftEnterRef.current = () => {
    const typed = navigation.inputRef.current?.value ?? query;
    if (displaySettings.todos) {
      const parsed = parseTodoNavigatorQuery(typed);
      if (parsed.active) {
        const todo = parseTodoPhrase(parsed.filterQuery);
        if (todo === null) {
          sound.play("error");
          return;
        }
        sound.play("mark");
        customTodos.add(todo);
        setQuery("@");
        setQueryRequest((current) => ({ value: "@", id: (current?.id ?? 0) + 1 }));
        return;
      }
    }
    const url = openFromQuery(displaySettings.searchEngine, typed);
    if (!url) return;
    void sendExtensionMessage({ type: "openUrl", url })
      .then(requestClose)
      .catch((error) => debugError("Could not open web search:", error));
  };

  const executePlanRef = useRef<(plan: SearchCommandPlan) => void>(() => undefined);
  const runCommandRef = useRef(() => undefined as void);
  runCommandRef.current = () => {
    const typed = navigation.inputRef.current?.value ?? query;
    const parsed = parseSearchCommand(typed);
    const command = parsed.command ?? results.command;
    if (!command) return;
    const plan = planSearchCommand({
      command,
      items: results.items,
      selected: results.items[navigation.selectedIndex],
      current: results.currentTab,
    });
    if (plan.type === "error") {
      sound.play("error");
      return;
    }
    if (plan.type === "noop") return;
    executePlanRef.current(plan);
  };

  executePlanRef.current = (plan) => {
    const clearField = () => {
      setQuery("");
      setQueryRequest((current) => ({ value: "", id: (current?.id ?? 0) + 1 }));
    };
    const finish = (tone: "success" | "mark" | "tick") => {
      sound.play(tone);
      clearField();
    };
    const fail = (label: string, error: unknown) => {
      sound.play("error");
      debugError(label, error);
    };
    // Command targets as rows. A Deck tab with no live tab here is keyed by
    // its Deck id; splitTabKeys turns keys into the tabIds/deckTabIds fields
    // the Deck-aware messages take. Zen targets are all browser-id keys, so
    // Zen sees the same messages as before.
    const deckOwnedMode = searchInteraction.deckBulkTabActions;
    const targetKeys = (targets: readonly TabInfo[]): TabKey[] =>
      targets.flatMap((tab) => {
        const id = tabBrowserId(tab);
        if (id !== undefined) return [id];
        const key = tabKey(tab);
        return key !== undefined ? [key] : tab.domId ? [tab.domId] : [];
      });
    const deckIdsOf = (targets: readonly TabInfo[]): string[] =>
      targets.flatMap((tab) => (tab.domId ? [tab.domId] : []));
    /** Targets with no Deck id: the plain browser-id messages still serve them. */
    const plainBrowserIdsOf = (targets: readonly TabInfo[]): number[] =>
      targets.flatMap((tab) => {
        if (tab.domId) return [];
        const id = tabBrowserId(tab);
        return id !== undefined ? [id] : [];
      });
    if (plan.type === "clear-todos") {
      const count = results.allTodoTabs.length + customTodos.todos.length;
      if (count === 0) return;
      todoActions.clearTodos(
        results.allTodoTabs.flatMap((tab) => {
          const id = tabKey(tab);
          return id === undefined ? [] : [id];
        }),
        false,
      );
      for (const todo of customTodos.todos) customTodos.remove(todo.id);
      finish("success");
      return;
    }
    if (plan.type === "fold") {
      tabFolderCollapse.setKeys(collectTabFolderKeys(results.itemGroups));
      forgeCollapse.setKeys(
        forgeTreeKeys(results.forgeProviderGroups, includeTodosGroup, groupByIssue),
      );
      finish("tick");
      return;
    }
    if (plan.type === "unfold") {
      tabFolderCollapse.setKeys([]);
      forgeCollapse.setKeys([]);
      finish("tick");
      return;
    }
    if (plan.type === "delete" || plan.type === "dedupe") {
      if (deckOwnedMode) {
        // Remove the Deck rows outright: closeTab on a pin would only unload it.
        const deckIds = deckIdsOf(plan.tabs);
        if (deckIds.length > 0) {
          void sendExtensionMessage({ type: "removeDeckTabs", ids: deckIds }).catch((error) =>
            fail("Could not delete tabs:", error),
          );
        }
        for (const tabId of plainBrowserIdsOf(plan.tabs)) {
          void sendExtensionMessage({ type: "closeTab", tabId }).catch((error) =>
            fail("Could not delete tab:", error),
          );
        }
        finish("success");
        return;
      }
      for (const tabId of plan.tabIds) {
        void sendExtensionMessage({ type: "closeTab", tabId }).catch((error) =>
          fail("Could not delete tab:", error),
        );
      }
      finish("success");
      return;
    }
    if (plan.type === "close") {
      void sendExtensionMessage({ type: "sleepTabs", ...splitTabKeys(targetKeys(plan.tabs)) })
        .then(() => finish("success"))
        .catch((error) => fail("Could not close tabs:", error));
      return;
    }
    if (plan.type === "reload") {
      void sendExtensionMessage({ type: "reloadTabs", ...splitTabKeys(targetKeys(plan.tabs)) })
        .then(() => finish("tick"))
        .catch((error) => fail("Could not reload tabs:", error));
      return;
    }
    if (plan.type === "open") {
      if (!deckOwnedMode) {
        // One message: the background wakes discarded tabs together and
        // switches once, instead of activating each tab in turn.
        finish("success");
        void sendExtensionMessage({ type: "openTabs", tabIds: plan.tabIds })
          .then(() => requestClose())
          .catch((error) => fail("Could not open tabs:", error));
        return;
      }
      void (async () => {
        for (const tab of plan.tabs) {
          await sendExtensionMessage({
            type: "switchTab",
            tabId: tabBrowserId(tab),
            domId: tab.domId || undefined,
          });
        }
      })()
        .then(() => {
          if (plan.tabs.length > 0) requestClose();
          finish("success");
        })
        .catch((error) => fail("Could not open tabs:", error));
      return;
    }
    if (plan.type === "group") {
      if (searchInteraction.manageDeckFolders) {
        void (async () => {
          const plainIds = plainBrowserIdsOf(plan.tabs);
          if (plainIds.length > 0) {
            await sendExtensionMessage({ type: "groupTabs", tabIds: plainIds, name: plan.name });
          }
          const deckIds = deckIdsOf(plan.tabs);
          if (deckIds.length > 0) {
            // The new folder takes the section its tabs live in, as a folder
            // made for a tab in the panel menu does.
            const pinned = plan.tabs.some((tab) => tab.pinned === true || isEssentialTab(tab));
            const created = await sendExtensionMessage({
              type: "createDeckFolder",
              name: plan.name,
              pinned,
            });
            await sendExtensionMessage({
              type: "moveDeckTabsToFolder",
              ids: deckIds,
              folderId: created.id,
            });
          }
        })()
          .then(() => finish("success"))
          .catch((error) => fail("Could not group tabs:", error));
        return;
      }
      void sendExtensionMessage({ type: "groupTabs", tabIds: plan.tabIds, name: plan.name })
        .then(() => finish("success"))
        .catch((error) => fail("Could not group tabs:", error));
      return;
    }
    if (plan.type === "space") {
      if (deckOwnedMode) {
        void (async () => {
          const plainIds = plainBrowserIdsOf(plan.tabs);
          if (plainIds.length > 0) {
            await sendExtensionMessage({
              type: "moveTabsToNamedSpace",
              tabIds: plainIds,
              name: plan.name,
            });
          }
          const deckIds = deckIdsOf(plan.tabs);
          if (deckIds.length > 0) {
            const byName = (list: readonly SpaceInfo[]) =>
              list.find((space) => space.name.toLowerCase() === plan.name.toLowerCase());
            const wasActiveId = spaces.find((space) => space.isActive)?.id;
            let space = byName(spaces);
            if (!space) {
              await sendExtensionMessage({ type: "createDeckSpace", name: plan.name });
              const fresh = await sendExtensionMessage({ type: "getSpaces" }).catch(
                () => [] as SpaceInfo[],
              );
              space = byName(fresh);
              if (!space) throw new Error(`Space “${plan.name}” was not created.`);
            }
            await sendExtensionMessage({
              type: "moveDeckTabsToSpace",
              ids: deckIds,
              spaceId: space.id,
            });
            // Creating a Deck space switches this window to it; put the window back.
            if (wasActiveId && wasActiveId !== space.id) {
              await sendExtensionMessage({ type: "switchSpace", spaceId: wasActiveId });
            }
          }
        })()
          .then(() => finish("success"))
          .catch((error) => fail("Could not move tabs:", error));
        return;
      }
      void sendExtensionMessage({
        type: "moveTabsToNamedSpace",
        tabIds: plan.tabIds,
        name: plan.name,
      })
        .then(() => finish("success"))
        .catch((error) => fail("Could not move tabs:", error));
      return;
    }
    if (plan.type === "todo") {
      for (const key of targetKeys(plan.tabs)) todoActions.setTodo(key, plan.status);
      finish(plan.status === "todo" ? "mark" : "success");
      return;
    }
    if (plan.type === "alarm") {
      if (!tablessTimers.add(plan.title, plan.endAt, plan.repeat)) {
        sound.play("error");
        return;
      }
      finish("mark");
      return;
    }
    if (plan.type === "timer") {
      for (const key of targetKeys(plan.tabs)) timerActions.setTimer(key, plan.endAt, plan.repeat);
      finish("mark");
    }
  };

  const onSearchEngineChange = (engineId: SearchEngineId) => {
    const next = { ...displaySettings, searchEngine: engineId };
    setDisplaySettings(next);
    void saveDisplaySettings(next).catch((error) =>
      debugError("Could not save search engine:", error),
    );
  };

  const closeView = useCallback(() => {
    setView(undefined);
    navigation.inputRef.current?.focus();
  }, [navigation.inputRef]);

  const onEmptySpaceMouseDown = useCallback(
    (event: MouseEvent) => {
      if (event.button === 0 && clickClearsListPick(event.target)) {
        tabPick.clear();
        forgePick.clear();
      }
      handleEmptySpaceMouseDown(event, navigation.inputRef.current);
    },
    [forgePick, navigation.inputRef, tabPick],
  );

  const tagMenuOpen = tagState.menu !== null;

  // Tags show on issue, request and todo rows only, so only their context menu offers them.
  const contextMenuTags = ((): TabContextMenuTags | undefined => {
    if (!contextMenu || !displaySettings.tags) return undefined;
    const tab = contextMenu.tab;
    const tabId = tabKey(tab);
    if (tabId === undefined) return undefined;
    if (
      !todos.has(tabId) &&
      !results.forgeIssueEntries.some((entry) => tabKey(entry.tab) === tabId)
    ) {
      return undefined;
    }
    return {
      tags: quickTags(tagState.tags),
      allTags: tagState.tags,
      assignedIds: tabTags.get(tabId) ?? [],
      onCreate: (name) => {
        sound.play("mark");
        tagState.createAndAssign(tabId, name);
      },
      onToggle: (tagId) => {
        sound.play("tick");
        tagState.toggleTag(tabId, tagId);
      },
      onOpenAll: (anchor) => {
        setContextMenu(null);
        tagState.context.toggleMenu(tab, anchor);
      },
    };
  })();
  // Escape always closes the whole search, whatever view, menu or form is
  // open. Embedded panels leave Escape to this handler.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      // An open tag menu has its own input; Escape closes just the menu.
      if (tagMenuOpen) {
        closeTagMenu();
        return;
      }
      if (event.target instanceof Element) {
        if (event.target.closest("[data-testid='zen-custom-todo-row']")) return;
        // The host override editors close themselves on Escape.
        if (event.target.closest("[data-host-editor]")) return;
      }
      requestClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [closeTagMenu, requestClose, tagMenuOpen]);

  const timersOpen = swapsViews ? view?.kind === "timers" : showTimers;
  const toggleTimers = () => {
    if (swapsViews) setView(view?.kind === "timers" ? undefined : { kind: "timers" });
    else setShowTimers(!showTimers);
  };

  const iconButtonClass = cn(
    primaryButtonClass,
    "inline-flex shrink-0 items-center justify-center p-0",
    "size-[var(--zen-control)]",
  );

  const tabFolderKeys = useMemo(
    () => collectTabFolderKeys(results.itemGroups),
    [results.itemGroups],
  );
  // A "#" or "@" query still filters the tab list with whatever follows the prefix.
  const tabFilter =
    results.forgeNavigatorQuery.active || results.todoNavigatorQuery.active
      ? results.forgeNavigatorQuery.filterQuery
      : query;
  const paneTitle = results.command ? commandPaneTitle(results.command) : null;
  const showTabCollapse =
    (layout === "overlay" || isNewTab) &&
    paneTitle === null &&
    displaySettings.groupFolders &&
    tabFilter.trim() === "" &&
    tabFolderKeys.length > 0;
  // Stored keys, not the folders held open so the current tab stays visible.
  const tabsAllCollapsed =
    showTabCollapse && tabFolderKeys.every((key) => tabFolderCollapse.collapsed.has(key));
  const tabCount = results.matchedItems.filter((item) => item.kind === "tab").length;
  const onToggleAllTabs = () => {
    tabFolderCollapse.setKeys(tabsAllCollapsed ? [] : tabFolderKeys);
  };

  const forgeKeys = useMemo(
    () => forgeTreeKeys(results.forgeProviderGroups, includeTodosGroup, groupByIssue),
    [groupByIssue, includeTodosGroup, results.forgeProviderGroups],
  );
  const showForgeCollapse = forgeKeys.length > 0 && !results.forgeNavigatorQuery.active;
  const forgeAllCollapsed =
    showForgeCollapse && forgeKeys.every((key) => results.forgeTreeCollapsed.has(key));
  const onToggleAllForge = () => {
    forgeCollapse.setKeys(forgeAllCollapsed ? [] : forgeKeys);
  };

  // Fullscreen is a full-bleed chassis with inner cards as panes. Spotlight is
  // already a card, so a nested Tabs card reads as glass on glass.
  const nestedPanes =
    (layout === "overlay" && displaySettings.fullscreen) || isSidePanel || isNewTab;

  const renderTodoNavigator = (embedded: boolean, fill = true) => (
    <TodoNavigator
      embedded={embedded}
      fill={fill}
      tabs={todoTabs}
      allTabs={results.allTodoTabs}
      statuses={statuses}
      statusMenuTabId={statusMenu?.tabId ?? null}
      truncate={surfaceSettings.truncateIssueTitles}
      selectedIndex={navigation.activePane === "todos" ? navigation.selectedTodoIndex : -1}
      onActivate={activateTodoTab}
      onSelect={navigation.setSelectedTodoIndex}
      onDone={(tab) => {
        const tabId = tabKey(tab);
        if (tabId !== undefined) {
          sound.play("success");
          todoActions.setTodo(tabId, "none");
        }
      }}
      onClear={(tabIds, close) => {
        sound.play("success");
        todoActions.clearTodos(tabIds, close);
      }}
      onOpenStatusMenu={toggleStatusMenu}
      onContextMenu={openContextMenu}
      customTodos={listedCustomTodos}
      allCustomTodos={customTodos.todos}
      renameCustomId={renameCustomId}
      onRenameCustomTodo={(id, title) => {
        setRenameCustomId(null);
        customTodos.rename(id, title);
      }}
      onSetCustomTodoTimer={customTodos.setTimer}
      onDeleteCustomTodo={(id) => {
        sound.play("success");
        customTodos.remove(id);
      }}
      onReorderCustomTodos={customTodos.reorder}
      customStatusMenuId={statusMenu?.customId ?? null}
      onOpenCustomStatusMenu={toggleCustomStatusMenu}
      timers={timers}
      timerTabId={timerTabId}
      onToggleTimerForm={onToggleTimerForm}
      onOpenTimerPopup={openTimer}
      onSetTimer={timerActions.setTimer}
      onClearTimer={timerActions.clearTimer}
      displaySettings={surfaceSettings}
      onFilterRef={filterByRef}
      onReorder={
        results.todoNavigatorQuery.active
          ? undefined
          : (ids) => {
              todoOrder.setOrder(ids);
              const selected = todoTabs[navigation.selectedTodoIndex];
              const selectedId = selected ? tabKey(selected) : undefined;
              if (selectedId === undefined) return;
              const nextIndex = ids.indexOf(selectedId);
              if (nextIndex >= 0) {
                navigation.setSelectedTodoIndex(nextIndex);
              }
            }
      }
    />
  );

  const renderTimersDock = () => (
    <TimersDock
      timers={timers}
      tablessTimers={tablessTimers.timers}
      onClearTablessTimer={tablessTimers.remove}
      onClearAll={timerActions.clearAllTimers}
      onClearTimer={timerActions.clearTimer}
      onActivateTimer={(key) => {
        const tab = tabs.find((item) => tabKey(item) === key);
        activateTab(
          typeof key === "number" ? key : undefined,
          tab?.domId ?? (typeof key === "string" ? key : undefined),
          "timer tab",
        );
      }}
      onEditTimer={openTimer}
    />
  );

  return (
    <TagContext.Provider value={displaySettings.tags ? tagContext : null}>
      <QuickActionContext.Provider value={quickActionContext}>
        <SearchShell
          layout={layout}
          onClose={onClose}
          onRequestClose={requestClose}
          displaySettings={displaySettings}
          aspect={layout === "overlay" || isNewTab ? overlayAspect : "1/1"}
          chassis={
            setupInProgress
              ? "setup"
              : isSidePanel
                ? "sidepanel"
                : isNewTab
                  ? "fullscreen"
                  : undefined
          }
          open={layout === "overlay" ? overlayOpen : true}
          shownGeneration={reveal}
          closeRequest={closeRequest + hideRequest}
          sound={sound}
          playOpenTransitionSound={playOpenTransitionSound}
          onEmptySpaceMouseDown={onEmptySpaceMouseDown}
        >
          {requiredShortcuts && requiredShortcuts.length > 0 ? (
            <ShortcutNotice required={requiredShortcuts} />
          ) : null}
          {setupInProgress ? (
            <ComplexitySetupCard
              settings={{ ...displaySettings, ...setupDraft }}
              capabilities={settingsCapabilities}
              {...(searchInteraction.setupIntro ? { intro: searchInteraction.setupIntro } : {})}
              onChange={setSetupDraft}
              onOpenTransitionChange={(openTransition) => {
                const next = { ...displaySettings, openTransition };
                setDisplaySettings(next);
                void saveDisplaySettings(next).catch((error) =>
                  debugError("Could not save open transition:", error),
                );
              }}
              onContinue={() => {
                const next = { ...displaySettings, ...setupDraft };
                setDisplaySettings(next);
                void saveDisplaySettings(next).catch((error) =>
                  debugError("Could not save complexity:", error),
                );
                completeSetup();
              }}
            />
          ) : (
            <>
              <div class="mb-[var(--zen-space-5)] flex items-center gap-[var(--zen-space-3)]">
                <SearchInput
                  inputRef={navigation.inputRef}
                  compact={compact}
                  initialValue={revealing ? revealedQuery : query}
                  resetToken={reveal}
                  inert={view?.kind === "timer" || view?.kind === "hosts"}
                  searchEngine={displaySettings.searchEngine}
                  onSearchEngineChange={onSearchEngineChange}
                  todos={surfaceSettings.todos}
                  forge={surfaceSettings.detectForgeIssues}
                  onQueryChange={(next) => {
                    setQuery(next);
                    // Typing goes back to the search the input is for.
                    if (view) setView(undefined);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && event.shiftKey) {
                      const typed = event.currentTarget.value;
                      if (parseSearchCommand(typed).command) {
                        event.preventDefault();
                        // The field flushes the query in this same keydown; wait
                        // so the plan sees the filtered list, not the previous one.
                        requestAnimationFrame(() => {
                          requestAnimationFrame(() => runCommandRef.current());
                        });
                        return;
                      }
                    }
                    navigation.onKeyDown(event);
                  }}
                  valueRequest={queryRequest}
                  tags={search.tags}
                  names={commandNames}
                />
                {surfaceSettings.timers && (
                  <TooltipButton
                    label={timersOpen ? "Close active timers" : "Show active timers"}
                    tooltip={timersOpen ? "Close timers" : "Timers"}
                    class={cn(iconButtonClass, "relative")}
                    aria-pressed={timersOpen}
                    onClick={toggleTimers}
                  >
                    <TimerIcon class="size-[var(--zen-icon-md)]" />
                    <Led on={timersOpen} />
                    {!timersOpen && timers.size > 0 && (
                      <span
                        class={cn(
                          "bg-zen-badge absolute -top-1 -right-1 rounded-full text-center text-white",
                          "min-w-[var(--zen-icon-md)] px-[var(--zen-space-1)]",
                          "text-[length:var(--zen-text-xs)] leading-[var(--zen-icon-md)]",
                        )}
                      >
                        {timers.size}
                      </span>
                    )}
                  </TooltipButton>
                )}
                {displaySettings.hosts && (
                  <TooltipButton
                    label="Host overrides for this tab"
                    tooltip="Hosts"
                    class={cn(iconButtonClass, "relative")}
                    aria-pressed={swapsViews ? hostsOpen : undefined}
                    onClick={() => {
                      // Without a focused tab it opens on every tab's routes.
                      if (hostsOpen) closeView();
                      else openHostOverrides(currentTabId);
                    }}
                  >
                    <span aria-hidden="true" class="text-[length:var(--zen-text-base)]">
                      ⇄
                    </span>
                    {swapsViews && <Led on={hostsOpen} />}
                  </TooltipButton>
                )}
                <TooltipButton
                  label="Open display settings"
                  tooltip="Settings"
                  class={iconButtonClass}
                  onClick={() =>
                    void sendExtensionMessage({ type: "openSettings" }).catch((error) =>
                      debugError("Could not open settings:", error),
                    )
                  }
                >
                  <span aria-hidden="true" class="text-[length:var(--zen-text-base)]">
                    ⚙
                  </span>
                </TooltipButton>
              </div>
              {showCurrentTabStrip && results.currentTab ? (
                <div
                  class="mb-[var(--zen-space-5)] flex max-w-full min-w-0 shrink-0 items-center justify-between gap-[var(--zen-space-4)]"
                  data-testid="zen-header-row"
                >
                  {showCurrentTabStrip && results.currentTab ? (
                    <CurrentTabStrip
                      tab={results.currentTab}
                      forgeEntry={results.currentTabForgeEntry}
                      timer={timers.get(currentTabId ?? -1)}
                      isTodo={todos.has(currentTabId ?? -1)}
                      light={currentTabId === undefined ? undefined : statuses.get(currentTabId)}
                      statusMenuOpen={
                        currentTabId !== undefined && statusMenu?.tabId === currentTabId
                      }
                      truncate={
                        results.currentTabForgeEntry
                          ? displaySettings.truncateIssueTitles
                          : displaySettings.truncateTabTitles
                      }
                      compact={compact}
                      onContextMenu={openContextMenu}
                      onToggleTodo={onToggleTodo}
                      onOpenTimer={openTimer}
                      onOpenStatusMenu={toggleStatusMenu}
                      onClose={requestClose}
                      displaySettings={displaySettings}
                    />
                  ) : (
                    <span />
                  )}
                  {compactUpcomingTimers.length > 0 && (
                    <UpcomingTimersStrip
                      timers={compactUpcomingTimers}
                      tabs={tabs}
                      forgeEntries={results.taggedForgeEntries}
                      onActivateTimer={(key) => {
                        const tab = tabs.find((item) => tabKey(item) === key);
                        activateTab(
                          typeof key === "number" ? key : undefined,
                          tab?.domId ?? (typeof key === "string" ? key : undefined),
                          "timer tab",
                        );
                      }}
                      onEditTimer={openTimer}
                      onClearTimer={timerActions.clearTimer}
                    />
                  )}
                </div>
              ) : undefined}

              {view && (
                <OmnibarViewPanel
                  view={view}
                  timers={timers}
                  onBack={closeView}
                  onClearAll={timerActions.clearAllTimers}
                  onClearTimer={timerActions.clearTimer}
                  onOpenTimer={openTimer}
                  onActivateTimer={(key) => {
                    void sendExtensionMessage({
                      type: "switchTab",
                      ...(typeof key === "number" ? { tabId: key } : { domId: key }),
                    }).then(requestClose);
                  }}
                  onSelectHostTab={(tabId) => setView({ kind: "hosts", tabId })}
                />
              )}

              {!swapsViews && showTimers && (
                <ActiveTimersPanel
                  timers={timers}
                  onClearAll={timerActions.clearAllTimers}
                  onClearTimer={timerActions.clearTimer}
                  onActivateTimer={(key) => {
                    void sendExtensionMessage({
                      type: "switchTab",
                      ...(typeof key === "number" ? { tabId: key } : { domId: key }),
                    }).then(requestClose);
                  }}
                />
              )}

              <div
                class={cn(
                  "flex min-h-0 min-w-0 flex-1",
                  isSidePanel
                    ? "flex-col gap-[var(--zen-space-6)]"
                    : layout === "overlay" || isNewTab
                      ? "gap-[var(--zen-space-6)]"
                      : "flex-col",
                )}
                data-omnibar-columns
                // Kept mounted under a view so the lists keep their scroll and selection.
                style={view ? { display: "none" } : undefined}
              >
                {/* Scrolls inside the frame, so the status bar stays in view under it. */}
                {!isSidePanel && (
                  <div class="flex min-h-0 min-w-0 flex-1 flex-col">
                    <div
                      class={cn(
                        "flex min-h-0 min-w-0 flex-1 flex-col",
                        nestedPanes && "zs-card p-[var(--zen-space-5)]",
                      )}
                      data-testid="zen-tab-pane"
                    >
                      {(layout === "overlay" || isNewTab || paneTitle !== null) && (
                        <div class="zs-head">
                          <strong
                            class="min-w-0 truncate font-[inherit] font-medium"
                            data-testid="zen-tab-pane-title"
                          >
                            {paneTitle ?? "Tabs"}
                          </strong>
                          {showTabCollapse ? (
                            <span class="zs-head-split">
                              <span class="zs-head-rule" aria-hidden="true" />
                              <CollapseAllButton
                                collapsed={tabsAllCollapsed}
                                onToggle={onToggleAllTabs}
                                testId="zen-collapse-tabs"
                              />
                              <span class="zs-head-rule" aria-hidden="true" />
                            </span>
                          ) : (
                            <span class="zs-head-rule" aria-hidden="true" />
                          )}
                          <TipText
                            label={pluralize(tabCount, "tab")}
                            class="text-zen-danger shrink-0"
                          >
                            <span data-testid="zen-tab-count">{tabCount}</span>
                          </TipText>
                        </div>
                      )}
                      <ul
                        class={cn(
                          "zen-scroll zs-counter m-0 flex min-h-0 cursor-text list-none flex-col overflow-y-auto",
                          "gap-[var(--zen-section-gap)]",
                          // Each section takes its share of the section gap as padding.
                          "[&>li]:py-[var(--zen-section-pad)] [&>section>li]:py-[var(--zen-section-pad)]",
                          "flex-1",
                          layout === "popup" && "zs-card p-[var(--zen-space-5)]",
                          compact && "min-h-[60px]",
                        )}
                        role="listbox"
                        onContextMenu={openListContextMenu}
                      >
                        <SearchResultsList
                          groups={results.itemGroups}
                          itemIndices={results.itemIndices}
                          selectedIndex={navigation.selectedIndex}
                          navigateForge={navigation.activePane !== "tabs"}
                          displaySettings={displaySettings}
                          collapsedFolders={results.collapsedFolders}
                          onToggleFolder={tabFolderCollapse.toggle}
                          timers={timers}
                          todos={todos}
                          statuses={statuses}
                          timerTabId={timerTabId}
                          statusMenuTabId={statusMenu?.tabId ?? null}
                          registerOption={navigation.registerOption}
                          onActivate={activateItem}
                          onSelect={(index) => navigation.selectTabIndex(index)}
                          clickOpensTab={searchInteraction.clickOpensTab}
                          pickedIds={tabPick.selection.ids}
                          onListClick={(tab, event) => {
                            const result = tabPick.click(
                              tabPickOrder,
                              tabListId(tab),
                              event,
                              activePickId,
                            );
                            // A modifier click that hands over "active" (shift-click's
                            // tab, or the topmost remaining pick) opens under the
                            // overlay; the overlay itself stays up for the bulk menu.
                            if (!result.activate && result.activateId) {
                              const target = tabs.find(
                                (item) => tabListId(item) === result.activateId,
                              );
                              if (target) {
                                void sendExtensionMessage({
                                  type: "switchTab",
                                  tabId: tabBrowserId(target),
                                  domId: target.domId,
                                }).catch((error) => debugError("Could not open tab:", error));
                              }
                            }
                            return result.activate;
                          }}
                          onReorder={
                            searchInteraction.reorderTabs && !query.trim()
                              ? (ids) => {
                                  void sendExtensionMessage({ type: "reorderDeckTabs", ids }).catch(
                                    (error) => debugError("Could not reorder tabs:", error),
                                  );
                                }
                              : undefined
                          }
                          onArrange={
                            searchInteraction.manageDeckFolders && !query.trim()
                              ? (pinned, normal) => {
                                  void sendExtensionMessage({
                                    type: "arrangeDeckTabs",
                                    pinned,
                                    normal,
                                  }).catch((error) => debugError("Could not move tabs:", error));
                                }
                              : undefined
                          }
                          onOpenTab={
                            searchInteraction.openTabAction
                              ? (tab) => activateTab(tabBrowserId(tab), tab.domId, "tab")
                              : undefined
                          }
                          onCloseTab={
                            searchInteraction.deckBulkTabActions
                              ? (tab) => closeDeckRows([tab])
                              : undefined
                          }
                          onContextMenu={openTabContextMenu}
                          onFolderContextMenu={
                            searchInteraction.manageDeckFolders
                              ? (folder, event) => {
                                  setContextMenu(null);
                                  setFolderMenu({
                                    id: folder.id,
                                    name: folder.name,
                                    x: event.clientX,
                                    y: event.clientY,
                                  });
                                  sound.play("open");
                                }
                              : undefined
                          }
                          onToggleTodo={onToggleTodo}
                          onToggleTimerForm={onToggleTimerForm}
                          onOpenTimerPopup={openTimer}
                          onSetTimer={timerActions.setTimer}
                          onClearTimer={timerActions.clearTimer}
                          onOpenStatusMenu={toggleStatusMenu}
                        />
                      </ul>
                    </div>
                    {(loadError ||
                      (results.matchedItems.length === 0 &&
                        results.visibleTabs.length + spaces.length > 0)) && (
                      <div class="text-zen-muted px-1 py-3 text-center text-xs">
                        {loadError || "No tabs or spaces found."}
                      </div>
                    )}
                    {!loadError && tabs.length + spaces.length === 0 && (
                      <div class="text-zen-muted px-1 py-3 text-center text-xs">
                        {snapshotLoaded ? "No open tabs." : "Loading tabs and spaces…"}
                      </div>
                    )}
                  </div>
                )}

                {hasIssueColumns && showForgeColumn && (
                  <ForgeIssueNavigator
                    entries={results.listedForgeIssueEntries}
                    truncate={displaySettings.truncateIssueTitles}
                    sortMode={forgeSortMode}
                    keyboardEntries={results.navigatorEntries}
                    kindFilter={results.effectiveKindFilter}
                    kindCounts={results.forgeKindCounts}
                    onKindFilterChange={(filter) => {
                      setForgeTodosOnly(false);
                      setForgeKindFilter(filter);
                      navigation.focusPane("forge");
                      navigation.setSelectedForgeIndex(0);
                    }}
                    showTodoTab={stackTodosWithForge}
                    todoCount={todoTabs.length + listedCustomTodos.length}
                    todoPane={todosOnly}
                    onShowTodos={() => {
                      setForgeTodosOnly(true);
                      navigation.focusPane("todos");
                    }}
                    todosPane={
                      stackTodosWithForge ? renderTodoNavigator(true, todosOnly) : undefined
                    }
                    todoClear={
                      stackTodosWithForge ? (
                        <TodoClearMenu
                          tabs={results.allTodoTabs}
                          statuses={statuses}
                          customTodos={customTodos.todos}
                          onClear={(tabIds, close) => {
                            sound.play("success");
                            todoActions.clearTodos(tabIds, close);
                          }}
                          onDeleteCustomTodo={(id) => {
                            sound.play("success");
                            customTodos.remove(id);
                          }}
                        />
                      ) : undefined
                    }
                    collapsed={results.forgeTreeCollapsed}
                    onToggleGroup={forgeCollapse.toggle}
                    allCollapsed={forgeAllCollapsed}
                    onToggleAll={showForgeCollapse ? onToggleAllForge : undefined}
                    selectedIndex={
                      navigation.activePane === "forge" ? navigation.selectedForgeIndex : -1
                    }
                    onActivate={activateForgeEntry}
                    pickedIds={forgePick.selection.ids}
                    onListClick={(entry, event) => {
                      const result = forgePick.click(forgePickOrder, forgeListId(entry), event);
                      if (!result.activate && result.activateId) {
                        const target = results.navigatorEntries.find(
                          (item) => forgeListId(item) === result.activateId,
                        )?.tab;
                        if (target) {
                          void sendExtensionMessage({
                            type: "switchTab",
                            tabId: tabBrowserId(target),
                            domId: target.domId,
                          }).catch((error) => debugError("Could not open tab:", error));
                        }
                      }
                      return result.activate;
                    }}
                    onOpenProject={(url) => {
                      const tab = tabs.find((item) => tabMatchesForgeProjectHome(item.url, url));
                      if (tab && isActivatableTab(tab)) {
                        activateTab(tabBrowserId(tab), tab.domId, "project tab");
                        return;
                      }
                      void sendExtensionMessage({ type: "openUrl", url })
                        .then(requestClose)
                        .catch((error) => debugError("Could not open project:", error));
                    }}
                    onSelect={navigation.setSelectedForgeIndex}
                    onSortChange={(mode) => {
                      sound.play("tick");
                      setForgeSortMode(mode);
                      navigation.setSelectedForgeIndex(0);
                    }}
                    onContextMenu={openForgeContextMenu}
                    timers={timers}
                    todos={todos}
                    timerTabId={timerTabId}
                    onToggleTodo={(tabId) => {
                      const onlyForge = results.listedForgeIssueEntries[0];
                      const lastForge =
                        stackTodosWithForge &&
                        results.listedForgeIssueEntries.length === 1 &&
                        onlyForge !== undefined &&
                        tabKey(onlyForge.tab) === tabId;
                      onToggleTodo(tabId);
                      if (lastForge) {
                        setForgeTodosOnly(false);
                        setForgeKindFilter("all");
                        navigation.focusPane("todos");
                      }
                    }}
                    onToggleTimerForm={onToggleTimerForm}
                    onOpenTimerPopup={openTimer}
                    onSetTimer={timerActions.setTimer}
                    onClearTimer={timerActions.clearTimer}
                    statuses={statuses}
                    statusMenuTabId={statusMenu?.tabId ?? null}
                    onOpenStatusMenu={toggleStatusMenu}
                    displaySettings={surfaceSettings}
                    onFilterRef={filterByRef}
                    groupByIssue={groupByIssue}
                    {...(searchInteraction.deckBulkTabActions
                      ? {
                          onToggleGrouping: () => {
                            sound.play("tick");
                            setGroupByIssue(!groupByIssue);
                          },
                          onOpenAllForgeEntries: () => {
                            sound.play("tick");
                            // Every forge tab in the space, whatever the kind
                            // filter, query or todo marks left listed; a tab
                            // that fails to open does not stop the rest.
                            const targets = buildForgeIssueEntries(tabs);
                            void (async () => {
                              for (const entry of targets) {
                                try {
                                  await sendExtensionMessage({
                                    type: "switchTab",
                                    tabId: tabBrowserId(entry.tab),
                                    domId: entry.tab.domId || undefined,
                                  });
                                } catch (error) {
                                  debugError("Could not open issue tab:", error);
                                }
                              }
                            })();
                          },
                        }
                      : {
                          onOrganize: (mode: ForgeOrganizeMode) => {
                            sound.play("tick");
                            const tabIds = tabBrowserIds(
                              results.listedForgeIssueEntries.map((entry) => entry.tab),
                            );
                            void sendExtensionMessage({
                              type: "organizeForgeIssueTabs",
                              mode,
                              tabIds,
                            }).catch((error) =>
                              debugError("Could not organize issue tabs:", error),
                            );
                          },
                        })}
                    {...(searchInteraction.deckBulkTabActions
                      ? {
                          onPinUnpinnedForgeEntries: () => {
                            sound.play("tick");
                            const ids = results.listedForgeIssueEntries.flatMap((entry) =>
                              !isPinnedTab(entry.tab) && entry.tab.domId ? [entry.tab.domId] : [],
                            );
                            if (ids.length === 0) return;
                            void sendExtensionMessage({
                              type: "setDeckTabsPinned",
                              ids,
                              pinned: true,
                            }).catch((error) => debugError("Could not pin issue tabs:", error));
                          },
                        }
                      : {})}
                    onConfirmOrganizeChange={(confirm) => {
                      const next = { ...displaySettings, confirmOrganizeForgeTabs: confirm };
                      setDisplaySettings(next);
                      void saveDisplaySettings(next).catch((error) =>
                        debugError("Could not save organize confirmation:", error),
                      );
                    }}
                  />
                )}
                {(layout === "overlay" || isNewTab) && showRightColumn && (
                  <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-[var(--zen-space-6)]">
                    {showTodoColumn && !stackTodosWithForge && renderTodoNavigator(false)}
                    {showTimersDock && renderTimersDock()}
                  </div>
                )}
                {isSidePanel && showTimersDock && renderTimersDock()}
              </div>

              <StatusBar always={displaySettings.statusBar} />

              {statusMenu && (
                <TrafficLightMenu
                  x={statusMenu.x}
                  y={statusMenu.y}
                  light={
                    statusMenu.customId !== undefined
                      ? customTodos.todos.find((todo) => todo.id === statusMenu.customId)?.status
                      : statusMenu.tabId !== undefined
                        ? statuses.get(statusMenu.tabId)
                        : undefined
                  }
                  onSelect={(light) => {
                    setStatusMenu(null);
                    if (statusMenu.customId !== undefined) {
                      customTodos.setStatus(statusMenu.customId, light);
                    } else if (statusMenu.tabId !== undefined) {
                      statusActions.setStatus(statusMenu.tabId, light);
                    }
                  }}
                />
              )}

              {displaySettings.tags && tagState.menu && (
                <TagMenu
                  key={tagState.menu.tabId}
                  x={tagState.menu.x}
                  y={tagState.menu.y}
                  tags={tagState.tags}
                  assignedIds={tabTags.get(tagState.menu.tabId) ?? []}
                  onToggle={(tagId) => {
                    if (tagState.menu === null) return;
                    sound.play("tick");
                    tagState.toggleTag(tagState.menu.tabId, tagId);
                  }}
                  onCreate={(name) => {
                    if (tagState.menu === null) return;
                    sound.play("mark");
                    tagState.createAndAssign(tagState.menu.tabId, name);
                  }}
                  onSetColor={(tagId, color) => {
                    sound.play("tick");
                    tagState.recolor(tagId, color);
                  }}
                  onDelete={(tagId) => {
                    sound.play("success");
                    tagState.remove(tagId);
                  }}
                  onToggleFavorite={(tagId) => {
                    sound.play("tick");
                    tagState.toggleFavorite(tagId);
                  }}
                />
              )}

              {contextMenu && (
                <TabContextMenu
                  tab={contextMenu.tab}
                  x={contextMenu.x}
                  y={contextMenu.y}
                  isTodo={todos.has(tabKey(contextMenu.tab) ?? -1)}
                  light={statuses.get(tabKey(contextMenu.tab) ?? -1)}
                  actions={{
                    todos: displaySettings.todos,
                    copyLink: displaySettings.copyLink,
                    timers: displaySettings.timers,
                    statusColors: displaySettings.statusColors,
                    hosts: displaySettings.hosts,
                    reload: quickActions.value.builtins.reload,
                    deckFolders: searchInteraction.manageDeckFolders,
                    rename: searchInteraction.renameTabs,
                  }}
                  onRename={() => {
                    rename.open(contextMenu.tab, stripTimerPrefixFromTab(contextMenu.tab));
                    setContextMenu(null);
                  }}
                  onCopyLink={() => {
                    const url = contextMenu.tab.url;
                    setContextMenu(null);
                    if (url) {
                      void copyText(url);
                    }
                  }}
                  onOpenTimer={(tabId) => {
                    setContextMenu(null);
                    openTimer(tabId);
                  }}
                  {...(timers.has(tabKey(contextMenu.tab) ?? -1)
                    ? {
                        onClearTimer: (key: TabKey) => {
                          setContextMenu(null);
                          timerActions.clearTimer(key);
                        },
                      }
                    : {})}
                  onOpenHostOverrides={(tabId) => {
                    setContextMenu(null);
                    openHostOverrides(tabId);
                  }}
                  onSetTodo={(status) => {
                    const tabId = tabKey(contextMenu.tab);
                    if (tabId !== undefined) {
                      sound.play(status === "none" ? "success" : "mark");
                      todoActions.setTodo(tabId, status);
                    }
                  }}
                  onSetLight={(light) => {
                    // The menu stays open, so a colour and a todo can be set together.
                    const tabId = tabKey(contextMenu.tab);
                    if (tabId !== undefined) {
                      statusActions.setStatus(tabId, light);
                    }
                  }}
                  pickedTabs={
                    searchInteraction.deckBulkTabActions ? contextMenu.pickedTabs : undefined
                  }
                  onCloseTab={(tabId) => {
                    setContextMenu(null);
                    closeDeckRows([
                      contextMenu.tab.id === tabId
                        ? contextMenu.tab
                        : { ...contextMenu.tab, id: tabId },
                    ]);
                  }}
                  onCloseTabs={(picked) => {
                    setContextMenu(null);
                    closeDeckRows(picked);
                  }}
                  onPinTabs={
                    searchInteraction.deckBulkTabActions
                      ? (picked, pinned) => {
                          setContextMenu(null);
                          tabPick.clear();
                          forgePick.clear();
                          const ids = picked.flatMap((item) => (item.domId ? [item.domId] : []));
                          if (ids.length === 0) return;
                          void sendExtensionMessage({
                            type: "setDeckTabsPinned",
                            ids,
                            pinned,
                          }).catch((error) => debugError("Could not pin tabs:", error));
                        }
                      : undefined
                  }
                  canAddEssential={
                    tabs.filter((item) => isEssentialTab(item)).length < MAX_DECK_ESSENTIALS
                  }
                  onSetEssential={
                    contextMenu.tab.deckOwned === true
                      ? (picked, essential) => {
                          setContextMenu(null);
                          const ids = picked.flatMap((item) => (item.domId ? [item.domId] : []));
                          if (ids.length === 0) return;
                          void sendExtensionMessage({
                            type: "setDeckTabsEssential",
                            ids,
                            essential,
                          }).catch((error) => debugError("Could not change essentials:", error));
                        }
                      : undefined
                  }
                  onRemoveTabs={
                    contextMenu.tab.deckOwned === true
                      ? (picked) => {
                          setContextMenu(null);
                          const ids = picked.flatMap((item) => (item.domId ? [item.domId] : []));
                          if (ids.length === 0) return;
                          void sendExtensionMessage({ type: "removeDeckTabs", ids }).catch(
                            (error) => debugError("Could not remove tabs:", error),
                          );
                        }
                      : undefined
                  }
                  onReloadTab={(_tabId, tab) => {
                    setContextMenu(null);
                    reloadPickedTabs([tab]);
                  }}
                  onReloadTabs={
                    searchInteraction.deckBulkTabActions
                      ? (picked) => {
                          setContextMenu(null);
                          reloadPickedTabs(picked);
                        }
                      : undefined
                  }
                  onBookmarkTabs={
                    searchInteraction.deckBulkTabActions
                      ? (picked) => {
                          setContextMenu(null);
                          setBookmarkPrompt({ tabs: picked, value: "", error: null });
                        }
                      : undefined
                  }
                  onMoveTabsToFolder={
                    searchInteraction.manageDeckFolders
                      ? (picked, folderId) => {
                          setContextMenu(null);
                          const ids = picked.flatMap((item) => (item.domId ? [item.domId] : []));
                          if (ids.length === 0) return;
                          void sendExtensionMessage({
                            type: "moveDeckTabsToFolder",
                            ids,
                            folderId,
                          }).catch((error) => debugError("Could not move tabs:", error));
                        }
                      : undefined
                  }
                  onCreateFolderForTabs={
                    searchInteraction.manageDeckFolders
                      ? (picked) => {
                          setContextMenu(null);
                          setFolderPrompt({
                            mode: "create",
                            tabs: picked,
                            pinned: Boolean(
                              contextMenu.tab.pinned || isEssentialTab(contextMenu.tab),
                            ),
                            value: "",
                            error: null,
                          });
                        }
                      : undefined
                  }
                  onUnloadTab={
                    searchInteraction.manageDeckFolders
                      ? (tabId, tab) => {
                          setContextMenu(null);
                          void sendExtensionMessage(
                            tabId != null
                              ? { type: "sleepTabs", tabIds: [tabId] }
                              : { type: "sleepTabs", tabIds: [], deckTabIds: [tab.domId!] },
                          ).catch((error) => debugError("Could not unload tab:", error));
                        }
                      : undefined
                  }
                  onEditPinnedUrl={(tabId) => {
                    const tab = contextMenu.tab;
                    setContextMenu(null);
                    setPinnedUrlDialog({ tab, tabId, value: tab.url, error: null });
                    void sendExtensionMessage({ type: "getPinnedUrl", tabId, deckTabId: tab.domId })
                      .then((url) => {
                        setPinnedUrlDialog((current) =>
                          current && current.tab === tab
                            ? { ...current, value: url || current.value }
                            : current,
                        );
                      })
                      .catch((error) => debugError("Could not read pinned URL:", error));
                  }}
                  onReplacePinnedUrl={(tabId) => {
                    const deckTabId = contextMenu.tab.domId;
                    setContextMenu(null);
                    void sendExtensionMessage({
                      type: "replacePinnedUrlWithCurrent",
                      tabId,
                      deckTabId,
                    }).catch((error) => debugError("Could not replace pinned URL:", error));
                  }}
                  onMoveToFolder={(tabId, folderId) => {
                    const tab = contextMenu.tab;
                    setContextMenu(null);
                    if (searchInteraction.manageDeckFolders && tab.domId) {
                      void sendExtensionMessage({
                        type: "moveDeckTabsToFolder",
                        ids: [tab.domId],
                        folderId,
                      }).catch((error) => debugError("Could not move tab to folder:", error));
                      return;
                    }
                    if (tabId === undefined) return;
                    void sendExtensionMessage({ type: "moveTabToFolder", tabId, folderId }).catch(
                      (error) => debugError("Could not move tab to folder:", error),
                    );
                  }}
                  onRemoveFromFolder={(tabId) => {
                    const tab = contextMenu.tab;
                    setContextMenu(null);
                    if (searchInteraction.manageDeckFolders && tab.domId) {
                      void sendExtensionMessage({
                        type: "moveDeckTabsToFolder",
                        ids: [tab.domId],
                      }).catch((error) => debugError("Could not remove tab from folder:", error));
                      return;
                    }
                    if (tabId === undefined) return;
                    void sendExtensionMessage({ type: "removeTabFromFolder", tabId }).catch(
                      (error) => debugError("Could not remove tab from folder:", error),
                    );
                  }}
                  onCreateFolder={
                    searchInteraction.manageDeckFolders
                      ? () => {
                          const tab = contextMenu.tab;
                          setContextMenu(null);
                          setFolderPrompt({
                            mode: "create",
                            tab,
                            pinned: Boolean(tab.pinned || isEssentialTab(tab)),
                            value: "",
                            error: null,
                          });
                        }
                      : undefined
                  }
                  tags={contextMenuTags}
                />
              )}

              {listMenu && (
                <div
                  class="zs-menu zs-hardware-menu fixed z-50"
                  style={{ left: `${listMenu.x}px`, top: `${listMenu.y}px` }}
                  data-testid="zen-list-context-menu"
                  role="menu"
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <button
                    type="button"
                    class="zs-hardware-menu-item w-full"
                    role="menuitem"
                    data-testid="zen-list-new-tab"
                    onClick={() => {
                      setListMenu(null);
                      if (typeof browser.tabs?.create === "function") {
                        void browser.tabs
                          .create({ active: true })
                          .catch((error) => debugError("Could not open a new tab:", error));
                      }
                    }}
                  >
                    New tab
                  </button>
                  {searchInteraction.manageDeckFolders && (
                    <button
                      type="button"
                      class="zs-hardware-menu-item w-full"
                      role="menuitem"
                      data-testid="zen-list-new-folder"
                      onClick={() => {
                        setListMenu(null);
                        setFolderPrompt({ mode: "create", pinned: true, value: "", error: null });
                      }}
                    >
                      New folder
                    </button>
                  )}
                  <div class="zs-hardware-menu-separator" role="separator" />
                  <button
                    type="button"
                    class="zs-hardware-menu-item w-full"
                    role="menuitem"
                    data-testid="zen-list-reload-menu"
                    disabled={
                      !listPickedTabs.some((tab) => tabBrowserId(tab) != null || Boolean(tab.domId))
                    }
                    onClick={() => {
                      setListMenu(null);
                      reloadPickedTabs(listPickedTabs);
                    }}
                  >
                    Reload selected tabs
                  </button>
                  <button
                    type="button"
                    class="zs-hardware-menu-item w-full"
                    role="menuitem"
                    data-testid="zen-list-bookmark-menu"
                    disabled={
                      !listPickedTabs.some((tab) => Boolean(tab.url)) ||
                      typeof browser.bookmarks?.create !== "function"
                    }
                    onClick={() => {
                      setListMenu(null);
                      setBookmarkPrompt({ tabs: listPickedTabs, value: "", error: null });
                    }}
                  >
                    Bookmark selected tabs
                  </button>
                  <button
                    type="button"
                    class="zs-hardware-menu-item w-full"
                    role="menuitem"
                    data-testid="zen-list-select-all-menu"
                    onClick={() => {
                      setListMenu(null);
                      tabPick.selectAll(tabPickOrder);
                    }}
                  >
                    Select all tabs
                  </button>
                  <button
                    type="button"
                    class="zs-hardware-menu-item w-full"
                    role="menuitem"
                    data-testid="zen-list-reopen-menu"
                    onClick={() => {
                      setListMenu(null);
                      void sendExtensionMessage({ type: "reopenClosedDeckTab" }).catch((error) =>
                        debugError("Could not reopen closed tab:", error),
                      );
                    }}
                  >
                    Reopen closed tab
                  </button>
                </div>
              )}

              {folderMenu && (
                <div
                  class="zs-menu zs-hardware-menu fixed z-50"
                  style={{ left: `${folderMenu.x}px`, top: `${folderMenu.y}px` }}
                  data-testid="zen-folder-context-menu"
                  role="menu"
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <button
                    type="button"
                    class="zs-hardware-menu-item w-full"
                    role="menuitem"
                    onClick={() => {
                      setFolderPrompt({
                        mode: "rename",
                        folderId: folderMenu.id,
                        value: folderMenu.name,
                        error: null,
                      });
                      setFolderMenu(null);
                    }}
                  >
                    Rename
                  </button>
                  {searchInteraction.manageDeckFolders && (
                    <>
                      <button
                        type="button"
                        class="zs-hardware-menu-item w-full"
                        role="menuitem"
                        data-testid="zen-folder-select-all-menu"
                        disabled={tabs.every((tab) => tab.folderId !== folderMenu.id)}
                        onClick={() => {
                          const ids = tabs
                            .filter((tab) => tab.folderId === folderMenu.id)
                            .map((tab) => tabListId(tab));
                          setFolderMenu(null);
                          tabPick.selectAll(ids);
                        }}
                      >
                        Select all in folder
                      </button>
                      <button
                        type="button"
                        class="zs-hardware-menu-item w-full"
                        role="menuitem"
                        data-testid="zen-folder-unload-menu"
                        disabled={
                          !tabs.some((tab) => tab.folderId === folderMenu.id && tab.id != null)
                        }
                        onClick={() => {
                          const tabIds = tabs.flatMap((tab) =>
                            tab.folderId === folderMenu.id && tab.id != null ? [tab.id] : [],
                          );
                          setFolderMenu(null);
                          if (tabIds.length === 0) return;
                          void sendExtensionMessage({ type: "sleepTabs", tabIds }).catch((error) =>
                            debugError("Could not unload tabs:", error),
                          );
                        }}
                      >
                        Unload all tabs
                      </button>
                      <button
                        type="button"
                        class="zs-hardware-menu-item w-full"
                        role="menuitem"
                        data-testid="zen-folder-delete-tabs-menu"
                        disabled={tabs.every((tab) => tab.folderId !== folderMenu.id)}
                        onClick={() => {
                          const { id, name } = folderMenu;
                          const picked = tabs.filter((tab) => tab.folderId === id);
                          setFolderMenu(null);
                          if (
                            !window.confirm(
                              `Delete all ${picked.length} ${picked.length === 1 ? "tab" : "tabs"} in “${name}”?`,
                            )
                          )
                            return;
                          tabPick.clear();
                          const ids = picked.flatMap((tab) => (tab.domId ? [tab.domId] : []));
                          if (ids.length === 0) return;
                          void sendExtensionMessage({ type: "removeDeckTabs", ids }).catch(
                            (error) => debugError("Could not delete tabs:", error),
                          );
                        }}
                      >
                        Delete all tabs
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    class="zs-hardware-menu-item w-full"
                    role="menuitem"
                    data-testid="zen-delete-folder-menu"
                    onClick={() => {
                      const { id, name } = folderMenu;
                      setFolderMenu(null);
                      if (!window.confirm(`Delete folder “${name}”? Its tabs are closed too.`)) {
                        return;
                      }
                      void sendExtensionMessage({ type: "deleteDeckFolder", id }).catch((error) =>
                        debugError("Could not delete folder:", error),
                      );
                    }}
                  >
                    Delete folder
                  </button>
                </div>
              )}

              {folderPrompt && (
                <TextPromptDialog
                  title={folderPrompt.mode === "create" ? "New folder" : "Rename folder"}
                  fieldLabel="Name"
                  value={folderPrompt.value}
                  error={folderPrompt.error}
                  onChange={(value) => setFolderPrompt({ ...folderPrompt, value, error: null })}
                  onCancel={() => setFolderPrompt(null)}
                  onSubmit={(value) => {
                    const name = value.trim();
                    if (!name) {
                      setFolderPrompt({ ...folderPrompt, error: "Enter a folder name." });
                      return;
                    }
                    const prompt = folderPrompt;
                    setFolderPrompt(null);
                    if (prompt.mode === "rename" && prompt.folderId) {
                      void sendExtensionMessage({
                        type: "renameDeckFolder",
                        id: prompt.folderId,
                        name,
                      }).catch((error) => debugError("Could not rename folder:", error));
                      return;
                    }
                    void sendExtensionMessage({
                      type: "createDeckFolder",
                      name,
                      ...(prompt.pinned != null ? { pinned: prompt.pinned } : {}),
                    })
                      .then((created) => {
                        const ids =
                          prompt.tabs?.flatMap((tab) => (tab.domId ? [tab.domId] : [])) ??
                          (prompt.tab?.domId ? [prompt.tab.domId] : []);
                        if (ids.length === 0) return;
                        return sendExtensionMessage({
                          type: "moveDeckTabsToFolder",
                          ids,
                          folderId: created.id,
                        });
                      })
                      .catch((error) => debugError("Could not create folder:", error));
                  }}
                />
              )}

              {bookmarkPrompt && (
                <TextPromptDialog
                  title={
                    bookmarkPrompt.tabs.length > 1
                      ? `Bookmark ${bookmarkPrompt.tabs.length} tabs`
                      : "Bookmark tab"
                  }
                  fieldLabel="Folder name"
                  description="Bookmarks are kept in a folder with this name in the bookmarks bar."
                  value={bookmarkPrompt.value}
                  error={bookmarkPrompt.error}
                  onChange={(value) => setBookmarkPrompt({ ...bookmarkPrompt, value, error: null })}
                  onCancel={() => setBookmarkPrompt(null)}
                  onSubmit={(value) => {
                    const name = value.trim();
                    if (!name) {
                      setBookmarkPrompt({ ...bookmarkPrompt, error: "Enter a folder name." });
                      return;
                    }
                    const picked = bookmarkPrompt.tabs;
                    setBookmarkPrompt(null);
                    void bookmarkTabs(browser.bookmarks, name, picked).catch((error) =>
                      debugError("Could not bookmark tabs:", error),
                    );
                  }}
                />
              )}

              {pinnedUrlDialog && (
                <EditPinnedUrlDialog
                  value={pinnedUrlDialog.value}
                  error={pinnedUrlDialog.error}
                  onChange={(value) =>
                    setPinnedUrlDialog({ ...pinnedUrlDialog, value, error: null })
                  }
                  onCancel={() => setPinnedUrlDialog(null)}
                  onSubmit={(value) => {
                    const url = parsePinnedUrl(value);
                    if (!url) {
                      setPinnedUrlDialog({
                        ...pinnedUrlDialog,
                        error: "Enter a valid http(s) URL.",
                      });
                      return;
                    }
                    const { tabId, tab } = pinnedUrlDialog;
                    setPinnedUrlDialog(null);
                    void sendExtensionMessage({
                      type: "setPinnedUrl",
                      tabId,
                      deckTabId: tab.domId,
                      url,
                    }).catch((error) => debugError("Could not set pinned URL:", error));
                  }}
                />
              )}

              {rename.dialog && (
                <RenameTabDialog
                  tab={rename.dialog.tab}
                  value={rename.dialog.value}
                  error={rename.error}
                  onChange={rename.setValue}
                  onSubmit={rename.submit}
                  onCancel={rename.close}
                />
              )}
            </>
          )}
        </SearchShell>
      </QuickActionContext.Provider>
    </TagContext.Provider>
  );
}
