import { debugWarn } from "@/shared/debug";
import { formatError, LOG_PREFIX } from "@/shared/log";
import {
  customTodoAlarmName,
  customTodoIdFromAlarm,
  finishCustomTodoTimer,
  timerAlarmChanges,
  type CustomTodo,
} from "@/features/todos/model/custom-todo";
import { nextRepeatEndAt } from "@/features/timers/model/repeat";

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
      if (todo.repeat) {
        const nextEnd = nextRepeatEndAt(todo.repeat, new Date(now()));
        if (nextEnd !== null) {
          await writeTodos(
            todos.map((candidate) =>
              candidate.id === id ? { ...candidate, endAt: nextEnd } : candidate,
            ),
          );
          await notifyFinished(todo);
          return;
        }
      }
      await writeTodos(finishCustomTodoTimer(todos, id));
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
          if (todo.repeat) {
            const nextEnd = nextRepeatEndAt(todo.repeat, new Date(current));
            if (nextEnd !== null) {
              next = next.map((candidate) =>
                candidate.id === todo.id ? { ...candidate, endAt: nextEnd } : candidate,
              );
              await notifyFinished(todo);
              await arm(todo.id, nextEnd);
              continue;
            }
          }
          next = finishCustomTodoTimer(next, todo.id);
          await notifyFinished(todo);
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
