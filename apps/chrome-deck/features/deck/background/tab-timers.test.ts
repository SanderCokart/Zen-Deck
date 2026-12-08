import { afterEach, describe, expect, it, vi } from "vitest";
import * as v from "valibot";
import { timerRepeatSchema } from "@browser-deck/deck/shared/messaging/protocol";
import {
  createTabTimerAlarms,
  createTabTimerStore,
  parseStoredTabTimers,
  tabTimerAlarmName,
  tabTimerIdFromAlarm,
  type StoredChromeTabTimer,
} from "./tab-timers";
import { createTabValues, type LiveTab, type TabValueStorage } from "./tab-values";

const NOW = 1_700_000_000_000;
const docs: LiveTab = { id: 1, url: "https://docs.example", title: "Docs" };

const storedTimerSchema = v.object({
  timerId: v.string(),
  endAt: v.number(),
  originalLabel: v.fallback(v.string(), ""),
  title: v.fallback(v.string(), ""),
  url: v.fallback(v.string(), ""),
  repeat: v.optional(timerRepeatSchema),
});

function memoryStorage(): TabValueStorage {
  const data: Record<string, unknown> = {};
  return {
    async get(key) {
      return data[key];
    },
    async set(key, value) {
      data[key] = value;
    },
  };
}

function store(tab: LiveTab = docs) {
  return createTabTimerStore(
    createTabValues("timers", storedTimerSchema, {
      storage: memoryStorage(),
      lookupTab: async (tabId) => (tabId === tab.id ? tab : undefined),
    }),
    {
      lookupTab: async (tabId) => (tabId === tab.id ? tab : undefined),
      overlayLabel: async () => "My label",
      now: () => NOW,
      newTimerId: () => "timer-a",
    },
  );
}

function installBrowser() {
  const browserMock = {
    alarms: {
      clear: vi.fn(async (_name: string) => true),
      create: vi.fn(async (_name: string, _info: { when: number }) => undefined),
    },
  };
  Object.assign(globalThis, { browser: browserMock });
  return browserMock;
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, "browser");
  vi.restoreAllMocks();
});

describe("createTabTimerStore", () => {
  it("stores a timer and returns it on get", async () => {
    const timers = store();
    const endAt = NOW + 60_000;

    await expect(timers.set(1, endAt)).resolves.toEqual({
      timerId: "timer-a",
      tabId: 1,
      endAt,
      originalLabel: "My label",
      title: "Docs",
      url: "https://docs.example",
    });
    await expect(timers.get([1, 2])).resolves.toEqual([
      {
        timerId: "timer-a",
        tabId: 1,
        endAt,
        originalLabel: "My label",
        title: "Docs",
        url: "https://docs.example",
      },
    ]);
  });

  it("keeps the timer id when the same tab is set again", async () => {
    const timers = store();
    await timers.set(1, NOW + 60_000);
    const next = await timers.set(1, NOW + 120_000);
    expect(next.timerId).toBe("timer-a");
    expect(next.endAt).toBe(NOW + 120_000);
  });

  it("rejects an end time outside 1 minute to 31 days", async () => {
    const timers = store();
    await expect(timers.set(1, NOW)).rejects.toThrow(
      "Timer duration must be between 1 minute and 31 days.",
    );
  });

  it("clear forgets one timer; clearAll forgets every timer", async () => {
    const other: LiveTab = { id: 2, url: "https://other.example", title: "Other" };
    const values = createTabValues("timers", storedTimerSchema, {
      storage: memoryStorage(),
      lookupTab: async (tabId) => (tabId === 1 ? docs : tabId === 2 ? other : undefined),
    });
    const timers = createTabTimerStore(values, {
      lookupTab: async (tabId) => (tabId === 1 ? docs : tabId === 2 ? other : undefined),
      now: () => NOW,
      newTimerId: () => crypto.randomUUID(),
    });
    await timers.set(1, NOW + 60_000);
    await timers.set(2, NOW + 120_000);
    await expect(timers.clear(1)).resolves.toBe(true);
    await expect(timers.get([1])).resolves.toEqual([]);
    await expect(timers.clearAll()).resolves.toBe(1);
    await expect(timers.list()).resolves.toEqual([]);
  });
});

describe("createTabTimerAlarms", () => {
  it("re-arms changed timers and clears removed ones", async () => {
    const browserMock = installBrowser();
    const dropByTimerId = vi.fn(async () => true);
    const alarms = createTabTimerAlarms({ dropByTimerId, now: () => NOW });
    const previous = [
      {
        timerId: "a",
        tabId: 1,
        endAt: NOW + 1000,
        originalLabel: "",
        title: "A",
        url: "https://a.example",
      },
      {
        timerId: "b",
        tabId: 2,
        endAt: NOW + 2000,
        originalLabel: "",
        title: "B",
        url: "https://b.example",
      },
    ];

    await alarms.sync(previous, [{ ...previous[0]!, endAt: NOW + 5000 }]);

    expect(browserMock.alarms.clear).toHaveBeenCalledWith(tabTimerAlarmName("a"));
    expect(browserMock.alarms.create).toHaveBeenCalledWith(tabTimerAlarmName("a"), {
      when: NOW + 5000,
    });
    expect(browserMock.alarms.clear).toHaveBeenCalledWith(tabTimerAlarmName("b"));
    expect(browserMock.alarms.create).not.toHaveBeenCalledWith(
      tabTimerAlarmName("b"),
      expect.anything(),
    );
  });

  it("drops the stored timer when its alarm fires", async () => {
    installBrowser();
    const dropByTimerId = vi.fn(async () => true);
    const alarms = createTabTimerAlarms({ dropByTimerId, now: () => NOW });

    await alarms.finish(tabTimerAlarmName("a"));
    await alarms.finish("custom-todo-timer:a");

    expect(dropByTimerId).toHaveBeenCalledTimes(1);
    expect(dropByTimerId).toHaveBeenCalledWith("a");
  });

  it("drops overdue timers on hydrate and re-arms the rest", async () => {
    const browserMock = installBrowser();
    const dropByTimerId = vi.fn(async () => true);
    const alarms = createTabTimerAlarms({ dropByTimerId, now: () => NOW });
    const past = {
      timerId: "past",
      tabId: 1,
      endAt: NOW - 1000,
      originalLabel: "",
      title: "Past",
      url: "https://past.example",
    };
    const future = {
      timerId: "future",
      tabId: 2,
      endAt: NOW + 60_000,
      originalLabel: "",
      title: "Future",
      url: "https://future.example",
    };

    await expect(alarms.hydrate([past, future])).resolves.toEqual([future]);
    expect(dropByTimerId).toHaveBeenCalledWith("past");
    expect(browserMock.alarms.create).toHaveBeenCalledWith(tabTimerAlarmName("future"), {
      when: NOW + 60_000,
    });
    expect(browserMock.alarms.create).not.toHaveBeenCalledWith(
      tabTimerAlarmName("past"),
      expect.anything(),
    );
  });
});

describe("tab timer alarm names", () => {
  it("round-trips a timer id and ignores other alarms", () => {
    expect(tabTimerAlarmName("abc")).toBe("tab-timer:abc");
    expect(tabTimerIdFromAlarm(tabTimerAlarmName("abc"))).toBe("abc");
    expect(tabTimerIdFromAlarm("custom-todo-timer:abc")).toBeNull();
    expect(tabTimerIdFromAlarm("tab-timer:")).toBeNull();
  });
});

describe("parseStoredTabTimers", () => {
  it("reads hub rows into TabTimer objects", () => {
    const stored: Record<string, { url: string; title: string; value: StoredChromeTabTimer }> = {
      "7": {
        url: "https://docs.example",
        title: "Docs",
        value: { timerId: "t7", endAt: NOW + 1000, originalLabel: "", title: "Docs", url: "" },
      },
    };
    expect(parseStoredTabTimers(stored)).toEqual([
      {
        timerId: "t7",
        tabId: 7,
        endAt: NOW + 1000,
        originalLabel: "",
        title: "Docs",
        url: "https://docs.example",
      },
    ]);
  });
});
