import {
  CUSTOM_TODOS_STORAGE_KEY,
  createCustomTodo,
  deleteCustomTodo,
  parseCustomTodos,
  renameCustomTodo,
  reorderCustomTodos,
  setCustomTodoStatus,
  setCustomTodoTimer,
  type CustomTodo,
} from "@/features/todos/model/custom-todo";
import { type StoredStateCache, useStoredValue } from "@browser-deck/ui/hooks/useStoredValue";

/**
 * The custom todos in storage.local, with the edits the column makes. Every
 * edit writes the whole list; the background watches the same key to keep
 * timer alarms in step.
 */
export function useCustomTodos(cache?: StoredStateCache) {
  const stored = useStoredValue<CustomTodo[]>(CUSTOM_TODOS_STORAGE_KEY, parseCustomTodos, cache, {
    label: "custom todos",
  });

  return {
    todos: stored.value,
    loaded: stored.loaded,
    /** Adds a todo, with a timer when `endAt` is given; one write either way. */
    add: ({
      title,
      endAt,
      repeat,
    }: {
      title: string;
      endAt?: number;
      repeat?: CustomTodo["repeat"];
    }) => {
      const now = Date.now();
      const created = createCustomTodo(title, crypto.randomUUID(), now);
      if (created === null) return;
      const todo = repeat === undefined ? created : { ...created, repeat };
      const added = [...stored.latest(), todo];
      stored.set(
        endAt === undefined ? added : setCustomTodoTimer(added, todo.id, endAt, now, repeat),
      );
    },
    rename: (id: string, title: string) => {
      stored.set(renameCustomTodo(stored.latest(), id, title));
    },
    setTimer: (id: string, endAt: number | undefined, repeat?: CustomTodo["repeat"]) => {
      stored.set(setCustomTodoTimer(stored.latest(), id, endAt, Date.now(), repeat));
    },
    setStatus: (id: string, light: NonNullable<CustomTodo["status"]> | "none") => {
      stored.set(setCustomTodoStatus(stored.latest(), id, light));
    },
    /** Puts the todos in the order of `ids`, as the column's drag leaves them. */
    reorder: (ids: string[]) => {
      stored.set(reorderCustomTodos(stored.latest(), ids));
    },
    remove: (id: string) => {
      stored.set(deleteCustomTodo(stored.latest(), id));
    },
  };
}
