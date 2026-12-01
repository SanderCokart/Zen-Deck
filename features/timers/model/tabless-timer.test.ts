import { describe, expect, it } from "vitest";
import {
  cleanTablessTimerTitle,
  createTablessTimer,
  parseTablessTimers,
  removeTablessTimer,
  sortTablessTimers,
  tablessAlarmChanges,
  tablessTimerAlarmName,
  tablessTimerIdFromAlarm,
  type TablessTimer,
} from "@/features/timers/model/tabless-timer";

const NOW = Date.UTC(2026, 11, 1, 12, 0, 0);
const MINUTE = 60_000;

function timer(id: string, endAt: number): TablessTimer {
  return { id, title: id, createdAt: NOW, endAt };
}

describe("createTablessTimer", () => {
  it("keeps a cleaned title and the end time", () => {
    expect(createTablessTimer("  Call   Sam ", NOW + 20 * MINUTE, "a", NOW)).toEqual({
      id: "a",
      title: "Call Sam",
      createdAt: NOW,
      endAt: NOW + 20 * MINUTE,
    });
  });

  it("refuses a blank title", () => {
    expect(createTablessTimer("   ", NOW + MINUTE, "a", NOW)).toBeNull();
  });

  it("refuses an end that is past or beyond the limit", () => {
    expect(createTablessTimer("x", NOW - MINUTE, "a", NOW)).toBeNull();
    expect(createTablessTimer("x", NOW + 40 * 24 * 60 * MINUTE, "a", NOW)).toBeNull();
  });

  it("keeps a repeat when given one", () => {
    const repeat = { kind: "interval" as const, ms: 30 * MINUTE };
    expect(createTablessTimer("Stretch", NOW + 30 * MINUTE, "a", NOW, repeat)?.repeat).toEqual(
      repeat,
    );
  });
});

describe("parseTablessTimers", () => {
  it("drops entries that do not parse and keeps the rest", () => {
    const good = timer("a", NOW + MINUTE);
    expect(parseTablessTimers([good, { id: "", title: "x" }, "nope"])).toEqual([good]);
  });

  it("returns an empty list for anything that is not an array", () => {
    expect(parseTablessTimers(undefined)).toEqual([]);
    expect(parseTablessTimers({})).toEqual([]);
  });
});

describe("list helpers", () => {
  it("sorts soonest first without changing the input", () => {
    const list = [timer("late", NOW + 3 * MINUTE), timer("soon", NOW + MINUTE)];
    expect(sortTablessTimers(list).map((t) => t.id)).toEqual(["soon", "late"]);
    expect(list.map((t) => t.id)).toEqual(["late", "soon"]);
  });

  it("removes one timer by ID", () => {
    const list = [timer("a", NOW + MINUTE), timer("b", NOW + MINUTE)];
    expect(removeTablessTimer(list, "a").map((t) => t.id)).toEqual(["b"]);
  });
});

describe("alarm names", () => {
  it("round-trips an ID and rejects other alarms", () => {
    expect(tablessTimerIdFromAlarm(tablessTimerAlarmName("abc"))).toBe("abc");
    expect(tablessTimerIdFromAlarm("tab-timer:4")).toBeNull();
    expect(tablessTimerIdFromAlarm("tabless-timer:")).toBeNull();
  });
});

describe("tablessAlarmChanges", () => {
  it("arms new and moved timers and clears removed ones", () => {
    const previous = [
      timer("kept", NOW + MINUTE),
      timer("moved", NOW + MINUTE),
      timer("gone", NOW),
    ];
    const next = [timer("kept", NOW + MINUTE), timer("moved", NOW + 2 * MINUTE), timer("new", NOW)];
    expect(tablessAlarmChanges(previous, next)).toEqual({
      arm: [
        { id: "moved", endAt: NOW + 2 * MINUTE },
        { id: "new", endAt: NOW },
      ],
      clear: ["gone"],
    });
  });

  it("does nothing when nothing changed", () => {
    const list = [timer("a", NOW + MINUTE)];
    expect(tablessAlarmChanges(list, list)).toEqual({ arm: [], clear: [] });
  });
});

describe("cleanTablessTimerTitle", () => {
  it("collapses whitespace and caps the length", () => {
    expect(cleanTablessTimerTitle(" a \n b ")).toBe("a b");
    expect(cleanTablessTimerTitle("x".repeat(500))).toHaveLength(200);
  });
});
