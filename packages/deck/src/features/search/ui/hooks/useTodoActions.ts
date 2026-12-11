import { useCallback } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import { sendExtensionMessage } from "../../../../shared/messaging/client";
import {
  splitTabKeys,
  tabRef,
  type TabTodo,
  type TodoStatus,
  type TrafficLight,
  type TabKey,
} from "../../../../shared/types";

type TodoMap = Map<TabKey, TabTodo>;
type StatusMap = Map<TabKey, TrafficLight>;

export interface UseTodoActionsOptions {
  setTodos: (update: TodoMap | ((current: TodoMap) => TodoMap)) => void;
  setStatuses: (update: StatusMap | ((current: StatusMap) => StatusMap)) => void;
  settleTodoWrite?: () => void;
}

/** Todo mutations for the row buttons, the context menu and the todo column. */
export function useTodoActions({ setTodos, setStatuses, settleTodoWrite }: UseTodoActionsOptions) {
  /** Sets a tab's todo, or removes it with "none". The view updates before the background confirms. */
  const setTodo = useCallback(
    (tabId: TabKey, status: TodoStatus | "none") => {
      setTodos((current) => {
        const next = new Map(current);
        if (status === "none") {
          next.delete(tabId);
        } else {
          next.set(
            tabId,
            typeof tabId === "number" ? { tabId, status } : { tabId: 0, domId: tabId, status },
          );
        }
        return next;
      });
      void sendExtensionMessage({ type: "setTodo", ...tabRef(tabId), status })
        .catch((error) => debugError("Could not update todo:", error))
        .finally(() => settleTodoWrite?.());
    },
    [setTodos, settleTodoWrite],
  );

  /** Marks every tab in `tabIds` done and clears its status color, in one background call. */
  const clearTodos = useCallback(
    (tabIds: TabKey[], close = false) => {
      const without = <T>(current: Map<TabKey, T>) => {
        const next = new Map(current);
        for (const tabId of tabIds) {
          next.delete(tabId);
        }
        return next;
      };
      setTodos(without);
      setStatuses(without);
      void sendExtensionMessage({
        type: "clearTodos",
        ...splitTabKeys(tabIds),
        ...(close ? { close: true } : {}),
      })
        .catch((error) => debugError("Could not clear todos:", error))
        .finally(() => settleTodoWrite?.());
    },
    [setTodos, setStatuses, settleTodoWrite],
  );

  return { setTodo, clearTodos };
}
