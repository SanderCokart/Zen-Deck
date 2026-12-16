import { describe, expect, it } from "vitest";
import { planSearchCommand } from "./plan-search-command";
import type { SearchCommand } from "./search-command";
import type { TabInfo } from "../../../shared/types";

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

/** A Chrome Deck tab with no live tab in this window: its Deck id is its only handle. */
function unloadedTab(domId: string, extra: Partial<TabInfo> = {}): TabInfo {
  return {
    id: null,
    domId,
    deckOwned: true,
    loaded: false,
    title: `Tab ${domId}`,
    url: `https://example.com/${domId}`,
    favIconUrl: "",
    windowId: 1,
    active: false,
    ...extra,
  };
}

describe("planSearchCommand", () => {
  it("unloads the selected tab with >close", () => {
    expect(
      planSearchCommand({
        command: command("close"),
        items,
        selected: items[0],
        current: tab(9, { active: true }),
      }),
    ).toEqual({ type: "close", tabIds: [1], tabs: [items[0]!.data] });
  });

  it("deletes every match only when * is present", () => {
    expect(
      planSearchCommand({
        command: command("delete", { all: true, arg: "example" }),
        items,
        selected: items[0],
        current: undefined,
      }),
    ).toEqual({ type: "delete", tabIds: [1, 2], tabs: [items[0]!.data, items[1]!.data] });
  });

  it("keeps a filtered delete on the selected match without *", () => {
    expect(
      planSearchCommand({
        command: command("delete", { arg: "example" }),
        items,
        selected: items[0],
        current: undefined,
      }),
    ).toEqual({ type: "delete", tabIds: [1], tabs: [items[0]!.data] });
  });

  it("rejects a second star", () => {
    expect(
      planSearchCommand({
        command: command("close", { all: true, invalid: true }),
        items,
        selected: items[0],
        current: undefined,
      }).type,
    ).toBe("error");
  });

  it("plans a tabless alarm from a phrase, without needing a tab", () => {
    const plan = planSearchCommand({
      command: command("alarm", { arg: "call Sam in 20m" }),
      items: [],
      selected: undefined,
      current: undefined,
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
      }),
    ).toEqual({ type: "open", tabIds: [1, 2], tabs: [items[0]!.data, items[1]!.data] });
  });

  it("closes every match when * is present", () => {
    expect(
      planSearchCommand({
        command: command("close", { all: true }),
        items,
        selected: items[0],
        current: undefined,
      }),
    ).toEqual({ type: "close", tabIds: [1, 2], tabs: [items[0]!.data, items[1]!.data] });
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
      }),
    ).toEqual({
      type: "group",
      tabIds: [1, 3],
      tabs: [mixed[0]!.data, mixed[2]!.data],
      name: "Google 2",
    });
    expect(
      planSearchCommand({
        command: command("delete", { all: true }),
        items: mixed,
        selected: mixed[0],
        current: undefined,
      }),
    ).toEqual({ type: "delete", tabIds: [1, 3], tabs: [mixed[0]!.data, mixed[2]!.data] });
    expect(
      planSearchCommand({
        command: command("close", { all: true }),
        items: mixed,
        selected: mixed[0],
        current: undefined,
      }),
    ).toEqual({ type: "close", tabIds: [1, 3], tabs: [mixed[0]!.data, mixed[2]!.data] });
    expect(
      planSearchCommand({
        command: command("open", { all: true }),
        items: mixed,
        selected: mixed[0],
        current: undefined,
      }),
    ).toEqual({ type: "open", tabIds: [1, 3], tabs: [mixed[0]!.data, mixed[2]!.data] });
  });

  it("groups the selected tab, or every match with *", () => {
    expect(
      planSearchCommand({
        command: command("group", { arg: "Work" }),
        items,
        selected: items[0],
        current: undefined,
      }),
    ).toEqual({ type: "group", tabIds: [1], tabs: [items[0]!.data], name: "Work" });
    expect(
      planSearchCommand({
        command: command("group", { arg: "#123 -- Work", all: true }),
        items,
        selected: items[0],
        current: undefined,
      }),
    ).toEqual({
      type: "group",
      tabIds: [1, 2],
      tabs: [items[0]!.data, items[1]!.data],
      name: "Work",
    });
  });

  it("rejects a group with no dest name", () => {
    expect(
      planSearchCommand({
        command: command("group"),
        items,
        selected: items[0],
        current: undefined,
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
      }),
    ).toEqual({
      type: "space",
      tabIds: [1, 2],
      tabs: [items[0]!.data, items[1]!.data],
      name: "Personal",
    });
  });

  it("reloads the selected tab", () => {
    expect(
      planSearchCommand({
        command: command("reload"),
        items,
        selected: items[0],
        current: undefined,
      }),
    ).toEqual({ type: "reload", tabIds: [1], tabs: [items[0]!.data] });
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
      }),
    ).toEqual({ type: "dedupe", tabIds: [2], tabs: [copies[1]!.data] });
  });

  it("keeps unloaded Deck tabs as targets, with no browser id", () => {
    const parked = { kind: "tab" as const, data: unloadedTab("deck-1") };
    const mixed = [items[0]!, parked];
    expect(
      planSearchCommand({
        command: command("close", { all: true }),
        items: mixed,
        selected: mixed[0],
        current: undefined,
      }),
    ).toEqual({ type: "close", tabIds: [1], tabs: [items[0]!.data, parked.data] });
    expect(
      planSearchCommand({
        command: command("delete", { all: true }),
        items: mixed,
        selected: mixed[0],
        current: undefined,
      }),
    ).toEqual({ type: "delete", tabIds: [1], tabs: [items[0]!.data, parked.data] });
    expect(
      planSearchCommand({
        command: command("reload"),
        items: [parked],
        selected: parked,
        current: undefined,
      }),
    ).toEqual({ type: "reload", tabIds: [], tabs: [parked.data] });
  });

  it("sets timers and todos on an unloaded Deck tab by its Deck id", () => {
    const parked = { kind: "tab" as const, data: unloadedTab("deck-1") };
    const timer = planSearchCommand({
      command: command("timer", { arg: "20m" }),
      items: [parked],
      selected: parked,
      current: undefined,
    });
    expect(timer.type).toBe("timer");
    expect(timer).toMatchObject({ tabIds: [], tabs: [parked.data] });

    expect(
      planSearchCommand({
        command: command("todo"),
        items: [parked],
        selected: parked,
        current: undefined,
      }),
    ).toEqual({ type: "todo", tabIds: [], tabs: [parked.data], status: "todo" });
    expect(
      planSearchCommand({
        command: command("space", { arg: "Personal" }),
        items: [parked],
        selected: parked,
        current: undefined,
      }),
    ).toEqual({ type: "space", tabIds: [], tabs: [parked.data], name: "Personal" });
  });

  it("dedupes against an unloaded copy, closing the spare by Deck id", () => {
    const live = {
      kind: "tab" as const,
      data: tab(1, {
        url: "https://example.com/a",
        active: true,
        domId: "deck-1",
        deckOwned: true,
      }),
    };
    const parkedCopy = {
      kind: "tab" as const,
      data: unloadedTab("deck-2", { url: "https://example.com/a#note" }),
    };
    expect(
      planSearchCommand({
        command: command("dedupe"),
        items: [live, parkedCopy],
        selected: live,
        current: live.data,
      }),
    ).toEqual({ type: "dedupe", tabIds: [], tabs: [parkedCopy.data] });
  });
});
