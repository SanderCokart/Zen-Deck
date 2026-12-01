import { describe, expect, it } from "vitest";
import { parseTodoPhrase } from "@/features/todos/model/todo-phrase";

// Local wall-clock times, so the expectations hold in any timezone.
const NOW = new Date(2026, 10, 30, 10, 0, 0);
const at = (month: number, day: number, hours: number, minutes = 0) =>
  new Date(2026, month, day, hours, minutes, 0).getTime();
const MINUTE = 60_000;

describe("parseTodoPhrase", () => {
  it("reads a todo without a time as just its title", () => {
    expect(parseTodoPhrase("buy milk", NOW)).toEqual({ title: "buy milk" });
    expect(parseTodoPhrase("fix bug 123", NOW)).toEqual({ title: "fix bug 123" });
    expect(parseTodoPhrase("Review MR 7", NOW)).toEqual({ title: "Review MR 7" });
  });

  it("trims and collapses spaces in the title", () => {
    expect(parseTodoPhrase("  write   the report  ", NOW)).toEqual({ title: "write the report" });
  });

  it("returns null for blank input", () => {
    expect(parseTodoPhrase("", NOW)).toBeNull();
    expect(parseTodoPhrase("   ", NOW)).toBeNull();
  });

  it("returns null for a time with nothing to do", () => {
    expect(parseTodoPhrase("25m", NOW)).toBeNull();
    expect(parseTodoPhrase("in 25 minutes", NOW)).toBeNull();
    expect(parseTodoPhrase("tomorrow", NOW)).toBeNull();
  });

  it("splits a relative time off the end", () => {
    expect(parseTodoPhrase("Call the bank in 25 minutes", NOW)).toEqual({
      title: "Call the bank",
      endAt: NOW.getTime() + 25 * MINUTE,
    });
    expect(parseTodoPhrase("Deploy staging in 2 hours", NOW)).toEqual({
      title: "Deploy staging",
      endAt: NOW.getTime() + 120 * MINUTE,
    });
    expect(parseTodoPhrase("check logs in an hour", NOW)).toEqual({
      title: "check logs",
      endAt: NOW.getTime() + 60 * MINUTE,
    });
  });

  it("reads short durations and a separator before them", () => {
    expect(parseTodoPhrase("tea 10m", NOW)).toEqual({
      title: "tea",
      endAt: NOW.getTime() + 10 * MINUTE,
    });
    expect(parseTodoPhrase("eggs - 1h 30m", NOW)).toEqual({
      title: "eggs",
      endAt: NOW.getTime() + 90 * MINUTE,
    });
  });

  it("reads a clock time as local time", () => {
    expect(parseTodoPhrase("review PR at 3pm", NOW)).toEqual({
      title: "review PR",
      endAt: at(10, 30, 15),
    });
    expect(parseTodoPhrase("lunch at noon", NOW)).toEqual({
      title: "lunch",
      endAt: at(10, 30, 12),
    });
  });

  it("reads a day and time inside the sentence", () => {
    expect(parseTodoPhrase("standup tomorrow at 9am", NOW)).toEqual({
      title: "standup",
      endAt: at(11, 1, 9),
    });
  });

  it("starts a span such as tonight at its beginning", () => {
    expect(parseTodoPhrase("call mom tonight", NOW)).toEqual({
      title: "call mom",
      endAt: at(10, 30, 18),
    });
  });

  it("drops punctuation left between the title and the time", () => {
    expect(parseTodoPhrase("Call the bank, in 25 minutes", NOW)).toEqual({
      title: "Call the bank",
      endAt: NOW.getTime() + 25 * MINUTE,
    });
  });

  it("keeps the whole sentence as the title when the time has passed or is too far off", () => {
    expect(parseTodoPhrase("meeting at 9am", NOW)).toEqual({ title: "meeting at 9am" });
    expect(parseTodoPhrase("renew passport in 2 months", NOW)).toEqual({
      title: "renew passport in 2 months",
    });
  });

  it("reads a repeating schedule off the end", () => {
    expect(parseTodoPhrase("standup every weekday at 9am", NOW)).toEqual({
      title: "standup",
      endAt: at(11, 1, 9),
      repeat: { kind: "weekly", days: [1, 2, 3, 4, 5], minuteOfDay: 9 * 60 },
    });
  });

  it("does not read a lone month name as a time", () => {
    expect(parseTodoPhrase("update docs for may release", NOW)).toEqual({
      title: "update docs for may release",
    });
    expect(parseTodoPhrase("fix dec rounding", NOW)).toEqual({ title: "fix dec rounding" });
  });
});
