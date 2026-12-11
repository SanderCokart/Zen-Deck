/**
 * Per-tab todos. Chrome has no sessions.setTabValue; names live in the
 * per-tab store and the overlay reads them via getTodos.
 */
import * as v from "valibot";
import type { TabTodo, TodoStatus } from "@browser-deck/deck/shared/types";
import { TODO_STATUSES } from "@browser-deck/deck/shared/messaging/protocol";
import { searchSnapshot } from "./snapshot";
import { keyedRow, tabValueHub, type TabRef, type TabValues } from "./tab-values";

const todoStatusSchema = v.picklist(TODO_STATUSES);

/** Bare status, or `{ status }` from builds that stored a colour on the todo. */
const savedTodoSchema = v.union([
  todoStatusSchema,
  v.pipe(
    v.object({ status: todoStatusSchema }),
    v.transform((saved) => saved.status),
  ),
]);

export function createTabTodoStore(values: TabValues<TodoStatus>) {
  return {
    async get(tabIds: number[], deckTabIds?: string[]): Promise<TabTodo[]> {
      return (await values.get(tabIds, deckTabIds)).map((row) => keyedRow(row, (status) => ({ status })));
    },
    set(tabId: TabRef, status: TodoStatus | "none"): Promise<void> {
      return values.set(tabId, status === "none" ? undefined : status);
    },
  };
}

export const tabTodos = createTabTodoStore(tabValueHub.of("todos", savedTodoSchema));

searchSnapshot.provide({
  getTodos: (tabIds, deckTabIds) => tabTodos.get(tabIds, deckTabIds),
});
