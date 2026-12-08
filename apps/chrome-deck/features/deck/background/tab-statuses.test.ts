import { describe, expect, it } from "vitest";
import * as v from "valibot";
import { TRAFFIC_LIGHTS } from "@browser-deck/deck/shared/messaging/protocol";
import { createTabStatusStore } from "./tab-statuses";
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

function statuses() {
  return createTabStatusStore(
    createTabValues("statuses", v.picklist(TRAFFIC_LIGHTS), {
      storage: memoryStorage(),
      lookupTab: async () => docs,
    }),
  );
}

describe("createTabStatusStore", () => {
  it("sets and changes a tab's colour", async () => {
    const store = statuses();
    await store.set(1, "red");
    await store.set(1, "green");
    await expect(store.get([1, 2])).resolves.toEqual([{ tabId: 1, light: "green" }]);
  });

  it("clears the colour with none", async () => {
    const store = statuses();
    await store.set(1, "orange");
    await store.set(1, "none");
    await expect(store.get([1])).resolves.toEqual([]);
  });
});
