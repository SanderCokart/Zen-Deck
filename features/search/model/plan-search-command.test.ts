import { describe, expect, it } from "vitest";
import { planSearchCommand } from "@/features/search/model/plan-search-command";
import type { SearchCommand } from "@/features/search/model/search-command";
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

function command(name: SearchCommand["name"], extra: Partial<SearchCommand> = {}): SearchCommand {
  return { name, arg: "", all: false, ...extra };
}

describe("planSearchCommand", () => {
  it("unloads the selected tab with >close", () => {
    expect(
      planSearchCommand({
        command: command("close"),
        items,
        selected: items[0],
        current: tab(9, { active: true }),
        rest: "",
      }),
    ).toEqual({ type: "close", tabIds: [1] });
  });

  it("deletes every match only when * is present", () => {
    expect(
      planSearchCommand({
        command: command("delete", { all: true, arg: "example" }),
        items,
        selected: items[0],
        current: undefined,
        rest: "example",
      }),
    ).toEqual({ type: "delete", tabIds: [1, 2] });
  });

  it("keeps a filtered delete on the selected match without *", () => {
    expect(
      planSearchCommand({
        command: command("delete", { arg: "example" }),
        items,
        selected: items[0],
        current: undefined,
        rest: "example",
      }),
    ).toEqual({ type: "delete", tabIds: [1] });
  });

  it("rejects a second star", () => {
    expect(
      planSearchCommand({
        command: command("close", { all: true, invalid: true }),
        items,
        selected: items[0],
        current: undefined,
        rest: "",
      }).type,
    ).toBe("error");
  });

  it("plans a tabless alarm from a phrase, without needing a tab", () => {
    const plan = planSearchCommand({
      command: command("alarm", { arg: "call Sam in 20m" }),
      items: [],
      selected: undefined,
      current: undefined,
      rest: "",
    });
    expect(plan).toMatchObject({ type: "alarm", title: "call Sam" });
    expect(plan.type === "alarm" && plan.endAt > Date.now()).toBe(true);
  });

  it("rejects an alarm with no time", () => {
    expect(
      planSearchCommand({
        command: command("alarm", { arg: "call Sam" }),
        items: [],
        selected: undefined,
        current: undefined,
        rest: "",
      }).type,
    ).toBe("error");
  });

  it("rejects a timer with no time", () => {
    expect(
      planSearchCommand({
        command: command("timer"),
        items,
        selected: items[0],
        current: undefined,
        rest: "",
      }).type,
    ).toBe("error");
  });

  it("opens matching tabs in list order when * is set", () => {
    expect(
      planSearchCommand({
        command: command("open", { all: true }),
        items,
        selected: items[0],
        current: undefined,
        rest: "",
      }),
    ).toEqual({ type: "open", tabIds: [1, 2] });
  });

  it("closes every match when * is present", () => {
    expect(
      planSearchCommand({
        command: command("close", { all: true }),
        items,
        selected: items[0],
        current: undefined,
        rest: "",
      }),
    ).toEqual({ type: "close", tabIds: [1, 2] });
  });

  it("leaves essentials out of a wildcard group", () => {
    const mixed = [
      { kind: "tab" as const, data: tab(1) },
      { kind: "tab" as const, data: tab(2, { essential: true, title: "Google" }) },
      { kind: "tab" as const, data: tab(3) },
    ];
    expect(
      planSearchCommand({
        command: command("group", { arg: "Google -- Google 2", all: true }),
        items: mixed,
        selected: mixed[0],
        current: undefined,
        rest: "Google",
      }),
    ).toEqual({ type: "group", tabIds: [1, 3], name: "Google 2" });
    expect(
      planSearchCommand({
        command: command("delete", { all: true }),
        items: mixed,
        selected: mixed[0],
        current: undefined,
        rest: "",
      }),
    ).toEqual({ type: "delete", tabIds: [1, 3] });
    expect(
      planSearchCommand({
        command: command("close", { all: true }),
        items: mixed,
        selected: mixed[0],
        current: undefined,
        rest: "",
      }),
    ).toEqual({ type: "close", tabIds: [1, 3] });
    expect(
      planSearchCommand({
        command: command("open", { all: true }),
        items: mixed,
        selected: mixed[0],
        current: undefined,
        rest: "",
      }),
    ).toEqual({ type: "open", tabIds: [1, 3] });
  });

  it("groups the selected tab, or every match with *", () => {
    expect(
      planSearchCommand({
        command: command("group", { arg: "Work" }),
        items,
        selected: items[0],
        current: undefined,
        rest: "",
      }),
    ).toEqual({ type: "group", tabIds: [1], name: "Work" });
    expect(
      planSearchCommand({
        command: command("group", { arg: "#123 -- Work", all: true }),
        items,
        selected: items[0],
        current: undefined,
        rest: "#123",
      }),
    ).toEqual({ type: "group", tabIds: [1, 2], name: "Work" });
  });

  it("rejects a group with no dest name", () => {
    expect(
      planSearchCommand({
        command: command("group"),
        items,
        selected: items[0],
        current: undefined,
        rest: "",
      }).type,
    ).toBe("error");
  });

  it("moves tabs into a named space", () => {
    expect(
      planSearchCommand({
        command: command("space", { arg: "Personal", all: true }),
        items,
        selected: items[0],
        current: undefined,
        rest: "",
      }),
    ).toEqual({ type: "space", tabIds: [1, 2], name: "Personal" });
  });

  it("reloads the selected tab", () => {
    expect(
      planSearchCommand({
        command: command("reload"),
        items,
        selected: items[0],
        current: undefined,
        rest: "",
      }),
    ).toEqual({ type: "reload", tabIds: [1] });
  });

  it("closes extras of the same page, even with no typed filter", () => {
    const copies = [
      { kind: "tab" as const, data: tab(1, { url: "https://example.com/a", active: true }) },
      { kind: "tab" as const, data: tab(2, { url: "https://example.com/a#note" }) },
      { kind: "tab" as const, data: tab(3, { url: "https://example.com/b" }) },
    ];
    expect(
      planSearchCommand({
        command: command("dedupe"),
        items: copies,
        selected: copies[0],
        current: copies[0]?.data,
        rest: "",
      }),
    ).toEqual({ type: "dedupe", tabIds: [2] });
  });
});
