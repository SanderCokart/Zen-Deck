import { describe, expect, it } from "vitest";
import * as v from "valibot";
import {
  createTabValueHub,
  createTabValues,
  migrateTabValuesToDeckIds,
  rematchStoredTabValues,
  type LiveTab,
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
  };
}

const tabs = {
  docs: { id: 1, url: "https://docs.example", title: "Docs" },
  mail: { id: 2, url: "https://mail.example", title: "Mail" },
  otherDocs: { id: 3, url: "https://docs.example", title: "Docs copy" },
} as const satisfies Record<string, LiveTab>;

describe("createTabValues", () => {
  it("stores a parsed value under the live tab id", async () => {
    const values = createTabValues("todos", v.string(), {
      storage: memoryStorage(),
      lookupTab: async () => tabs.docs,
    });

    await values.set(1, "buy milk");

    await expect(values.get([1, 2])).resolves.toEqual([{ tabId: 1, value: "buy milk" }]);
  });

  it("drops a value the schema rejects", async () => {
    const storage = memoryStorage({
      "tabValues:todos": { "1": { url: tabs.docs.url, title: tabs.docs.title, value: 12 } },
    });
    const values = createTabValues("todos", v.string(), { storage });

    await expect(values.get([1])).resolves.toEqual([]);
  });

  it("forgets a closed tab", async () => {
    const values = createTabValues("todos", v.string(), {
      storage: memoryStorage(),
      lookupTab: async () => tabs.docs,
    });
    await values.set(1, "buy milk");

    await values.forget(1);

    await expect(values.get([1])).resolves.toEqual([]);
    await expect(values.entries()).resolves.toEqual([]);
  });

  it("rejects an unusable tab id", async () => {
    const values = createTabValues("todos", v.string(), { storage: memoryStorage() });
    await expect(values.set(-1, "nope")).rejects.toThrow("Invalid tab ID.");
  });

  it("stores under the Deck id and still reads by Chrome id", async () => {
    const storage = memoryStorage();
    const values = createTabValues("todos", v.string(), {
      storage,
      lookupTab: async () => tabs.docs,
      listDeckTabs: async () => [
        { id: "deck-docs", browserTabId: 1, url: tabs.docs.url, title: tabs.docs.title },
      ],
    });
    await values.set(1, "buy milk");
    expect(storage.data["tabValues:todos"]).toEqual({
      "deck-docs": { url: tabs.docs.url, title: tabs.docs.title, value: "buy milk" },
    });
    await expect(values.get([1])).resolves.toEqual([{ tabId: 1, value: "buy milk" }]);
    await values.forgetDeck(["deck-docs"]);
    await expect(values.get([1])).resolves.toEqual([]);
  });
});

describe("migrateTabValuesToDeckIds", () => {
  it("rewrites a Chrome-id key onto the matching Deck row", () => {
    expect(
      migrateTabValuesToDeckIds(
        { "1": { url: tabs.docs.url, title: tabs.docs.title, value: "docs-todo" } },
        [{ id: "deck-docs", browserTabId: 1, url: tabs.docs.url, title: tabs.docs.title }],
      ),
    ).toEqual({
      "deck-docs": { url: tabs.docs.url, title: tabs.docs.title, value: "docs-todo" },
    });
  });

  it("matches leftover Chrome keys by url when the live id changed", () => {
    expect(
      migrateTabValuesToDeckIds(
        { "10": { url: tabs.mail.url, title: tabs.mail.title, value: "mail-todo" } },
        [{ id: "deck-mail", url: tabs.mail.url, title: tabs.mail.title }],
      ),
    ).toEqual({
      "deck-mail": { url: tabs.mail.url, title: tabs.mail.title, value: "mail-todo" },
    });
  });
});

describe("rematchStoredTabValues", () => {
  const stored = {
    "10": { url: tabs.docs.url, title: tabs.docs.title, value: "docs-todo" },
    "11": { url: tabs.mail.url, title: tabs.mail.title, value: "mail-todo" },
  };

  it("keeps a row whose tab id is still open", () => {
    expect(
      rematchStoredTabValues(stored, [
        { id: 10, url: "https://docs.example/new", title: "Docs now" },
        { id: 11, url: tabs.mail.url, title: tabs.mail.title },
      ]),
    ).toEqual({
      "10": { url: "https://docs.example/new", title: "Docs now", value: "docs-todo" },
      "11": { url: tabs.mail.url, title: tabs.mail.title, value: "mail-todo" },
    });
  });

  it("rebinds a leftover row by url after a restart", () => {
    expect(rematchStoredTabValues(stored, [tabs.docs, tabs.mail])).toEqual({
      "1": { url: tabs.docs.url, title: tabs.docs.title, value: "docs-todo" },
      "2": { url: tabs.mail.url, title: tabs.mail.title, value: "mail-todo" },
    });
  });

  it("rebinds by title when the url no longer matches", () => {
    expect(
      rematchStoredTabValues(
        { "10": { url: "https://old.example", title: "Docs", value: "docs-todo" } },
        [tabs.docs],
      ),
    ).toEqual({
      "1": { url: tabs.docs.url, title: tabs.docs.title, value: "docs-todo" },
    });
  });

  it("prefers url over title when both could match different tabs", () => {
    expect(
      rematchStoredTabValues(
        { "10": { url: tabs.mail.url, title: tabs.docs.title, value: "mail-todo" } },
        [tabs.docs, tabs.mail],
      ),
    ).toEqual({
      "2": { url: tabs.mail.url, title: tabs.mail.title, value: "mail-todo" },
    });
  });

  it("leaves Deck-keyed rows in place", () => {
    expect(
      rematchStoredTabValues(
        { "deck-docs": { url: tabs.docs.url, title: tabs.docs.title, value: "docs-todo" } },
        [tabs.mail],
      ),
    ).toEqual({
      "deck-docs": { url: tabs.docs.url, title: tabs.docs.title, value: "docs-todo" },
    });
  });

  it("gives duplicate urls to leftovers in store order", () => {
    expect(
      rematchStoredTabValues(
        {
          "10": { url: tabs.docs.url, title: "A", value: "first" },
          "11": { url: tabs.docs.url, title: "B", value: "second" },
        },
        [tabs.docs, tabs.otherDocs],
      ),
    ).toEqual({
      "1": { url: tabs.docs.url, title: tabs.docs.title, value: "first" },
      "3": { url: tabs.otherDocs.url, title: tabs.otherDocs.title, value: "second" },
    });
  });

  it("drops a row with no live tab", () => {
    expect(rematchStoredTabValues(stored, [tabs.docs])).toEqual({
      "1": { url: tabs.docs.url, title: tabs.docs.title, value: "docs-todo" },
    });
  });

  it("does not bind empty urls or titles together", () => {
    expect(
      rematchStoredTabValues(
        { "10": { url: "", title: "", value: "orphan" } },
        [{ id: 99, url: "", title: "" }],
      ),
    ).toEqual({});
  });
});

describe("createTabValueHub", () => {
  it("rematches every namespace from the live tab list", async () => {
    const storage = memoryStorage();
    const hub = createTabValueHub({
      storage,
      lookupTab: async (tabId) => (tabId === 10 ? { ...tabs.docs, id: 10 } : undefined),
      queryTabs: async () => [tabs.docs],
    });
    const todos = hub.of("todos", v.string());
    await todos.set(10, "buy milk");

    await hub.rematch();

    await expect(todos.get([1])).resolves.toEqual([{ tabId: 1, value: "buy milk" }]);
    await expect(todos.get([10])).resolves.toEqual([]);
  });

  it("forgets a closed tab in every namespace", async () => {
    const hub = createTabValueHub({
      storage: memoryStorage(),
      lookupTab: async () => tabs.docs,
    });
    const todos = hub.of("todos", v.string());
    const tags = hub.of("tags", v.array(v.string()));
    await todos.set(1, "buy milk");
    await tags.set(1, ["later"]);

    await hub.forget(1);

    await expect(todos.get([1])).resolves.toEqual([]);
    await expect(tags.get([1])).resolves.toEqual([]);
  });

  it("updates stored url and title when the live tab changes", async () => {
    const storage = memoryStorage();
    const hub = createTabValueHub({
      storage,
      lookupTab: async () => tabs.docs,
    });
    const todos = hub.of("todos", v.string());
    await todos.set(1, "buy milk");

    await hub.touch({ id: 1, url: "https://docs.example/later", title: "Later" });
    await hub.rematch([{ id: 50, url: "https://docs.example/later", title: "Later" }]);

    await expect(todos.get([50])).resolves.toEqual([{ tabId: 50, value: "buy milk" }]);
  });
});
