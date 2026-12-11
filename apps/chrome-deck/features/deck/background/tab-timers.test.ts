import { afterEach, describe, expect, it, vi } from "vitest";
import * as v from "valibot";
import { timerRepeatSchema } from "@browser-deck/deck/shared/messaging/protocol";
import {
  createTabTimerAlarms,
  createTabTimerStore,
  deckTabOfTimerNotification,
  parseStoredTabTimers,
  tabTimerAlarmName,
  tabTimerIdFromAlarm,
  timerNotificationId,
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
      index: async () => ({ links: new Map([1, 2, 3, 4].map((id) => [`d${id}`, id])), tabs: [] }),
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
    notifications: {
      create: vi.fn(async (_id: string, _options: Record<string, unknown>) => "id"),
    },
    runtime: {
      getURL: vi.fn((path: string) => `chrome-extension://chrome-deck${path}`),
      sendMessage: vi.fn(async () => undefined),
    },
  };
  Object.assign(globalThis, { browser: browserMock });
  return browserMock;
}

function timerRow(
  timerId: string,
  tabId: number,
  endAt: number,
  extra: Partial<{
    originalLabel: string;
    title: string;
    url: string;
    repeat: { kind: "interval"; ms: number };
  }> = {},
) {
  return {
    timerId,
    tabId,
    endAt,
    originalLabel: extra.originalLabel ?? "",
    title: extra.title ?? timerId,
    url: extra.url ?? `https://${timerId}.example`,
    ...(extra.repeat ? { repeat: extra.repeat } : {}),
  };
}

function alarmsFor(timers: ReturnType<typeof timerRow>[]) {
  return createTabTimerAlarms({
    findByTimerId: async (timerId) => timers.find((timer) => timer.timerId === timerId),
    dropByTimerId: vi.fn(async (timerId) => {
      const index = timers.findIndex((timer) => timer.timerId === timerId);
      if (index < 0) return false;
      timers.splice(index, 1);
      return true;
    }),
    reschedule: vi.fn(async (timerId, endAt) => {
      const match = timers.find((timer) => timer.timerId === timerId);
      if (match) match.endAt = endAt;
    }),
    now: () => NOW,
  });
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
      index: async () => ({ links: new Map([1, 2, 3, 4].map((id) => [`d${id}`, id])), tabs: [] }),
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
    const previous = [timerRow("a", 1, NOW + 1000), timerRow("b", 2, NOW + 2000)];
    const alarms = alarmsFor(previous);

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

  it("notifies and drops a one-shot timer when its alarm fires", async () => {
    const browserMock = installBrowser();
    const rows = [timerRow("a", 1, NOW, { title: "Docs" })];
    const alarms = alarmsFor(rows);

    await alarms.finish(tabTimerAlarmName("a"));
    await alarms.finish("custom-todo-timer:a");

    expect(rows).toEqual([]);
    expect(browserMock.notifications.create).toHaveBeenCalledTimes(1);
    expect(browserMock.notifications.create).toHaveBeenCalledWith(
      "tab-timer::a",
      expect.objectContaining({
        type: "basic",
        title: "Tab timer finished",
        message: "Docs",
      }),
    );
  });

  it("reschedules a repeating timer instead of dropping it", async () => {
    const browserMock = installBrowser();
    const repeat = { kind: "interval" as const, ms: 25 * 60_000 };
    const rows = [timerRow("a", 1, NOW, { title: "Standup", repeat })];
    const alarms = alarmsFor(rows);

    await alarms.finish(tabTimerAlarmName("a"));

    expect(rows).toEqual([timerRow("a", 1, NOW + 25 * 60_000, { title: "Standup", repeat })]);
    expect(browserMock.notifications.create).toHaveBeenCalledTimes(1);
  });

  it("drops overdue timers on hydrate, notifies, and re-arms the rest", async () => {
    const browserMock = installBrowser();
    const past = timerRow("past", 1, NOW - 1000, { title: "Past" });
    const future = timerRow("future", 2, NOW + 60_000, { title: "Future" });
    const rows = [past, future];
    const alarms = alarmsFor(rows);

    await expect(alarms.hydrate([past, future])).resolves.toEqual([future]);
    expect(rows.map((row) => row.timerId)).toEqual(["future"]);
    expect(browserMock.notifications.create).toHaveBeenCalledWith(
      "tab-timer::past",
      expect.objectContaining({ title: "Tab timer finished", message: "Past" }),
    );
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
  it("keeps a Deck-keyed timer for alarm sync", () => {
    const stored: Record<string, { url: string; title: string; value: StoredChromeTabTimer }> = {
      "deck-docs": {
        url: "https://docs.example",
        title: "Docs",
        value: { timerId: "t7", endAt: NOW + 1000, originalLabel: "", title: "Docs", url: "" },
      },
    };
    expect(parseStoredTabTimers(stored)[0]).toMatchObject({
      timerId: "t7",
      tabId: 0,
      endAt: NOW + 1000,
    });
  });
});

describe("timer notifications", () => {
  it("name the Deck tab, so a click opens it even after the timer is gone", () => {
    const id = timerNotificationId({ timerId: "t1", domId: "deck-a" });
    expect(deckTabOfTimerNotification(id)).toBe("deck-a");
    expect(deckTabOfTimerNotification("tabless-timer-x")).toBeNull();
    expect(deckTabOfTimerNotification(timerNotificationId({ timerId: "t1" }))).toBeNull();
  });

  it("set on an unloaded tab, a timer is kept by its Deck id", async () => {
    const timers = store();
    await timers.set("d9", NOW + 60_000);
    await expect(timers.list()).resolves.toMatchObject([
      { tabId: 0, domId: "d9", endAt: NOW + 60_000 },
    ]);
    await expect(timers.get([], ["d9"])).resolves.toMatchObject([{ domId: "d9" }]);
  });
});
