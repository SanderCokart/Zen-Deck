import { afterEach, describe, expect, it, vi } from "vitest";
import { createTablessTimers } from "./tabless-timers";
import {
  tablessTimerAlarmName,
  type TablessTimer,
} from "@browser-deck/deck/features/timers/model/tabless-timer";

const NOW = 1_700_000_000_000;

function timer(id: string, overrides: Partial<TablessTimer> = {}): TablessTimer {
  return {
    id,
    title: `Timer ${id}`,
    createdAt: NOW - 60_000,
    endAt: NOW + 60_000,
    ...overrides,
  };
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
      getURL: vi.fn((path: string) => `chrome-extension://chrome-deck${path}`),
    },
  };
  Object.assign(globalThis, { browser: browserMock });
  return browserMock;
}

function setup(initial: TablessTimer[]) {
  const browserMock = installBrowser();
  let stored = structuredClone(initial);
  const readTimers = vi.fn(async () => structuredClone(stored));
  const writeTimers = vi.fn(async (timers: TablessTimer[]) => {
    stored = structuredClone(timers);
  });
  const timers = createTablessTimers({ readTimers, writeTimers, now: () => NOW });
  return { browserMock, timers, readTimers, writeTimers, stored: () => stored };
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, "browser");
  vi.restoreAllMocks();
});

describe("createTablessTimers.sync", () => {
  it("re-arms changed timers and clears removed ones", async () => {
    const { browserMock, timers } = setup([]);
    const name = tablessTimerAlarmName("a");

    await timers.sync(
      [timer("a", { endAt: NOW + 1000 }), timer("b", { endAt: NOW + 2000 })],
      [timer("a", { endAt: NOW + 5000 })],
    );

    expect(browserMock.alarms.clear).toHaveBeenCalledWith(name);
    expect(browserMock.alarms.create).toHaveBeenCalledWith(name, { when: NOW + 5000 });
    expect(browserMock.alarms.clear).toHaveBeenCalledWith(tablessTimerAlarmName("b"));
    expect(browserMock.alarms.create).not.toHaveBeenCalledWith(
      tablessTimerAlarmName("b"),
      expect.anything(),
    );
  });
});

describe("createTablessTimers.finish", () => {
  it("notifies with the title and drops a one-shot timer", async () => {
    const { browserMock, timers, stored } = setup([
      timer("a", { title: "Call Sam", endAt: NOW }),
      timer("b"),
    ]);

    await timers.finish(tablessTimerAlarmName("a"));

    expect(browserMock.notifications.create).toHaveBeenCalledWith(
      "tabless-timer-a",
      expect.objectContaining({
        type: "basic",
        title: "Timer finished",
        message: "Call Sam",
      }),
    );
    expect(stored()).toEqual([timer("b")]);
  });

  it("reschedules a repeating timer instead of dropping it", async () => {
    const repeat = { kind: "interval" as const, ms: 25 * 60_000 };
    const { timers, stored } = setup([timer("a", { title: "Standup", endAt: NOW, repeat })]);

    await timers.finish(tablessTimerAlarmName("a"));

    expect(stored()).toEqual([timer("a", { title: "Standup", endAt: NOW + 25 * 60_000, repeat })]);
  });

  it("ignores alarms that are not tabless timers", async () => {
    const { browserMock, timers, writeTimers } = setup([timer("5", { endAt: NOW })]);

    await timers.finish("tab-timer:5");

    expect(browserMock.notifications.create).not.toHaveBeenCalled();
    expect(writeTimers).not.toHaveBeenCalled();
  });
});

describe("createTablessTimers.hydrate", () => {
  it("finishes timers that ended while closed and re-arms the rest", async () => {
    const { browserMock, timers, stored } = setup([
      timer("past", { title: "Overdue", endAt: NOW - 1000 }),
      timer("future", { endAt: NOW + 60_000 }),
    ]);

    await timers.hydrate();

    expect(browserMock.notifications.create).toHaveBeenCalledWith(
      "tabless-timer-past",
      expect.objectContaining({ title: "Timer finished", message: "Overdue" }),
    );
    expect(stored()).toEqual([timer("future", { endAt: NOW + 60_000 })]);
    expect(browserMock.alarms.create).toHaveBeenCalledWith(tablessTimerAlarmName("future"), {
      when: NOW + 60_000,
    });
  });
});
