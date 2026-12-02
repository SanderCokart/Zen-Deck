import { describe, expect, it } from "vitest";
import {
  formatTimerRepeat,
  nextRepeatEndAt,
  parseTimerSchedule,
} from "@/features/timers/model/repeat";

describe("formatTimerRepeat", () => {
  it("says how often an interval or weekly timer comes back", () => {
    expect(formatTimerRepeat({ kind: "interval", ms: 30 * 60_000 })).toBe("every 30 minutes");
    expect(
      formatTimerRepeat({ kind: "weekly", days: [1, 2, 3, 4, 5], minuteOfDay: 9 * 60 }, "en-US"),
    ).toMatch(/^every weekday at 9:00\sAM$/);
    expect(
      formatTimerRepeat({ kind: "weekly", days: [0, 1, 2, 3, 4, 5, 6], minuteOfDay: 0 }, "en-US"),
    ).toMatch(/^every day at 12:00\sAM$/);
  });
});

describe("parseTimerSchedule", () => {
  it("reads a one-shot duration", () => {
    const now = new Date(2026, 2, 11, 10, 0, 0);
    const schedule = parseTimerSchedule("20m", now);
    expect(schedule?.repeat).toBeUndefined();
    expect(schedule?.endAt).toBe(now.getTime() + 20 * 60_000);
  });

  it("reads an interval", () => {
    const now = new Date(2026, 2, 11, 10, 0, 0);
    const schedule = parseTimerSchedule("every 25 minutes", now);
    expect(schedule?.repeat).toEqual({ kind: "interval", ms: 25 * 60_000 });
    expect(schedule?.endAt).toBe(now.getTime() + 25 * 60_000);
  });

  it("reads weekdays at a clock time", () => {
    const fridayEvening = new Date(2026, 2, 13, 18, 0, 0);
    const schedule = parseTimerSchedule("every weekday at 9am", fridayEvening);
    expect(schedule?.repeat?.kind).toBe("weekly");
    const next = new Date(schedule!.endAt);
    expect(next.getDay()).toBe(1);
    expect(next.getHours()).toBe(9);
  });
});

describe("nextRepeatEndAt", () => {
  it("steps an interval forward", () => {
    const now = new Date(2026, 2, 11, 10, 0, 0);
    expect(nextRepeatEndAt({ kind: "interval", ms: 25 * 60_000 }, now)).toBe(
      now.getTime() + 25 * 60_000,
    );
  });
});
