import { describe, expect, it } from "vitest";
import * as v from "valibot";
import { TODO_STATUSES } from "@browser-deck/deck/shared/messaging/protocol";
import { createTabTodoStore } from "./tab-todos";
import { createTabValues, type TabValueStorage } from "./tab-values";

function memoryStorage(): TabValueStorage {
  const data: Record<string, unknown> = {};
  return {
    async get(key) {
      return data[key];
    },
    async set(key, value) {
      data[key] = value;
    },
  };
}

const docs = { id: 1, url: "https://docs.example", title: "Docs" };

function todos() {
  const schema = v.union([
    v.picklist(TODO_STATUSES),
    v.pipe(
      v.object({ status: v.picklist(TODO_STATUSES) }),
      v.transform((saved) => saved.status),
    ),
  ]);
  return createTabTodoStore(
    createTabValues("todos", schema, {
      storage: memoryStorage(),
      lookupTab: async () => docs,
    }),
  );
}

describe("createTabTodoStore", () => {
  it("marks a tab as todo", async () => {
    const store = todos();
    await store.set(1, "todo");
    await expect(store.get([1, 2])).resolves.toEqual([{ tabId: 1, status: "todo" }]);
  });

  it("forgets the todo when it is marked done", async () => {
    const store = todos();
    await store.set(1, "todo");
    await store.set(1, "none");
    await expect(store.get([1])).resolves.toEqual([]);
  });
});
