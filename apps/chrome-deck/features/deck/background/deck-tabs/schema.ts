/**
 * Deck-owned tab tree. Chrome tab IDs are only a live link; the stable
 * identity is `DeckTab.id`. Version 1 is the first persisted shape.
 */
import * as v from "valibot";
import { isUsableTabId } from "@browser-deck/deck/shared/types";

export const DECK_TAB_STORE_VERSION = 1;
export const DECK_TAB_STORE_KEY = "deckTabStore";

const idSchema = v.pipe(v.string(), v.minLength(1));
const chromeIdSchema = v.pipe(
  v.number(),
  v.check((value) => isUsableTabId(value), "Must be a usable Chrome id."),
);

export const deckTabSchema = v.object({
  id: idSchema,
  url: v.string(),
  title: v.string(),
  favicon: v.optional(v.string()),
  deckPinned: v.optional(v.boolean(), false),
  folderId: v.optional(idSchema),
  sortIndex: v.number(),
  browserTabId: v.optional(chromeIdSchema),
  windowId: chromeIdSchema,
});

export const deckFolderSchema = v.object({
  id: idSchema,
  name: v.string(),
  parentId: v.optional(idSchema),
  sortIndex: v.number(),
  windowId: chromeIdSchema,
});

export const deckWindowTreeSchema = v.object({
  windowId: chromeIdSchema,
  tabs: v.array(v.unknown()),
  folders: v.array(v.unknown()),
});

export const deckTabStoreSchema = v.object({
  version: v.literal(DECK_TAB_STORE_VERSION),
  windows: v.array(v.unknown()),
});

export type DeckTab = v.InferOutput<typeof deckTabSchema>;
export type DeckFolder = v.InferOutput<typeof deckFolderSchema>;
export type DeckWindowTree = {
  windowId: number;
  tabs: DeckTab[];
  folders: DeckFolder[];
};
export type DeckTabStore = {
  version: typeof DECK_TAB_STORE_VERSION;
  windows: DeckWindowTree[];
};

export function emptyDeckTabStore(): DeckTabStore {
  return { version: DECK_TAB_STORE_VERSION, windows: [] };
}

function parseItems<T>(raw: unknown[], schema: v.GenericSchema<unknown, T>): T[] {
  const out: T[] = [];
  for (const item of raw) {
    const parsed = v.safeParse(schema, item);
    if (parsed.success) out.push(parsed.output);
  }
  return out;
}

/** Invalid stores become empty. Bad rows inside a valid store are dropped. */
export function parseDeckTabStore(raw: unknown): DeckTabStore {
  const envelope = v.safeParse(deckTabStoreSchema, raw);
  if (!envelope.success) return emptyDeckTabStore();

  const windows: DeckWindowTree[] = [];
  for (const windowRaw of envelope.output.windows) {
    const tree = v.safeParse(deckWindowTreeSchema, windowRaw);
    if (!tree.success) continue;
    windows.push({
      windowId: tree.output.windowId,
      tabs: parseItems(tree.output.tabs, deckTabSchema),
      folders: parseItems(tree.output.folders, deckFolderSchema),
    });
  }
  return { version: DECK_TAB_STORE_VERSION, windows };
}
