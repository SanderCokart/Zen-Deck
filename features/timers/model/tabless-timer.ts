import * as v from "valibot";
import { isAllowedTimerEnd } from "@/features/timers/model/timer";
import { timerRepeatSchema } from "@/shared/messaging/protocol";

/** storage.local key for timers that are not attached to a tab. Backed up. */
export const TABLESS_TIMERS_STORAGE_KEY = "tablessTimers";
export const TABLESS_TIMER_TITLE_MAX_LENGTH = 200;

const TABLESS_TIMER_ALARM_PREFIX = "tabless-timer:";

const tablessTimerSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  title: v.pipe(v.string(), v.minLength(1)),
  createdAt: v.number(),
  endAt: v.number(),
  repeat: v.optional(timerRepeatSchema),
});

/** A countdown that names what it is for, without a tab behind it. */
export type TablessTimer = v.InferOutput<typeof tablessTimerSchema>;

/** Keeps every readable entry; anything else is dropped rather than failing the list. */
export function parseTablessTimers(value: unknown): TablessTimer[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((entry) => {
    const parsed = v.safeParse(tablessTimerSchema, entry);
    return parsed.success ? [parsed.output] : [];
  });
}

export function cleanTablessTimerTitle(title: string): string {
  return title.replace(/\s+/g, " ").trim().slice(0, TABLESS_TIMER_TITLE_MAX_LENGTH);
}

/**
 * A new timer, or null when the title is blank or the end is outside the allowed
 * window. Nothing is stored for a timer the user could not have set.
 */
export function createTablessTimer(
  title: string,
  endAt: number,
  id: string,
  now: number,
  repeat?: TablessTimer["repeat"],
): TablessTimer | null {
  const cleaned = cleanTablessTimerTitle(title);
  if (cleaned === "" || !isAllowedTimerEnd(endAt, now)) {
    return null;
  }
  return repeat === undefined
    ? { id, title: cleaned, createdAt: now, endAt }
    : { id, title: cleaned, createdAt: now, endAt, repeat };
}

/** Timers in the order they end, soonest first. */
export function sortTablessTimers(timers: readonly TablessTimer[]): TablessTimer[] {
  return [...timers].sort((a, b) => a.endAt - b.endAt);
}

export function removeTablessTimer(timers: TablessTimer[], id: string): TablessTimer[] {
  return timers.filter((timer) => timer.id !== id);
}

export function tablessTimerAlarmName(id: string): string {
  return `${TABLESS_TIMER_ALARM_PREFIX}${id}`;
}

/** The timer ID an alarm belongs to, or null when the alarm is not a tabless timer. */
export function tablessTimerIdFromAlarm(name: string): string | null {
  if (!name.startsWith(TABLESS_TIMER_ALARM_PREFIX)) {
    return null;
  }
  const id = name.slice(TABLESS_TIMER_ALARM_PREFIX.length);
  return id === "" ? null : id;
}

/**
 * The alarms to arm and clear when the list changes. A timer appears in `arm`
 * when it is new or its end moved; one that was removed appears in `clear`.
 */
export function tablessAlarmChanges(
  previous: TablessTimer[],
  next: TablessTimer[],
): { arm: { id: string; endAt: number }[]; clear: string[] } {
  const previousById = new Map(previous.map((timer) => [timer.id, timer]));
  const nextIds = new Set(next.map((timer) => timer.id));

  const arm = next.flatMap((timer) =>
    previousById.get(timer.id)?.endAt === timer.endAt ? [] : [{ id: timer.id, endAt: timer.endAt }],
  );
  const clear = previous.flatMap((timer) => (nextIds.has(timer.id) ? [] : [timer.id]));
  return { arm, clear };
}
