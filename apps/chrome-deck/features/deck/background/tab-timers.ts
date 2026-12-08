/**
 * Per-tab timers. Chrome has no sessions.setTabValue and cannot write a
 * countdown onto the tab strip, so the payload lives in the per-tab store
 * and the overlay reads it from the snapshot. Alarms are keyed by timerId
 * because tab IDs change across restarts.
 */
import * as v from "valibot";
import { debugWarn } from "@browser-deck/core/debug";
import { formatError } from "@browser-deck/deck/shared/log";
import { isUsableTabId } from "@browser-deck/deck/shared/types";
import { nextRepeatEndAt } from "@browser-deck/deck/features/timers/model/repeat";
import {
  isAllowedTimerEnd,
  stripTimerPrefix,
} from "@browser-deck/deck/features/timers/model/timer";
import {
  SNAPSHOT_CHANGED_TYPE,
  type TabTimer,
  type TimerRepeat,
  timerRepeatSchema,
} from "@browser-deck/deck/shared/messaging/protocol";
import { searchSnapshot } from "./snapshot";
import { tabLabels } from "./tab-labels";
import {
  isChromeTabValueKey,
  liveTabFromBrowserTab,
  tabValueHub,
  type LiveTab,
  type TabValues,
} from "./tab-values";

const LOG = "[chrome-deck]";
export const TAB_TIMERS_STORAGE_KEY = "tabValues:timers";
export const TAB_TIMER_ALARM_PREFIX = "tab-timer:";

const storedTimerSchema = v.object({
  timerId: v.string(),
  endAt: v.number(),
  originalLabel: v.fallback(v.string(), ""),
  title: v.fallback(v.string(), ""),
  url: v.fallback(v.string(), ""),
  repeat: v.optional(timerRepeatSchema),
});

export type StoredChromeTabTimer = v.InferOutput<typeof storedTimerSchema>;

export function tabTimerAlarmName(timerId: string): string {
  return `${TAB_TIMER_ALARM_PREFIX}${timerId}`;
}

export function tabTimerIdFromAlarm(name: string): string | null {
  if (!name.startsWith(TAB_TIMER_ALARM_PREFIX)) return null;
  const id = name.slice(TAB_TIMER_ALARM_PREFIX.length);
  return id === "" ? null : id;
}

function toTabTimer(tabId: number, stored: StoredChromeTabTimer): TabTimer {
  return {
    timerId: stored.timerId,
    tabId,
    endAt: stored.endAt,
    originalLabel: stored.originalLabel,
    title: stored.title,
    url: stored.url,
    ...(stored.repeat !== undefined ? { repeat: stored.repeat } : {}),
  };
}

export function parseStoredTabTimers(raw: unknown): TabTimer[] {
  if (raw == null || typeof raw !== "object") return [];
  const out: TabTimer[] = [];
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (id === "") continue;
    const tabId = isChromeTabValueKey(id) ? Number(id) : 0;
    if (isChromeTabValueKey(id) && !isUsableTabId(tabId)) continue;
    if (entry == null || typeof entry !== "object") continue;
    const parsed = v.safeParse(storedTimerSchema, (entry as { value?: unknown }).value);
    if (!parsed.success) continue;
    const meta = entry as { url?: unknown; title?: unknown };
    out.push(
      toTabTimer(tabId, {
        ...parsed.output,
        url: typeof meta.url === "string" && meta.url ? meta.url : parsed.output.url,
        title: typeof meta.title === "string" && meta.title ? meta.title : parsed.output.title,
      }),
    );
  }
  return out;
}

function alarmChanges(
  previous: TabTimer[],
  next: TabTimer[],
): { arm: { timerId: string; endAt: number }[]; clear: string[] } {
  const previousById = new Map(previous.map((timer) => [timer.timerId, timer]));
  const nextById = new Map(next.map((timer) => [timer.timerId, timer]));
  const arm = next.flatMap((timer) =>
    previousById.get(timer.timerId)?.endAt === timer.endAt
      ? []
      : [{ timerId: timer.timerId, endAt: timer.endAt }],
  );
  const clear = previous.flatMap((timer) => (nextById.has(timer.timerId) ? [] : [timer.timerId]));
  return { arm, clear };
}

export type TabTimerStoreDependencies = {
  lookupTab: (tabId: number) => Promise<LiveTab | undefined>;
  overlayLabel?: (tabId: number) => Promise<string>;
  now?: () => number;
  newTimerId?: () => string;
};

export function createTabTimerStore(
  values: TabValues<StoredChromeTabTimer>,
  {
    lookupTab,
    overlayLabel = async () => "",
    now = Date.now,
    newTimerId = () => crypto.randomUUID(),
  }: TabTimerStoreDependencies,
) {
  async function list(): Promise<TabTimer[]> {
    return (await values.entries()).map(({ tabId, value }) =>
      toTabTimer(tabId ?? 0, value),
    );
  }

  return {
    list,
    async get(tabIds: number[]): Promise<TabTimer[]> {
      return (await values.get(tabIds)).map(({ tabId, value }) => toTabTimer(tabId, value));
    },
    async set(tabId: number, endAt: number, repeat?: TimerRepeat): Promise<TabTimer> {
      if (!isAllowedTimerEnd(endAt, now())) {
        throw new Error("Timer duration must be between 1 minute and 31 days.");
      }
      const [existing] = await values.get([tabId]);
      const tab = await lookupTab(tabId);
      const overlay = await overlayLabel(tabId);
      const stored: StoredChromeTabTimer = {
        timerId: existing?.value.timerId ?? newTimerId(),
        endAt,
        originalLabel: stripTimerPrefix(existing?.value.originalLabel || overlay),
        title:
          stripTimerPrefix(tab?.title || "") ||
          tab?.url ||
          existing?.value.title ||
          "Untitled tab",
        url: tab?.url || existing?.value.url || "",
        ...(repeat !== undefined ? { repeat } : {}),
      };
      await values.set(tabId, stored, tab);
      return toTabTimer(tabId, stored);
    },
    async clear(tabId: number): Promise<boolean> {
      const [existing] = await values.get([tabId]);
      if (!existing) return false;
      await values.set(tabId, undefined);
      return true;
    },
    async clearAll(): Promise<number> {
      const current = await values.entries();
      await Promise.all(
        current.map((row) =>
          row.tabId !== undefined
            ? values.set(row.tabId, undefined)
            : row.deckTabId
              ? values.setDeck(row.deckTabId, undefined)
              : Promise.resolve(),
        ),
      );
      return current.length;
    },
    async dropByTimerId(timerId: string): Promise<boolean> {
      const match = (await values.entries()).find(({ value }) => value.timerId === timerId);
      if (!match) return false;
      if (match.tabId !== undefined) await values.set(match.tabId, undefined);
      else if (match.deckTabId) await values.setDeck(match.deckTabId, undefined);
      return true;
    },
    async findByTimerId(timerId: string): Promise<TabTimer | undefined> {
      return (await list()).find((timer) => timer.timerId === timerId);
    },
    async reschedule(tabId: number, endAt: number): Promise<void> {
      const [existing] = await values.get([tabId]);
      if (!existing) return;
      await values.set(tabId, { ...existing.value, endAt });
    },
  };
}

export type TabTimerAlarmsDependencies = {
  findByTimerId: (timerId: string) => Promise<TabTimer | undefined>;
  dropByTimerId: (timerId: string) => Promise<boolean>;
  reschedule: (tabId: number, endAt: number) => Promise<void>;
  now?: () => number;
};

function timerName(timer: TabTimer): string {
  return timer.originalLabel || timer.title || "Untitled tab";
}

export function createTabTimerAlarms({
  findByTimerId,
  dropByTimerId,
  reschedule,
  now = Date.now,
}: TabTimerAlarmsDependencies) {
  async function arm(timerId: string, endAt: number): Promise<void> {
    const name = tabTimerAlarmName(timerId);
    await browser.alarms.clear(name);
    await browser.alarms.create(name, { when: endAt });
  }

  async function notifyFinished(timer: TabTimer): Promise<void> {
    try {
      await browser.notifications.create(`tab-timer-${timer.timerId}`, {
        type: "basic",
        iconUrl: browser.runtime.getURL("/icon/48.png"),
        title: "Tab timer finished",
        message: timerName(timer),
      });
    } catch (error) {
      debugWarn(`${LOG} Could not send tab timer notification:`, formatError(error));
    }
  }

  async function complete(timer: TabTimer): Promise<void> {
    const repeatAt = timer.repeat ? nextRepeatEndAt(timer.repeat, new Date(now())) : null;
    if (repeatAt !== null) {
      await reschedule(timer.tabId, repeatAt);
    } else {
      await dropByTimerId(timer.timerId);
    }
    await notifyFinished(timer);
    void browser.runtime.sendMessage({ type: SNAPSHOT_CHANGED_TYPE }).catch(() => {});
  }

  return {
    async sync(previous: TabTimer[], next: TabTimer[]): Promise<void> {
      const changes = alarmChanges(previous, next);
      for (const { timerId, endAt } of changes.arm) {
        await arm(timerId, endAt);
      }
      for (const timerId of changes.clear) {
        await browser.alarms.clear(tabTimerAlarmName(timerId));
      }
    },

    async finish(alarmName: string): Promise<void> {
      const timerId = tabTimerIdFromAlarm(alarmName);
      if (timerId === null) return;
      const timer = await findByTimerId(timerId);
      if (!timer) return;
      await complete(timer);
    },

    async hydrate(timers: TabTimer[]): Promise<TabTimer[]> {
      const current = now();
      const kept: TabTimer[] = [];
      for (const timer of timers) {
        if (timer.endAt <= current) {
          await complete(timer);
          continue;
        }
        kept.push(timer);
        await arm(timer.timerId, timer.endAt);
      }
      return kept;
    },
  };
}

async function overlayLabelFor(tabId: number): Promise<string> {
  const [row] = await tabLabels.get([tabId]);
  return row?.value ?? "";
}

export const tabTimers = createTabTimerStore(tabValueHub.of("timers", storedTimerSchema), {
  lookupTab: async (tabId) => {
    const tab = await browser.tabs.get(tabId).catch(() => undefined);
    return tab ? liveTabFromBrowserTab(tab) : undefined;
  },
  overlayLabel: overlayLabelFor,
});

searchSnapshot.provide({
  getTimers: (tabIds) => tabTimers.get(tabIds),
});

export function registerTabTimers(): void {
  const alarms = createTabTimerAlarms({
    findByTimerId: (timerId) => tabTimers.findByTimerId(timerId),
    dropByTimerId: (timerId) => tabTimers.dropByTimerId(timerId),
    reschedule: (tabId, endAt) => tabTimers.reschedule(tabId, endAt),
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (tabTimerIdFromAlarm(alarm.name) === null) return;
    void alarms.finish(alarm.name).catch((error) => {
      debugWarn(`${LOG} Could not finish tab timer:`, formatError(error));
    });
  });

  browser.storage.onChanged.addListener((changes, area) => {
    const change = changes[TAB_TIMERS_STORAGE_KEY];
    if (area !== "local" || !change) return;
    void alarms
      .sync(parseStoredTabTimers(change.oldValue), parseStoredTabTimers(change.newValue))
      .catch((error) => {
        debugWarn(`${LOG} Could not update tab timer alarms:`, formatError(error));
      });
  });

  void tabTimers
    .list()
    .then((timers) => alarms.hydrate(timers))
    .catch((error) => {
      debugWarn(`${LOG} Could not restore tab timers:`, formatError(error));
    });
}
