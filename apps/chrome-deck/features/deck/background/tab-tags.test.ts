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
  const docs: Record<number, { id: number; url: string; title: string }> = {
    1: { id: 1, url: "https://a.example", title: "A" },
    2: { id: 2, url: "https://b.example", title: "B" },
    3: { id: 3, url: "https://c.example", title: "C" },
  };
  return createTabTagStore(
    createTabValues("tags", v.array(v.pipe(v.string(), v.minLength(1))), {
      storage: memoryStorage(),
      lookupTab: async (id) => docs[id],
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
