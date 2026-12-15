import { useState } from "preact/hooks";
import { TRAFFIC_LIGHT_OPTIONS } from "../../../status/model/status";
import { TooltipButton } from "../../../search/ui/components/TooltipButton";
import type { CustomTodo } from "../../model/custom-todo";
import { customTodoIdsToClear, todoTabIdsToClear, type TodoClearFilter } from "../../model/todo";
import type { TabInfo, TabKey, TrafficLight } from "../../../../shared/types";
import { cn } from "@browser-deck/ui/cn";
import { ConfirmWell } from "@browser-deck/ui/primitives/ConfirmWell";
import { MenuPanel, useDropdown } from "@browser-deck/ui/primitives/Menu";

type PendingClear = { filter: TodoClearFilter; close: boolean };

/** The confirmation the "Clear" menu shows before marking `count` todos done. */
export function clearMessage(
  filter: TodoClearFilter,
  count: number,
  close: boolean,
  tabCount: number,
): string {
  const which = filter === "all" ? "" : ` with status ${filter}`;
  const todos = count === 1 ? "1 todo" : `${count} todos`;
  if (close && tabCount > 0) {
    return `Mark ${todos}${which} as done and close their tabs?`;
  }
  return `Mark ${todos}${which} as done?`;
}

/** "All" plus one entry per status color, with how many todos each would clear. */
export function clearOptions(
  tabs: TabInfo[],
  statuses: Map<TabKey, TrafficLight>,
  customTodos: readonly CustomTodo[],
): { filter: TodoClearFilter; label: string; count: number }[] {
  return [{ light: "all" as const, label: "All" }, ...TRAFFIC_LIGHT_OPTIONS].map(
    ({ light, label }) => ({
      filter: light,
      label,
      count:
        todoTabIdsToClear(tabs, statuses, light).length +
        customTodoIdsToClear(customTodos, light).length,
    }),
  );
}

/** Lucide list-checks: a completed checklist, for clearing the todo list. */
function ClearTodosIcon({ class: className }: { class?: string }) {
  return (
    <svg class={cn("zen-icon", className)} viewBox="0 0 24 24" aria-hidden="true">
      <path d="m3 17 2 2 4-4" />
      <path d="m3 7 2 2 4-4" />
      <path d="M13 6h8" />
      <path d="M13 12h8" />
      <path d="M13 18h8" />
    </svg>
  );
}

const KEY_CLASS = cn(
  "zs-key relative inline-flex shrink-0 items-center justify-center p-0 font-[inherit]",
  "h-[calc(var(--zen-font-size)*2.286+var(--zen-space-1)*2)] w-[calc(var(--zen-font-size)*2.286+var(--zen-space-1)*2)]",
  "rounded-[var(--zs-r-seg)]",
);

/**
 * Marks todos done (and optionally closes their tabs) after a confirmation.
 * Same square key as Organize, so the two sit on one row without a height jump.
 * Used by the todo column header and by the stacked issues header, where the
 * column itself is embedded without a header of its own.
 */
export function TodoClearMenu({
  tabs,
  statuses,
  customTodos,
  onClear,
  onDeleteCustomTodo,
}: {
  tabs: TabInfo[];
  statuses: Map<TabKey, TrafficLight>;
  customTodos: readonly CustomTodo[];
  onClear: (tabIds: TabKey[], close: boolean) => void;
  onDeleteCustomTodo?: (id: string) => void;
}) {
  const [pendingClear, setPendingClear] = useState<PendingClear | null>(null);
  const clearMenu = useDropdown("[data-testid='zen-todo-clear-wrap']");
  const pendingTabIds =
    pendingClear === null ? [] : todoTabIdsToClear(tabs, statuses, pendingClear.filter);
  const pendingCustomIds =
    pendingClear === null ? [] : customTodoIdsToClear(customTodos, pendingClear.filter);
  const pendingCount = pendingTabIds.length + pendingCustomIds.length;

  return (
    <span class="relative inline-flex shrink-0 items-center" data-testid="zen-todo-clear-wrap">
      <TooltipButton
        label="Clear todos"
        tooltip="Mark several todos as done"
        data-testid="zen-todo-clear"
        class={KEY_CLASS}
        aria-haspopup="menu"
        aria-expanded={clearMenu.open}
        onClick={clearMenu.toggle}
      >
        <ClearTodosIcon class="size-[var(--zen-icon-md)]" />
      </TooltipButton>
      {clearMenu.open && (
        <MenuPanel
          align="right"
          class="min-w-[calc(var(--zen-font-size)*14)]"
          data-testid="zen-todo-clear-menu"
        >
          {(
            [
              { close: false, heading: "Mark done" },
              { close: true, heading: "Mark done and close" },
            ] as const
          ).map((group) => (
            <div key={group.heading}>
              <p class="text-zen-muted m-0 px-[var(--zen-space-2)] pt-[var(--zen-space-1)] pb-[var(--zen-space-1)] font-mono text-[length:var(--zen-text-xs)] tracking-[0.12em] uppercase">
                {group.heading}
              </p>
              {clearOptions(tabs, statuses, customTodos).map(({ filter, label, count }) => (
                <button
                  key={`${group.close ? "close" : "done"}-${filter}`}
                  type="button"
                  role="menuitem"
                  disabled={count === 0}
                  data-testid={`zen-todo-clear-${group.close ? "close" : "done"}-${filter}`}
                  class="zs-label text-zen-subtle hover:text-zen-text flex w-full cursor-pointer items-center justify-between border-0 bg-transparent px-[var(--zen-space-2)] py-[var(--zen-space-1)] text-left font-[inherit] disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={() => {
                    clearMenu.close();
                    if (count > 0) {
                      setPendingClear({ filter, close: group.close });
                    }
                  }}
                >
                  <span>{label}</span>
                  <span class="text-zen-muted">{count}</span>
                </button>
              ))}
            </div>
          ))}
        </MenuPanel>
      )}
      {pendingClear !== null && pendingCount > 0 && (
        <div class="absolute top-full right-0 z-20 mt-[var(--zen-space-2)] w-[min(100vw,calc(var(--zen-font-size)*22))]">
          <ConfirmWell
            layout="stack"
            label="Confirm clearing todos"
            testId="zen-todo-clear-confirm"
            message={clearMessage(
              pendingClear.filter,
              pendingCount,
              pendingClear.close,
              pendingTabIds.length,
            )}
            confirmLabel={
              pendingClear.close && pendingTabIds.length > 0 ? "Done & close" : "Mark done"
            }
            confirmTestId="zen-todo-clear-confirm-button"
            cancelTestId="zen-todo-clear-cancel-button"
            danger={pendingClear.close && pendingTabIds.length > 0}
            onConfirm={() => {
              const close = pendingClear.close;
              setPendingClear(null);
              onClear(pendingTabIds, close);
              for (const id of pendingCustomIds) {
                onDeleteCustomTodo?.(id);
              }
            }}
            onCancel={() => setPendingClear(null)}
          />
        </div>
      )}
    </span>
  );
}
