import { describe, expect, it } from "vitest";
import * as v from "valibot";
import { createTabLabelStore, normalizeTabLabel } from "./tab-labels";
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

const docs = { id: 4, url: "https://docs.example", title: "Docs" };

function labels() {
  return createTabLabelStore(
    createTabValues("labels", v.string(), {
      storage: memoryStorage(),
      lookupTab: async () => docs,
    }),
  );
}

describe("normalizeTabLabel", () => {
  it("collapses whitespace", () => {
    expect(normalizeTabLabel("  Docs   home  ")).toBe("Docs home");
  });
});

describe("createTabLabelStore", () => {
  it("stores a trimmed name under the live tab id", async () => {
    const store = labels();
    await store.set(4, "  Handbook  ");
    await expect(store.get([4])).resolves.toEqual([{ tabId: 4, value: "Handbook" }]);
  });

  it("forgets the name when the label is empty", async () => {
    const store = labels();
    await store.set(4, "Handbook");
    await expect(store.set(4, "   ")).resolves.toBeUndefined();
    await expect(store.get([4])).resolves.toEqual([]);
  });
});
