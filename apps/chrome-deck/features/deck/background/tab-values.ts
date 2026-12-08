/**
 * Per-tab values for Chrome. Zen keeps these on the tab with
 * sessions.getTabValue; Chrome has no such API, tab IDs change across
 * restarts, and the service worker forgets memory when it sleeps.
 *
 * Each namespace is a `storage.local` map of Deck tab id → { url, title, value }.
 * Live writes still accept a Chrome tab id and resolve it to the Deck row.
 * Closing a Chrome tab keeps the row; deleting the Deck row forgets it.
 * Numeric keys from older builds migrate onto Deck ids by live Chrome id,
 * then URL, then title.
 */
import * as v from "valibot";
import { isUsableTabId } from "@browser-deck/deck/shared/types";

export type LiveTab = { id: number; url: string; title: string };

export type DeckTabKeyRef = {
  id: string;
  browserTabId?: number;
  url: string;
  title: string;
};

export type TabValueStorage = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
};

export type StoredTabValue<T> = { url: string; title: string; value: T };

export type TabValueRow<T> = {
  tabId?: number;
  deckTabId?: string;
  value: T;
};

export type TabValues<T> = {
  get(tabIds: number[]): Promise<{ tabId: number; value: T }[]>;
  set(tabId: number, value: T | undefined, tab?: LiveTab): Promise<void>;
  setDeck(deckTabId: string, value: T | undefined, meta?: Pick<LiveTab, "url" | "title">): Promise<void>;
  forget(tabId: number): Promise<void>;
  forgetDeck(ids: readonly string[]): Promise<void>;
  rematch(tabs: LiveTab[]): Promise<void>;
  touch(tab: LiveTab): Promise<void>;
  entries(): Promise<TabValueRow<T>[]>;
};

export type TabValueHub = {
  of<T>(namespace: string, schema: v.GenericSchema<unknown, T>): TabValues<T>;
  forget(tabId: number): Promise<void>;
  forgetDeck(ids: readonly string[]): Promise<void>;
  rematch(tabs?: LiveTab[]): Promise<void>;
  touch(tab: LiveTab): Promise<void>;
};

export type TabValueHubDeps = {
  storage?: TabValueStorage;
  lookupTab?: (tabId: number) => Promise<LiveTab | undefined>;
  queryTabs?: () => Promise<LiveTab[]>;
  listDeckTabs?: () => Promise<DeckTabKeyRef[]>;
};

const entryMetaSchema = v.object({
  url: v.string(),
  title: v.string(),
});

function storageKey(namespace: string): string {
  return `tabValues:${namespace}`;
}

function defaultStorage(): TabValueStorage {
  return {
    async get(key) {
      return (await browser.storage.local.get(key))[key];
    },
    async set(key, value) {
      await browser.storage.local.set({ [key]: value });
    },
  };
}

export function liveTabFromBrowserTab(tab: {
  id?: number;
  url?: string;
  pendingUrl?: string;
  title?: string;
}): LiveTab | undefined {
  if (tab.id == null || !isUsableTabId(tab.id)) return undefined;
  return {
    id: tab.id,
    url: tab.url || tab.pendingUrl || "",
    title: tab.title || "",
  };
}

async function defaultLookupTab(tabId: number): Promise<LiveTab | undefined> {
  const tab = await browser.tabs.get(tabId).catch(() => undefined);
  return tab ? liveTabFromBrowserTab(tab) : undefined;
}

async function defaultQueryTabs(): Promise<LiveTab[]> {
  const tabs = await browser.tabs.query({});
  return tabs.flatMap((tab) => {
    const live = liveTabFromBrowserTab(tab);
    return live ? [live] : [];
  });
}

let deckTabList: () => Promise<DeckTabKeyRef[]> = async () => [];

/** Wire after the Deck hub exists so tab-values does not import it. */
export function setTabValueDeckTabs(list: () => Promise<DeckTabKeyRef[]>): void {
  deckTabList = list;
}

async function defaultListDeckTabs(): Promise<DeckTabKeyRef[]> {
  return deckTabList();
}

export function isChromeTabValueKey(id: string): boolean {
  return /^\d+$/.test(id) && isUsableTabId(Number(id));
}

function parseStore<T>(
  raw: unknown,
  schema: v.GenericSchema<unknown, T>,
): Record<string, StoredTabValue<T>> {
  if (raw == null || typeof raw !== "object") return {};
  const out: Record<string, StoredTabValue<T>> = {};
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (id === "") continue;
    if (id === "") continue;
    const meta = v.safeParse(entryMetaSchema, entry);
    if (!meta.success) continue;
    const value = v.safeParse(schema, (entry as { value?: unknown }).value);
    if (!value.success) continue;
    out[id] = { url: meta.output.url, title: meta.output.title, value: value.output };
  }
  return out;
}

function tabIdKey(tabId: number): string {
  return String(tabId);
}

function unusedTab(tabs: LiveTab[], claimed: Set<number>): LiveTab | undefined {
  return tabs.find((tab) => !claimed.has(tab.id));
}

function unusedDeckTab(
  tabs: readonly DeckTabKeyRef[],
  claimed: Set<string>,
  match: (tab: DeckTabKeyRef) => boolean,
): DeckTabKeyRef | undefined {
  return tabs.find((tab) => !claimed.has(tab.id) && match(tab));
}

/**
 * Re-bind stored rows onto live tabs: keep a row whose tab ID is still open,
 * then claim leftovers by URL, then by non-empty title. Unclaimed rows drop.
 * Keys that are already Deck ids stay put.
 */
export function rematchStoredTabValues<T>(
  stored: Record<string, StoredTabValue<T>>,
  tabs: LiveTab[],
): Record<string, StoredTabValue<T>> {
  const next: Record<string, StoredTabValue<T>> = {};
  const claimed = new Set<number>();
  const leftovers: StoredTabValue<T>[] = [];

  for (const [id, entry] of Object.entries(stored)) {
    if (!isChromeTabValueKey(id)) {
      next[id] = entry;
      continue;
    }
    const tabId = Number(id);
    const tab = tabs.find((candidate) => candidate.id === tabId);
    if (tab) {
      next[tabIdKey(tab.id)] = { ...entry, url: tab.url, title: tab.title };
      claimed.add(tab.id);
    } else {
      leftovers.push(entry);
    }
  }

  const stillLoose: StoredTabValue<T>[] = [];
  for (const entry of leftovers) {
    if (!entry.url) {
      stillLoose.push(entry);
      continue;
    }
    const tab = unusedTab(
      tabs.filter((candidate) => candidate.url === entry.url),
      claimed,
    );
    if (tab) {
      next[tabIdKey(tab.id)] = { ...entry, url: tab.url, title: tab.title };
      claimed.add(tab.id);
    } else {
      stillLoose.push(entry);
    }
  }

  for (const entry of stillLoose) {
    if (!entry.title) continue;
    const tab = unusedTab(
      tabs.filter((candidate) => candidate.title === entry.title),
      claimed,
    );
    if (!tab) continue;
    next[tabIdKey(tab.id)] = { ...entry, url: tab.url, title: tab.title };
    claimed.add(tab.id);
  }

  return next;
}

/**
 * Move leftover Chrome-id keys onto Deck UUIDs. Deck-keyed rows stay; a
 * numeric key matches `browserTabId`, then unused URL, then unused title.
 */
export function migrateTabValuesToDeckIds<T>(
  stored: Record<string, StoredTabValue<T>>,
  deckTabs: readonly DeckTabKeyRef[],
): Record<string, StoredTabValue<T>> {
  const next: Record<string, StoredTabValue<T>> = {};
  const claimed = new Set<string>();
  const leftovers: StoredTabValue<T>[] = [];

  for (const [id, entry] of Object.entries(stored)) {
    if (!isChromeTabValueKey(id)) {
      next[id] = entry;
      claimed.add(id);
      continue;
    }
    const browserTabId = Number(id);
    const tab = unusedDeckTab(
      deckTabs,
      claimed,
      (candidate) => candidate.browserTabId === browserTabId,
    );
    if (tab) {
      next[tab.id] = { ...entry, url: tab.url || entry.url, title: tab.title || entry.title };
      claimed.add(tab.id);
    } else {
      leftovers.push(entry);
    }
  }

  const stillLoose: StoredTabValue<T>[] = [];
  for (const entry of leftovers) {
    if (!entry.url) {
      stillLoose.push(entry);
      continue;
    }
    const tab = unusedDeckTab(
      deckTabs,
      claimed,
      (candidate) => candidate.url === entry.url,
    );
    if (tab) {
      next[tab.id] = { ...entry, url: tab.url, title: tab.title || entry.title };
      claimed.add(tab.id);
    } else {
      stillLoose.push(entry);
    }
  }

  for (const entry of stillLoose) {
    if (!entry.title) continue;
    const tab = unusedDeckTab(
      deckTabs,
      claimed,
      (candidate) => candidate.title === entry.title,
    );
    if (!tab) continue;
    next[tab.id] = { ...entry, url: tab.url || entry.url, title: tab.title };
    claimed.add(tab.id);
  }

  return next;
}

function pruneUnknownDeckKeys<T>(
  stored: Record<string, StoredTabValue<T>>,
  deckTabs: readonly DeckTabKeyRef[],
): Record<string, StoredTabValue<T>> {
  const known = new Set(deckTabs.map((tab) => tab.id));
  const next: Record<string, StoredTabValue<T>> = {};
  for (const [id, entry] of Object.entries(stored)) {
    if (isChromeTabValueKey(id) || known.has(id)) next[id] = entry;
  }
  return next;
}

export function createTabValues<T>(
  namespace: string,
  schema: v.GenericSchema<unknown, T>,
  {
    storage = defaultStorage(),
    lookupTab = defaultLookupTab,
    listDeckTabs = defaultListDeckTabs,
  }: Pick<TabValueHubDeps, "storage" | "lookupTab" | "listDeckTabs"> = {},
): TabValues<T> {
  const key = storageKey(namespace);
  let chain = Promise.resolve();

  function enqueue<R>(work: () => Promise<R>): Promise<R> {
    const next = chain.then(work, work);
    chain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async function read(): Promise<Record<string, StoredTabValue<T>>> {
    return parseStore(await storage.get(key), schema);
  }

  async function write(store: Record<string, StoredTabValue<T>>): Promise<void> {
    await storage.set(key, store);
  }

  async function resolveTab(tabId: number, tab?: LiveTab): Promise<LiveTab> {
    if (tab && tab.id === tabId) return tab;
    const lookedUp = await lookupTab(tabId);
    if (lookedUp) return lookedUp;
    return { id: tabId, url: "", title: "" };
  }

  async function keyForTabId(tabId: number): Promise<string> {
    const deckTabs = await listDeckTabs();
    return deckTabs.find((tab) => tab.browserTabId === tabId)?.id ?? tabIdKey(tabId);
  }

  return {
    get(tabIds) {
      return enqueue(async () => {
        const [store, deckTabs] = await Promise.all([read(), listDeckTabs()]);
        return tabIds.flatMap((tabId) => {
          const deckId = deckTabs.find((tab) => tab.browserTabId === tabId)?.id;
          const entry = (deckId ? store[deckId] : undefined) ?? store[tabIdKey(tabId)];
          return entry ? [{ tabId, value: entry.value }] : [];
        });
      });
    },

    setDeck(deckTabId, value, meta) {
      return enqueue(async () => {
        if (deckTabId === "") throw new Error("Invalid Deck tab ID.");
        const store = await read();
        if (value === undefined) {
          delete store[deckTabId];
          await write(store);
          return;
        }
        const deckTabs = await listDeckTabs();
        const row = deckTabs.find((tab) => tab.id === deckTabId);
        store[deckTabId] = {
          url: meta?.url ?? row?.url ?? store[deckTabId]?.url ?? "",
          title: meta?.title ?? row?.title ?? store[deckTabId]?.title ?? "",
          value,
        };
        await write(store);
      });
    },

    set(tabId, value, tab) {
      return enqueue(async () => {
        if (!isUsableTabId(tabId)) {
          throw new Error("Invalid tab ID.");
        }
        const store = await read();
        const storeKey = await keyForTabId(tabId);
        delete store[tabIdKey(tabId)];
        if (value === undefined) {
          delete store[storeKey];
          await write(store);
          return;
        }
        const live = await resolveTab(tabId, tab);
        store[storeKey] = { url: live.url, title: live.title, value };
        await write(store);
      });
    },

    forget(tabId) {
      return enqueue(async () => {
        const store = await read();
        const storeKey = await keyForTabId(tabId);
        if (!(tabIdKey(tabId) in store) && !(storeKey in store)) return;
        delete store[tabIdKey(tabId)];
        delete store[storeKey];
        await write(store);
      });
    },

    forgetDeck(ids) {
      return enqueue(async () => {
        if (ids.length === 0) return;
        const drop = new Set(ids);
        const store = await read();
        let changed = false;
        for (const id of drop) {
          if (id in store) {
            delete store[id];
            changed = true;
          }
        }
        if (changed) await write(store);
      });
    },

    rematch(tabs) {
      return enqueue(async () => {
        const deckTabs = await listDeckTabs();
        let store = rematchStoredTabValues(await read(), tabs);
        if (deckTabs.length > 0) {
          store = pruneUnknownDeckKeys(migrateTabValuesToDeckIds(store, deckTabs), deckTabs);
        }
        await write(store);
      });
    },

    touch(tab) {
      return enqueue(async () => {
        const store = await read();
        const storeKey = await keyForTabId(tab.id);
        const entry = store[storeKey] ?? store[tabIdKey(tab.id)];
        if (!entry) return;
        delete store[tabIdKey(tab.id)];
        store[storeKey] = { ...entry, url: tab.url, title: tab.title };
        await write(store);
      });
    },

    entries() {
      return enqueue(async () => {
        const [store, deckTabs] = await Promise.all([read(), listDeckTabs()]);
        return Object.entries(store).map(([id, entry]) => {
          if (isChromeTabValueKey(id)) {
            return { tabId: Number(id), value: entry.value };
          }
          const live = deckTabs.find((tab) => tab.id === id);
          return {
            deckTabId: id,
            ...(live?.browserTabId !== undefined ? { tabId: live.browserTabId } : {}),
            value: entry.value,
          };
        });
      });
    },
  };
}

type TabValueLifecycle = Pick<TabValues<unknown>, "forget" | "forgetDeck" | "rematch" | "touch">;

export function createTabValueHub({
  storage = defaultStorage(),
  lookupTab = defaultLookupTab,
  queryTabs = defaultQueryTabs,
  listDeckTabs = defaultListDeckTabs,
}: TabValueHubDeps = {}): TabValueHub {
  const members: TabValueLifecycle[] = [];

  return {
    of(namespace, schema) {
      const values = createTabValues(namespace, schema, { storage, lookupTab, listDeckTabs });
      members.push(values);
      return values;
    },
    async forget(tabId) {
      await Promise.all(members.map((member) => member.forget(tabId)));
    },
    async forgetDeck(ids) {
      await Promise.all(members.map((member) => member.forgetDeck(ids)));
    },
    async rematch(tabs) {
      const live = tabs ?? (await queryTabs());
      await Promise.all(members.map((member) => member.rematch(live)));
    },
    async touch(tab) {
      await Promise.all(members.map((member) => member.touch(tab)));
    },
  };
}

/** Process-wide hub. Feature services call `tabValueHub.of(name, schema)`. */
export const tabValueHub = createTabValueHub();
