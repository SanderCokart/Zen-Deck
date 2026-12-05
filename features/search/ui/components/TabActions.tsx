import { builtinActionVisible, visibleCustomActions } from "@/features/actions/model/quick-actions";
import { QuickActionIcon } from "@/features/actions/ui/QuickActionIcon";
import { useQuickActionContext } from "@/features/actions/ui/QuickActionContext";
import { TimerCountdown } from "@/features/timers/ui/TimerCountdown";
import { ReloadPaths } from "@/features/search/ui/components/ReloadPaths";
import { TimerIcon } from "@/features/search/ui/components/TimerIcon";
import { TooltipButton } from "@/features/search/ui/components/TooltipButton";
import { StatusButton } from "@/features/status/ui/StatusButton";
import { TagButton } from "@/features/tags/ui/TagButton";
import { useTagContext } from "@/features/tags/ui/TagContext";
import { TodoIcon } from "@/features/todos/ui/TodoIcon";
import { copyText } from "@/shared/ui/lib/copy-text";
import { debugError } from "@/shared/debug";
import { sendExtensionMessage } from "@/shared/messaging/client";
import { iconButtonClass, miniKeyClass } from "@/features/search/ui/lib/styles";
import {
  isEssentialTab,
  tabBrowserId,
  type TabInfo,
  type TabTimer,
  type TrafficLight,
} from "@/shared/types";
import { cn } from "@/shared/ui/cn";
import { Led } from "@/shared/ui/primitives/Led";

/**
 * The todo, copy, timer and status buttons for a tab, shared by the result
 * rows and the issue column. On a tab-list row they float over the title until
 * hover (`variant="keys"`). On an issue, request or todo they sit on the
 * second line as quiet icons (`variant="icons"`).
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
  onOpenStatusMenu,
  always = false,
  actions = {},
  tags = false,
  variant = "keys",
}: {
  tab: TabInfo;
  timer?: TabTimer;
  timerOpen: boolean;
  isTodo: boolean;
  light?: TrafficLight;
  /** Whether this tab's status menu is the one open. */
  statusMenuOpen: boolean;
  /** Marks the tab as todo, or as done (which removes the todo). */
  onToggleTodo: (tabId: number) => void;
  onToggleTimer: (tabId: number) => void;
  onOpenTimerPopup: (tabId: number) => void;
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
  /**
   * `keys` overlays mini keycaps on the title. `icons` lives in the row's
   * second line as plain glyphs.
   */
  variant?: "keys" | "icons";
}) {
  const tagContext = useTagContext();
  const showTagsFeature = tagContext !== null && tags;
  const quick = useQuickActionContext();
  const tabId = tabBrowserId(tab);
  if (tabId === undefined) {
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
  const icons = variant === "icons";
  const buttonClass = icons ? iconButtonClass : miniKeyClass;
  const glyphClass = "size-[var(--zen-icon-sm)]";
  const keyCount =
    Number(todoShown) +
    Number(copyShown) +
    Number(showTimers) +
    Number(showStatus) +
    Number(showTags) +
    Number(showReload) +
    customActions.length;

  return (
    <span
      class="zs-acts"
      data-testid="zen-tab-actions"
      // An open timer form or status menu keeps its keys up after the pointer leaves.
      data-always={always || timerOpen || statusMenuOpen || undefined}
      data-inline={icons ? "" : undefined}
      data-keys={keyCount || undefined}
    >
      {todoShown && (
        <TooltipButton
          label={todoLabel}
          aria-pressed={isTodo}
          data-testid="zen-todo-button"
          data-own-sound=""
          class={cn(buttonClass, !icons && "overflow-hidden")}
          onClick={(event) => {
            event.stopPropagation();
            onToggleTodo(tabId);
          }}
        >
          <TodoIcon checked={isTodo} class={icons ? glyphClass : "size-[var(--zen-mini-key)]"} />
          {!icons && <Led on={isTodo} />}
        </TooltipButton>
      )}
      {copyShown && (
        <TooltipButton
          label="Copy link"
          data-testid="zen-copy-link-button"
          class={buttonClass}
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
      {showTimers && (
        <TooltipButton
          label={timerLabel}
          data-testid="zen-timer-button"
          class={buttonClass}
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
              onOpenTimerPopup(tabId);
            } else {
              onToggleTimer(tabId);
            }
          }}
        >
          <TimerIcon close={timerOpen} class={cn(timer && "text-zen-timer", glyphClass)} />
          {!icons && <Led on={timer !== undefined} />}
        </TooltipButton>
      )}
      {showStatus && (
        <StatusButton
          tab={tab}
          light={light}
          open={statusMenuOpen}
          onOpenMenu={onOpenStatusMenu}
          class={buttonClass}
          iconClass={icons ? glyphClass : "size-[var(--zen-icon-md)]"}
        />
      )}
      {showTags && <TagButton tab={tab} class={buttonClass} iconClass={glyphClass} />}
      {showReload && (
        <TooltipButton
          label="Reload"
          data-testid="zen-reload-button"
          class={buttonClass}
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
              class={buttonClass}
              aria-pressed={action.command.type === "toggleTag" ? tagOn : undefined}
              onClick={(event) => {
                event.stopPropagation();
                quick.run(tab, action);
              }}
            >
              <QuickActionIcon id={action.iconId} class={glyphClass} />
              {!icons && action.command.type === "toggleTag" && <Led on={tagOn} />}
            </TooltipButton>
          );
        })}
    </span>
  );
}
