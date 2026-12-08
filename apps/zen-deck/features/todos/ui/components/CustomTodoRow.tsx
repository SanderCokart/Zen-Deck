import { useEffect, useState } from "preact/hooks";
import { Reorder } from "motion/react";
import { entryTextClass } from "@/features/search/ui/lib/styles";
import { TimerIcon } from "@/features/search/ui/components/TimerIcon";
import { TooltipButton } from "@/features/search/ui/components/TooltipButton";
import { TrafficLightIcon } from "@/features/status/ui/TrafficLightIcon";
import { statusRowClass } from "@/features/status/ui/traffic-light";
import { parseTimerSchedule } from "@/features/timers/model/repeat";
import { isAllowedTimerEnd } from "@/features/timers/model/timer";
import type { CustomTodo } from "@/features/todos/model/custom-todo";
import { TimerCountdown } from "@/features/timers/ui/TimerCountdown";
import { isTodoRowAction, useRowDrag } from "@/features/todos/ui/hooks/useRowDrag";
import { cn } from "@browser-deck/ui/cn";
import { scrollIntoViewWhen } from "@browser-deck/ui/lib/scroll-into-view";

/** The quiet icon keys the status button uses on a tab todo. */
const ICON_BUTTON_CLASS =
  "text-zen-subtle hover:text-zen-text inline-flex shrink-0 cursor-pointer items-center border-0 bg-transparent p-[calc(var(--zen-space-1)*0.5)]";
const INLINE_INPUT_CLASS =
  "min-w-0 border-0 border-b border-solid border-current bg-transparent p-0 font-[inherit] text-inherit outline-none";

/**
 * One todo that lives in storage, on a single line: the title, then its
 * countdown, "Mark as done", the status key and the timer key. It has the tab
 * todo's padding and status tint and drags to reorder the same way. Clicking
 * the title renames it inline; the timer key opens a typed duration.
 */
export function CustomTodoRow({
  todo,
  truncate,
  selected = false,
  startRename = false,
  statusMenuOpen,
  onRename,
  onSetTimer,
  onDelete,
  onOpenStatusMenu,
  onSelect,
  onDraggingChange,
}: {
  todo: CustomTodo;
  truncate: boolean;
  selected?: boolean;
  /** Enter from the search field: open the title for renaming. */
  startRename?: boolean;
  /** Whether this todo's status menu is the one open. */
  statusMenuOpen: boolean;
  onRename: (id: string, title: string) => void;
  onSetTimer: (id: string, endAt: number | undefined, repeat?: CustomTodo["repeat"]) => void;
  onDelete: (id: string) => void;
  onOpenStatusMenu: (id: string, anchor: DOMRect) => void;
  onSelect?: () => void;
  onDraggingChange: (dragging: boolean) => void;
}) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(todo.title);
  const [settingTimer, setSettingTimer] = useState(false);
  const [timerDraft, setTimerDraft] = useState("");
  const drag = useRowDrag(onDraggingChange);

  useEffect(() => {
    if (!startRename) return;
    setTitleDraft(todo.title);
    setEditingTitle(true);
  }, [startRename, todo.title]);

  // The keys read the field's own value: a key pressed right after typing must
  // not see a draft that has not re-rendered yet.
  const commitTitle = (text: string) => {
    setEditingTitle(false);
    if (text.trim() !== "") onRename(todo.id, text);
  };

  const commitTimer = (text: string) => {
    const schedule = parseTimerSchedule(text);
    if (schedule === null || !isAllowedTimerEnd(schedule.endAt)) return;
    onSetTimer(todo.id, schedule.endAt, schedule.repeat);
    setSettingTimer(false);
    setTimerDraft("");
  };

  const closeTimer = () => {
    setTimerDraft("");
    setSettingTimer(false);
  };

  return (
    <Reorder.Item
      as="div"
      value={todo.id}
      {...drag.itemProps}
      className={cn(
        "zs-row relative flex w-full max-w-full min-w-0 shrink-0 cursor-grab items-center gap-[var(--zen-space-2)] rounded-[var(--zen-radius-lg)]",
        "px-[var(--zen-space-3)] py-[calc(var(--zen-space-3)+var(--zen-todo-pad))]",
        statusRowClass(todo.status, selected),
      )}
      data-testid="zen-custom-todo-row"
      data-todo-selected={selected ? "true" : undefined}
      data-status-light={todo.status}
      ref={scrollIntoViewWhen(selected)}
      onClick={(event: MouseEvent) => {
        if (isTodoRowAction(event.target)) return;
        onSelect?.();
        if (drag.consumeClick()) return;
      }}
    >
      {editingTitle ? (
        <input
          type="text"
          aria-label="Rename todo"
          value={titleDraft}
          class={cn(INLINE_INPUT_CLASS, "text-zen-text flex-1")}
          onInput={(event) => setTitleDraft(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") commitTitle(event.currentTarget.value);
            if (event.key === "Escape") {
              event.preventDefault();
              setTitleDraft(todo.title);
              setEditingTitle(false);
            }
          }}
          onBlur={() => {
            setTitleDraft(todo.title);
            setEditingTitle(false);
          }}
          ref={(element) => element?.focus()}
        />
      ) : (
        <button
          type="button"
          data-testid="zen-custom-todo-title"
          class="zs-row-title min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left text-inherit"
          onClick={() => {
            if (drag.consumeClick()) return;
            setTitleDraft(todo.title);
            setEditingTitle(true);
          }}
        >
          <span class={cn("block", entryTextClass(truncate))}>{todo.title}</span>
        </button>
      )}
      <span class="text-zen-muted flex shrink-0 items-center gap-[var(--zen-space-2)] font-mono text-[length:var(--zen-text-xs)] tracking-[0.04em]">
        {settingTimer ? (
          <input
            type="text"
            aria-label="Timer duration"
            placeholder="25m, 1h, 17:30"
            value={timerDraft}
            class={cn(INLINE_INPUT_CLASS, "text-zen-text w-[14ch]")}
            onInput={(event) => setTimerDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") commitTimer(event.currentTarget.value);
              if (event.key === "Escape") closeTimer();
            }}
            onBlur={closeTimer}
            ref={(element) => element?.focus()}
          />
        ) : (
          todo.endAt !== undefined && (
            <TooltipButton
              label="Clear timer"
              tooltip="Clear timer"
              class="text-zen-timer zs-digits shrink-0 cursor-pointer border-0 bg-transparent p-0 font-[inherit] whitespace-nowrap hover:line-through"
              onClick={() => onSetTimer(todo.id, undefined)}
            >
              <TimerCountdown endAt={todo.endAt} prefix="" format="short" repeat={todo.repeat} />
            </TooltipButton>
          )
        )}
        <button
          type="button"
          aria-label="Mark as done"
          data-testid="zen-custom-todo-done-button"
          class="text-zen-muted hover:text-zen-text shrink-0 cursor-pointer border-0 bg-transparent p-0 font-[inherit] tracking-[inherit] whitespace-nowrap uppercase hover:underline"
          onClick={() => onDelete(todo.id)}
        >
          Mark as done
        </button>
        <TooltipButton
          label={todo.status ? `Status: ${todo.status}` : "Set status color"}
          tooltip={todo.status ? `Status: ${todo.status}` : "Status"}
          aria-haspopup="menu"
          aria-expanded={statusMenuOpen}
          data-testid="zen-custom-todo-status-button"
          data-traffic-light-trigger=""
          data-own-sound=""
          class={ICON_BUTTON_CLASS}
          onClick={(event) =>
            onOpenStatusMenu(todo.id, event.currentTarget.getBoundingClientRect())
          }
        >
          <TrafficLightIcon light={todo.status} class="size-[var(--zen-icon-sm)]" />
        </TooltipButton>
        <TooltipButton
          label="Set timer"
          tooltip={todo.endAt === undefined ? "Set timer" : "Change timer"}
          class={cn(ICON_BUTTON_CLASS, todo.endAt !== undefined && "text-zen-timer")}
          // Keep focus off the key so the duration field's blur does not race the click.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => (settingTimer ? closeTimer() : setSettingTimer(true))}
        >
          <TimerIcon class="size-[var(--zen-icon-sm)]" />
        </TooltipButton>
      </span>
    </Reorder.Item>
  );
}
