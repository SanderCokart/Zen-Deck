/**
 * Per-tab values for Chrome. Zen keeps these on the tab with
 * sessions.getTabValue; Chrome has no such API, tab IDs change across
 * restarts, and the service worker forgets memory when it sleeps.
 *
 * Each namespace is a `storage.local` map of Chrome tab id → { url, title, value }.
 * On worker start (and after tab churn) leftover rows rebind by URL, then title.
 * Closed tabs with no match drop. Chrome tabs are the source of truth.
 */
import * as v from "valibot";
import { isUsableTabId } from "@browser-deck/deck/shared/types";

export type LiveTab = { id: number; url: string; title: string };

export type TabValueStorage = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
};

export type StoredTabValue<T> = { url: string; title: string; value: T };

export type TabValueRow<T> = {
  tabId?: number;
  value: T;
};

export type TabValues<T> = {
  get(tabIds: number[]): Promise<{ tabId: number; value: T }[]>;
  set(tabId: number, value: T | undefined, tab?: LiveTab): Promise<void>;
  forget(tabId: number): Promise<void>;
  rematch(tabs: LiveTab[]): Promise<void>;
  touch(tab: LiveTab): Promise<void>;
  entries(): Promise<TabValueRow<T>[]>;
};

export type TabValueHub = {
  of<T>(namespace: string, schema: v.GenericSchema<unknown, T>): TabValues<T>;
  forget(tabId: number): Promise<void>;
  rematch(tabs?: LiveTab[]): Promise<void>;
  touch(tab: LiveTab): Promise<void>;
};

export type TabValueHubDeps = {
  storage?: TabValueStorage;
  lookupTab?: (tabId: number) => Promise<LiveTab | undefined>;
  queryTabs?: () => Promise<LiveTab[]>;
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

/**
 * Re-bind stored rows onto live Chrome tabs: keep a row whose tab ID is still
 * open, then claim leftovers (including old Deck UUID keys) by URL, then by
 * non-empty title. Unclaimed rows drop.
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
      leftovers.push(entry);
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

export function createTabValues<T>(
  namespace: string,
  schema: v.GenericSchema<unknown, T>,
  {
    storage = defaultStorage(),
    lookupTab = defaultLookupTab,
  }: Pick<TabValueHubDeps, "storage" | "lookupTab"> = {},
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

  return {
    get(tabIds) {
      return enqueue(async () => {
        const store = await read();
        return tabIds.flatMap((tabId) => {
          const entry = store[tabIdKey(tabId)];
          return entry ? [{ tabId, value: entry.value }] : [];
        });
      });
    },

    set(tabId, value, tab) {
      return enqueue(async () => {
        if (!isUsableTabId(tabId)) {
          throw new Error("Invalid tab ID.");
        }
        const store = await read();
        const storeKey = tabIdKey(tabId);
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
        const storeKey = tabIdKey(tabId);
        if (!(storeKey in store)) return;
        delete store[storeKey];
        await write(store);
      });
    },

    rematch(tabs) {
      return enqueue(async () => {
        await write(rematchStoredTabValues(await read(), tabs));
      });
    },

    touch(tab) {
      return enqueue(async () => {
        const store = await read();
        const storeKey = tabIdKey(tab.id);
        const entry = store[storeKey];
        if (!entry) return;
        store[storeKey] = { ...entry, url: tab.url, title: tab.title };
        await write(store);
      });
    },

    entries() {
      return enqueue(async () => {
        const store = await read();
        return Object.entries(store).flatMap(([id, entry]) =>
          isChromeTabValueKey(id) ? [{ tabId: Number(id), value: entry.value }] : [],
        );
      });
    },
  };
}

type TabValueLifecycle = Pick<TabValues<unknown>, "forget" | "rematch" | "touch">;

export function createTabValueHub({
  storage = defaultStorage(),
  lookupTab = defaultLookupTab,
  queryTabs = defaultQueryTabs,
}: TabValueHubDeps = {}): TabValueHub {
  const members: TabValueLifecycle[] = [];

  return {
    of(namespace, schema) {
      const values = createTabValues(namespace, schema, { storage, lookupTab });
      members.push(values);
      return values;
    },
    async forget(tabId) {
      await Promise.all(members.map((member) => member.forget(tabId)));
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
