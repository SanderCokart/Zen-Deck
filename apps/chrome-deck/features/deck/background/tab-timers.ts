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
import {
  isAllowedTimerEnd,
  stripTimerPrefix,
} from "@browser-deck/deck/features/timers/model/timer";
import {
  type TabTimer,
  type TimerRepeat,
  timerRepeatSchema,
} from "@browser-deck/deck/shared/messaging/protocol";
import { searchSnapshot } from "./snapshot";
import { tabLabels } from "./tab-labels";
import {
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
    const tabId = Number(id);
    if (!isUsableTabId(tabId)) continue;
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
    return (await values.entries()).map(({ tabId, value }) => toTabTimer(tabId, value));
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
      await Promise.all(current.map(({ tabId }) => values.set(tabId, undefined)));
      return current.length;
    },
    async dropByTimerId(timerId: string): Promise<boolean> {
      const match = (await values.entries()).find(({ value }) => value.timerId === timerId);
      if (!match) return false;
      await values.set(match.tabId, undefined);
      return true;
    },
  };
}

export type TabTimerAlarmsDependencies = {
  dropByTimerId: (timerId: string) => Promise<boolean>;
  now?: () => number;
};

export function createTabTimerAlarms({
  dropByTimerId,
  now = Date.now,
}: TabTimerAlarmsDependencies) {
  async function arm(timerId: string, endAt: number): Promise<void> {
    const name = tabTimerAlarmName(timerId);
    await browser.alarms.clear(name);
    await browser.alarms.create(name, { when: endAt });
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
      await dropByTimerId(timerId);
    },

    async hydrate(timers: TabTimer[]): Promise<TabTimer[]> {
      const current = now();
      const kept: TabTimer[] = [];
      for (const timer of timers) {
        if (timer.endAt <= current) {
          await dropByTimerId(timer.timerId);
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
    dropByTimerId: (timerId) => tabTimers.dropByTimerId(timerId),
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
