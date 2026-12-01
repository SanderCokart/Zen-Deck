import { parse, scan, type ParseResult } from "@timelang/parse";
import { parseTimerSchedule, type TimerRepeat } from "@/features/timers/model/repeat";
import { isAllowedTimerEnd } from "@/features/timers/model/timer";

/** A typed todo: what to do, and when its timer ends if the sentence named a time. */
export interface TodoPhrase {
  title: string;
  endAt?: number;
  repeat?: TimerRepeat;
}

/**
 * Month names read as the first of that month ("may", "dec"), which is far more
 * often part of the title than a deadline. A match that is only a month is
 * left in the title.
 */
const LONE_MONTH_RE =
  /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)$/i;

/** Separators a time often leaves behind at the edges of the title. */
const EDGE_PUNCTUATION_RE = /^[\s,;:–—-]+|[\s,;:–—-]+$/g;

function cleanTitle(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").replace(EDGE_PUNCTUATION_RE, "").trim();
}

/**
 * timelang gives clock times ("3pm", "tomorrow at 9") as wall-clock values in
 * UTC fields; read those fields as local time. Relative times ("in 25
 * minutes") are real instants already.
 */
function toLocalWallClock(date: Date): number {
  return new Date(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
    date.getUTCMilliseconds(),
  ).getTime();
}

function isRelativeInstant(phrase: string): boolean {
  return /^\s*in\s+/i.test(phrase);
}

/**
 * When the timer should end. A span such as "tonight" starts its timer at the
 * beginning, unless that has passed, then at its end.
 */
function endAtFromResult(result: NonNullable<ParseResult>, phrase: string, now: Date): number {
  switch (result.type) {
    case "duration":
      return now.getTime() + result.duration;
    case "date":
      return isRelativeInstant(phrase) ? result.date.getTime() : toLocalWallClock(result.date);
    case "span":
    case "fuzzy": {
      const start = toLocalWallClock(result.start);
      return start > now.getTime() ? start : toLocalWallClock(result.end);
    }
  }
}

/** The title and time `input` names, or the whole sentence when no usable time is in it. */
function splitPhrase(value: string, now: Date): TodoPhrase {
  const parsed = parse(value, { referenceDate: now });
  if (parsed) {
    return { title: cleanTitle(parsed.title), endAt: endAtFromResult(parsed, value, now) };
  }
  const match = scan(value, { referenceDate: now }).find(
    (candidate) => !LONE_MONTH_RE.test(candidate.match.trim()),
  );
  if (!match) {
    return { title: value };
  }
  return {
    title: cleanTitle(`${value.slice(0, match.start)} ${value.slice(match.end)}`),
    endAt: endAtFromResult(match.result, match.match, now),
  };
}

/**
 * Reads a todo typed in plain language: "Call the bank in 25 minutes",
 * "standup tomorrow at 9am", "tea 10m". A time it finds becomes the todo's
 * timer and leaves the title; a time that has passed or is beyond the timer
 * limit leaves the whole sentence as the title, so nothing typed is lost.
 * Null for blank input, or a time with nothing to do.
 */
export function parseTodoPhrase(input: string, now = new Date()): TodoPhrase | null {
  const value = cleanTitle(input);
  if (value === "") {
    return null;
  }
  const everyAt = /\bevery\b/i.exec(value);
  if (everyAt) {
    const schedule = parseTimerSchedule(value.slice(everyAt.index), now);
    const title = cleanTitle(value.slice(0, everyAt.index));
    if (schedule?.repeat && title !== "") {
      return { title, endAt: schedule.endAt, repeat: schedule.repeat };
    }
  }
  const { title, endAt } = splitPhrase(value, now);
  if (endAt === undefined) {
    return { title };
  }
  if (!isAllowedTimerEnd(endAt, now.getTime())) {
    return { title: value };
  }
  return title === "" ? null : { title, endAt };
}
