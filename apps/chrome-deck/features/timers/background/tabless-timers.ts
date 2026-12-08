/**
 * Alarms for timers that are not on a tab. The overlay writes `tablessTimers`
 * in storage.local; the background arms each one so they fire after sleep.
 */
import { debugWarn } from "@browser-deck/core/debug";
import { formatError } from "@browser-deck/deck/shared/log";
import { nextRepeatEndAt } from "@browser-deck/deck/features/timers/model/repeat";
import {
  parseTablessTimers,
  removeTablessTimer,
  TABLESS_TIMERS_STORAGE_KEY,
  tablessAlarmChanges,
  tablessTimerAlarmName,
  tablessTimerIdFromAlarm,
  type TablessTimer,
} from "@browser-deck/deck/features/timers/model/tabless-timer";

const LOG = "[chrome-deck]";

export interface TablessTimersDependencies {
  readTimers(): Promise<TablessTimer[]>;
  writeTimers(timers: TablessTimer[]): Promise<void>;
  now?: () => number;
}

export function createTablessTimers({
  readTimers,
  writeTimers,
  now = Date.now,
}: TablessTimersDependencies) {
  async function arm(id: string, endAt: number): Promise<void> {
    const name = tablessTimerAlarmName(id);
    await browser.alarms.clear(name);
    await browser.alarms.create(name, { when: endAt });
  }

  async function notifyFinished(timer: TablessTimer): Promise<void> {
    try {
      await browser.notifications.create(`tabless-timer-${timer.id}`, {
        type: "basic",
        iconUrl: browser.runtime.getURL("/icon/48.png"),
        title: "Timer finished",
        message: timer.title,
      });
    } catch (error) {
      debugWarn(`${LOG} Could not send tabless timer notification:`, formatError(error));
    }
  }

  function nextEnd(timer: TablessTimer, from: number): number | null {
    return timer.repeat ? nextRepeatEndAt(timer.repeat, new Date(from)) : null;
  }

  function withEnd(timers: TablessTimer[], id: string, endAt: number): TablessTimer[] {
    return timers.map((candidate) => (candidate.id === id ? { ...candidate, endAt } : candidate));
  }

  return {
    async sync(previous: TablessTimer[], next: TablessTimer[]): Promise<void> {
      const changes = tablessAlarmChanges(previous, next);
      for (const { id, endAt } of changes.arm) {
        await arm(id, endAt);
      }
      for (const id of changes.clear) {
        await browser.alarms.clear(tablessTimerAlarmName(id));
      }
    },

    async finish(alarmName: string): Promise<void> {
      const id = tablessTimerIdFromAlarm(alarmName);
      if (id === null) return;
      const timers = await readTimers();
      const timer = timers.find((candidate) => candidate.id === id);
      if (!timer) return;
      const repeatAt = nextEnd(timer, now());
      await writeTimers(
        repeatAt === null ? removeTablessTimer(timers, id) : withEnd(timers, id, repeatAt),
      );
      await notifyFinished(timer);
    },

    async hydrate(): Promise<void> {
      const timers = await readTimers();
      const current = now();
      let next = timers;
      for (const timer of timers) {
        if (timer.endAt > current) {
          await arm(timer.id, timer.endAt);
          continue;
        }
        const repeatAt = nextEnd(timer, current);
        if (repeatAt !== null) {
          next = withEnd(next, timer.id, repeatAt);
          await arm(timer.id, repeatAt);
        } else {
          next = removeTablessTimer(next, timer.id);
        }
        await notifyFinished(timer);
      }
      if (next !== timers) {
        await writeTimers(next);
      }
    },
  };
}

export type TablessTimers = ReturnType<typeof createTablessTimers>;

async function readStoredTimers(): Promise<TablessTimer[]> {
  return parseTablessTimers(
    (await browser.storage.local.get(TABLESS_TIMERS_STORAGE_KEY))[TABLESS_TIMERS_STORAGE_KEY],
  );
}

export function registerTablessTimers(): void {
  const timers = createTablessTimers({
    readTimers: readStoredTimers,
    writeTimers: (list) => browser.storage.local.set({ [TABLESS_TIMERS_STORAGE_KEY]: list }),
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (tablessTimerIdFromAlarm(alarm.name) === null) return;
    void timers.finish(alarm.name).catch((error) => {
      debugWarn(`${LOG} Could not finish tabless timer:`, formatError(error));
    });
  });

  browser.storage.onChanged.addListener((changes, area) => {
    const change = changes[TABLESS_TIMERS_STORAGE_KEY];
    if (area !== "local" || !change) return;
    void timers
      .sync(parseTablessTimers(change.oldValue), parseTablessTimers(change.newValue))
      .catch((error) => {
        debugWarn(`${LOG} Could not update tabless timers:`, formatError(error));
      });
  });

  void timers.hydrate().catch((error) => {
    debugWarn(`${LOG} Could not restore tabless timers:`, formatError(error));
  });
}
