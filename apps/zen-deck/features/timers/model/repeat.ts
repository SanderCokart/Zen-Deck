import {
  formatHumanDuration,
  isAllowedTimerEnd,
  parseTimerInput,
} from "@/features/timers/model/timer";
import type { TimerRepeat as SchemaRepeat } from "@/shared/messaging/protocol";

export type TimerRepeat = SchemaRepeat;

const WEEKDAY_DAYS = [1, 2, 3, 4, 5] as const;
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6] as const;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const INTERVAL_RE = /^every\s+(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours)\b/i;
const WEEKLY_RE = /^every\s+(weekday|day)\s+at\s+(.+)$/i;

function minuteOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

function atMinuteOfDay(from: Date, minute: number): Date {
  const next = new Date(from);
  next.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return next;
}

function nextWeekly(from: Date, days: readonly number[], minute: number): number {
  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = atMinuteOfDay(new Date(from.getTime() + offset * DAY), minute);
    if (candidate.getTime() <= from.getTime()) continue;
    if (days.includes(candidate.getDay())) return candidate.getTime();
  }
  return from.getTime() + DAY;
}

/** The next fire after `from`, still inside the 31-day window, or null. */
export function nextRepeatEndAt(repeat: TimerRepeat, from = new Date()): number | null {
  const endAt =
    repeat.kind === "interval"
      ? from.getTime() + repeat.ms
      : nextWeekly(from, repeat.days, repeat.minuteOfDay);
  return isAllowedTimerEnd(endAt, from.getTime()) ? endAt : null;
}

const CLOCK_OPTIONS: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
let defaultClockFormat: Intl.DateTimeFormat | undefined;

/** Rows re-render every second, so the default-locale formatter is built once. */
function clockFormat(locales: Intl.LocalesArgument): Intl.DateTimeFormat {
  if (locales !== undefined) return new Intl.DateTimeFormat(locales, CLOCK_OPTIONS);
  return (defaultClockFormat ??= new Intl.DateTimeFormat(undefined, CLOCK_OPTIONS));
}

/** "every 30 minutes", "every weekday at 9:00 AM". */
export function formatTimerRepeat(
  repeat: TimerRepeat,
  locales: Intl.LocalesArgument = undefined,
): string {
  if (repeat.kind === "interval") return `every ${formatHumanDuration(repeat.ms)}`;
  const clock = clockFormat(locales).format(atMinuteOfDay(new Date(), repeat.minuteOfDay));
  const days = repeat.days.length === 5 && repeat.days.every((day) => day >= 1 && day <= 5);
  return `every ${days ? "weekday" : "day"} at ${clock}`;
}

export interface TimerSchedule {
  endAt: number;
  repeat?: TimerRepeat;
}

/**
 * A one-shot or repeating timer from the same phrases as the timer field:
 * "20m", "every 25 minutes", "every weekday at 9am".
 */
export function parseTimerSchedule(input: string, now = new Date()): TimerSchedule | null {
  const value = input.trim();
  if (!value) return null;

  const interval = INTERVAL_RE.exec(value);
  if (interval) {
    const amount = Number(interval[1]);
    const unit = (interval[2] ?? "m").toLowerCase();
    const ms = /h/.test(unit) ? amount * 60 * MINUTE : amount * MINUTE;
    if (ms < MINUTE) return null;
    const repeat: TimerRepeat = { kind: "interval", ms };
    const endAt = nextRepeatEndAt(repeat, now);
    return endAt === null ? null : { endAt, repeat };
  }

  const weekly = WEEKLY_RE.exec(value);
  if (weekly) {
    const clock = parseTimerInput(weekly[2] ?? "", now);
    if (clock === null) return null;
    const days = [...(weekly[1]?.toLowerCase() === "weekday" ? WEEKDAY_DAYS : EVERY_DAY)];
    const repeat: TimerRepeat = { kind: "weekly", days, minuteOfDay: minuteOfDay(new Date(clock)) };
    const endAt = nextRepeatEndAt(repeat, now);
    return endAt === null ? null : { endAt, repeat };
  }

  const endAt = parseTimerInput(value, now);
  if (endAt === null || !isAllowedTimerEnd(endAt, now.getTime())) return null;
  return { endAt };
}
