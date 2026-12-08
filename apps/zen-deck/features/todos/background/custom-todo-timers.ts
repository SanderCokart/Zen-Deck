import { debugWarn } from "@browser-deck/core/debug";
import { formatError, LOG_PREFIX } from "@browser-deck/deck/shared/log";
import {
  customTodoAlarmName,
  customTodoIdFromAlarm,
  finishCustomTodoTimer,
  timerAlarmChanges,
  type CustomTodo,
} from "@browser-deck/deck/features/todos/model/custom-todo";
import { nextRepeatEndAt } from "@browser-deck/deck/features/timers/model/repeat";

export interface CustomTodoTimersDependencies {
  readTodos(): Promise<CustomTodo[]>;
  writeTodos(todos: CustomTodo[]): Promise<void>;
  now?: () => number;
}

/**
 * Alarms for custom todo timers. The omnibar's page can close at any time, so
 * the background arms each timer when the stored list changes and finishes it
 * when its alarm fires.
 */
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
      debugWarn(`${LOG_PREFIX} Could not send todo timer notification:`, formatError(error));
    }
  }

  /** The next end of a repeating todo after `from`, or null when it does not repeat. */
  function nextEnd(todo: CustomTodo, from: number): number | null {
    return todo.repeat ? nextRepeatEndAt(todo.repeat, new Date(from)) : null;
  }

  function withEnd(todos: CustomTodo[], id: string, endAt: number): CustomTodo[] {
    return todos.map((candidate) => (candidate.id === id ? { ...candidate, endAt } : candidate));
  }

  return {
    /** Brings the alarms in line with a change from `previous` to `next`. */
    async sync(previous: CustomTodo[], next: CustomTodo[]): Promise<void> {
      const changes = timerAlarmChanges(previous, next);
      for (const { id, endAt } of changes.arm) {
        await arm(id, endAt);
      }
      for (const id of changes.clear) {
        await browser.alarms.clear(customTodoAlarmName(id));
      }
    },

    /** Finishes the todo whose timer alarm fired. Other alarms are ignored. */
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

    /**
     * On startup: timers that ended while the extension was off are finished
     * now, and the rest are armed again.
     */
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
