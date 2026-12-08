import { describe, expect, it } from "vitest";
import {
  DECK_TAB_STORE_KEY,
  DECK_TAB_STORE_VERSION,
  createDeckTabStore,
  emptyDeckTabStore,
  parseDeckTabStore,
  type DeckTab,
  type DeckTabStore,
  type DeckTabStoreStorage,
} from "./store";

function memoryStorage(initial: Record<string, unknown> = {}): DeckTabStoreStorage & {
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

const tab = {
  id: "tab-docs",
  url: "https://docs.example",
  title: "Docs",
  favicon: "https://docs.example/favicon.ico",
  deckPinned: true,
  folderId: "folder-work",
  sortIndex: 0,
  browserTabId: 42,
  windowId: 1,
} as const satisfies DeckTab;

const folder = {
  id: "folder-work",
  name: "Work",
  parentId: "folder-root",
  sortIndex: 0,
  windowId: 1,
};

const store: DeckTabStore = {
  version: DECK_TAB_STORE_VERSION,
  windows: [{ windowId: 1, tabs: [tab], folders: [folder] }],
};

describe("parseDeckTabStore", () => {
  it("round-trips a valid tree", () => {
    expect(parseDeckTabStore(store)).toEqual(store);
  });

  it("returns an empty versioned store for missing or corrupt data", () => {
    expect(parseDeckTabStore(undefined)).toEqual(emptyDeckTabStore());
    expect(parseDeckTabStore(null)).toEqual(emptyDeckTabStore());
    expect(parseDeckTabStore({ version: 99, windows: [] })).toEqual(emptyDeckTabStore());
    expect(parseDeckTabStore({ version: DECK_TAB_STORE_VERSION, windows: "nope" })).toEqual(
      emptyDeckTabStore(),
    );
  });

  it("keeps a window and drops rows the schema rejects", () => {
    expect(
      parseDeckTabStore({
        version: DECK_TAB_STORE_VERSION,
        windows: [
          {
            windowId: 1,
            tabs: [tab, { id: "", url: "https://bad.example" }, { not: "a tab" }],
            folders: [folder, { id: "x" }],
          },
          { tabs: [], folders: [] },
        ],
      }),
    ).toEqual({
      version: DECK_TAB_STORE_VERSION,
      windows: [{ windowId: 1, tabs: [tab], folders: [folder] }],
    });
  });

  it("defaults deckPinned to false when omitted", () => {
    const { deckPinned: _drop, ...unpinned } = tab;
    expect(parseDeckTabStore({
      version: DECK_TAB_STORE_VERSION,
      windows: [{ windowId: 1, tabs: [unpinned], folders: [] }],
    }).windows[0]?.tabs[0]?.deckPinned).toBe(false);
  });
});

describe("createDeckTabStore", () => {
  it("saves and loads the same tree under the storage key", async () => {
    const storage = memoryStorage();
    const tabs = createDeckTabStore(storage);

    await tabs.save(store);

    expect(storage.data[DECK_TAB_STORE_KEY]).toEqual(store);
    await expect(tabs.load()).resolves.toEqual(store);
  });

  it("loads empty when storage is corrupt", async () => {
    const tabs = createDeckTabStore(memoryStorage({ [DECK_TAB_STORE_KEY]: { broken: true } }));
    await expect(tabs.load()).resolves.toEqual(emptyDeckTabStore());
  });
});
