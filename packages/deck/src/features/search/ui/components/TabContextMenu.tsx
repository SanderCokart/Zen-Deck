import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { useClampedPosition } from "../hooks/useClampedPosition";
import { ReloadPaths } from "./ReloadPaths";
import { TimerIcon } from "./TimerIcon";
import { folderMenuLabel, foldersForMenu } from "../../model/folder-menu";
import { TodoIcon } from "../../../todos/ui/TodoIcon";
import {
  cleanTagName,
  filterTags,
  findTagByName,
  TAG_COLOR_SWATCH,
  TAG_NAME_MAX_LENGTH,
  type TagDefinition,
} from "../../../tags/model/tags";
import { TagIcon } from "../../../tags/ui/TagButton";
import { TRAFFIC_LIGHT_OPTIONS } from "../../../status/model/status";
import { trafficLightDotClass } from "../../../status/ui/traffic-light";
import { debugError } from "@browser-deck/core/debug";
import { sendExtensionMessage } from "../../../../shared/messaging/client";
import { pluralize } from "../../../../shared/text";
import type { OverlayFolderInfo } from "../../../../shared/messaging/protocol";
import { MenuItem } from "@browser-deck/ui/primitives/Menu";
import {
  canRenameTab,
  isEssentialTab,
  isPinnedTab,
  tabBrowserId,
  type TabInfo,
  type TrafficLight,
  tabKey,
  type TabKey,
} from "../../../../shared/types";
import { cn } from "@browser-deck/ui/cn";
import "@browser-deck/ui/hardware/menu.css";
import { useTypingSound } from "@browser-deck/ui/sound/useTypingSound";

export interface TabContextMenuActions {
  todos?: boolean;
  copyLink?: boolean;
  timers?: boolean;
  statusColors?: boolean;
  hosts?: boolean;
  reload?: boolean;
  deckFolders?: boolean;
  rename?: boolean;
}

/** The quick-tag section, given only for tabs that can carry tags. */
export interface TabContextMenuTags {
  /** The tags to offer: the favourites, or every tag when none are favourites. */
  tags: readonly TagDefinition[];
  /** Every tag, which the search field looks through. Defaults to `tags`. */
  allTags?: readonly TagDefinition[];
  /** Creates a tag named `name` (unless one exists, in any case) and puts it on the tab. */
  onCreate?: (name: string) => void;
  /** The tab's current tag IDs. */
  assignedIds: readonly string[];
  /** Puts the tag on the tab or takes it off; the menu stays open. */
  onToggle: (tagId: string) => void;
  /** Opens the full tag menu, where tags are created, starred and recoloured. */
  onOpenAll: (anchor: DOMRect) => void;
}

export interface TabContextMenuProps {
  tab: TabInfo;
  x: number;
  y: number;
  isTodo: boolean;
  /** The tab's status color, if it has one. */
  light?: TrafficLight;
  /** Missing keys stay on, matching TabActions. */
  actions?: TabContextMenuActions;
  onRename: () => void;
  onCopyLink: () => void;
  onOpenTimer: (tabId: TabKey) => void;
  /** Set when the tab has a timer: shows Remove timer. */
  onClearTimer?: (tabId: TabKey) => void;
  onOpenHostOverrides: (tabId: number) => void;
  /** "none" marks the todo done, which removes it. */
  onSetTodo: (status: "todo" | "none") => void;
  /** Sets the tab's status color; "none" clears it. */
  onSetLight: (light: TrafficLight | "none") => void;
  onCloseTab: (tabId: number) => void;
  /** When more than one tab is picked, Close/Pin apply to this set. */
  pickedTabs?: readonly TabInfo[];
  onCloseTabs?: (tabs: readonly TabInfo[]) => void;
  onPinTabs?: (tabs: readonly TabInfo[], pinned: boolean) => void;
  /**
   * Deck owns the tabs: delete a pin or essential outright. Close tab does
   * this on a pin (loaded or not); Unload is the keep-the-row action, so
   * there is no separate Remove item for pins.
   */
  onRemoveTabs?: (tabs: readonly TabInfo[]) => void;
  /** Deck owns the tabs: Add to essentials, or Remove from essentials (back to a pin). */
  onSetEssential?: (tabs: readonly TabInfo[], essential: boolean) => void;
  /** False hides Add to essentials (the grid is full); Remove stays. */
  canAddEssential?: boolean;
  /** `tabId` is unset for a Deck tab not live here (live elsewhere or unloaded); `tab` names it by Deck id. */
  onReloadTab?: (tabId: number | undefined, tab: TabInfo) => void;
  /** Reload a picked set at once (bulk only; the single tab has Reload above). */
  onReloadTabs?: (tabs: readonly TabInfo[]) => void;
  /** Bookmark one tab, or a picked set in bulk. */
  onBookmarkTabs?: (tabs: readonly TabInfo[]) => void;
  /** Move a picked set into a folder at once. */
  onMoveTabsToFolder?: (tabs: readonly TabInfo[], folderId: string) => void;
  /** Make a new folder and put a picked set straight into it. */
  onCreateFolderForTabs?: (tabs: readonly TabInfo[]) => void;
  /** `tabId` is unset for a Deck pin that is not loaded here. */
  onEditPinnedUrl: (tabId: number | undefined) => void;
  onReplacePinnedUrl: (tabId: number | undefined) => void;
  /** Deck owns the tabs: close the Chrome tab, keep the row. `tabId` unset when not live here; `tab` names it. */
  onUnloadTab?: (tabId: number | undefined, tab: TabInfo) => void;
  onMoveToFolder: (tabId: number | undefined, folderId: string) => void;
  onRemoveFromFolder: (tabId: number | undefined) => void;
  onCreateFolder?: () => void;
  /** Left out for tabs without tags, and while the Tags feature is off. */
  tags?: TabContextMenuTags;
}

const itemClass = "zs-hardware-menu-item w-full";

/** A status color in the menu's row of buttons, with no written label. */
const statusButtonClass = "zs-hardware-menu-item flex-1";

function MenuIcon({ children }: { children: ComponentChildren }) {
  return (
    <svg class="zen-icon size-[var(--zen-icon-md)] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
}

/**
 * Right-click menu for a tab, opened from the result rows, the issue column and
 * the todo column. `x`/`y` are the pointer position; the menu shifts left or up
 * when it would overflow the viewport.
 */
export function TabContextMenu({
  tab,
  x,
  y,
  isTodo,
  light,
  actions = {},
  onRename,
  onCopyLink,
  onOpenTimer,
  onClearTimer,
  onOpenHostOverrides,
  onSetTodo,
  onSetLight,
  onCloseTab,
  pickedTabs,
  onCloseTabs,
  onPinTabs,
  onReloadTab,
  onReloadTabs,
  onBookmarkTabs,
  onMoveTabsToFolder,
  onCreateFolderForTabs,
  onUnloadTab,
  onEditPinnedUrl,
  onReplacePinnedUrl,
  onMoveToFolder,
  onRemoveFromFolder,
  onRemoveTabs,
  onSetEssential,
  canAddEssential = true,
  onCreateFolder,
  tags: tagSection,
}: TabContextMenuProps) {
  const tabId = tabBrowserId(tab);
  /** Todos, status and timers also work on a Chrome Deck tab with no live tab. */
  const key = tabKey(tab);
  const bulk = (pickedTabs?.length ?? 0) > 1 ? pickedTabs! : undefined;
  const toPin = bulk?.filter((item) => !isPinnedTab(item)) ?? [];
  const toUnpin = bulk?.filter((item) => isPinnedTab(item)) ?? [];
  const toClose = bulk?.filter((item) => !isPinnedTab(item)) ?? [];
  /** Pins in a bulk Close go through removal (Close deletes them), not the normal close path. */
  const toRemove =
    bulk?.filter(
      (item) => isPinnedTab(item) && Boolean(item.domId) && onRemoveTabs !== undefined,
    ) ?? [];
  const canCloseDeck = Boolean(tab.domId) && onCloseTabs !== undefined && !isPinnedTab(tab);
  /** A Deck pin or essential: Close tab deletes the row, loaded or not. Unload keeps it. */
  const canRemovePin = Boolean(onRemoveTabs && tab.domId && isPinnedTab(tab));
  const showTodos = actions.todos !== false;
  const showCopy = actions.copyLink !== false;
  const showTimers = actions.timers !== false;
  const showStatus = actions.statusColors !== false;
  const showHosts = actions.hosts !== false;
  const showReload = actions.reload === true;
  const canTodo = showTodos && key !== undefined && !isEssentialTab(tab);
  // An essential files into a Deck folder like any tab (by Deck id); without
  // Deck folders it keeps no Move item, as its Chrome-tab move would lose it.
  const canMove =
    (actions.deckFolders === true && Boolean(tab.domId)) ||
    (!isEssentialTab(tab) && tabId !== undefined);
  const pinned = isPinnedTab(tab);
  /** Bulk sets for the pick-wide items: only tabs those actions can touch. */
  const toReload =
    bulk?.filter((item) => tabBrowserId(item) !== undefined || Boolean(item.domId)) ?? [];
  const toBookmark = bulk?.filter((item) => Boolean(item.url)) ?? [];
  const bulkCanMove =
    bulk !== undefined &&
    onMoveTabsToFolder !== undefined &&
    bulk.some((item) => Boolean(item.domId));
  const [folders, setFolders] = useState<OverlayFolderInfo[] | null>(null);
  const [folderOpen, setFolderOpen] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const position = useClampedPosition(menuRef, x, y);

  useEffect(() => {
    if (!canMove && !bulkCanMove) {
      return;
    }
    let cancelled = false;
    void sendExtensionMessage({ type: "getFolders" })
      .then((listed) => {
        if (!cancelled) setFolders(listed);
      })
      .catch((error) => {
        debugError("Could not list folders:", error);
        if (!cancelled) setFolders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [canMove, bulkCanMove]);

  const listedFolders = folders === null ? [] : foldersForMenu(folders);

  return (
    <div
      ref={menuRef}
      class="zs-menu zs-hardware-menu fixed z-50"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      data-testid="zen-tab-context-menu"
      role="menu"
      onPointerDown={(event) => event.stopPropagation()}
    >
      {bulk && toClose.length + toRemove.length > 0 ? (
        <button
          type="button"
          class={itemClass}
          role="menuitem"
          data-testid="zen-close-tabs-menu"
          onClick={() => {
            if (toClose.length > 0) onCloseTabs?.(toClose);
            if (toRemove.length > 0) onRemoveTabs?.(toRemove);
          }}
        >
          <MenuIcon>
            <path d="M6 6l12 12M18 6 6 18" />
          </MenuIcon>
          Close {pluralize(toClose.length + toRemove.length, "tab")}
        </button>
      ) : bulk ? null : (
        (tabId !== undefined || canCloseDeck || canRemovePin) && (
          <button
            type="button"
            class={itemClass}
            role="menuitem"
            data-testid={
              canRemovePin
                ? "zen-remove-pin-menu"
                : tabId === undefined
                  ? "zen-remove-tab-menu"
                  : undefined
            }
            onClick={() => {
              if (canRemovePin) onRemoveTabs?.([tab]);
              else if (canCloseDeck) onCloseTabs?.([tab]);
              else if (tabId !== undefined) onCloseTab(tabId);
            }}
          >
            <MenuIcon>
              <path d="M6 6l12 12M18 6 6 18" />
            </MenuIcon>
            {tabId === undefined && !canRemovePin ? "Remove" : "Close tab"}
          </button>
        )
      )}
      {!bulk && onSetEssential && tab.domId && (isEssentialTab(tab) || canAddEssential) && (
        <button
          type="button"
          class={itemClass}
          role="menuitem"
          data-testid="zen-essential-menu"
          onClick={() => onSetEssential([tab], !isEssentialTab(tab))}
        >
          <MenuIcon>
            <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
          </MenuIcon>
          {isEssentialTab(tab) ? "Remove from essentials" : "Add to essentials"}
        </button>
      )}
      {!bulk && onPinTabs && tab.domId && !isEssentialTab(tab) && (
        <button
          type="button"
          class={itemClass}
          role="menuitem"
          data-testid={pinned ? "zen-unpin-tab-menu" : "zen-pin-tab-menu"}
          onClick={() => onPinTabs([tab], !pinned)}
        >
          <MenuIcon>
            <path d="M12 17v5M9 10V4h6v6l2 3H7l2-3z" />
          </MenuIcon>
          {pinned ? "Unpin" : "Pin"}
        </button>
      )}
      {bulk && onPinTabs && toPin.length > 0 && (
        <button
          type="button"
          class={itemClass}
          role="menuitem"
          data-testid="zen-pin-tabs-menu"
          onClick={() => onPinTabs(toPin, true)}
        >
          <MenuIcon>
            <path d="M12 17v5M9 10V4h6v6l2 3H7l2-3z" />
          </MenuIcon>
          Pin {pluralize(toPin.length, "tab")}
        </button>
      )}
      {bulk && onPinTabs && toUnpin.length > 0 && (
        <button
          type="button"
          class={itemClass}
          role="menuitem"
          data-testid="zen-unpin-tabs-menu"
          onClick={() => onPinTabs(toUnpin, false)}
        >
          <MenuIcon>
            <path d="M12 17v5M9 10V4h6v6l2 3H7l2-3z" />
          </MenuIcon>
          Unpin {pluralize(toUnpin.length, "tab")}
        </button>
      )}
      {bulk && onReloadTabs && toReload.length > 0 && (
        <button
          type="button"
          class={itemClass}
          role="menuitem"
          data-testid="zen-reload-tabs-menu"
          onClick={() => onReloadTabs(toReload)}
        >
          <MenuIcon>
            <ReloadPaths />
          </MenuIcon>
          Reload {pluralize(toReload.length, "tab")}
        </button>
      )}
      {bulk && onBookmarkTabs && toBookmark.length > 0 && (
        <button
          type="button"
          class={itemClass}
          role="menuitem"
          data-testid="zen-bookmark-tabs-menu"
          onClick={() => onBookmarkTabs(toBookmark)}
        >
          <MenuIcon>
            <path d="M6 3h12v18l-6-4.5L6 21z" />
          </MenuIcon>
          Bookmark {pluralize(toBookmark.length, "tab")}
        </button>
      )}
      {!bulk && <div class="zs-hardware-menu-separator" role="separator" />}
      {!bulk && showReload && (tabId !== undefined || Boolean(tab.domId)) && (
        <button
          type="button"
          class={itemClass}
          role="menuitem"
          data-testid="zen-reload-menu"
          onClick={() => onReloadTab?.(tabId, tab)}
        >
          <MenuIcon>
            <ReloadPaths />
          </MenuIcon>
          Reload
        </button>
      )}
      {!bulk &&
        onUnloadTab &&
        (tabId !== undefined || (Boolean(tab.domId) && tab.loaded === true)) && (
          <button
            type="button"
            class={itemClass}
            role="menuitem"
            data-testid="zen-unload-menu"
            onClick={() => onUnloadTab(tabId, tab)}
          >
            <MenuIcon>
              <path d="M12 3v3M12 18v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M3 12h3M18 12h3" />
            </MenuIcon>
            Unload
          </button>
        )}
      {!bulk && <div class="zs-hardware-menu-separator" role="separator" />}
      {!bulk && actions.rename !== false && canRenameTab(tab) && (
        <button type="button" class={itemClass} role="menuitem" onClick={onRename}>
          <MenuIcon>
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z" />
          </MenuIcon>
          Rename
        </button>
      )}
      {!bulk && showCopy && tab.url !== "" && (
        <button
          type="button"
          class={itemClass}
          role="menuitem"
          data-testid="zen-copy-link-menu"
          onClick={onCopyLink}
        >
          <MenuIcon>
            <path d="M10 13a5 5 0 0 0 7.54.54l2-2a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-2 2a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </MenuIcon>
          Copy link
        </button>
      )}
      {!bulk && onBookmarkTabs && Boolean(tab.url) && (
        <button
          type="button"
          class={itemClass}
          role="menuitem"
          data-testid="zen-bookmark-tab-menu"
          onClick={() => onBookmarkTabs([tab])}
        >
          <MenuIcon>
            <path d="M6 3h12v18l-6-4.5L6 21z" />
          </MenuIcon>
          Bookmark tab
        </button>
      )}
      {(!bulk || bulkCanMove) && <div class="zs-hardware-menu-separator" role="separator" />}
      {((canMove && !bulk) || bulkCanMove) && (
        <>
          <button
            type="button"
            class={itemClass}
            role="menuitem"
            aria-expanded={folderOpen}
            onClick={() => setFolderOpen((open) => !open)}
          >
            <MenuIcon>
              <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            </MenuIcon>
            Move to folder
          </button>
          {folderOpen && (
            <div class="pl-[var(--zen-space-2)]" data-testid="zen-tab-folder-menu">
              {folders === null && (
                <div class="text-zen-subtle px-[var(--zen-space-3)] py-[var(--zen-space-2)] text-[length:var(--zen-text-sm)]">
                  Loading folders…
                </div>
              )}
              {folders !== null && listedFolders.length === 0 && (
                <div class="text-zen-subtle px-[var(--zen-space-3)] py-[var(--zen-space-2)] text-[length:var(--zen-text-sm)]">
                  No folders
                </div>
              )}
              {listedFolders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  class={itemClass}
                  data-selected={(!bulk && tab.folderId === folder.id) || undefined}
                  role="menuitem"
                  onClick={() =>
                    bulk ? onMoveTabsToFolder?.(bulk, folder.id) : onMoveToFolder(tabId, folder.id)
                  }
                >
                  {folderMenuLabel(folders ?? [], folder)}
                </button>
              ))}
              {!bulk && tab.folderId !== undefined && (
                <button
                  type="button"
                  class={itemClass}
                  role="menuitem"
                  onClick={() => onRemoveFromFolder(tabId)}
                >
                  Remove from folder
                </button>
              )}
              {(onCreateFolder || onCreateFolderForTabs) && (
                <button
                  type="button"
                  class={itemClass}
                  role="menuitem"
                  data-testid="zen-new-folder-menu"
                  onClick={() =>
                    bulk && onCreateFolderForTabs ? onCreateFolderForTabs(bulk) : onCreateFolder?.()
                  }
                >
                  New folder…
                </button>
              )}
            </div>
          )}
        </>
      )}
      {!bulk && (tabId !== undefined || Boolean(tab.domId)) && pinned && (
        <>
          <div class="zs-hardware-menu-separator" role="separator" />
          <button
            type="button"
            class={itemClass}
            role="menuitem"
            onClick={() => onEditPinnedUrl(tabId)}
          >
            <MenuIcon>
              <path d="M10 13a5 5 0 0 0 7.54.54l2-2a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-2 2a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </MenuIcon>
            Edit pinned URL
          </button>
          <button
            type="button"
            class={itemClass}
            role="menuitem"
            onClick={() => onReplacePinnedUrl(tabId)}
          >
            <MenuIcon>
              <path d="M4 8h12M13 5l3 3-3 3" />
              <path d="M20 16H8M11 13l-3 3 3 3" />
            </MenuIcon>
            Replace pinned URL with current
          </button>
        </>
      )}
      {!bulk && canTodo && (
        <>
          <div class="zs-hardware-menu-separator" role="separator" />
          <button
            type="button"
            class={itemClass}
            role="menuitem"
            onClick={() => onSetTodo(isTodo ? "none" : "todo")}
          >
            <TodoIcon checked={isTodo} class="size-[var(--zen-icon-md)]" />
            {isTodo ? "Mark as done" : "Mark as todo"}
          </button>
        </>
      )}
      {!bulk && showStatus && key !== undefined && (
        <div class="zs-hardware-menu-group" role="group" aria-label="Status">
          {TRAFFIC_LIGHT_OPTIONS.map((option) => (
            <button
              key={option.light}
              type="button"
              class={statusButtonClass}
              role="menuitemradio"
              aria-checked={light === option.light}
              aria-label={option.label}
              data-traffic-light={option.light}
              onClick={() => onSetLight(option.light)}
            >
              <span
                aria-hidden="true"
                class={cn(
                  "size-[var(--zen-icon-md)] shrink-0 rounded-full",
                  trafficLightDotClass[option.light],
                )}
              />
            </button>
          ))}
          <MenuItem
            class={statusButtonClass}
            role="menuitemradio"
            aria-checked={false}
            aria-label="No status"
            tooltip="No status"
            data-traffic-light="none"
            onClick={() => onSetLight("none")}
          >
            <MenuIcon>
              <circle cx="12" cy="12" r="8" />
              <path d="M7.5 16.5 16.5 7.5" />
            </MenuIcon>
          </MenuItem>
        </div>
      )}
      {!bulk && tagSection && (
        <>
          <div class="zs-hardware-menu-separator" role="separator" />
          <ContextMenuTags section={tagSection} itemClass={itemClass} />
        </>
      )}
      {!bulk && ((showTimers && key !== undefined) || (showHosts && tabId !== undefined)) && (
        <>
          <div class="zs-hardware-menu-separator" role="separator" />
          {showTimers && key !== undefined && (
            <button
              type="button"
              class={itemClass}
              role="menuitem"
              onClick={() => onOpenTimer(key)}
            >
              <TimerIcon class="size-[var(--zen-icon-md)]" />
              Timer
            </button>
          )}
          {showTimers && key !== undefined && onClearTimer && (
            <button
              type="button"
              class={itemClass}
              role="menuitem"
              data-testid="zen-clear-timer-menu"
              onClick={() => onClearTimer(key)}
            >
              <TimerIcon close class="size-[var(--zen-icon-md)]" />
              Remove timer
            </button>
          )}
          {showHosts && tabId !== undefined && (
            <button
              type="button"
              class={itemClass}
              role="menuitem"
              onClick={() => onOpenHostOverrides(tabId)}
            >
              <span aria-hidden="true">⇄</span>
              Host overrides…
            </button>
          )}
        </>
      )}
    </div>
  );
}

type TagOption = { kind: "tag"; tag: TagDefinition } | { kind: "create"; name: string };

/**
 * The context menu's tag section: a find-or-create field over the tags. Empty,
 * it lists the quick tags; typed, it lists every tag whose name matches (in any
 * case) and offers to create the name when no tag has it. Enter takes the
 * first entry, so an exact match is toggled and a new name is created.
 */
function ContextMenuTags({
  section,
  itemClass,
}: {
  section: TabContextMenuTags;
  itemClass: string;
}) {
  const [query, setQuery] = useState("");
  const typing = useTypingSound();
  const name = cleanTagName(query);
  const all = section.allTags ?? section.tags;
  const options: TagOption[] =
    name === ""
      ? section.tags.map((tag) => ({ kind: "tag", tag }))
      : filterTags(all, name).map((tag) => ({ kind: "tag", tag }));
  if (name !== "" && section.onCreate !== undefined && findTagByName(all, name) === undefined) {
    options.push({ kind: "create", name });
  }

  const choose = (option: TagOption | undefined) => {
    if (option === undefined) return;
    if (option.kind === "create") {
      section.onCreate?.(option.name);
      setQuery("");
      return;
    }
    section.onToggle(option.tag.id);
  };

  return (
    <div role="group" aria-label="Tags" data-testid="zen-context-tags">
      {(section.onCreate !== undefined || all.length > 0) && (
        <input
          type="text"
          class="zs-tag-input zs-context-tag-input"
          aria-label="Find or create a tag"
          placeholder={all.length === 0 ? "New tag…" : "Find or create a tag…"}
          maxLength={TAG_NAME_MAX_LENGTH}
          value={query}
          data-testid="zen-context-tag-input"
          onInput={(event) => setQuery(event.currentTarget.value)}
          onKeyUp={typing.onKeyUp}
          onKeyDown={(event) => {
            typing.onKeyDown(event);
            // The menu's own keys (and the search page's) must not see typing here.
            event.stopPropagation();
            if (event.key !== "Enter") return;
            event.preventDefault();
            const typed = cleanTagName(event.currentTarget.value);
            if (typed === "") return;
            const first = filterTags(all, typed)[0];
            choose(
              first !== undefined
                ? { kind: "tag", tag: first }
                : section.onCreate !== undefined
                  ? { kind: "create", name: typed }
                  : undefined,
            );
          }}
        />
      )}
      {options.map((option) => {
        if (option.kind === "create") {
          return (
            <button
              key="create"
              type="button"
              class={itemClass}
              role="menuitem"
              data-testid="zen-context-tag-create"
              onClick={() => choose(option)}
            >
              <span aria-hidden="true" class="w-[var(--zen-icon-md)] shrink-0 text-center">
                +
              </span>
              <span class="min-w-0 flex-1 truncate normal-case">Create “{option.name}”</span>
            </button>
          );
        }
        const { tag } = option;
        const on = section.assignedIds.includes(tag.id);
        return (
          <button
            key={tag.id}
            type="button"
            class={itemClass}
            role="menuitemcheckbox"
            aria-checked={on}
            data-testid="zen-context-tag"
            data-tag-id={tag.id}
            onClick={() => choose(option)}
          >
            <span
              aria-hidden="true"
              class="zs-tag-swatch shrink-0"
              style={{ "--zs-tag-color": TAG_COLOR_SWATCH[tag.color] }}
            />
            <span class="min-w-0 flex-1 truncate normal-case">{tag.name}</span>
            {on && (
              <MenuIcon>
                <path d="M5 12.5 10 17 19 7" />
              </MenuIcon>
            )}
          </button>
        );
      })}
      <button
        type="button"
        class={itemClass}
        role="menuitem"
        data-testid="zen-context-all-tags"
        onClick={(event) => section.onOpenAll(event.currentTarget.getBoundingClientRect())}
      >
        <TagIcon class="size-[var(--zen-icon-md)] shrink-0" />
        {all.length === 0 ? "Add tags…" : "All tags…"}
      </button>
    </div>
  );
}
