/**
 * Persist the Deck tab tree in storage.local. The MV3 worker sleeps, so
 * this is the source of truth until C.2 links live Chrome tabs.
 */
import { DECK_TAB_STORE_KEY, parseDeckTabStore, type DeckTabStore } from "./schema";

export { DECK_TAB_STORE_KEY, DECK_TAB_STORE_VERSION, emptyDeckTabStore, parseDeckTabStore } from "./schema";
export type { DeckFolder, DeckTab, DeckTabStore, DeckWindowTree } from "./schema";

export type DeckTabStoreStorage = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
};

function defaultStorage(): DeckTabStoreStorage {
  return {
    async get(key) {
      return (await browser.storage.local.get(key))[key];
    },
    async set(key, value) {
      await browser.storage.local.set({ [key]: value });
    },
  };
}

export function createDeckTabStore(storage: DeckTabStoreStorage = defaultStorage()) {
  return {
    async load(): Promise<DeckTabStore> {
      return parseDeckTabStore(await storage.get(DECK_TAB_STORE_KEY));
    },
    async save(store: DeckTabStore): Promise<void> {
      await storage.set(DECK_TAB_STORE_KEY, parseDeckTabStore(store));
    },
  };
}
