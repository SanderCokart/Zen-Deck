import { describe, expect, it } from "vitest";
import * as v from "valibot";
import { createTabTagStore } from "./tab-tags";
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

function tags() {
  return createTabTagStore(
    createTabValues("tags", v.array(v.pipe(v.string(), v.minLength(1))), {
      storage: memoryStorage(),
      index: async () => ({ links: new Map([1, 2, 3, 4].map((id) => [`d${id}`, id])), tabs: [] }),
    }),
  );
}

describe("createTabTagStore", () => {
  it("saves a tab's tags without repeats, and clears an empty list", async () => {
    const store = tags();
    await store.set(1, ["a", "b", "a"]);
    await expect(store.get([1, 2])).resolves.toEqual([{ tabId: 1, tagIds: ["a", "b"] }]);
    await store.set(1, []);
    await expect(store.get([1])).resolves.toEqual([]);
  });

  it("takes a deleted tag off every stored tab", async () => {
    const store = tags();
    await store.set(1, ["a", "b"]);
    await store.set(2, ["a"]);
    await store.set(3, ["b"]);
    await store.removeTag("a");
    await expect(store.get([1, 2, 3])).resolves.toEqual([
      { tabId: 1, tagIds: ["b"] },
      { tabId: 3, tagIds: ["b"] },
    ]);
  });
});
