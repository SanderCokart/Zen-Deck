import { afterEach, describe, expect, it, vi } from "vitest";
import { createCustomTodoTimers } from "@/features/todos/background/custom-todo-timers";
import { customTodoAlarmName, type CustomTodo } from "@browser-deck/deck/features/todos/model/custom-todo";

const NOW = 1_700_000_000_000;

function todo(id: string, overrides: Partial<CustomTodo> = {}): CustomTodo {
  return { id, title: `Todo ${id}`, createdAt: NOW - 60_000, ...overrides };
}

function installBrowser() {
  const browserMock = {
    alarms: {
      clear: vi.fn(async (_name: string) => true),
      create: vi.fn(async (_name: string, _info: { when: number }) => undefined),
    },
    notifications: {
      create: vi.fn(async (_id: string, _options: Record<string, unknown>) => "id"),
    },
    runtime: {
      getURL: vi.fn((path: string) => `moz-extension://zen-deck${path}`),
    },
  };
  Object.assign(globalThis, { browser: browserMock });
  return browserMock;
}

/** Timers over an in-memory list, so a write is what the next read returns. */
function setup(initial: CustomTodo[]) {
  const browserMock = installBrowser();
  let stored = structuredClone(initial);
  const readTodos = vi.fn(async () => structuredClone(stored));
  const writeTodos = vi.fn(async (todos: CustomTodo[]) => {
    stored = structuredClone(todos);
  });
  const timers = createCustomTodoTimers({ readTodos, writeTodos, now: () => NOW });
  return { browserMock, timers, readTodos, writeTodos, stored: () => stored };
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, "browser");
  vi.restoreAllMocks();
});

describe("createCustomTodoTimers.sync", () => {
  it("re-arms new and changed timers, clearing each alarm before creating it", async () => {
    const { browserMock, timers } = setup([]);
    const name = customTodoAlarmName("a");

    await timers.sync([todo("a", { endAt: NOW + 1000 })], [todo("a", { endAt: NOW + 5000 })]);

    expect(browserMock.alarms.clear).toHaveBeenCalledWith(name);
    expect(browserMock.alarms.create).toHaveBeenCalledWith(name, { when: NOW + 5000 });
    const clearOrder = browserMock.alarms.clear.mock.invocationCallOrder[0]!;
    const createOrder = browserMock.alarms.create.mock.invocationCallOrder[0]!;
    expect(clearOrder).toBeLessThan(createOrder);
  });

  it("clears the alarm of a removed or deleted timer without creating one", async () => {
    const { browserMock, timers } = setup([]);

    await timers.sync(
      [todo("a", { endAt: NOW + 1000 }), todo("b", { endAt: NOW + 2000 })],
      [todo("a")],
    );

    expect(browserMock.alarms.clear).toHaveBeenCalledWith(customTodoAlarmName("a"));
    expect(browserMock.alarms.clear).toHaveBeenCalledWith(customTodoAlarmName("b"));
    expect(browserMock.alarms.create).not.toHaveBeenCalled();
  });

  it("touches no alarm when nothing changed", async () => {
    const { browserMock, timers } = setup([]);
    const todos = [todo("a", { endAt: NOW + 1000 })];

    await timers.sync(todos, structuredClone(todos));

    expect(browserMock.alarms.clear).not.toHaveBeenCalled();
    expect(browserMock.alarms.create).not.toHaveBeenCalled();
  });
});

describe("createCustomTodoTimers.finish", () => {
  it("notifies with the todo title and drops its timer", async () => {
    const { browserMock, timers, writeTodos, stored } = setup([
      todo("a", { title: "Call the bank", endAt: NOW }),
      todo("b", { endAt: NOW + 60_000 }),
    ]);

    await timers.finish(customTodoAlarmName("a"));

    expect(browserMock.notifications.create).toHaveBeenCalledTimes(1);
    expect(browserMock.notifications.create).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        type: "basic",
        title: "Todo timer finished",
        message: "Call the bank",
        iconUrl: "moz-extension://zen-deck/icon/48.png",
      }),
    );
    expect(writeTodos).toHaveBeenCalledTimes(1);
    expect(stored()).toEqual([
      todo("a", { title: "Call the bank" }),
      todo("b", { endAt: NOW + 60_000 }),
    ]);
    expect(stored()[0]).not.toHaveProperty("endAt");
  });

  it("re-arms a repeating todo timer when it fires", async () => {
    const repeat = { kind: "interval" as const, ms: 25 * 60_000 };
    const { timers, stored } = setup([
      todo("a", { title: "Standup", endAt: NOW, repeat }),
    ]);

    await timers.finish(customTodoAlarmName("a"));

    expect(stored()).toEqual([todo("a", { title: "Standup", endAt: NOW + 25 * 60_000, repeat })]);
  });

  it("ignores alarms that are not custom todo timers", async () => {
    const { browserMock, timers, readTodos, writeTodos } = setup([todo("5", { endAt: NOW })]);

    await timers.finish("tab-timer:5");

    expect(browserMock.notifications.create).not.toHaveBeenCalled();
    expect(writeTodos).not.toHaveBeenCalled();
    expect(readTodos).not.toHaveBeenCalled();
  });

  it("does nothing when the todo no longer exists", async () => {
    const { browserMock, timers, writeTodos } = setup([todo("b", { endAt: NOW })]);

    await timers.finish(customTodoAlarmName("gone"));

    expect(browserMock.notifications.create).not.toHaveBeenCalled();
    expect(writeTodos).not.toHaveBeenCalled();
  });
});

describe("createCustomTodoTimers.hydrate", () => {
  it("finishes timers that ended while closed and re-arms the rest", async () => {
    const { browserMock, timers, stored } = setup([
      todo("past", { title: "Overdue", endAt: NOW - 1000 }),
      todo("future", { endAt: NOW + 60_000 }),
      todo("plain"),
    ]);

    await timers.hydrate();

    expect(browserMock.notifications.create).toHaveBeenCalledTimes(1);
    expect(browserMock.notifications.create).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ title: "Todo timer finished", message: "Overdue" }),
    );
    expect(stored()).toEqual([
      todo("past", { title: "Overdue" }),
      todo("future", { endAt: NOW + 60_000 }),
      todo("plain"),
    ]);

    const futureName = customTodoAlarmName("future");
    expect(browserMock.alarms.create).toHaveBeenCalledTimes(1);
    expect(browserMock.alarms.create).toHaveBeenCalledWith(futureName, { when: NOW + 60_000 });
    expect(browserMock.alarms.clear).toHaveBeenCalledWith(futureName);
    const clearIndex = browserMock.alarms.clear.mock.calls.findIndex(
      ([name]) => name === futureName,
    );
    expect(browserMock.alarms.clear.mock.invocationCallOrder[clearIndex]!).toBeLessThan(
      browserMock.alarms.create.mock.invocationCallOrder[0]!,
    );
    expect(browserMock.alarms.create).not.toHaveBeenCalledWith(
      customTodoAlarmName("past"),
      expect.anything(),
    );
  });

  it("writes nothing and notifies nobody when no timer has ended", async () => {
    const { browserMock, timers, writeTodos } = setup([
      todo("future", { endAt: NOW + 60_000 }),
      todo("plain"),
    ]);

    await timers.hydrate();

    expect(browserMock.notifications.create).not.toHaveBeenCalled();
    expect(writeTodos).not.toHaveBeenCalled();
  });
});
