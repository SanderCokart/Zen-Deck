import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import {
  sendExtensionMessage,
  subscribeToSnapshotChanged,
} from "@browser-deck/deck/shared/messaging/client";
import type {
  OverlayFolderInfo,
  SpaceInfo,
  TabInfo,
} from "@browser-deck/deck/shared/messaging/protocol";
import { EditPinnedUrlDialog } from "@browser-deck/deck/features/search/ui/components/EditPinnedUrlDialog";
import { TabContextMenu } from "@browser-deck/deck/features/search/ui/components/TabContextMenu";
import { TextPromptDialog } from "@browser-deck/deck/features/search/ui/components/TextPromptDialog";
import { useClampedPosition } from "@browser-deck/deck/features/search/ui/hooks/useClampedPosition";
import { useResolvedTheme } from "@browser-deck/ui/theme";
import { rowLabels, rowTitle, sidebarSections, type SidebarFolder } from "../model/sections";
import {
  clickListItem,
  emptyListSelection,
  listClickModifiers,
  tabListId,
  targetListContextMenu,
  type ListSelection,
} from "@browser-deck/deck/features/search/model/list-multi-select";
import { bookmarkTabs } from "@browser-deck/deck/features/search/model/bookmark-tabs";
import {
  dropPlan,
  essentialColumns,
  MAX_ESSENTIALS,
  type Dragged,
  type DropTarget,
} from "../model/drop";
import { EmojiPicker } from "./EmojiPicker";
import { chromeFaviconUrl } from "@/features/deck-state/background/snapshot";
import { TimerCountdown } from "@browser-deck/deck/features/timers/ui/TimerCountdown";
import {
  isPinnedTab,
  itemKey,
  splitTabKeys,
  tabKey,
  tabRef,
  type TabKey,
  type TabTimer,
  type TrafficLight,
} from "@browser-deck/deck/shared/types";

/** How long a dragged tab rests on a space icon before the sidebar goes there. */
export const SPACE_HOVER_MS = 500;

const warn = (what: string) => (error: unknown) => console.warn(`[chrome-deck] ${what}`, error);

/** A reloadTabs request: Chrome ids for tabs live here, Deck ids for tabs live elsewhere or unloaded. */
function reloadRequest(picked: readonly TabInfo[]) {
  const deckTabIds = picked.flatMap((tab) => (tab.id == null && tab.domId ? [tab.domId] : []));
  return {
    type: "reloadTabs" as const,
    tabIds: picked.flatMap((tab) => (tab.id != null ? [tab.id] : [])),
    ...(deckTabIds.length > 0 ? { deckTabIds } : {}),
  };
}

type Menu =
  | { kind: "tab"; tab: TabInfo; x: number; y: number; pickedTabs: readonly TabInfo[] }
  | { kind: "folder"; folder: OverlayFolderInfo; x: number; y: number }
  | { kind: "space"; space: SpaceInfo; x: number; y: number }
  /** `pinned`: the click landed above the divider, so a new folder is a pinned one. */
  | { kind: "sidebar"; x: number; y: number; pinned: boolean };

type Prompt =
  | { kind: "pinnedUrl"; tab: TabInfo; value: string }
  | { kind: "renameTab"; tab: TabInfo; value: string }
  | { kind: "newFolder"; tab?: TabInfo; tabs?: readonly TabInfo[]; pinned?: boolean; value: string }
  | { kind: "bookmarkFolder"; tabs: readonly TabInfo[]; value: string }
  | { kind: "renameFolder"; folder: OverlayFolderInfo; value: string }
  | { kind: "newSpace"; value: string }
  | { kind: "renameSpace"; space: SpaceInfo; value: string }
  | { kind: "spaceIcon"; space: SpaceInfo };

/**
 * The side panel: Deck's tab list for this window, as Zen's sidebar shows it.
 * Essentials, then the space's pins and pinned folders, a divider, New Tab,
 * normal folders and normal tabs. Unloaded tabs stay listed, dimmed.
 * Nothing else: search, issues and timers are Alt+F's.
 */
/** Every sidebar row is a Deck tab: with no live tab here, its Deck id is the key. */
function rowKey(tab: TabInfo): TabKey | undefined {
  return tabKey({ ...tab, deckOwned: true });
}

export function TabSidebar() {
  const theme = useResolvedTheme("system");
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  /** Live countdowns on the rows, as Zen shows them in its tab labels. */
  const [timers, setTimers] = useState<Map<TabKey, TabTimer>>(new Map());
  const [statuses, setStatuses] = useState<Map<TabKey, TrafficLight>>(new Map());
  const [todos, setTodos] = useState<Set<TabKey>>(new Set());
  const [folders, setFolders] = useState<OverlayFolderInfo[]>([]);
  const [spaces, setSpaces] = useState<SpaceInfo[]>([]);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [dragging, setDragging] = useState<Dragged | null>(null);
  /**
   * The pick, Zen-style (the shared model's rules): the tab on screen is
   * always picked, Ctrl-click toggles around it, Shift-click ranges from
   * the anchor. Essentials pick like any other row; they sit first in
   * display order, so a range anchored below them never sweeps them up.
   */
  /**
   * Picks are kept per space: switching space shows that space's own pick
   * (essentials included) and keeps the other space's pick unseen, ready
   * when the window comes back. The live pick for the shown space is
   * derived below, once the active space is known.
   */
  const [picksBySpace, setPicksBySpace] = useState<Record<string, ListSelection<string>>>({});
  /** The row the arrow keys sit on (Enter opens it plainly). */
  const [cursorId, setCursorId] = useState<string | null>(null);
  const [over, setOver] = useState<DropTarget | null>(null);
  /** The space icon a tab is dragged over; held there, the sidebar switches to it. */
  const [overSpace, setOverSpace] = useState<string | null>(null);
  const spaceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const menuKey = menu?.kind === "tab" ? rowKey(menu.tab) : undefined;

  const timerOf = (tab: TabInfo): TabTimer | undefined => {
    const key = rowKey(tab);
    return key === undefined ? undefined : timers.get(key);
  };

  const refresh = useCallback(async () => {
    const [nextTabs, nextFolders, nextSpaces, nextTimers] = await Promise.all([
      sendExtensionMessage({ type: "getTabs" }),
      sendExtensionMessage({ type: "getFolders" }),
      sendExtensionMessage({ type: "getSpaces" }).catch(() => [] as SpaceInfo[]),
      sendExtensionMessage({ type: "getSnapshot" }).catch(() => undefined),
    ]);
    setTabs(nextTabs);
    setTimers(new Map((nextTimers?.timers ?? []).map((timer) => [itemKey(timer), timer])));
    setStatuses(new Map((nextTimers?.statuses ?? []).map((row) => [itemKey(row), row.light])));
    const keys = nextTabs.flatMap((tab) => {
      const key = rowKey(tab);
      return key === undefined ? [] : [key];
    });
    const nextTodos = await sendExtensionMessage({ type: "getTodos", ...splitTabKeys(keys) }).catch(
      () => [],
    );
    setTodos(new Set((nextTodos ?? []).map((todo) => itemKey(todo))));
    setFolders(nextFolders);
    setSpaces(nextSpaces);
  }, []);

  useEffect(() => {
    void refresh().catch(warn("could not read the tab list"));
    return subscribeToSnapshotChanged(
      () => void refresh().catch(warn("could not read the tab list")),
    );
  }, [refresh]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("pointerdown", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);

  const sections = sidebarSections(tabs, folders);
  const activeSpace = spaces.find((space) => space.isActive);

  /** The shown space's pick (ids pruned to tabs that still exist; a shut folder's picks stay). */
  const activeSpaceId = activeSpace?.id ?? "__starting";
  const storedPick = picksBySpace[activeSpaceId];
  const selection: ListSelection<string> = useMemo(() => {
    const ids = new Set<string>();
    if (storedPick) {
      const existing = new Set(tabs.map(tabListId));
      for (const id of storedPick.ids) if (existing.has(id)) ids.add(id);
    }
    return { ids, anchor: storedPick?.anchor ?? null };
  }, [storedPick, tabs]);
  const setSelection = useCallback(
    (next: ListSelection<string>) => {
      setPicksBySpace((current) => ({ ...current, [activeSpaceId]: next }));
    },
    [activeSpaceId],
  );
  const clearPick = useCallback(
    () => setSelection(emptyListSelection<string>()),
    [setSelection],
  );

  /** Visible rows in display order, for Shift-click ranges (a shut folder shows its active tab). */
  const orderedPickIds = [
    ...sections.essentials.map(tabListId),
    ...sections.pinned.map(tabListId),
    ...sections.pinnedFolders.flatMap(({ folder, tabs: inFolder }) =>
      (folder.collapsed ? inFolder.filter((tab) => tab.active) : inFolder).map(tabListId),
    ),
    ...sections.normalFolders.flatMap(({ folder, tabs: inFolder }) =>
      (folder.collapsed ? inFolder.filter((tab) => tab.active) : inFolder).map(tabListId),
    ),
    ...sections.normal.map(tabListId),
  ];
  const tabsInFolder = (folderId: string): TabInfo[] =>
    [...sections.pinnedFolders, ...sections.normalFolders].find(
      (entry) => entry.folder.id === folderId,
    )?.tabs ?? [];
  /**
   * Picked tabs in list order, including picks inside a shut folder: they
   * stay picked (unseen) and still count for bulk actions and drags.
   */
  const tabsForIds = (picked: ReadonlySet<string>): TabInfo[] =>
    tabs.filter((tab) => picked.has(tabListId(tab)));
  /** The tab on screen: always picked, and where an unanchored Shift-click ranges from. */
  const activeTab = tabs.find((tab) => tab.active);
  const activePickId = activeTab ? tabListId(activeTab) : undefined;

  /** The current pick, in display order: what the sidebar menu acts on. */
  const selectedTabs = tabsForIds(selection.ids);
  const pickSize = selection.ids.size;

  /**
   * Sidebar keys: Escape clears the pick (or closes the menu), Ctrl+A picks
   * every visible row, Delete/Backspace closes the pick (normal tabs close,
   * picked pins/essentials are removed — the bulk Close split), Arrow keys
   * move the cursor row and Enter opens it plainly. Dialogs and text fields
   * keep their own keys.
   */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (prompt) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      if (event.key === "Escape") {
        if (menu) setMenu(null);
        else {
          clearPick();
          setCursorId(null);
        }
        return;
      }
      if (menu) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        event.preventDefault();
        setSelection({ ids: new Set(orderedPickIds), anchor: orderedPickIds[0] ?? null });
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        if (pickSize === 0) return;
        event.preventDefault();
        const picked = selectedTabs;
        clearPick();
        setCursorId(null);
        const normals = picked
          .filter((tab) => !isPinnedTab(tab))
          .flatMap((tab) => (tab.domId ? [tab.domId] : []));
        const pins = picked
          .filter((tab) => isPinnedTab(tab))
          .flatMap((tab) => (tab.domId ? [tab.domId] : []));
        if (normals.length > 0) {
          void sendExtensionMessage({ type: "closeDeckTabs", ids: normals }).catch(
            warn("could not close the picked tabs"),
          );
        }
        if (pins.length > 0) {
          void sendExtensionMessage({ type: "removeDeckTabs", ids: pins }).catch(
            warn("could not remove the picked tabs"),
          );
        }
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (orderedPickIds.length === 0) return;
        event.preventDefault();
        const dir = event.key === "ArrowDown" ? 1 : -1;
        const at = cursorId ? orderedPickIds.indexOf(cursorId) : -1;
        const start =
          at >= 0
            ? at
            : activePickId && orderedPickIds.includes(activePickId)
              ? orderedPickIds.indexOf(activePickId)
              : dir > 0
                ? -1
                : 0;
        const next = Math.min(Math.max(start + dir, 0), orderedPickIds.length - 1);
        const id = orderedPickIds[next]!;
        setCursorId(id);
        const el = document.querySelector(`[data-pick-id="${CSS.escape(id)}"]`);
        if (el && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ block: "nearest" });
        }
        return;
      }
      if (event.key === "Enter" && cursorId) {
        const tab = tabs.find((item) => tabListId(item) === cursorId);
        if (!tab) return;
        event.preventDefault();
        setSelection({ ids: new Set([cursorId]), anchor: cursorId });
        open(tab);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    prompt,
    menu,
    pickSize,
    selectedTabs,
    clearPick,
    orderedPickIds,
    cursorId,
    activePickId,
    tabs,
  ]);

  /**
   * The shared pick model decides the new pick; `activateId` is the tab the
   * click opens without clearing the pick (the clicked tab on a plain or
   * Shift-click, the topmost remaining pick when the active tab is
   * ctrl-clicked away).
   */
  const rowClick = (tab: TabInfo) => (event: MouseEvent) => {
    const id = tabListId(tab);
    const result = clickListItem(
      orderedPickIds,
      id,
      listClickModifiers(event),
      selection,
      activePickId,
    );
    setSelection(result.selection);
    setCursorId(id);
    if (result.activateId) {
      const target = tabs.find((item) => tabListId(item) === result.activateId);
      if (target) open(target);
      else if (result.activateId === id) open(tab);
    }
  };

  /** Right-click keeps a pick the row belongs to, otherwise picks only that row. */
  const tabMenu = (tab: TabInfo) => (event: MouseEvent) => {
    event.preventDefault();
    const next = targetListContextMenu(tabListId(tab), selection);
    setSelection(next);
    const pickedTabs = tabsForIds(next.ids);
    setMenu({
      kind: "tab",
      tab,
      x: event.clientX,
      y: event.clientY,
      pickedTabs: pickedTabs.length > 0 ? pickedTabs : [tab],
    });
  };

  const open = (tab: TabInfo) => {
    void sendExtensionMessage({
      type: "switchTab",
      ...(tab.domId ? { domId: tab.domId } : {}),
      ...(tab.id != null ? { tabId: tab.id } : {}),
    }).catch(warn("could not open the tab"));
  };
  const close = (tab: TabInfo) => {
    if (tab.domId) {
      void sendExtensionMessage({ type: "closeDeckTabs", ids: [tab.domId] }).catch(
        warn("could not close"),
      );
    } else if (tab.id != null) {
      void sendExtensionMessage({ type: "closeTab", tabId: tab.id }).catch(warn("could not close"));
    }
  };
  const newTab = () => {
    void browser.windows
      .getCurrent()
      .then((window) => browser.tabs.create({ windowId: window.id, active: true }))
      .catch(warn("could not open a New Tab"));
  };

  /** Bookmark asks for a folder name first, like New folder does. */
  const openBookmarkPrompt = (picked: readonly TabInfo[]) => {
    setMenu(null);
    setPrompt({ kind: "bookmarkFolder", tabs: picked, value: "" });
  };

  /** Deck's own stack: the last tab closed for good, unloaded ones included (Chrome sessions never knew those). */
  const reopenClosedTab = async () => {
    await sendExtensionMessage({ type: "reopenClosedDeckTab" });
  };

  const selectAllTabs = () =>
    setSelection({ ids: new Set(orderedPickIds), anchor: orderedPickIds[0] ?? null });

  const place = (what: Dragged, target: DropTarget) => {
    const plan = dropPlan(sections, what, target);
    if (!plan) return;
    if (plan.kind === "folder") {
      void sendExtensionMessage({
        type: "moveDeckTabsToFolder",
        ids: plan.ids,
        folderId: plan.folderId,
      }).catch(warn("could not move to the folder"));
    } else if (plan.kind === "essential") {
      if (plan.ids.length === 1) {
        void sendExtensionMessage({
          type: "placeDeckEssential",
          id: plan.ids[0]!,
          ...(plan.beforeId ? { beforeId: plan.beforeId } : {}),
        }).catch(warn("could not make it an essential"));
      } else if (plan.beforeId) {
        // Each tab goes just before the anchor essential, in pick order.
        for (const id of plan.ids) {
          void sendExtensionMessage({
            type: "placeDeckEssential",
            id,
            beforeId: plan.beforeId,
          }).catch(warn("could not make it an essential"));
        }
      } else {
        void sendExtensionMessage({
          type: "setDeckTabsEssential",
          ids: plan.ids,
          essential: true,
        }).catch(warn("could not make them essentials"));
      }
    } else if (plan.kind === "placeFolder") {
      void sendExtensionMessage({
        type: "placeDeckFolder",
        folderId: plan.folderId,
        pinned: plan.pinned,
        ...(plan.beforeFolderId ? { beforeFolderId: plan.beforeFolderId } : {}),
      }).catch(warn("could not move the folder"));
    } else {
      void sendExtensionMessage({
        type: "arrangeDeckTabs",
        pinned: plan.pinned,
        normal: plan.normal,
      }).catch(warn("could not move the tab"));
    }
  };

  const endDrag = () => {
    setDragging(null);
    setOver(null);
    setOverSpace(null);
    if (spaceTimer.current) clearTimeout(spaceTimer.current);
    spaceTimer.current = undefined;
  };

  // Switching space mid-drag removes the dragged row, and with it the
  // element Chrome sends `dragend` to. The pointer moving again (it does not
  // while dragging) means the drag is over.
  useEffect(() => {
    if (!dragging) return;
    const over = () => endDrag();
    window.addEventListener("pointermove", over);
    document.addEventListener("dragend", over, true);
    return () => {
      window.removeEventListener("pointermove", over);
      document.removeEventListener("dragend", over, true);
    };
  }, [dragging]);

  /**
   * Zen: drag a tab onto another space's icon and hold it there to go to
   * that space and drop it among its tabs; let go on the icon to move it to
   * that space as it is.
   */
  const spaceDropProps = (space: SpaceInfo) => ({
    onDragOver: (event: DragEvent) => {
      if (!dragging) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      if (overSpace === space.id) return;
      setOverSpace(space.id);
      setOver(null);
      if (spaceTimer.current) clearTimeout(spaceTimer.current);
      spaceTimer.current = undefined;
      if (space.isActive) return;
      spaceTimer.current = setTimeout(() => {
        spaceTimer.current = undefined;
        void sendExtensionMessage({ type: "switchSpace", spaceId: space.id }).catch(
          warn("could not switch space"),
        );
      }, SPACE_HOVER_MS);
    },
    onDragLeave: () => {
      if (overSpace !== space.id) return;
      setOverSpace(null);
      if (spaceTimer.current) clearTimeout(spaceTimer.current);
      spaceTimer.current = undefined;
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const what = dragging;
      endDrag();
      if (!what || space.isActive) return;
      void sendExtensionMessage(
        what.kind === "folder"
          ? { type: "moveDeckFolderToSpace", id: what.id, spaceId: space.id }
          : {
              type: "moveDeckTabsToSpace",
              ids: what.ids?.length ? [...what.ids] : [what.id],
              spaceId: space.id,
            },
      ).catch(warn("could not move to the space"));
    },
  });

  const draggingTab = dragging?.kind === "tab";
  const draggingEssential =
    dragging?.kind === "tab" &&
    tabs.some((tab) => tab.domId === dragging.id && tab.essential === true);
  /** A dragged tab that could become an essential (room in the grid). */
  const essentialCandidate =
    draggingTab && !draggingEssential && sections.essentials.length < MAX_ESSENTIALS;
  /** Zen makes the pseudo-space only while the dragged tab hovers the essentials area. */
  const essentialHot = over?.kind === "essentials";
  const showEssentialSlot = essentialCandidate && essentialHot;
  const essentialTiles = sections.essentials.length + (showEssentialSlot ? 1 : 0);

  /**
   * Zen's divider: no drop areas take up layout while dragging (they shoved
   * the list around). The line alone decides the section — anywhere above it
   * lands at the end of the pins, anywhere below it at the start of the
   * normal tabs, for a tab, a picked block, a folder, or a tab brought from
   * another space. Rows keep their precise insertion; this side-of-the-line
   * rule covers everything else (the line's own strip, the New Tab row, the
   * space name, gaps and empty sections). Feedback is only the line itself,
   * accent-coloured with a dot, as in Zen.
   */
  const dividerRef = useRef<HTMLDivElement>(null);
  const spaceNameRef = useRef<HTMLDivElement>(null);
  const sideOfDivider = (event: DragEvent): DropTarget => {
    const box = (dividerRef.current ?? (event.currentTarget as Element | null))?.getBoundingClientRect();
    if (!box) return { kind: "normalStart" };
    return event.clientY < box.top + box.height / 2
      ? { kind: "pinnedEnd" }
      : { kind: "normalStart" };
  };
  const dividerOver =
    over?.kind === "pinnedEnd" ? "pin" : over?.kind === "normalStart" ? "normal" : undefined;

  /** Zen's Clear at the divider: every normal tab below the line, folders included. */
  const clearIds = [
    ...sections.normalFolders.flatMap(({ tabs: inFolder }) => inFolder),
    ...sections.normal,
  ].flatMap((tab) => (tab.domId ? [tab.domId] : []));
  const clearNormals = () => {
    if (clearIds.length === 0) return;
    const noun = clearIds.length === 1 ? "tab" : "tabs";
    if (
      !window.confirm(
        `Clear ${clearIds.length} unpinned ${noun}? Pinned and essential tabs stay.`,
      )
    )
      return;
    clearPick();
    void sendExtensionMessage({ type: "removeDeckTabs", ids: clearIds }).catch(
      warn("could not clear the tabs"),
    );
  };

  /**
   * Dead space in the scroll area: the side of the line takes the drop. Over
   * the space name (where essentials would sit) a candidate drag instead
   * hovers the essentials area, which is what makes the slot appear.
   */
  const scrollDragOver = (event: DragEvent) => {
    if (!dragging) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    if (essentialCandidate) {
      const bottom = spaceNameRef.current?.getBoundingClientRect().bottom;
      if (bottom != null && event.clientY <= bottom) {
        if (!sameTarget(over, { kind: "essentials" })) setOver({ kind: "essentials" });
        return;
      }
    }
    const target = sideOfDivider(event);
    if (!sameTarget(over, target)) setOver(target);
  };
  const scrollDrop = (event: DragEvent) => {
    if (!dragging) return;
    event.preventDefault();
    const bottom = spaceNameRef.current?.getBoundingClientRect().bottom;
    const target: DropTarget =
      essentialCandidate && bottom != null && event.clientY <= bottom
        ? { kind: "essentials" }
        : sideOfDivider(event);
    const what = dragging;
    endDrag();
    place(what, target);
  };

  const dropProps = (target: DropTarget) => ({
    onDragOver: (event: DragEvent) => {
      if (!dragging) return;
      event.preventDefault();
      // The innermost target wins; lists behind a row must not take it too.
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      if (!sameTarget(over, target)) setOver(target);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const what = dragging;
      endDrag();
      if (what) place(what, target);
    },
  });

  /** Is this Deck tab part of the drag in flight (single tab or a picked block)? */
  const isDraggingTab = (domId: string | undefined) =>
    dragging?.kind === "tab" &&
    domId != null &&
    (dragging.ids ? dragging.ids.includes(domId) : dragging.id === domId);

  const dragProps = (what: Dragged | undefined, label: string) => ({
    draggable: what != null,
    onDragStart: (event: DragEvent) => {
      if (!what) return;
      event.stopPropagation();
      event.dataTransfer?.setData("text/plain", label);
      // Dragging a picked row carries the whole pick, in list order (dormant picks included).
      if (what.kind === "tab" && selection.ids.has(what.id) && selection.ids.size > 1) {
        const block = tabs.flatMap((tab) => {
          const id = tabListId(tab);
          return selection.ids.has(id) ? [id] : [];
        });
        setDragging({ kind: "tab", id: what.id, ids: block });
        return;
      }
      setDragging(what);
    },
    onDragEnd: endDrag,
  });

  /** A row takes a drop above itself on its upper half, below on its lower half. */
  const rowDropProps = (id: string) => {
    const half = (event: DragEvent): DropTarget => {
      const box = (event.currentTarget as Element).getBoundingClientRect();
      return event.clientY > box.top + box.height / 2
        ? { kind: "after", id }
        : { kind: "before", id };
    };
    return {
      onDragOver: (event: DragEvent) => dropProps(half(event)).onDragOver(event),
      onDrop: (event: DragEvent) => dropProps(half(event)).onDrop(event),
    };
  };

  const rowDropMark = (id: string) =>
    over && (over.kind === "before" || over.kind === "after") && over.id === id
      ? over.kind
      : undefined;

  const row = (tab: TabInfo) => {
    const id = tab.domId ?? `chrome:${tab.id}`;
    const loaded = tab.loaded !== false;
    // A pin's × unloads it (or goes back to its pinned URL); only loaded pins have one.
    const canClose = !tab.pinned || loaded;
    const labels = rowLabels(tab);
    return (
      <li
        key={id}
        class="cd-row"
        data-pick-id={tabListId(tab)}
        data-cursor={cursorId === tabListId(tab) || undefined}
        data-active={tab.active || undefined}
        data-picked={selection.ids.has(tabListId(tab)) || undefined}
        data-unloaded={!loaded || undefined}
        data-named={labels.hover ? "" : undefined}
        data-drop={rowDropMark(id)}
        data-dragging={isDraggingTab(tab.domId) || undefined}
        title={tab.url}
        onClick={rowClick(tab)}
        onAuxClick={(event) => {
          if (event.button === 1) close(tab);
        }}
        onContextMenu={tabMenu(tab)}
        {...dragProps(tab.domId ? { kind: "tab", id: tab.domId } : undefined, tab.url)}
        {...rowDropProps(id)}
      >
        <Favicon tab={tab} />
        <span class="cd-title">
          <span class="cd-title-main">{labels.main}</span>
          {labels.hover && <span class="cd-title-hover">{labels.hover}</span>}
        </span>
        {timerOf(tab) && (
          <span class="cd-timer" data-testid="cd-timer">
            <TimerCountdown
              endAt={timerOf(tab)!.endAt}
              repeat={timerOf(tab)!.repeat}
              format="short"
            />
          </span>
        )}
        {canClose && (
          <button
            type="button"
            class="cd-close"
            aria-label={tab.pinned ? "Unload tab" : "Close tab"}
            onClick={(event) => {
              event.stopPropagation();
              close(tab);
            }}
          >
            {tab.pinned ? <UnloadIcon /> : <CloseIcon />}
          </button>
        )}
      </li>
    );
  };

  const folderBlock = ({ folder, tabs: inFolder }: SidebarFolder) => {
    const shown = folder.collapsed ? inFolder.filter((tab) => tab.active) : inFolder;
    const target: DropTarget = { kind: "folder", folderId: folder.id };
    return (
      <li
        key={folder.id}
        class="cd-folder"
        data-open={!folder.collapsed || undefined}
        data-dragging={(dragging?.kind === "folder" && dragging.id === folder.id) || undefined}
      >
        <div
          class="cd-folder-head"
          data-drop={sameTarget(over, target) || undefined}
          data-drop-folder={(sameTarget(over, target) && dragging?.kind === "folder") || undefined}
          onClick={() =>
            void sendExtensionMessage({ type: "toggleDeckFolder", folderId: folder.id }).catch(
              warn("could not toggle the folder"),
            )
          }
          onContextMenu={(event) => {
            event.preventDefault();
            setMenu({ kind: "folder", folder, x: event.clientX, y: event.clientY });
          }}
          {...dragProps({ kind: "folder", id: folder.id }, folder.name)}
          {...dropProps(target)}
        >
          <FolderIcon open={!folder.collapsed} />
          <span class="cd-title">{folder.name}</span>
          {folder.collapsed && inFolder.length > 0 && (
            <span class="cd-count">{inFolder.length}</span>
          )}
        </div>
        {shown.length > 0 && <ul class="cd-list cd-folder-kids">{shown.map(row)}</ul>}
      </li>
    );
  };

  return (
    <div
      class="cd-sidebar"
      data-zen-ui=""
      data-theme={theme}
      onContextMenu={(event: MouseEvent) => {
        // Rows, tiles, folder heads, buttons and open menus keep their own
        // right-click behaviour; only the background gets the sidebar menu.
        const target = event.target as Element | null;
        if (
          target?.closest(
            ".cd-row, .cd-essential, .cd-folder-head, .cd-space, .cd-clear, button, input, [role='menu'], .zs-dialog",
          )
        )
          return;
        event.preventDefault();
        // Above the divider a new folder belongs to the pins, below it to the tabs.
        const box = dividerRef.current?.getBoundingClientRect();
        const pinned = !box || event.clientY < box.top + box.height / 2;
        setMenu({ kind: "sidebar", x: event.clientX, y: event.clientY, pinned });
      }}
    >
      <div
        class="cd-scroll"
        onDragOver={scrollDragOver}
        onDrop={scrollDrop}
        onClick={(event: MouseEvent) => {
          // Clicking empty space lets go of the pick (rows and controls keep
          // their own clicks; their handlers run first and are excluded here).
          const target = event.target as Element | null;
          if (
            target?.closest(
              ".cd-row, .cd-essential, .cd-folder-head, .cd-space, .cd-clear, button, input, [role='menu'], .zs-dialog",
            )
          )
            return;
          clearPick();
        }}
      >
        {/* The grid itself is only there with essentials, or while a candidate
            drag hovers it (Zen's pseudo-space); starting a drag shifts nothing. */}
        {(sections.essentials.length > 0 || (draggingTab && essentialHot)) && (
          <ul
            class="cd-essentials"
            data-testid="cd-essentials"
            style={{
              gridTemplateColumns: `repeat(${essentialColumns(essentialTiles)}, minmax(0, 1fr))`,
            }}
            {...dropProps({ kind: "essentials" })}
          >
            {sections.essentials.map((tab) => {
              const target: DropTarget | undefined = tab.domId
                ? { kind: "essentials", beforeId: tab.domId }
                : undefined;
              return (
                <li
                  key={tab.domId ?? tab.id}
                  class="cd-essential"
                  data-pick-id={tabListId(tab)}
                  data-cursor={cursorId === tabListId(tab) || undefined}
                  data-active={tab.active || undefined}
                  data-picked={selection.ids.has(tabListId(tab)) || undefined}
                  data-unloaded={tab.loaded === false || undefined}
                  data-drop={(target && sameTarget(over, target)) || undefined}
                  data-dragging={isDraggingTab(tab.domId) || undefined}
                  title={rowTitle(tab)}
                  onClick={rowClick(tab)}
                  onContextMenu={tabMenu(tab)}
                  {...dragProps(tab.domId ? { kind: "tab", id: tab.domId } : undefined, tab.url)}
                  {...(target ? dropProps(target) : {})}
                >
                  <Favicon tab={tab} />
                </li>
              );
            })}
            {/* Zen's outline of where the new essential goes. */}
            {showEssentialSlot && (
              <li
                class="cd-essential cd-essential-slot"
                data-hot={sameTarget(over, { kind: "essentials" }) || undefined}
                data-testid="cd-essential-slot"
                title="Drop to add to essentials"
              >
                {/* Alone it spans the row, with room to say what it is. */}
                {sections.essentials.length === 0 ? (
                  <>
                    <StarIcon />
                    <span>Drop to add to essentials</span>
                  </>
                ) : (
                  <PlusIcon />
                )}
              </li>
            )}
          </ul>
        )}

        {activeSpace && (
          <div
            ref={spaceNameRef}
            class="cd-space-name"
            onDragOver={(event: DragEvent) => {
              if (essentialCandidate) dropProps({ kind: "essentials" }).onDragOver(event);
              else scrollDragOver(event);
            }}
            onDrop={(event: DragEvent) => {
              if (essentialCandidate) dropProps({ kind: "essentials" }).onDrop(event);
              else scrollDrop(event);
            }}
          >
            {activeSpace.name || "Space"}
          </div>
        )}

        <ul class="cd-list cd-pinned" {...dropProps({ kind: "pinnedEnd" })}>
          {sections.pinned.map(row)}
          {sections.pinnedFolders.map(folderBlock)}
        </ul>

        {/* The divider decides the section by side, everywhere in the scroll
            area. The strip's hit area is always this tall, so starting a drag
            shifts nothing; the only feedback is Zen's line itself, in the
            accent colour with a dot at its left end while it is the target. */}
        <div
          ref={dividerRef}
          class="cd-divider-strip"
          role="separator"
          data-testid="cd-divider"
          data-over={dividerOver}
          data-clear={clearIds.length > 0 || undefined}
          onDragOver={(event: DragEvent) => dropProps(sideOfDivider(event)).onDragOver(event)}
          onDrop={(event: DragEvent) => dropProps(sideOfDivider(event)).onDrop(event)}
        >
          <div class="cd-divider" />
          {/* Zen's Clear sits on the line at its right end: everything below
              the line goes, pins and essentials stay. */}
          {clearIds.length > 0 && (
            <button
              type="button"
              class="cd-clear"
              data-testid="cd-clear-tabs"
              title="Clear all unpinned tabs"
              aria-label="Clear all unpinned tabs"
              onClick={clearNormals}
            >
              <ClearIcon />
              <span>Clear</span>
            </button>
          )}
        </div>

        <button type="button" class="cd-row cd-new-tab" onClick={newTab}>
          <PlusIcon />
          <span class="cd-title">New Tab</span>
        </button>

        <ul class="cd-list cd-normal" {...dropProps({ kind: "normalEnd" })}>
          {sections.normalFolders.map(folderBlock)}
          {sections.normal.map(row)}
        </ul>
        {/* The empty space below the list takes drops too. */}
        <div class="cd-tail" {...dropProps({ kind: "normalEnd" })} />
      </div>

      {/* Zen's space bar: one small icon per space, a dot until one is chosen. */}
      <nav class="cd-spaces" aria-label="Spaces">
        {spaces.map((space) => (
          <button
            key={space.id}
            type="button"
            class="cd-space"
            data-active={space.isActive || undefined}
            data-hot={overSpace === space.id || undefined}
            data-testid="cd-space"
            title={space.name}
            aria-label={space.name}
            onClick={() => {
              if (space.isActive) return;
              void sendExtensionMessage({ type: "switchSpace", spaceId: space.id }).catch(
                warn("could not switch space"),
              );
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              setMenu({ kind: "space", space, x: event.clientX, y: event.clientY });
            }}
            {...spaceDropProps(space)}
          >
            {space.icon ? (
              <span class="cd-space-icon">{space.icon}</span>
            ) : (
              <span class="cd-space-dot" />
            )}
          </button>
        ))}
        <button
          type="button"
          class="cd-space cd-space-add"
          title="New space"
          aria-label="New space"
          data-testid="cd-space-add"
          onClick={() => setPrompt({ kind: "newSpace", value: `Space ${spaces.length + 1}` })}
        >
          <PlusIcon />
        </button>
      </nav>

      {menu?.kind === "tab" && (
        <TabContextMenu
          tab={menu.tab}
          x={menu.x}
          y={menu.y}
          isTodo={menuKey !== undefined && todos.has(menuKey)}
          light={menuKey === undefined ? undefined : statuses.get(menuKey)}
          actions={{
            todos: true,
            timers: true,
            statusColors: true,
            hosts: false,
            rename: true,
            reload: true,
            deckFolders: true,
          }}
          onRename={() => {
            const tab = menu.tab;
            setMenu(null);
            setPrompt({ kind: "renameTab", tab, value: tab.customLabel ?? "" });
          }}
          onOpenTimer={(key) => {
            setMenu(null);
            void sendExtensionMessage({ type: "openTimerPopup", ...tabRef(key) }).catch(
              warn("could not open the timer"),
            );
          }}
          {...(menuKey !== undefined && timers.has(menuKey)
            ? {
                onClearTimer: (key: TabKey) => {
                  setMenu(null);
                  setTimers((current) => {
                    const next = new Map(current);
                    next.delete(key);
                    return next;
                  });
                  void sendExtensionMessage({ type: "clearTimer", ...tabRef(key) }).catch(
                    warn("could not remove the timer"),
                  );
                },
              }
            : {})}
          onOpenHostOverrides={() => undefined}
          // Todo and status leave the menu open, so both can be set at once.
          onSetTodo={(status) => {
            if (menuKey === undefined) return;
            setTodos((current) => {
              const next = new Set(current);
              if (status === "todo") next.add(menuKey);
              else next.delete(menuKey);
              return next;
            });
            void sendExtensionMessage({ type: "setTodo", ...tabRef(menuKey), status }).catch(
              warn("could not change the todo"),
            );
          }}
          onSetLight={(light) => {
            if (menuKey === undefined) return;
            setStatuses((current) => {
              const next = new Map(current);
              if (light === "none") next.delete(menuKey);
              else next.set(menuKey, light);
              return next;
            });
            void sendExtensionMessage({ type: "setTabStatus", ...tabRef(menuKey), light }).catch(
              warn("could not change the status"),
            );
          }}
          onCopyLink={() => {
            const url = menu.tab.url;
            setMenu(null);
            void navigator.clipboard.writeText(url).catch(warn("could not copy the link"));
          }}
          pickedTabs={menu.pickedTabs}
          onCloseTab={() => {
            const tab = menu.tab;
            setMenu(null);
            clearPick();
            close(tab);
          }}
          onCloseTabs={(picked) => {
            setMenu(null);
            clearPick();
            picked.forEach(close);
          }}
          canAddEssential={sections.essentials.length < MAX_ESSENTIALS}
          onSetEssential={(picked, essential) => {
            setMenu(null);
            clearPick();
            const ids = picked.flatMap((tab) => (tab.domId ? [tab.domId] : []));
            if (ids.length === 0) return;
            void sendExtensionMessage({ type: "setDeckTabsEssential", ids, essential }).catch(
              warn("could not change essentials"),
            );
          }}
          onRemoveTabs={(picked) => {
            setMenu(null);
            clearPick();
            const ids = picked.flatMap((tab) => (tab.domId ? [tab.domId] : []));
            if (ids.length === 0) return;
            void sendExtensionMessage({ type: "removeDeckTabs", ids }).catch(
              warn("could not remove"),
            );
          }}
          onPinTabs={(picked, pinned) => {
            setMenu(null);
            clearPick();
            const ids = picked.flatMap((tab) => (tab.domId ? [tab.domId] : []));
            if (ids.length === 0) return;
            void sendExtensionMessage({ type: "setDeckTabsPinned", ids, pinned }).catch(
              warn("could not pin"),
            );
          }}
          onReloadTab={(_tabId, tab) => {
            setMenu(null);
            void sendExtensionMessage(reloadRequest([tab])).catch(warn("could not reload"));
          }}
          onReloadTabs={(picked) => {
            setMenu(null);
            void sendExtensionMessage(reloadRequest(picked)).catch(warn("could not reload"));
          }}
          onBookmarkTabs={(picked) => openBookmarkPrompt(picked)}
          onMoveTabsToFolder={(picked, folderId) => {
            setMenu(null);
            const ids = picked.flatMap((tab) => (tab.domId ? [tab.domId] : []));
            if (ids.length === 0) return;
            void sendExtensionMessage({ type: "moveDeckTabsToFolder", ids, folderId }).catch(
              warn("could not move to the folder"),
            );
          }}
          onCreateFolderForTabs={(picked) => {
            setMenu(null);
            setPrompt({
              kind: "newFolder",
              tabs: picked,
              pinned: Boolean(menu.tab.pinned || menu.tab.essential),
              value: "",
            });
          }}
          onUnloadTab={(tabId, tab) => {
            setMenu(null);
            void sendExtensionMessage(
              tabId != null
                ? { type: "sleepTabs", tabIds: [tabId] }
                : { type: "sleepTabs", tabIds: [], deckTabIds: [tab.domId!] },
            ).catch(warn("could not unload"));
          }}
          onEditPinnedUrl={(tabId) => {
            const tab = menu.tab;
            setMenu(null);
            setPrompt({ kind: "pinnedUrl", tab, value: tab.url });
            void sendExtensionMessage({
              type: "getPinnedUrl",
              ...(tabId != null ? { tabId } : {}),
              ...(tab.domId ? { deckTabId: tab.domId } : {}),
            })
              .then((url) =>
                setPrompt((current) =>
                  current?.kind === "pinnedUrl" && current.tab === tab && url
                    ? { ...current, value: url }
                    : current,
                ),
              )
              .catch(warn("could not read the pinned URL"));
          }}
          onReplacePinnedUrl={(tabId) => {
            const tab = menu.tab;
            setMenu(null);
            void sendExtensionMessage({
              type: "replacePinnedUrlWithCurrent",
              ...(tabId != null ? { tabId } : {}),
              ...(tab.domId ? { deckTabId: tab.domId } : {}),
            }).catch(warn("could not replace the pinned URL"));
          }}
          onMoveToFolder={(_tabId, folderId) => {
            const tab = menu.tab;
            setMenu(null);
            if (!tab.domId) return;
            void sendExtensionMessage({
              type: "moveDeckTabsToFolder",
              ids: [tab.domId],
              folderId,
            }).catch(warn("could not move to the folder"));
          }}
          onRemoveFromFolder={() => {
            const tab = menu.tab;
            setMenu(null);
            if (!tab.domId) return;
            // Out of the folder, staying in the folder's section.
            const inPinned = sections.pinnedFolders.some(
              (entry) => entry.folder.id === tab.folderId,
            );
            place({ kind: "tab", id: tab.domId }, { kind: inPinned ? "pinnedEnd" : "normalStart" });
          }}
          onCreateFolder={() => {
            const tab = menu.tab;
            setMenu(null);
            setPrompt({
              kind: "newFolder",
              tab,
              pinned: Boolean(tab.pinned || tab.essential),
              value: "",
            });
          }}
        />
      )}
      {menu?.kind === "space" && (
        <SpaceMenu
          menu={menu}
          canDelete={spaces.length > 1}
          onDone={() => setMenu(null)}
          onIcon={(space) => setPrompt({ kind: "spaceIcon", space })}
          onRename={(space) => setPrompt({ kind: "renameSpace", space, value: space.name })}
        />
      )}
      {menu?.kind === "folder" && (
        <FolderMenu
          menu={menu}
          tabs={tabsInFolder(menu.folder.id)}
          onDone={() => setMenu(null)}
          onRename={(folder) => setPrompt({ kind: "renameFolder", folder, value: folder.name })}
          onMove={(folder) =>
            place(
              { kind: "folder", id: folder.id },
              { kind: folder.pinned === false ? "pinnedEnd" : "normalStart" },
            )
          }
          onSelectAll={(picked) => {
            setSelection({
              ids: new Set(picked.map(tabListId)),
              anchor: picked[0] ? tabListId(picked[0]) : null,
            });
          }}
          onUnloadAll={(picked) => {
            const tabIds = picked.flatMap((tab) => (tab.id != null ? [tab.id] : []));
            if (tabIds.length === 0) return;
            void sendExtensionMessage({ type: "sleepTabs", tabIds }).catch(
              warn("could not unload the folder's tabs"),
            );
          }}
          onDeleteAll={(picked) => {
            const ids = picked.flatMap((tab) => (tab.domId ? [tab.domId] : []));
            if (ids.length === 0) return;
            clearPick();
            void sendExtensionMessage({ type: "removeDeckTabs", ids }).catch(
              warn("could not delete the folder's tabs"),
            );
          }}
        />
      )}

      {menu?.kind === "sidebar" && (
        <SidebarMenu
          menu={menu}
          canReload={selectedTabs.some((tab) => tab.id != null || Boolean(tab.domId))}
          canBookmark={selectedTabs.some((tab) => Boolean(tab.url))}
          onDone={() => setMenu(null)}
          onCloseSidebar={() => window.close()}
          onNewTab={newTab}
          onNewFolder={() => setPrompt({ kind: "newFolder", pinned: menu.pinned, value: "" })}
          onReload={() => {
            void sendExtensionMessage(reloadRequest(selectedTabs)).catch(warn("could not reload"));
          }}
          onBookmark={() => openBookmarkPrompt(selectedTabs)}
          onSelectAll={selectAllTabs}
          onReopen={() => void reopenClosedTab().catch(warn("could not reopen the closed tab"))}
        />
      )}

      {prompt?.kind === "pinnedUrl" && (
        <EditPinnedUrlDialog
          value={prompt.value}
          error={null}
          onChange={(value) => setPrompt({ ...prompt, value })}
          onCancel={() => setPrompt(null)}
          onSubmit={(url) => {
            const tab = prompt.tab;
            setPrompt(null);
            if (!url) return;
            void sendExtensionMessage({
              type: "setPinnedUrl",
              url,
              ...(tab.id != null ? { tabId: tab.id } : {}),
              ...(tab.domId ? { deckTabId: tab.domId } : {}),
            }).catch(warn("could not set the pinned URL"));
          }}
        />
      )}
      {prompt?.kind === "renameTab" && (
        <TextPromptDialog
          title="Rename tab"
          fieldLabel="Name"
          description="Shown while the tab is on its pinned page; elsewhere it shows on hover. Leave empty to use the page title."
          value={prompt.value}
          error={null}
          onChange={(value) => setPrompt({ ...prompt, value })}
          onCancel={() => setPrompt(null)}
          onSubmit={(raw) => {
            const deckTabId = prompt.tab.domId;
            setPrompt(null);
            if (!deckTabId) return;
            void sendExtensionMessage({
              type: "renameDeckTab",
              deckTabId,
              name: raw.trim().replace(/\s+/g, " "),
            }).catch(warn("could not rename the tab"));
          }}
        />
      )}
      {(prompt?.kind === "newSpace" || prompt?.kind === "renameSpace") && (
        <TextPromptDialog
          title={prompt.kind === "newSpace" ? "New space" : "Rename space"}
          fieldLabel="Name"
          value={prompt.value}
          error={null}
          onChange={(value) => setPrompt({ ...prompt, value })}
          onCancel={() => setPrompt(null)}
          onSubmit={(raw) => {
            const name = raw.trim().replace(/\s+/g, " ");
            const current = prompt;
            setPrompt(null);
            if (!name) return;
            void sendExtensionMessage(
              current.kind === "newSpace"
                ? { type: "createDeckSpace", name }
                : { type: "renameDeckSpace", id: current.space.id, name },
            ).catch(warn("could not save the space"));
          }}
        />
      )}
      {prompt?.kind === "spaceIcon" && (
        <EmojiPicker
          title={`Icon for ${prompt.space.name}`}
          hasIcon={Boolean(prompt.space.icon)}
          onCancel={() => setPrompt(null)}
          onPick={(icon) => {
            const id = prompt.space.id;
            setPrompt(null);
            void sendExtensionMessage({ type: "setDeckSpaceIcon", id, icon }).catch(
              warn("could not set the icon"),
            );
          }}
        />
      )}
      {(prompt?.kind === "newFolder" || prompt?.kind === "renameFolder") && (
        <TextPromptDialog
          title={prompt.kind === "newFolder" ? "New folder" : "Rename folder"}
          fieldLabel="Name"
          value={prompt.value}
          error={null}
          onChange={(value) => setPrompt({ ...prompt, value })}
          onCancel={() => setPrompt(null)}
          onSubmit={(raw) => {
            const name = raw.trim().replace(/\s+/g, " ");
            const current = prompt;
            setPrompt(null);
            if (!name) return;
            if (current.kind === "renameFolder") {
              void sendExtensionMessage({
                type: "renameDeckFolder",
                id: current.folder.id,
                name,
              }).catch(warn("could not rename the folder"));
              return;
            }
            void sendExtensionMessage({
              type: "createDeckFolder",
              name,
              ...(current.pinned != null ? { pinned: current.pinned } : {}),
            })
              .then((created) => {
                // A picked set (or the one tab) goes straight into the new folder.
                const ids =
                  current.tabs?.flatMap((tab) => (tab.domId ? [tab.domId] : [])) ??
                  (current.tab?.domId ? [current.tab.domId] : []);
                if (created?.id && ids.length > 0) {
                  return sendExtensionMessage({
                    type: "moveDeckTabsToFolder",
                    ids,
                    folderId: created.id,
                  });
                }
              })
              .catch(warn("could not create the folder"));
          }}
        />
      )}
      {prompt?.kind === "bookmarkFolder" && (
        <TextPromptDialog
          title={prompt.tabs.length > 1 ? `Bookmark ${prompt.tabs.length} tabs` : "Bookmark tab"}
          fieldLabel="Folder name"
          description="Bookmarks are kept in a folder with this name in the bookmarks bar."
          value={prompt.value}
          error={null}
          onChange={(value) => setPrompt({ ...prompt, value })}
          onCancel={() => setPrompt(null)}
          onSubmit={(raw) => {
            const name = raw.trim().replace(/\s+/g, " ");
            const picked = prompt.tabs;
            setPrompt(null);
            if (!name) return;
            void bookmarkTabs(browser.bookmarks, name, picked).catch(warn("could not bookmark"));
          }}
        />
      )}
    </div>
  );
}

function sameTarget(a: DropTarget | null, b: DropTarget): boolean {
  return a != null && JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The sidebar background's right-click menu (Zen's sidebar menu): close the
 * panel, or act on the whole list and the current pick.
 */
function SidebarMenu({
  menu,
  canReload,
  canBookmark,
  onDone,
  onCloseSidebar,
  onNewTab,
  onNewFolder,
  onReload,
  onBookmark,
  onSelectAll,
  onReopen,
}: {
  menu: Extract<Menu, { kind: "sidebar" }>;
  canReload: boolean;
  canBookmark: boolean;
  onDone: () => void;
  onCloseSidebar: () => void;
  onNewTab: () => void;
  onNewFolder: () => void;
  onReload: () => void;
  onBookmark: () => void;
  onSelectAll: () => void;
  onReopen: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const position = useClampedPosition(ref, menu.x, menu.y);
  const act = (run: () => unknown) => () => {
    onDone();
    void Promise.resolve(run()).catch(warn("menu action failed"));
  };
  const separator = <div class="zs-hardware-menu-separator" role="separator" />;
  return (
    <div
      ref={ref}
      class="zs-menu zs-hardware-menu fixed z-50"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      role="menu"
      data-testid="cd-sidebar-menu"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <MenuButton icon={<path d="M6 6l12 12M18 6 6 18" />} onClick={act(onCloseSidebar)}>
        Close sidebar
      </MenuButton>
      {separator}
      <MenuButton icon={<path d="M12 5v14M5 12h14" />} onClick={act(onNewTab)}>
        New tab
      </MenuButton>
      <MenuButton
        icon={<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />}
        onClick={act(onNewFolder)}
      >
        New folder
      </MenuButton>
      {separator}
      <MenuButton
        icon={<path d="M20 12a8 8 0 1 1-2.34-5.66M20 3v5h-5" />}
        disabled={!canReload}
        onClick={act(onReload)}
      >
        Reload selected tabs
      </MenuButton>
      <MenuButton
        icon={<path d="M6 3h12v18l-6-4.5L6 21z" />}
        disabled={!canBookmark}
        onClick={act(onBookmark)}
      >
        Bookmark selected tabs
      </MenuButton>
      <MenuButton
        icon={<path d="M4 6h16M4 12h16M4 18h16" />}
        onClick={act(onSelectAll)}
      >
        Select all tabs
      </MenuButton>
      <MenuButton
        icon={<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4v5h5M12 8v4l2.5 1.5" />}
        onClick={act(onReopen)}
      >
        Reopen closed tab
      </MenuButton>
    </div>
  );
}

/** The folder's right-click menu, in the tab menu's own look. */
function FolderMenu({
  menu,
  tabs,
  onDone,
  onRename,
  onMove,
  onSelectAll,
  onUnloadAll,
  onDeleteAll,
}: {
  menu: Extract<Menu, { kind: "folder" }>;
  tabs: readonly TabInfo[];
  onDone: () => void;
  onRename: (folder: OverlayFolderInfo) => void;
  onMove: (folder: OverlayFolderInfo) => void;
  onSelectAll: (tabs: readonly TabInfo[]) => void;
  onUnloadAll: (tabs: readonly TabInfo[]) => void;
  onDeleteAll: (tabs: readonly TabInfo[]) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const position = useClampedPosition(ref, menu.x, menu.y);
  const { folder } = menu;
  const act = (run: () => unknown) => () => {
    onDone();
    void Promise.resolve(run()).catch(warn("menu action failed"));
  };
  return (
    <div
      ref={ref}
      class="zs-menu zs-hardware-menu fixed z-50"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      role="menu"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <MenuButton
        icon={<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z" />}
        onClick={act(() => onRename(folder))}
      >
        Rename
      </MenuButton>
      <MenuButton
        icon={<path d="M12 17v5M9 10V4h6v6l2 3H7l2-3z" />}
        onClick={act(() => onMove(folder))}
      >
        {folder.pinned === false ? "Move to pinned" : "Move to tabs"}
      </MenuButton>
      <MenuButton
        icon={<path d="M4 6h16M4 12h16M4 18h16" />}
        disabled={tabs.length === 0}
        onClick={act(() => onSelectAll(tabs))}
      >
        Select all in folder
      </MenuButton>
      <MenuButton
        icon={<path d="M12 3v3M12 18v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M3 12h3M18 12h3" />}
        disabled={!tabs.some((tab) => tab.id != null)}
        onClick={act(() => onUnloadAll(tabs))}
      >
        Unload all tabs
      </MenuButton>
      <div class="zs-hardware-menu-separator" role="separator" />
      <MenuButton
        icon={<path d="M6 6l12 12M18 6 6 18" />}
        disabled={tabs.length === 0}
        onClick={act(() => {
          if (
            !window.confirm(
              `Delete all ${tabs.length} ${tabs.length === 1 ? "tab" : "tabs"} in “${folder.name}”?`,
            )
          )
            return;
          onDeleteAll(tabs);
        })}
      >
        Delete all tabs
      </MenuButton>
      <MenuButton
        icon={<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />}
        onClick={act(() => {
          if (!window.confirm(`Delete folder “${folder.name}”? Its tabs are closed too.`)) return;
          return sendExtensionMessage({ type: "deleteDeckFolder", id: folder.id });
        })}
      >
        Delete folder
      </MenuButton>
    </div>
  );
}

/** A space's right-click menu: icon, rename, delete (Zen's space menu). */
function SpaceMenu({
  menu,
  canDelete,
  onDone,
  onIcon,
  onRename,
}: {
  menu: Extract<Menu, { kind: "space" }>;
  canDelete: boolean;
  onDone: () => void;
  onIcon: (space: SpaceInfo) => void;
  onRename: (space: SpaceInfo) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const position = useClampedPosition(ref, menu.x, menu.y);
  const { space } = menu;
  const act = (run: () => unknown) => () => {
    onDone();
    void Promise.resolve(run()).catch(warn("menu action failed"));
  };
  return (
    <div
      ref={ref}
      class="zs-menu zs-hardware-menu fixed z-50"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      role="menu"
      data-testid="cd-space-menu"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <MenuButton
        icon={
          <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" />
        }
        onClick={act(() => onIcon(space))}
      >
        Change icon…
      </MenuButton>
      <MenuButton
        icon={<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z" />}
        onClick={act(() => onRename(space))}
      >
        Rename…
      </MenuButton>
      {canDelete && (
        <>
          <div class="zs-hardware-menu-separator" role="separator" />
          <MenuButton
            icon={<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />}
            onClick={act(() => {
              if (
                !window.confirm(
                  `Delete space “${space.name}”? Its tabs and folders are closed too.`,
                )
              )
                return;
              return sendExtensionMessage({ type: "deleteDeckSpace", id: space.id });
            })}
          >
            Delete space
          </MenuButton>
        </>
      )}
    </div>
  );
}

function MenuButton({
  icon,
  onClick,
  children,
  disabled,
}: {
  icon: ComponentChildren;
  onClick: () => void;
  children: ComponentChildren;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      class="zs-hardware-menu-item w-full"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
    >
      <svg
        class="zen-icon size-[var(--zen-icon-md)] shrink-0"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        {icon}
      </svg>
      {children}
    </button>
  );
}

function Favicon({ tab }: { tab: TabInfo }) {
  // A saved icon that no longer loads falls back to Chrome's icon cache, then a letter.
  const [failed, setFailed] = useState(0);
  const sources = [tab.favIconUrl, chromeFaviconUrl(tab.url)].filter(
    (url, index, all) => url && all.indexOf(url) === index,
  );
  const src = sources[failed];
  return src ? (
    <img class="cd-favicon" src={src} alt="" onError={() => setFailed((count) => count + 1)} />
  ) : (
    <span class="cd-favicon cd-favicon-blank" aria-hidden="true">
      {(rowTitle(tab).replace(/^https?:\/\/(www\.)?/, "") || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

function ClearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

/** A pin's hover button unloads it rather than closing it, so it wears the unload icon. */
function UnloadIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v3M12 18v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M3 12h3M18 12h3" />
      <circle cx="12" cy="12" r="4" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg class="cd-favicon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg class="cd-favicon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
    </svg>
  );
}

function FolderIcon({ open }: { open: boolean }) {
  return (
    <svg class="cd-favicon" viewBox="0 0 24 24" aria-hidden="true">
      {open ? <path d="M3 7h6l2 2h10v9H3zM3 11h18" /> : <path d="M3 6h6l2 2h10v10H3z" />}
    </svg>
  );
}
