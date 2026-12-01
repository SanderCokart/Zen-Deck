import { debugWarn } from "@/shared/debug";
import { formatError, LOG_PREFIX } from "@/shared/log";
import { nextRepeatEndAt } from "@/features/timers/model/repeat";
import {
  removeTablessTimer,
  tablessAlarmChanges,
  tablessTimerAlarmName,
  tablessTimerIdFromAlarm,
  type TablessTimer,
} from "@/features/timers/model/tabless-timer";

export interface TablessTimersDependencies {
  readTimers(): Promise<TablessTimer[]>;
  writeTimers(timers: TablessTimer[]): Promise<void>;
  now?: () => number;
}

/**
 * Alarms for tabless timers. The omnibar can close at any time, so the
 * background arms each timer when the stored list changes and finishes it when
 * its alarm fires. A repeating timer moves to its next end instead of leaving.
 */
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
      debugWarn(`${LOG_PREFIX} Could not send timer notification:`, formatError(error));
    }
  }

  /** Moves a repeating timer to its next end, or returns null when it has none. */
  function nextEnd(timer: TablessTimer): number | null {
    return timer.repeat ? nextRepeatEndAt(timer.repeat, new Date(now())) : null;
  }

  return {
    /** Brings the alarms in line with a change from `previous` to `next`. */
    async sync(previous: TablessTimer[], next: TablessTimer[]): Promise<void> {
      const changes = tablessAlarmChanges(previous, next);
      for (const { id, endAt } of changes.arm) {
        await arm(id, endAt);
      }
      for (const id of changes.clear) {
        await browser.alarms.clear(tablessTimerAlarmName(id));
      }
    },

    /** Finishes the timer whose alarm fired. Other alarms are ignored. */
    async finish(alarmName: string): Promise<void> {
      const id = tablessTimerIdFromAlarm(alarmName);
      if (id === null) {
        return;
      }
      const timers = await readTimers();
      const timer = timers.find((candidate) => candidate.id === id);
      if (!timer) {
        return;
      }
      const repeatAt = nextEnd(timer);
      if (repeatAt !== null) {
        await writeTimers(
          timers.map((candidate) =>
            candidate.id === id ? { ...candidate, endAt: repeatAt } : candidate,
          ),
        );
      } else {
        await writeTimers(removeTablessTimer(timers, id));
      }
      await notifyFinished(timer);
    },

    /** On startup: timers that ended while the extension was off finish now; the rest are armed again. */
    async hydrate(): Promise<void> {
      const timers = await readTimers();
      const current = now();
      let next = timers;
      for (const timer of timers) {
        if (timer.endAt > current) {
          await arm(timer.id, timer.endAt);
          continue;
        }
        const repeatAt = timer.repeat ? nextRepeatEndAt(timer.repeat, new Date(current)) : null;
        if (repeatAt !== null) {
          next = next.map((candidate) =>
            candidate.id === timer.id ? { ...candidate, endAt: repeatAt } : candidate,
          );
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
