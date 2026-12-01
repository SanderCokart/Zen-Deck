import { describe, expect, it } from "vitest";
import { MAX_TIMER_MS } from "@/features/timers/model/timer";
import {
  CUSTOM_TODO_TITLE_MAX_LENGTH,
  CUSTOM_TODOS_STORAGE_KEY,
  cleanCustomTodoTitle,
  createCustomTodo,
  customTodoAlarmName,
  customTodoIdFromAlarm,
  deleteCustomTodo,
  finishCustomTodoTimer,
  parseCustomTodos,
  renameCustomTodo,
  reorderCustomTodos,
  setCustomTodoStatus,
  setCustomTodoTimer,
  timerAlarmChanges,
  type CustomTodo,
} from "@/features/todos/model/custom-todo";

const NOW = 1_700_000_000_000;

function todo(id: string, overrides: Partial<CustomTodo> = {}): CustomTodo {
  return { id, title: `Todo ${id}`, createdAt: NOW, ...overrides };
}

describe("custom todo constants", () => {
  it("stores custom todos under customTodos with a 200 character title limit", () => {
    expect(CUSTOM_TODOS_STORAGE_KEY).toBe("customTodos");
    expect(CUSTOM_TODO_TITLE_MAX_LENGTH).toBe(200);
  });
});

describe("parseCustomTodos", () => {
  it("reads anything that is not an array as no todos", () => {
    expect(parseCustomTodos(undefined)).toEqual([]);
    expect(parseCustomTodos(null)).toEqual([]);
    expect(parseCustomTodos("todos")).toEqual([]);
    expect(parseCustomTodos({ id: "a", title: "A", createdAt: NOW })).toEqual([]);
  });

  it("keeps valid entries, with or without a timer", () => {
    const stored = [
      todo("a"),
      todo("b", { endAt: NOW + 60_000, repeat: { kind: "interval", ms: 60_000 } }),
    ];
    expect(parseCustomTodos(stored)).toEqual(stored);
  });

  it("drops unreadable entries without throwing", () => {
    const valid = todo("ok");
    expect(
      parseCustomTodos([
        null,
        "todo",
        42,
        { title: "No id", createdAt: NOW },
        { id: "no-title", createdAt: NOW },
        { id: "no-created", title: "No createdAt" },
        { id: 7, title: "Numeric id", createdAt: NOW },
        { id: "bad-created", title: "Bad", createdAt: "yesterday" },
        { id: "bad-end", title: "Bad end", createdAt: NOW, endAt: "soon" },
        { id: "", title: "Empty id", createdAt: NOW },
        { id: "empty-title", title: "", createdAt: NOW },
        valid,
      ]),
    ).toEqual([valid]);
  });
});

describe("cleanCustomTodoTitle", () => {
  it("trims whitespace", () => {
    expect(cleanCustomTodoTitle("  Buy milk \n")).toBe("Buy milk");
  });

  it("returns an empty string for a blank title", () => {
    expect(cleanCustomTodoTitle("   ")).toBe("");
    expect(cleanCustomTodoTitle("")).toBe("");
  });

  it("truncates to 200 characters", () => {
    expect(cleanCustomTodoTitle("x".repeat(250))).toBe("x".repeat(200));
    expect(cleanCustomTodoTitle("y".repeat(200))).toHaveLength(200);
  });
});

describe("createCustomTodo", () => {
  it("creates a todo with the cleaned title and no timer", () => {
    const created = createCustomTodo("  Write report  ", "id-1", NOW);
    expect(created).toEqual({ id: "id-1", title: "Write report", createdAt: NOW });
    expect(created).not.toHaveProperty("endAt");
  });

  it("returns null for a blank title", () => {
    expect(createCustomTodo("   ", "id-1", NOW)).toBeNull();
  });
});

describe("renameCustomTodo", () => {
  it("gives the matching todo the cleaned title without mutating the input", () => {
    const todos = [todo("a"), todo("b")];
    const before = structuredClone(todos);
    const renamed = renameCustomTodo(todos, "b", "  New name ");
    expect(renamed).toEqual([todo("a"), todo("b", { title: "New name" })]);
    expect(renamed).not.toBe(todos);
    expect(todos).toEqual(before);
  });

  it("leaves the list unchanged for a blank title or an unknown id", () => {
    const todos = [todo("a")];
    expect(renameCustomTodo(todos, "a", "   ")).toEqual(todos);
    expect(renameCustomTodo(todos, "missing", "Name")).toEqual(todos);
  });
});

describe("setCustomTodoTimer", () => {
  it("sets an end time on the matching todo without mutating the input", () => {
    const todos = [todo("a"), todo("b")];
    const before = structuredClone(todos);
    const endAt = NOW + 25 * 60_000;
    expect(setCustomTodoTimer(todos, "a", endAt, NOW)).toEqual([todo("a", { endAt }), todo("b")]);
    expect(todos).toEqual(before);
  });

  it("removes the timer when the end time is undefined", () => {
    const todos = [todo("a", { endAt: NOW + 60_000, repeat: { kind: "interval", ms: 60_000 } })];
    const [cleared] = setCustomTodoTimer(todos, "a", undefined, NOW);
    expect(cleared?.endAt).toBeUndefined();
    expect(cleared).not.toHaveProperty("repeat");
    expect(cleared).toEqual(todo("a"));
  });

  it("stores a repeating schedule with the timer", () => {
    const todos = [todo("a")];
    const endAt = NOW + 25 * 60_000;
    const repeat = { kind: "interval" as const, ms: 25 * 60_000 };
    expect(setCustomTodoTimer(todos, "a", endAt, NOW, repeat)).toEqual([
      todo("a", { endAt, repeat }),
    ]);
  });

  it("accepts an end time exactly 31 days away", () => {
    const todos = [todo("a")];
    expect(setCustomTodoTimer(todos, "a", NOW + MAX_TIMER_MS, NOW)).toEqual([
      todo("a", { endAt: NOW + MAX_TIMER_MS }),
    ]);
  });

  it("ignores an end time that is not in the future or too far away", () => {
    const todos = [todo("a", { endAt: NOW + 60_000 })];
    expect(setCustomTodoTimer(todos, "a", NOW, NOW)).toEqual(todos);
    expect(setCustomTodoTimer(todos, "a", NOW - 1, NOW)).toEqual(todos);
    expect(setCustomTodoTimer(todos, "a", NOW + MAX_TIMER_MS + 1, NOW)).toEqual(todos);
    expect(setCustomTodoTimer(todos, "a", Number.NaN, NOW)).toEqual(todos);
  });

  it("leaves the list unchanged for an unknown id", () => {
    const todos = [todo("a")];
    expect(setCustomTodoTimer(todos, "missing", NOW + 60_000, NOW)).toEqual(todos);
  });
});

describe("deleteCustomTodo", () => {
  it("removes the todo with that id", () => {
    expect(deleteCustomTodo([todo("a"), todo("b")], "a")).toEqual([todo("b")]);
  });

  it("keeps every todo for an unknown id", () => {
    const todos = [todo("a"), todo("b")];
    expect(deleteCustomTodo(todos, "missing")).toEqual(todos);
  });
});

describe("finishCustomTodoTimer", () => {
  it("removes only the timer of the matching todo", () => {
    const todos = [todo("a", { endAt: NOW }), todo("b", { endAt: NOW + 60_000 })];
    const finished = finishCustomTodoTimer(todos, "a");
    expect(finished).toEqual([todo("a"), todo("b", { endAt: NOW + 60_000 })]);
    expect(finished[0]?.endAt).toBeUndefined();
  });
});

describe("custom todo alarm names", () => {
  it("prefixes the todo id", () => {
    expect(customTodoAlarmName("abc")).toBe("custom-todo-timer:abc");
  });

  it("reads the id back from its alarm name", () => {
    expect(customTodoIdFromAlarm(customTodoAlarmName("abc"))).toBe("abc");
    expect(customTodoIdFromAlarm("custom-todo-timer:with:colon")).toBe("with:colon");
  });

  it("returns null for other alarms and for an empty id", () => {
    expect(customTodoIdFromAlarm("tab-timer:5")).toBeNull();
    expect(customTodoIdFromAlarm("something-else")).toBeNull();
    expect(customTodoIdFromAlarm("custom-todo-timer:")).toBeNull();
    expect(customTodoIdFromAlarm("")).toBeNull();
  });
});

describe("timerAlarmChanges", () => {
  it("arms new and changed timers and clears removed ones", () => {
    const previous = [
      todo("same", { endAt: NOW + 1000 }),
      todo("changed", { endAt: NOW + 2000 }),
      todo("removed", { endAt: NOW + 3000 }),
      todo("deleted", { endAt: NOW + 4000 }),
      todo("added"),
    ];
    const next = [
      todo("same", { endAt: NOW + 1000 }),
      todo("changed", { endAt: NOW + 5000 }),
      todo("removed"),
      todo("added", { endAt: NOW + 6000 }),
      todo("brand-new", { endAt: NOW + 7000 }),
    ];
    const changes = timerAlarmChanges(previous, next);
    expect(changes.arm).toEqual(
      expect.arrayContaining([
        { id: "changed", endAt: NOW + 5000 },
        { id: "added", endAt: NOW + 6000 },
        { id: "brand-new", endAt: NOW + 7000 },
      ]),
    );
    expect(changes.arm).toHaveLength(3);
    expect([...changes.clear].sort()).toEqual(["deleted", "removed"]);
  });

  it("changes nothing when the timers are the same", () => {
    const todos = [todo("a", { endAt: NOW + 1000 }), todo("b")];
    expect(timerAlarmChanges(todos, structuredClone(todos))).toEqual({ arm: [], clear: [] });
  });

  it("does not clear a deleted todo that had no timer", () => {
    expect(timerAlarmChanges([todo("a")], [])).toEqual({ arm: [], clear: [] });
  });
});

describe("setCustomTodoStatus", () => {
  it("sets and clears the status color of the matching todo only", () => {
    const list = [todo("a"), todo("b")];
    const red = setCustomTodoStatus(list, "a", "red");
    expect(red.map((entry) => entry.status)).toEqual(["red", undefined]);
    expect(list[0]!.status).toBeUndefined();
    expect("status" in setCustomTodoStatus(red, "a", "none")[0]!).toBe(false);
  });

  it("keeps a stored status and drops an unknown one", () => {
    expect(parseCustomTodos([todo("a", { status: "green" })])[0]!.status).toBe("green");
    expect(parseCustomTodos([{ ...todo("a"), status: "blue" }])).toEqual([]);
  });
});

describe("reorderCustomTodos", () => {
  it("follows the given order and keeps todos it leaves out at the end", () => {
    const list = [todo("a"), todo("b"), todo("c"), todo("d")];
    expect(reorderCustomTodos(list, ["c", "a"]).map((entry) => entry.id)).toEqual([
      "c",
      "a",
      "b",
      "d",
    ]);
  });
});
