import * as v from "valibot";
import { isAllowedTimerEnd } from "../../timers/model/timer";
import { timerRepeatSchema } from "../../../shared/messaging/protocol";

export const CUSTOM_TODOS_STORAGE_KEY = "customTodos";
export const CUSTOM_TODO_TITLE_MAX_LENGTH = 200;

const CUSTOM_TODO_ALARM_PREFIX = "custom-todo-timer:";

const customTodoSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  title: v.pipe(v.string(), v.minLength(1)),
  createdAt: v.number(),
  endAt: v.optional(v.number()),
  /** The status color, as a tab todo has in its session data. */
  status: v.optional(v.picklist(["red", "orange", "green"])),
  repeat: v.optional(timerRepeatSchema),
});

/** A todo that lives in storage rather than on a tab. */
export type CustomTodo = v.InferOutput<typeof customTodoSchema>;

/** Keeps every readable entry; anything else is dropped rather than failing the list. */
export function parseCustomTodos(value: unknown): CustomTodo[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((entry) => {
    const parsed = v.safeParse(customTodoSchema, entry);
    return parsed.success ? [parsed.output] : [];
  });
}

/** Trims the title and cuts it to the maximum length. Blank titles become "". */
export function cleanCustomTodoTitle(title: string): string {
  return title.trim().slice(0, CUSTOM_TODO_TITLE_MAX_LENGTH);
}

/** A new todo with no timer, or null when the title is blank. */
export function createCustomTodo(title: string, id: string, now: number): CustomTodo | null {
  const cleaned = cleanCustomTodoTitle(title);
  if (cleaned === "") {
    return null;
  }
  return { id, title: cleaned, createdAt: now };
}

/** A copy of the list with the matching todo's title changed. Blank titles change nothing. */
export function renameCustomTodo(todos: CustomTodo[], id: string, title: string): CustomTodo[] {
  const cleaned = cleanCustomTodoTitle(title);
  return todos.map((todo) =>
    todo.id === id && cleaned !== "" ? { ...todo, title: cleaned } : todo,
  );
}

/**
 * A copy of the list with the matching todo's timer set to `endAt`, or removed
 * when `endAt` is undefined. A time that is not in the allowed window changes nothing.
 */
export function setCustomTodoTimer(
  todos: CustomTodo[],
  id: string,
  endAt: number | undefined,
  now: number,
  repeat?: CustomTodo["repeat"],
): CustomTodo[] {
  if (endAt !== undefined && !isAllowedTimerEnd(endAt, now)) {
    return [...todos];
  }
  return todos.map((todo) => {
    if (todo.id !== id) {
      return todo;
    }
    if (endAt === undefined) {
      const { endAt: _removed, repeat: _repeat, ...rest } = todo;
      return rest;
    }
    if (repeat === undefined) {
      const { repeat: _repeat, ...rest } = todo;
      return { ...rest, endAt };
    }
    return { ...todo, endAt, repeat };
  });
}

/** A copy of the list with the matching todo's status color set, or removed with "none". */
export function setCustomTodoStatus(
  todos: CustomTodo[],
  id: string,
  light: NonNullable<CustomTodo["status"]> | "none",
): CustomTodo[] {
  return todos.map((todo) => {
    if (todo.id !== id) {
      return todo;
    }
    if (light === "none") {
      const { status: _removed, ...rest } = todo;
      return rest;
    }
    return { ...todo, status: light };
  });
}

/**
 * The list in the order of `ids`. Todos `ids` leaves out keep their relative
 * order after the ones it names, so a stale drag never loses a todo.
 */
export function reorderCustomTodos(todos: CustomTodo[], ids: string[]): CustomTodo[] {
  const rank = new Map(ids.map((id, index) => [id, index]));
  return todos
    .map((todo, index) => ({ todo, key: rank.get(todo.id) ?? ids.length + index }))
    .sort((a, b) => a.key - b.key)
    .map(({ todo }) => todo);
}

/** A copy of the list without the todo that has `id`. */
export function deleteCustomTodo(todos: CustomTodo[], id: string): CustomTodo[] {
  return todos.filter((todo) => todo.id !== id);
}

/** A copy of the list where the matching todo keeps its title but loses its timer. */
export function finishCustomTodoTimer(todos: CustomTodo[], id: string): CustomTodo[] {
  return todos.map((todo) => {
    if (todo.id !== id) {
      return todo;
    }
    const { endAt: _finished, ...rest } = todo;
    return rest;
  });
}

export function customTodoAlarmName(id: string): string {
  return `${CUSTOM_TODO_ALARM_PREFIX}${id}`;
}

/** The todo ID an alarm belongs to, or null when the alarm is not a custom todo timer. */
export function customTodoIdFromAlarm(name: string): string | null {
  if (!name.startsWith(CUSTOM_TODO_ALARM_PREFIX)) {
    return null;
  }
  const id = name.slice(CUSTOM_TODO_ALARM_PREFIX.length);
  return id === "" ? null : id;
}

/**
 * The alarms to arm and clear when the list changes from `previous` to `next`.
 * Timers that did not change, and todos that never had one, appear in neither.
 */
export function timerAlarmChanges(
  previous: CustomTodo[],
  next: CustomTodo[],
): { arm: { id: string; endAt: number }[]; clear: string[] } {
  const previousById = new Map(previous.map((todo) => [todo.id, todo]));
  const nextById = new Map(next.map((todo) => [todo.id, todo]));

  const arm = next.flatMap((todo) => {
    if (todo.endAt === undefined) {
      return [];
    }
    return previousById.get(todo.id)?.endAt === todo.endAt
      ? []
      : [{ id: todo.id, endAt: todo.endAt }];
  });

  const clear = previous.flatMap((todo) => {
    if (todo.endAt === undefined) {
      return [];
    }
    return nextById.get(todo.id)?.endAt === undefined ? [todo.id] : [];
  });

  return { arm, clear };
}
