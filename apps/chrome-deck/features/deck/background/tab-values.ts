/**
 * Per-tab values (labels, statuses, tags, todos, timers), kept with the Deck
 * tab the way Zen keeps them on the tab with sessions.setTabValue. A Deck tab
 * keeps its id while it is unloaded, reopened or across browser restarts, so
 * its values do too; they go only when the Deck tab is removed (the reducer's
 * `forgetTab` effect).
 *
 * Each namespace is a `storage.local` map of Deck tab id → { value }. Callers
 * may name a tab by its live Chrome id (what the UI messages carry): it is
 * resolved through the Deck session's links.
 */
import * as v from "valibot";
import { isUsableTabId } from "@browser-deck/deck/shared/types";
import {
  DECK_SESSION_KEY,
  DECK_STATE_KEY,
  parseDeckSession,
  parseDeckState,
} from "@/features/deck-state/model/schema";

export type LiveTab = { id: number; url: string; title: string };

export type TabValueStorage = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  remove?(key: string): Promise<void>;
};

/** Which Deck tabs exist, and the Chrome tab each loaded one has now. */
export type DeckTabIndex = {
  /** Deck tab id → its live Chrome tab id. */
  links: ReadonlyMap<string, number>;
  /** Every Deck tab, for moving values saved by older builds. */
  tabs: readonly { id: string; url: string; title: string }[];
};

/** A tab by its live Chrome id (number) or its Deck id (string). */
export type TabRef = number | string;

export type TabValueRow<T> = {
  deckId: string;
  /** The live Chrome tab, when the Deck tab is loaded. */
  tabId?: number;
  value: T;
};

export type TabValues<T> = {
  /**
   * Values of these live Chrome tabs, keyed back by Chrome id, then of these
   * Deck tabs with no live tab here (`tabId` 0, `domId` the Deck id).
   */
  get(tabIds: number[], deckTabIds?: string[]): Promise<KeyedTabValue<T>[]>;
  /** One tab's value. */
  find(tab: TabRef): Promise<T | undefined>;
  /** Values of these Deck tabs, loaded or not. */
  getByDeckIds(deckIds: string[]): Promise<TabValueRow<T>[]>;
  /** `undefined` removes the value. A Chrome id that is no Deck tab throws. */
  set(tab: TabRef, value: T | undefined): Promise<void>;
  forget(deckId: string): Promise<void>;
  entries(): Promise<TabValueRow<T>[]>;
};

/** A value as the snapshot lists carry it. */
export type KeyedTabValue<T> = { tabId: number; domId?: string; value: T };

/** The snapshot key for a value: Chrome id, or `domId` with tab id 0. */
export function keyedRow<T, R>(
  row: KeyedTabValue<T>,
  fields: (value: T) => R,
): R & { tabId: number; domId?: string } {
  return { tabId: row.tabId, ...(row.domId ? { domId: row.domId } : {}), ...fields(row.value) };
}

export type TabValueHub = {
  of<T>(namespace: string, schema: v.GenericSchema<unknown, T>): TabValues<T>;
  /** The Deck tab was removed: drop its values everywhere. */
  forget(deckId: string): Promise<void>;
};

export type TabValueHubDeps = {
  storage?: TabValueStorage;
  index?: () => Promise<DeckTabIndex>;
};

/** Storage key of a namespace. Builds before phase 6 used `tabValues:` with Chrome ids. */
export function tabValuesStorageKey(namespace: string): string {
  return `deckTabValues:${namespace}`;
}

function legacyStorageKey(namespace: string): string {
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
    async remove(key) {
      await browser.storage.local.remove(key);
    },
  };
}

/** The Deck model as stored; reading it does not wait for the Deck queue. */
async function defaultIndex(): Promise<DeckTabIndex> {
  const [local, session] = await Promise.all([
    browser.storage.local.get(DECK_STATE_KEY),
    browser.storage.session.get(DECK_SESSION_KEY),
  ]);
  const state = parseDeckState(local[DECK_STATE_KEY]);
  const links = parseDeckSession(session[DECK_SESSION_KEY]).links;
  return {
    links: new Map(Object.entries(links).map(([id, link]) => [id, link.chromeTabId])),
    tabs: (state?.tabs ?? []).map((tab) => ({ id: tab.id, url: tab.url, title: tab.title })),
  };
}

export function liveTabFromBrowserTab(tab: {
  id?: number;
  url?: string;
  pendingUrl?: string;
  title?: string;
}): LiveTab | undefined {
  if (tab.id == null || !isUsableTabId(tab.id)) return undefined;
  return { id: tab.id, url: tab.url || tab.pendingUrl || "", title: tab.title || "" };
}

function parseStore<T>(raw: unknown, schema: v.GenericSchema<unknown, T>): Record<string, T> {
  if (raw == null || typeof raw !== "object") return {};
  const out: Record<string, T> = {};
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (id === "" || entry == null || typeof entry !== "object") continue;
    const value = v.safeParse(schema, (entry as { value?: unknown }).value);
    if (value.success) out[id] = value.output;
  }
  return out;
}

function encode<T>(store: Record<string, T>): Record<string, { value: T }> {
  return Object.fromEntries(Object.entries(store).map(([id, value]) => [id, { value }]));
}

/**
 * Values saved by builds before phase 6, keyed by Chrome tab id with the
 * tab's url and title. Each goes to the Deck tab linked to that Chrome id,
 * else to an unclaimed Deck tab with the same url, then title. The rest drop.
 */
export function moveLegacyTabValues<T>(
  raw: unknown,
  schema: v.GenericSchema<unknown, T>,
  index: DeckTabIndex,
): Record<string, T> {
  const meta = v.object({ url: v.fallback(v.string(), ""), title: v.fallback(v.string(), "") });
  const byChromeId = new Map([...index.links].map(([deckId, chromeId]) => [String(chromeId), deckId]));
  const out: Record<string, T> = {};
  const loose: { url: string; title: string; value: T }[] = [];
  if (raw == null || typeof raw !== "object") return out;
  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (entry == null || typeof entry !== "object") continue;
    const value = v.safeParse(schema, (entry as { value?: unknown }).value);
    if (!value.success) continue;
    const deckId = byChromeId.get(key) ?? (index.tabs.some((tab) => tab.id === key) ? key : undefined);
    if (deckId && !(deckId in out)) out[deckId] = value.output;
    else loose.push({ ...v.parse(meta, entry), value: value.output });
  }
  for (const field of ["url", "title"] as const) {
    for (const entry of loose.splice(0)) {
      const tab = entry[field]
        ? index.tabs.find((candidate) => candidate[field] === entry[field] && !(candidate.id in out))
        : undefined;
      if (tab) out[tab.id] = entry.value;
      else loose.push(entry);
    }
  }
  return out;
}

export function createTabValues<T>(
  namespace: string,
  schema: v.GenericSchema<unknown, T>,
  { storage = defaultStorage(), index = defaultIndex }: TabValueHubDeps = {},
): TabValues<T> {
  const key = tabValuesStorageKey(namespace);
  let chain = Promise.resolve();

  function enqueue<R>(work: () => Promise<R>): Promise<R> {
    const next = chain.then(work, work);
    chain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async function read(): Promise<Record<string, T>> {
    const raw = await storage.get(key);
    if (raw !== undefined) return parseStore(raw, schema);
    // First read after updating from a build that keyed values by Chrome id.
    const legacy = await storage.get(legacyStorageKey(namespace));
    const moved = legacy === undefined ? {} : moveLegacyTabValues(legacy, schema, await index());
    await write(moved);
    if (legacy !== undefined) await storage.remove?.(legacyStorageKey(namespace));
    return moved;
  }

  async function write(store: Record<string, T>): Promise<void> {
    await storage.set(key, encode(store));
  }

  async function deckIdOf(tab: TabRef): Promise<string | undefined> {
    if (typeof tab === "string") return tab;
    for (const [deckId, chromeId] of (await index()).links) if (chromeId === tab) return deckId;
    return undefined;
  }

  return {
    get(tabIds, deckTabIds = []) {
      return enqueue(async () => {
        const [store, { links }] = await Promise.all([read(), index()]);
        const byChromeId = new Map([...links].map(([deckId, chromeId]) => [chromeId, deckId]));
        const live = tabIds.flatMap((tabId) => {
          const deckId = byChromeId.get(tabId);
          return deckId && deckId in store ? [{ tabId, value: store[deckId] as T }] : [];
        });
        const unloaded = deckTabIds.flatMap((domId) =>
          domId in store ? [{ tabId: 0, domId, value: store[domId] as T }] : [],
        );
        return [...live, ...unloaded];
      });
    },

    find(tab) {
      return enqueue(async () => {
        const deckId = await deckIdOf(tab);
        return deckId ? (await read())[deckId] : undefined;
      });
    },

    getByDeckIds(deckIds) {
      return enqueue(async () => {
        const [store, { links }] = await Promise.all([read(), index()]);
        return deckIds.flatMap((deckId) => {
          if (!(deckId in store)) return [];
          const tabId = links.get(deckId);
          return [{ deckId, ...(tabId != null ? { tabId } : {}), value: store[deckId] as T }];
        });
      });
    },

    set(tab, value) {
      return enqueue(async () => {
        if (typeof tab === "number" && !isUsableTabId(tab)) throw new Error("Invalid tab ID.");
        const deckId = await deckIdOf(tab);
        if (!deckId) throw new Error("That tab is not in Chrome Deck.");
        const store = await read();
        if (value === undefined) {
          if (!(deckId in store)) return;
          delete store[deckId];
        } else {
          store[deckId] = value;
        }
        await write(store);
      });
    },

    forget(deckId) {
      return enqueue(async () => {
        const store = await read();
        if (!(deckId in store)) return;
        delete store[deckId];
        await write(store);
      });
    },

    entries() {
      return enqueue(async () => {
        const [store, { links }] = await Promise.all([read(), index()]);
        return Object.entries(store).map(([deckId, value]) => {
          const tabId = links.get(deckId);
          return { deckId, ...(tabId != null ? { tabId } : {}), value };
        });
      });
    },
  };
}

export function createTabValueHub(deps: TabValueHubDeps = {}): TabValueHub {
  const members: TabValues<unknown>[] = [];
  return {
    of(namespace, schema) {
      const values = createTabValues(namespace, schema, deps);
      members.push(values as TabValues<unknown>);
      return values;
    },
    async forget(deckId) {
      await Promise.all(members.map((member) => member.forget(deckId)));
    },
  };
}

/** Process-wide hub. Feature services call `tabValueHub.of(name, schema)`. */
export const tabValueHub = createTabValueHub();
