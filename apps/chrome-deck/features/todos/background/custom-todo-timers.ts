/**
 * Alarms for custom todo timers. The overlay can close at any time, so the
 * background arms each timer when `customTodos` changes and finishes it when
 * the alarm fires.
 */
import { debugWarn } from "@browser-deck/core/debug";
import { formatError } from "@browser-deck/deck/shared/log";
import {
  CUSTOM_TODOS_STORAGE_KEY,
  customTodoAlarmName,
  customTodoIdFromAlarm,
  finishCustomTodoTimer,
  parseCustomTodos,
  timerAlarmChanges,
  type CustomTodo,
} from "@browser-deck/deck/features/todos/model/custom-todo";
import { nextRepeatEndAt } from "@browser-deck/deck/features/timers/model/repeat";

const LOG = "[chrome-deck]";

export interface CustomTodoTimersDependencies {
  readTodos(): Promise<CustomTodo[]>;
  writeTodos(todos: CustomTodo[]): Promise<void>;
  now?: () => number;
}

export function createCustomTodoTimers({
  readTodos,
  writeTodos,
  now = Date.now,
}: CustomTodoTimersDependencies) {
  async function arm(id: string, endAt: number): Promise<void> {
    const name = customTodoAlarmName(id);
    await browser.alarms.clear(name);
    await browser.alarms.create(name, { when: endAt });
  }

  async function notifyFinished(todo: CustomTodo): Promise<void> {
    try {
      await browser.notifications.create(`custom-todo-timer-${todo.id}`, {
        type: "basic",
        iconUrl: browser.runtime.getURL("/icon/48.png"),
        title: "Todo timer finished",
        message: todo.title,
      });
    } catch (error) {
      debugWarn(`${LOG} Could not send todo timer notification:`, formatError(error));
    }
  }

  function nextEnd(todo: CustomTodo, from: number): number | null {
    return todo.repeat ? nextRepeatEndAt(todo.repeat, new Date(from)) : null;
  }

  function withEnd(todos: CustomTodo[], id: string, endAt: number): CustomTodo[] {
    return todos.map((candidate) => (candidate.id === id ? { ...candidate, endAt } : candidate));
  }

  return {
    async sync(previous: CustomTodo[], next: CustomTodo[]): Promise<void> {
      const changes = timerAlarmChanges(previous, next);
      for (const { id, endAt } of changes.arm) {
        await arm(id, endAt);
      }
      for (const id of changes.clear) {
        await browser.alarms.clear(customTodoAlarmName(id));
      }
    },

    async finish(alarmName: string): Promise<void> {
      const id = customTodoIdFromAlarm(alarmName);
      if (id === null) {
        return;
      }
      const todos = await readTodos();
      const todo = todos.find((candidate) => candidate.id === id);
      if (!todo) {
        return;
      }
      const repeatAt = nextEnd(todo, now());
      await writeTodos(
        repeatAt === null ? finishCustomTodoTimer(todos, id) : withEnd(todos, id, repeatAt),
      );
      await notifyFinished(todo);
    },

    async hydrate(): Promise<void> {
      const todos = await readTodos();
      const current = now();
      let next = todos;
      for (const todo of todos) {
        if (todo.endAt === undefined) {
          continue;
        }
        if (todo.endAt <= current) {
          const repeatAt = nextEnd(todo, current);
          if (repeatAt === null) {
            next = finishCustomTodoTimer(next, todo.id);
            await notifyFinished(todo);
          } else {
            next = withEnd(next, todo.id, repeatAt);
            await notifyFinished(todo);
            await arm(todo.id, repeatAt);
          }
        } else {
          await arm(todo.id, todo.endAt);
        }
      }
      if (next !== todos) {
        await writeTodos(next);
      }
    },
  };
}

export type CustomTodoTimers = ReturnType<typeof createCustomTodoTimers>;

async function readStoredTodos(): Promise<CustomTodo[]> {
  return parseCustomTodos(
    (await browser.storage.local.get(CUSTOM_TODOS_STORAGE_KEY))[CUSTOM_TODOS_STORAGE_KEY],
  );
}

export function registerCustomTodoTimers(): void {
  const timers = createCustomTodoTimers({
    readTodos: readStoredTodos,
    writeTodos: (todos) => browser.storage.local.set({ [CUSTOM_TODOS_STORAGE_KEY]: todos }),
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (customTodoIdFromAlarm(alarm.name) === null) return;
    void timers.finish(alarm.name).catch((error) => {
      debugWarn(`${LOG} Could not finish custom todo timer:`, formatError(error));
    });
  });

  browser.storage.onChanged.addListener((changes, area) => {
    const change = changes[CUSTOM_TODOS_STORAGE_KEY];
    if (area !== "local" || !change) return;
    void timers
      .sync(parseCustomTodos(change.oldValue), parseCustomTodos(change.newValue))
      .catch((error) => {
        debugWarn(`${LOG} Could not update custom todo timers:`, formatError(error));
      });
  });

  void timers.hydrate().catch((error) => {
    debugWarn(`${LOG} Could not restore custom todo timers:`, formatError(error));
  });
}
