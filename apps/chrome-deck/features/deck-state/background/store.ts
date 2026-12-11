/**
 * Loads and saves the Deck model: `DeckState` in `storage.local` (kept),
 * `DeckSession` in `storage.session` (gone on browser restart and extension
 * reload; the adapter relinks from `tabs.query`). Phase 2's queue is the only
 * caller, so there are no concurrent writes to guard against here.
 */
import { DEFAULT_SPACE_NAME, ensureSpace, type DeckContext } from "../model/reducer";
import {
  DECK_SESSION_KEY,
  DECK_STATE_KEY,
  emptyDeckState,
  parseDeckSession,
  parseDeckState,
  type DeckModel,
} from "../model/schema";

export type StorageArea = {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
};

export type DeckStoreAreas = { local: StorageArea; session: StorageArea };

export function browserDeckStoreAreas(): DeckStoreAreas {
  return { local: browser.storage.local, session: browser.storage.session };
}

/** Where an unreadable state is kept before Deck starts over, so it is never silently lost. */
export const DECK_STATE_CORRUPT_KEY = "deckStateCorrupt";

/**
 * A missing state starts with one empty space. So does a corrupt one, but
 * its raw value is copied to `deckStateCorrupt` first, because the next
 * save would overwrite it.
 */
export async function loadDeckModel(areas: DeckStoreAreas, ctx: DeckContext): Promise<DeckModel> {
  const [local, session] = await Promise.all([
    areas.local.get(DECK_STATE_KEY),
    areas.session.get(DECK_SESSION_KEY),
  ]);
  const raw = local[DECK_STATE_KEY];
  const parsed = parseDeckState(raw);
  if (!parsed && raw !== undefined) {
    await areas.local.set({ [DECK_STATE_CORRUPT_KEY]: { at: ctx.now, raw } });
  }
  const state = ensureSpace(parsed ?? emptyDeckState(), ctx);
  // Beta testers from before 2026-12-11 got "Space 1"; Zen calls it Default. Drop in phase 8.
  const [only] = state.spaces;
  if (state.spaces.length === 1 && only?.name === "Space 1") only.name = DEFAULT_SPACE_NAME;
  return { state, session: parseDeckSession(session[DECK_SESSION_KEY]) };
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Writes only the halves that changed, so session churn (links, active
 * window) never rewrites the kept state. The reducer clones on every event,
 * so this compares content, not identity.
 */
export async function saveDeckModel(
  areas: DeckStoreAreas,
  next: DeckModel,
  previous?: DeckModel,
): Promise<void> {
  const writes: Promise<void>[] = [];
  if (!previous || !same(previous.state, next.state)) {
    writes.push(areas.local.set({ [DECK_STATE_KEY]: next.state }));
  }
  if (!previous || !same(previous.session, next.session)) {
    writes.push(areas.session.set({ [DECK_SESSION_KEY]: next.session }));
  }
  await Promise.all(writes);
}
