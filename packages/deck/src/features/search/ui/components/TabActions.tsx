import { builtinActionVisible, visibleCustomActions } from "../../../actions/model/quick-actions";
import { QuickActionIcon } from "../../../actions/ui/QuickActionIcon";
import { useQuickActionContext } from "../../../actions/ui/QuickActionContext";
import { TimerCountdown } from "../../../timers/ui/TimerCountdown";
import { ReloadPaths } from "./ReloadPaths";
import { TimerIcon } from "./TimerIcon";
import { TooltipButton } from "./TooltipButton";
import { StatusButton } from "../../../status/ui/StatusButton";
import { TagButton } from "../../../tags/ui/TagButton";
import { useTagContext } from "../../../tags/ui/TagContext";
import { TodoIcon } from "../../../todos/ui/TodoIcon";
import { copyText } from "@browser-deck/ui/lib/copy-text";
import { debugError } from "@browser-deck/core/debug";
import { sendExtensionMessage } from "../../../../shared/messaging/client";
import { miniKeyClass } from "../lib/styles";
import {
  isEssentialTab,
  isPinnedTab,
  tabBrowserId,
  type TabInfo,
  type TabTimer,
  type TrafficLight,
  tabKey,
  type TabKey,
} from "../../../../shared/types";
import { cn } from "@browser-deck/ui/cn";
import { Led } from "@browser-deck/ui/primitives/Led";

/**
 * The todo, copy, timer and status buttons for a tab, shared by the result rows
 * and the issue column. They are put away until the row is selected, hovered or
 * holds focus (see `.zs-acts`). On a result row they float over the right edge so
 * the list does not relayout as the pointer moves. A todo shows a checked
 * checkbox, anything else an empty one.
 */
export function TabActions({
  tab,
  timer,
  timerOpen,
  isTodo,
  light,
  statusMenuOpen,
  onToggleTodo,
  onToggleTimer,
  onOpenTimerPopup,
  onOpenTab,
  onCloseTab,
  onOpenStatusMenu,
  always = false,
  actions = {},
  tags = false,
}: {
  tab: TabInfo;
  timer?: TabTimer;
  timerOpen: boolean;
  isTodo: boolean;
  light?: TrafficLight;
  /** Whether this tab's status menu is the one open. */
  statusMenuOpen: boolean;
  /** Marks the tab as todo, or as done (which removes the todo). */
  onToggleTodo: (tabId: TabKey) => void;
  onToggleTimer: (tabId: TabKey) => void;
  onOpenTimerPopup: (tabId: TabKey) => void;
  onOpenTab?: (tab: TabInfo) => void;
  onCloseTab?: (tab: TabInfo) => void;
  onOpenStatusMenu: (tab: TabInfo, anchor: DOMRect) => void;
  /** Keep the keys showing, as on the current-tab strip, instead of only on the active row. */
  always?: boolean;
  /** Missing keys stay on, so isolated rows still show every action. */
  actions?: {
    todos?: boolean;
    copyLink?: boolean;
    timers?: boolean;
    statusColors?: boolean;
    tags?: boolean;
    reload?: boolean;
  };
  /**
   * Adds the tag key after the status key. Only issue and request rows ask for
   * it; it still hides while the Tags feature is off.
   */
  tags?: boolean;
}) {
  const tagContext = useTagContext();
  const showTagsFeature = tagContext !== null && tags;
  const quick = useQuickActionContext();
  const tabId = tabBrowserId(tab);
  /** Todos and timers also work on a Chrome Deck tab with no live tab. */
  const key = tabKey(tab);
  const showOpen = onOpenTab !== undefined;
  const showClose = onCloseTab !== undefined && !(tabId === undefined && isPinnedTab(tab));
  if (tabId === undefined && !showOpen && !showClose) {
    return null;
  }
  const flags = {
    ...actions,
    tags: showTagsFeature,
  };
  // With the quick-action config the user's choices decide; without it, the row's flags do.
  const builtin = (id: Parameters<typeof builtinActionVisible>[1], fallback: boolean) =>
    quick ? builtinActionVisible(quick.config, id, flags) : fallback;
  const showTodos = builtin("todo", flags.todos !== false);
  const showCopy = builtin("copyLink", flags.copyLink !== false);
  const showTimers = builtin("timer", flags.timers !== false);
  const showStatus = builtin("status", flags.statusColors !== false);
  const showTags = showTagsFeature && builtin("tags", true);
  const showReload = builtin("reload", flags.reload === true);
  const customActions = quick
    ? visibleCustomActions(
        quick.config,
        flags,
        tagContext ? new Set(tagContext.tags.map((tag) => tag.id)) : new Set(),
      )
    : [];

  const essential = isEssentialTab(tab);
  const todoLabel = isTodo ? "Mark as done" : "Mark as todo";
  const timerLabel = essential ? "Open timer popup" : "Open timer controls";
  const copyShown = showCopy && tab.url !== "";
  const todoShown = showTodos && !essential;
  const keyCount =
    Number(todoShown) +
    Number(copyShown) +
    Number(showTimers) +
    Number(showStatus) +
    Number(showTags) +
    Number(showReload) +
    customActions.length +
    Number(showOpen) +
    Number(showClose);

  return (
    <span
      class="zs-acts"
      data-testid="zen-tab-actions"
      // An open timer form or status menu keeps its keys up after the pointer leaves.
      data-always={always || timerOpen || statusMenuOpen || undefined}
      data-keys={keyCount || undefined}
    >
      {todoShown && key !== undefined && (
        <TooltipButton
          label={todoLabel}
          aria-pressed={isTodo}
          data-testid="zen-todo-button"
          data-own-sound=""
          class={cn(miniKeyClass, "overflow-hidden")}
          onClick={(event) => {
            event.stopPropagation();
            onToggleTodo(key);
          }}
        >
          <TodoIcon checked={isTodo} class="size-[var(--zen-mini-key)]" />
          <Led on={isTodo} />
        </TooltipButton>
      )}
      {copyShown && (
        <TooltipButton
          label="Copy link"
          data-testid="zen-copy-link-button"
          class={miniKeyClass}
          onClick={(event) => {
            event.stopPropagation();
            void copyText(tab.url);
          }}
        >
          <svg class="zen-icon size-[var(--zen-icon-sm)]" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7.54.54l2-2a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-2 2a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        </TooltipButton>
      )}
      {showTimers && key !== undefined && (
        <TooltipButton
          label={timerLabel}
          data-testid="zen-timer-button"
          class={miniKeyClass}
          tooltip={
            timer ? (
              <>
                Timer: <TimerCountdown endAt={timer.endAt} prefix="" />
              </>
            ) : essential ? (
              "Open timer popup"
            ) : timerOpen ? (
              "Close timer controls"
            ) : (
              "Open timer controls"
            )
          }
          onClick={(event) => {
            event.stopPropagation();
            if (essential) {
              onOpenTimerPopup(key);
            } else {
              onToggleTimer(key);
            }
          }}
        >
          <TimerIcon
            close={timerOpen}
            class={cn(timer && "text-zen-timer", "size-[var(--zen-icon-sm)]")}
          />
          <Led on={timer !== undefined} />
        </TooltipButton>
      )}
      {showStatus && (
        <StatusButton
          tab={tab}
          light={light}
          open={statusMenuOpen}
          onOpenMenu={onOpenStatusMenu}
          class={miniKeyClass}
          iconClass="size-[var(--zen-icon-md)]"
        />
      )}
      {showTags && (
        <TagButton tab={tab} class={miniKeyClass} iconClass="size-[var(--zen-icon-sm)]" />
      )}
      {showReload && tabId !== undefined && (
        <TooltipButton
          label="Reload"
          data-testid="zen-reload-button"
          class={miniKeyClass}
          onClick={(event) => {
            event.stopPropagation();
            void sendExtensionMessage({ type: "reloadTabs", tabIds: [tabId] }).catch((error) =>
              debugError("Could not reload tab:", error),
            );
          }}
        >
          <svg class="zen-icon size-[var(--zen-icon-sm)]" viewBox="0 0 24 24" aria-hidden="true">
            <ReloadPaths />
          </svg>
        </TooltipButton>
      )}
      {quick &&
        tabId !== undefined &&
        customActions.map((action) => {
          const tagOn =
            action.command.type === "toggleTag" &&
            (tagContext?.tabTags.get(tabId)?.includes(action.command.tagId) ?? false);
          return (
            <TooltipButton
              key={action.id}
              label={action.title}
              tooltip={action.tooltip || action.title}
              data-testid={`zen-custom-action-${action.id}`}
              class={miniKeyClass}
              aria-pressed={action.command.type === "toggleTag" ? tagOn : undefined}
              onClick={(event) => {
                event.stopPropagation();
                quick.run(tab, action);
              }}
            >
              <QuickActionIcon id={action.iconId} class="size-[var(--zen-icon-sm)]" />
              {action.command.type === "toggleTag" && <Led on={tagOn} />}
            </TooltipButton>
          );
        })}
      {showClose && (
        <TooltipButton
          label={tabId === undefined ? "Remove" : "Close tab"}
          data-testid="zen-close-tab-button"
          class={miniKeyClass}
          onClick={(event) => {
            event.stopPropagation();
            onCloseTab(tab);
          }}
        >
          <svg class="zen-icon size-[var(--zen-icon-sm)]" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </TooltipButton>
      )}
      {showOpen && (
        <TooltipButton
          label="Open tab"
          data-testid="zen-open-tab-button"
          class={miniKeyClass}
          onClick={(event) => {
            event.stopPropagation();
            onOpenTab(tab);
          }}
        >
          <svg class="zen-icon size-[var(--zen-icon-sm)]" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 3h6v6" />
            <path d="M10 14 21 3" />
            <path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" />
          </svg>
        </TooltipButton>
      )}
    </span>
  );
}
