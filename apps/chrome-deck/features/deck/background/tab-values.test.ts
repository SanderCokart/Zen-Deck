import { describe, expect, it } from "vitest";
import * as v from "valibot";
import {
  createTabValueHub,
  createTabValues,
  moveLegacyTabValues,
  tabValuesStorageKey,
  type DeckTabIndex,
  type TabValueStorage,
} from "./tab-values";

function memoryStorage(initial: Record<string, unknown> = {}): TabValueStorage & {
  data: Record<string, unknown>;
} {
  const data = { ...initial };
  return {
    data,
    async get(key) {
      return data[key];
    },
    async set(key, value) {
      data[key] = value;
    },
    async remove(key) {
      delete data[key];
    },
  };
}

/** Deck tabs `docs` (loaded as Chrome tab 1), `mail` (tab 2) and `notes` (unloaded). */
function deck(links: Record<string, number> = { docs: 1, mail: 2 }) {
  const index: DeckTabIndex = {
    links: new Map(Object.entries(links)),
    tabs: [
      { id: "docs", url: "https://docs.example", title: "Docs" },
      { id: "mail", url: "https://mail.example", title: "Mail" },
      { id: "notes", url: "https://notes.example", title: "Notes" },
    ],
  };
  return { index: async () => index, set: (next: Record<string, number>) => (index.links = new Map(Object.entries(next))) };
}

describe("createTabValues", () => {
  it("keeps a value with the Deck tab, through unloading and a new Chrome tab", async () => {
    const tabs = deck();
    const storage = memoryStorage();
    const values = createTabValues("todos", v.string(), { storage, index: tabs.index });

    await values.set(1, "buy milk");
    expect(storage.data[tabValuesStorageKey("todos")]).toEqual({ docs: { value: "buy milk" } });

    tabs.set({ mail: 2 }); // docs unloaded
    await expect(values.get([1, 2])).resolves.toEqual([]);
    await expect(values.getByDeckIds(["docs"])).resolves.toEqual([{ deckId: "docs", value: "buy milk" }]);

    tabs.set({ docs: 9, mail: 2 }); // loaded again as Chrome tab 9
    await expect(values.get([9])).resolves.toEqual([{ tabId: 9, value: "buy milk" }]);
  });

  it("sets an unloaded tab by Deck id, and refuses a Chrome tab Deck does not have", async () => {
    const values = createTabValues("todos", v.string(), { storage: memoryStorage(), index: deck().index });
    await values.set("notes", "read");
    await expect(values.entries()).resolves.toEqual([{ deckId: "notes", value: "read" }]);
    await expect(values.set(77, "x")).rejects.toThrow("That tab is not in Chrome Deck.");
  });

  it("drops a value the schema rejects", async () => {
    const storage = memoryStorage({ [tabValuesStorageKey("todos")]: { docs: { value: 12 } } });
    const values = createTabValues("todos", v.string(), { storage, index: deck().index });
    await expect(values.get([1])).resolves.toEqual([]);
  });

  it("forgets a removed Deck tab", async () => {
    const values = createTabValues("todos", v.string(), { storage: memoryStorage(), index: deck().index });
    await values.set(1, "buy milk");
    await values.forget("docs");
    await expect(values.get([1])).resolves.toEqual([]);
  });

  it("moves values an older build saved by Chrome id, once", async () => {
    const storage = memoryStorage({
      "tabValues:todos": {
        "1": { url: "https://docs.example", title: "Docs", value: "a" },
        "55": { url: "https://notes.example", title: "", value: "b" },
        "56": { url: "https://gone.example", title: "Gone", value: "c" },
      },
    });
    const values = createTabValues("todos", v.string(), { storage, index: deck().index });
    await expect(values.entries()).resolves.toEqual([
      { deckId: "docs", tabId: 1, value: "a" },
      { deckId: "notes", value: "b" },
    ]);
    expect(storage.data["tabValues:todos"]).toBeUndefined();
  });
});

describe("moveLegacyTabValues", () => {
  const index: DeckTabIndex = {
    links: new Map([["docs", 1]]),
    tabs: [
      { id: "docs", url: "https://docs.example", title: "Docs" },
      { id: "copy", url: "https://docs.example", title: "Docs copy" },
      { id: "renamed", url: "https://new.example", title: "Plan" },
    ],
  };

  it("matches by Chrome id, then an unclaimed url, then title", () => {
    expect(
      moveLegacyTabValues(
        {
          "1": { url: "https://docs.example", title: "Docs", value: "a" },
          "2": { url: "https://docs.example", title: "Docs", value: "b" },
          "3": { url: "https://old.example", title: "Plan", value: "c" },
          "4": { url: "", title: "", value: "d" },
        },
        v.string(),
        index,
      ),
    ).toEqual({ docs: "a", copy: "b", renamed: "c" });
  });
});

describe("createTabValueHub", () => {
  it("forgets a removed Deck tab in every namespace", async () => {
    const storage = memoryStorage();
    const hub = createTabValueHub({ storage, index: deck().index });
    const todos = hub.of("todos", v.string());
    const tags = hub.of("tags", v.array(v.string()));
    await todos.set(1, "x");
    await tags.set(1, ["a"]);
    await hub.forget("docs");
    await expect(todos.entries()).resolves.toEqual([]);
    await expect(tags.entries()).resolves.toEqual([]);
  });
});
