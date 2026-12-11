/**
 * Per-tab timers. Chrome has no sessions.setTabValue and cannot write a
 * countdown onto the tab strip, so the payload lives in the per-tab store
 * and the overlay reads it from the snapshot. The payload is kept with the
 * Deck tab, so it survives unloading; alarms are keyed by timerId.
 */
import * as v from "valibot";
import { debugWarn } from "@browser-deck/core/debug";
import { formatError } from "@browser-deck/deck/shared/log";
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
import { DECK_STATE_KEY, parseDeckState } from "@/features/deck-state/model/schema";
import { searchSnapshot } from "./snapshot";
import { tabLabels } from "./tab-labels";
import {
  liveTabFromBrowserTab,
  tabValueHub,
  tabValuesStorageKey,
  type LiveTab,
  type TabRef,
  type TabValues,
} from "./tab-values";

const LOG = "[chrome-deck]";
export const TAB_TIMERS_STORAGE_KEY = tabValuesStorageKey("timers");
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

const NOTIFICATION_PREFIX = "tab-timer:";

/** Names the Deck tab, so a click can open it after a one-shot timer is gone. */
export function timerNotificationId(timer: Pick<TabTimer, "timerId" | "domId">): string {
  return `${NOTIFICATION_PREFIX}${timer.domId ?? ""}:${timer.timerId}`;
}

/** The Deck tab a timer notification is about, or null for another notification. */
export function deckTabOfTimerNotification(id: string): string | null {
  if (!id.startsWith(NOTIFICATION_PREFIX)) return null;
  const deckTabId = id.slice(NOTIFICATION_PREFIX.length).split(":")[0];
  return deckTabId ? deckTabId : null;
}

export function tabTimerAlarmName(timerId: string): string {
  return `${TAB_TIMER_ALARM_PREFIX}${timerId}`;
}

export function tabTimerIdFromAlarm(name: string): string | null {
  if (!name.startsWith(TAB_TIMER_ALARM_PREFIX)) return null;
  const id = name.slice(TAB_TIMER_ALARM_PREFIX.length);
  return id === "" ? null : id;
}

function toTabTimer(tabId: number, stored: StoredChromeTabTimer, domId?: string): TabTimer {
  return {
    timerId: stored.timerId,
    tabId,
    ...(domId ? { domId } : {}),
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
    // Alarm diffing needs only timer ids and end times: rows carry tab id 0.
    if (id === "" || entry == null || typeof entry !== "object") continue;
    const parsed = v.safeParse(storedTimerSchema, (entry as { value?: unknown }).value);
    if (parsed.success) out.push(toTabTimer(0, parsed.output));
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
  /** The tab's url and title now; a Deck tab with no live tab gives its saved ones. */
  lookupTab: (tab: TabRef) => Promise<Omit<LiveTab, "id"> | undefined>;
  overlayLabel?: (tab: TabRef) => Promise<string>;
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
  /** Every timer, with `domId` set to its Deck tab (for alarms and notifications). */
  async function list(): Promise<TabTimer[]> {
    return (await values.entries()).map(({ deckId, tabId, value }) =>
      toTabTimer(tabId ?? 0, value, deckId),
    );
  }

  return {
    list,
    async get(tabIds: number[], deckTabIds?: string[]): Promise<TabTimer[]> {
      return (await values.get(tabIds, deckTabIds)).map(({ tabId, domId, value }) =>
        toTabTimer(tabId, value, domId),
      );
    },
    async set(tabId: TabRef, endAt: number, repeat?: TimerRepeat): Promise<TabTimer> {
      if (!isAllowedTimerEnd(endAt, now())) {
        throw new Error("Timer duration must be between 1 minute and 31 days.");
      }
      const found = await values.find(tabId);
      const existing = found ? { value: found } : undefined;
      const tab = await lookupTab(tabId);
      const overlay = await overlayLabel(tabId);
      const stored: StoredChromeTabTimer = {
        timerId: existing?.value.timerId ?? newTimerId(),
        endAt,
        originalLabel: stripTimerPrefix(existing?.value.originalLabel || overlay),
        title:
          stripTimerPrefix(tab?.title || "") || tab?.url || existing?.value.title || "Untitled tab",
        url: tab?.url || existing?.value.url || "",
        ...(repeat !== undefined ? { repeat } : {}),
      };
      await values.set(tabId, stored);
      return typeof tabId === "number" ? toTabTimer(tabId, stored) : toTabTimer(0, stored, tabId);
    },
    async clear(tabId: TabRef): Promise<boolean> {
      if ((await values.find(tabId)) === undefined) return false;
      await values.set(tabId, undefined);
      return true;
    },
    async clearAll(): Promise<number> {
      const current = await values.entries();
      await Promise.all(current.map((row) => values.set(row.deckId, undefined)));
      return current.length;
    },
    async dropByTimerId(timerId: string): Promise<boolean> {
      const match = (await values.entries()).find(({ value }) => value.timerId === timerId);
      if (!match) return false;
      await values.set(match.deckId, undefined);
      return true;
    },
    async findByTimerId(timerId: string): Promise<TabTimer | undefined> {
      return (await list()).find((timer) => timer.timerId === timerId);
    },
    async reschedule(timerId: string, endAt: number): Promise<void> {
      const match = (await values.entries()).find(({ value }) => value.timerId === timerId);
      if (match) await values.set(match.deckId, { ...match.value, endAt });
    },
  };
}

export type TabTimerAlarmsDependencies = {
  findByTimerId: (timerId: string) => Promise<TabTimer | undefined>;
  dropByTimerId: (timerId: string) => Promise<boolean>;
  reschedule: (timerId: string, endAt: number) => Promise<void>;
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
      await browser.notifications.create(timerNotificationId(timer), {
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
      await reschedule(timer.timerId, repeatAt);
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

async function overlayLabelFor(tab: TabRef): Promise<string> {
  if (typeof tab === "string") return (await deckTabInfo(tab))?.name ?? "";
  const [row] = await tabLabels.get([tab]);
  return row?.value ?? "";
}

/** A Deck tab as saved, for a timer set while it has no live tab. */
async function deckTabInfo(deckTabId: string) {
  const raw = (await browser.storage.local.get(DECK_STATE_KEY))[DECK_STATE_KEY];
  return parseDeckState(raw)?.tabs.find((tab) => tab.id === deckTabId);
}

export const tabTimers = createTabTimerStore(tabValueHub.of("timers", storedTimerSchema), {
  lookupTab: async (ref) => {
    if (typeof ref === "string") return deckTabInfo(ref);
    const tab = await browser.tabs.get(ref).catch(() => undefined);
    return tab ? liveTabFromBrowserTab(tab) : undefined;
  },
  overlayLabel: overlayLabelFor,
});

searchSnapshot.provide({
  getTimers: (tabIds, deckTabIds) => tabTimers.get(tabIds, deckTabIds),
});

export function registerTabTimers(): void {
  const alarms = createTabTimerAlarms({
    findByTimerId: (timerId) => tabTimers.findByTimerId(timerId),
    dropByTimerId: (timerId) => tabTimers.dropByTimerId(timerId),
    reschedule: (timerId, endAt) => tabTimers.reschedule(timerId, endAt),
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
