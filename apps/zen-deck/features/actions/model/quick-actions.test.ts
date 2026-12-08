import { describe, expect, it } from "vitest";
import {
  addCustomQuickAction,
  builtinActionVisible,
  commandAvailable,
  createCustomQuickAction,
  DEFAULT_QUICK_ACTIONS,
  parseQuickActions,
  removeCustomQuickAction,
  reorderCustomQuickActions,
  resolveQuickAction,
  setBuiltinEnabled,
  updateCustomQuickAction,
  visibleCustomActions,
} from "@/features/actions/model/quick-actions";

describe("parseQuickActions", () => {
  it("uses the defaults when storage is empty", () => {
    expect(parseQuickActions(undefined)).toEqual(DEFAULT_QUICK_ACTIONS);
    expect(parseQuickActions(null)).toEqual(DEFAULT_QUICK_ACTIONS);
    expect(parseQuickActions({ builtins: { todo: false }, custom: "nope" })).toEqual({
      ...DEFAULT_QUICK_ACTIONS,
      builtins: { ...DEFAULT_QUICK_ACTIONS.builtins, todo: false },
    });
  });

  it("drops leftover commands that now have a built-in key", () => {
    const parsed = parseQuickActions({
      custom: [
        {
          id: "keep",
          title: "Soon",
          tooltip: "",
          iconId: "clock",
          command: { type: "setTimer", when: "30 minutes" },
        },
        {
          id: "todo",
          title: "Todo",
          tooltip: "",
          iconId: "check",
          command: { type: "toggleTodo" },
        },
        {
          id: "copy",
          title: "Copy",
          tooltip: "",
          iconId: "copy",
          command: { type: "copyLink" },
        },
        {
          id: "clear",
          title: "Clear",
          tooltip: "",
          iconId: "timer",
          command: { type: "clearTimer" },
        },
      ],
    });
    expect(parsed.custom.map((action) => action.id)).toEqual(["keep"]);
  });

  it("drops duplicate ids and unknown icons", () => {
    const parsed = parseQuickActions({
      custom: [
        {
          id: "a",
          title: "Soon",
          tooltip: "",
          iconId: "not-an-icon",
          command: { type: "setTimer", when: "30 minutes" },
        },
        {
          id: "a",
          title: "Later",
          tooltip: "",
          iconId: "moon",
          command: { type: "closeTab" },
        },
      ],
    });
    expect(parsed.custom).toEqual([
      {
        id: "a",
        title: "Soon",
        tooltip: "",
        iconId: "clock",
        command: { type: "setTimer", when: "30 minutes" },
      },
    ]);
  });
});

describe("builtin and custom visibility", () => {
  it("hides a builtin when its own switch or the feature flag is off", () => {
    const flags = { todos: true, copyLink: true, timers: true, statusColors: true, tags: true };
    expect(builtinActionVisible(DEFAULT_QUICK_ACTIONS, "reload", flags)).toBe(false);
    expect(builtinActionVisible(DEFAULT_QUICK_ACTIONS, "todo", flags)).toBe(true);
    expect(
      builtinActionVisible(setBuiltinEnabled(DEFAULT_QUICK_ACTIONS, "todo", false), "todo", flags),
    ).toBe(false);
    expect(builtinActionVisible(DEFAULT_QUICK_ACTIONS, "todo", { ...flags, todos: false })).toBe(
      false,
    );
  });

  it("keeps custom actions whose command the flags still allow", () => {
    const config = {
      ...DEFAULT_QUICK_ACTIONS,
      custom: [
        {
          id: "t",
          title: "Soon",
          tooltip: "",
          iconId: "clock",
          command: { type: "setTimer" as const, when: "30 minutes" },
        },
        {
          id: "c",
          title: "Close",
          tooltip: "",
          iconId: "x",
          command: { type: "closeTab" as const },
        },
      ],
    };
    expect(visibleCustomActions(config, { timers: false }).map((action) => action.id)).toEqual([
      "c",
    ]);
    expect(commandAvailable({ type: "closeTab" }, { timers: false })).toBe(true);
  });

  it("hides a tag preset whose tag is gone, or when tags are off", () => {
    const config = {
      ...DEFAULT_QUICK_ACTIONS,
      custom: [
        {
          id: "bug",
          title: "Bug",
          tooltip: "",
          iconId: "tag",
          command: { type: "toggleTag" as const, tagId: "bug" },
        },
      ],
    };
    expect(visibleCustomActions(config, { tags: true }, new Set(["bug"])).map((a) => a.id)).toEqual(
      ["bug"],
    );
    expect(visibleCustomActions(config, { tags: true }, new Set(["other"]))).toEqual([]);
    expect(visibleCustomActions(config, { tags: false }, new Set(["bug"]))).toEqual([]);
  });
});

describe("resolveQuickAction", () => {
  it("parses timer phrases the popup already accepts", () => {
    const now = new Date("2026-03-10T12:00:00");
    expect(resolveQuickAction({ type: "setTimer", when: "30 minutes" }, now)).toEqual({
      type: "setTimer",
      endAt: now.getTime() + 30 * 60_000,
    });
    const tomorrow = resolveQuickAction({ type: "setTimer", when: "tomorrow at 7 am" }, now);
    expect(tomorrow).toEqual({
      type: "setTimer",
      endAt: new Date(2026, 2, 11, 7, 0, 0, 0).getTime(),
    });
  });

  it("rejects a timer phrase it cannot read", () => {
    expect(resolveQuickAction({ type: "setTimer", when: "not a time" })).toEqual({
      type: "invalidTimer",
    });
  });

  it("passes through the other commands", () => {
    expect(resolveQuickAction({ type: "toggleTag", tagId: "bug" })).toEqual({
      type: "toggleTag",
      tagId: "bug",
    });
    expect(resolveQuickAction({ type: "setStatus", light: "red" })).toEqual({
      type: "setStatus",
      light: "red",
    });
  });
});

describe("custom list edits", () => {
  it("adds, patches and removes a row", () => {
    const added = addCustomQuickAction(DEFAULT_QUICK_ACTIONS);
    expect(added.custom).toHaveLength(1);
    const id = added.custom[0]?.id ?? "";
    const renamed = updateCustomQuickAction(added, id, { title: "  Tomorrow 7  " });
    expect(renamed.custom[0]?.title).toBe("Tomorrow 7");
    expect(removeCustomQuickAction(renamed, id).custom).toEqual([]);
  });

  it("keeps the previous timer phrase when When is cleared", () => {
    const action = createCustomQuickAction(() => "id");
    const next = updateCustomQuickAction({ ...DEFAULT_QUICK_ACTIONS, custom: [action] }, "id", {
      command: { type: "setTimer", when: "   " },
    });
    expect(next.custom[0]?.command).toEqual({ type: "setTimer", when: "30 minutes" });
  });

  it("keeps a blank title as the previous one", () => {
    const action = createCustomQuickAction(() => "id");
    const next = updateCustomQuickAction({ ...DEFAULT_QUICK_ACTIONS, custom: [action] }, "id", {
      title: "   ",
    });
    expect(next.custom[0]?.title).toBe(action.title);
  });

  it("moves a custom key in the list", () => {
    const first = createCustomQuickAction(() => "a");
    const second = createCustomQuickAction(() => "b");
    const config = { ...DEFAULT_QUICK_ACTIONS, custom: [first, second] };
    expect(reorderCustomQuickActions(config, 1, 0).custom.map((action) => action.id)).toEqual([
      "b",
      "a",
    ]);
    expect(reorderCustomQuickActions(config, 0, 3)).toBe(config);
  });
});
