import { describe, expect, it } from "vitest";
import { EMPTY_QUERY_OPERATORS } from "@/features/search/model/query-operators";
import { planSearchCommand } from "@/features/search/model/plan-search-command";
import type { TabInfo } from "@/shared/types";

function tab(id: number, extra: Partial<TabInfo> = {}): TabInfo {
  return {
    id,
    title: `Tab ${id}`,
    url: `https://example.com/${id}`,
    favIconUrl: "",
    windowId: 1,
    active: false,
    ...extra,
  };
}

const items = [
  { kind: "tab" as const, data: tab(1) },
  { kind: "tab" as const, data: tab(2) },
];

describe("planSearchCommand", () => {
  it("closes only the selected tab when the query has no filter", () => {
    expect(
      planSearchCommand({
        command: { name: "close", arg: "" },
        items,
        selected: items[0],
        current: tab(9, { active: true }),
        rest: "",
        operators: EMPTY_QUERY_OPERATORS,
      }),
    ).toEqual({ type: "close", tabIds: [1], confirm: false });
  });

  it("closes every match when the query filters", () => {
    expect(
      planSearchCommand({
        command: { name: "close", arg: "" },
        items,
        selected: items[0],
        current: undefined,
        rest: "example",
        operators: EMPTY_QUERY_OPERATORS,
      }),
    ).toEqual({ type: "close", tabIds: [1, 2], confirm: true });
  });

  it("rejects a timer with no time", () => {
    expect(
      planSearchCommand({
        command: { name: "timer", arg: "" },
        items,
        selected: items[0],
        current: undefined,
        rest: "",
        operators: EMPTY_QUERY_OPERATORS,
      }).type,
    ).toBe("error");
  });

  it("closes every match when an operator is active, even with no leftover text", () => {
    expect(
      planSearchCommand({
        command: { name: "close", arg: "" },
        items,
        selected: items[0],
        current: undefined,
        rest: "",
        operators: { ...EMPTY_QUERY_OPERATORS, status: "green" },
      }),
    ).toEqual({ type: "close", tabIds: [1, 2], confirm: true });
  });

  it("closes extras of the same page, even with no typed filter", () => {
    const copies = [
      { kind: "tab" as const, data: tab(1, { url: "https://example.com/a", active: true }) },
      { kind: "tab" as const, data: tab(2, { url: "https://example.com/a#note" }) },
      { kind: "tab" as const, data: tab(3, { url: "https://example.com/b" }) },
    ];
    expect(
      planSearchCommand({
        command: { name: "dedupe", arg: "" },
        items: copies,
        selected: copies[0],
        current: copies[0]?.data,
        rest: "",
        operators: EMPTY_QUERY_OPERATORS,
      }),
    ).toEqual({ type: "dedupe", tabIds: [2], confirm: false });
  });
});
