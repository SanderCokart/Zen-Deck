/**
 * Deck-owned tab state (`.agents/deck-state-plan.md`). Deck is the source of
 * truth for every tab; a Chrome tab exists only while a Deck tab is loaded.
 *
 * Two halves:
 * - `DeckState` is persisted (`storage.local`): spaces, essentials, pins,
 *   folders and normal tabs. Nothing leaves it unless the user closes it.
 * - `DeckSession` is per browser session (`storage.session`): which Chrome
 *   tab shows which Deck tab, and which space each window shows. Chrome tab
 *   and window ids are only meaningful inside one session.
 */
import * as v from "valibot";

export const DECK_STATE_VERSION = 1;
export const DECK_STATE_KEY = "deckState";
export const DECK_SESSION_KEY = "deckSession";

const idSchema = v.pipe(v.string(), v.minLength(1));
const chromeIdSchema = v.pipe(v.number(), v.integer(), v.minValue(0));

export const DECK_TAB_KINDS = ["essential", "pinned", "normal"] as const;
export type DeckTabKind = (typeof DECK_TAB_KINDS)[number];

export const deckTabSchema = v.object({
  id: idSchema,
  /** The page the tab shows now (or showed when it unloaded). */
  url: v.string(),
  title: v.string(),
  favicon: v.optional(v.string()),
  kind: v.picklist(DECK_TAB_KINDS),
  /** Unset for essentials, which belong to every space. */
  spaceId: v.optional(idSchema),
  /** Pins only. */
  folderId: v.optional(idSchema),
  /** Pins and essentials: where Reset and closing go back to. */
  pinnedUrl: v.optional(v.string()),
  /** The title and icon the pinned URL had, shown again after closing. */
  pinnedTitle: v.optional(v.string()),
  pinnedFavicon: v.optional(v.string()),
  /**
   * The user's own name for the tab. A pin shows it while at its pinned
   * URL; elsewhere the live title, and the name on hover.
   */
  name: v.optional(v.string()),
  /** `Date.now()` when last opened or activated; 0 = never. Drives Ctrl+W. */
  lastUsed: v.optional(v.number(), 0),
});

export const deckFolderSchema = v.object({
  id: idSchema,
  spaceId: idSchema,
  name: v.string(),
  collapsed: v.optional(v.boolean(), false),
  /**
   * Which section the folder sits in. Its tabs take that kind: pins in a
   * pinned folder, normal tabs (closed for good by Ctrl+W) in a normal one.
   */
  pinned: v.optional(v.boolean(), true),
});

export const deckSpaceSchema = v.object({
  id: idSchema,
  name: v.string(),
  icon: v.optional(v.string()),
});

/** How many just-closed tabs Reopen closed tab can bring back. */
export const MAX_CLOSED_TABS = 25;

const deckStateEnvelopeSchema = v.object({
  version: v.literal(DECK_STATE_VERSION),
  spaces: v.array(v.unknown()),
  folders: v.array(v.unknown()),
  tabs: v.array(v.unknown()),
  lastSpaceId: v.optional(idSchema),
  closedTabs: v.optional(v.array(v.unknown()), []),
});


export type DeckTab = v.InferOutput<typeof deckTabSchema>;
export type DeckFolder = v.InferOutput<typeof deckFolderSchema>;
export type DeckSpace = v.InferOutput<typeof deckSpaceSchema>;

/**
 * Array order is display order: a list (essentials, a space's pins, a
 * folder, a space's normal tabs) is the matching tabs in array order.
 */
export type DeckState = {
  version: typeof DECK_STATE_VERSION;
  spaces: DeckSpace[];
  folders: DeckFolder[];
  tabs: DeckTab[];
  /** The space the last focused window showed; the first window after a restart gets it. */
  lastSpaceId?: string;
  /**
   * Recently closed tabs, most recent last — Deck's own reopen stack (a tab
   * closed while unloaded never appears in Chrome's sessions list). Rows may
   * name a space or folder that has since gone; reopening fixes them up.
   */
  closedTabs?: DeckTab[];
};

export type DeckLink = { chromeTabId: number; windowId: number };

export type DeckWindowView = {
  spaceId?: string;
  /** The Chrome tab on screen in this window (a Deck tab, a placeholder, or a New Tab). */
  activeChromeTabId?: number;
  /** Spaces this window left while on a New Tab: coming back lands on a New Tab. */
  newTabSpaces?: string[];
  /**
   * The last Deck tab on screen in each space (an essential counts for the
   * space it was opened in): switching back to a space lands there again
   * instead of on its most recent tab.
   */
  activeBySpace?: Record<string, string>;
};

/** A Deck page standing in for a tab that is live in another window (plan story 11). */
export type DeckPlaceholder = { deckTabId: string; windowId: number };

export type DeckSession = {
  /** Deck tab id → its Chrome tab. Present only while the Deck tab is loaded. */
  links: Record<string, DeckLink>;
  /** Chrome window id → what it shows. Several windows may show one space. */
  windows: Record<string, DeckWindowView>;
  /** Placeholder Chrome tab id → the Deck tab it stands in for. */
  placeholders: Record<string, DeckPlaceholder>;
  /** The Chrome window with focus, if any. */
  focusedWindowId?: number;
  /**
   * When Deck last moved a live tab between windows. Focus within
   * `MOVE_SETTLE_MS` of it may be Chrome raising a window by itself.
   */
  movedAt?: number;
};

/** Everything the reducer reads and writes. */
export type DeckModel = { state: DeckState; session: DeckSession };

export function emptyDeckState(): DeckState {
  return { version: DECK_STATE_VERSION, spaces: [], folders: [], tabs: [], closedTabs: [] };
}

export function emptyDeckSession(): DeckSession {
  return { links: {}, windows: {}, placeholders: {} };
}

function parseItems<T>(raw: unknown[], schema: v.GenericSchema<unknown, T>): T[] {
  const out: T[] = [];
  for (const item of raw) {
    const parsed = v.safeParse(schema, item);
    if (parsed.success) out.push(parsed.output);
  }
  return out;
}

/**
 * Reads a stored state. `undefined` means nothing usable was stored (first
 * run or a corrupt envelope); the caller decides how to start. Bad rows in a
 * good envelope are dropped, along with rows pointing at a missing space or
 * folder, so the rest of the state stays consistent.
 */
export function parseDeckState(raw: unknown): DeckState | undefined {
  const envelope = v.safeParse(deckStateEnvelopeSchema, raw);
  if (!envelope.success) return undefined;
  const spaces = parseItems(envelope.output.spaces, deckSpaceSchema);
  const spaceIds = new Set(spaces.map((space) => space.id));
  const folders = parseItems(envelope.output.folders, deckFolderSchema).filter((folder) =>
    spaceIds.has(folder.spaceId),
  );
  const folderSections = new Map(folders.map((folder) => [folder.id, folder.pinned !== false]));
  const tabs = parseItems(envelope.output.tabs, deckTabSchema)
    .filter((tab) => (tab.kind === "essential" ? true : tab.spaceId != null && spaceIds.has(tab.spaceId)))
    .map((tab) => normalizeTab(tab, folderSections));
  const lastSpaceId = envelope.output.lastSpaceId;
  return {
    version: DECK_STATE_VERSION,
    spaces,
    folders,
    tabs,
    ...(lastSpaceId && spaceIds.has(lastSpaceId) ? { lastSpaceId } : {}),
    closedTabs: parseItems(envelope.output.closedTabs, deckTabSchema).slice(-MAX_CLOSED_TABS),
  };
}

/** Keeps each kind's fields honest: essentials have no folder, normal tabs no pinned URL. */
function normalizeTab(tab: DeckTab, folderSections: ReadonlyMap<string, boolean>): DeckTab {
  const { folderId, pinnedUrl, pinnedTitle, pinnedFavicon, spaceId, ...rest } = tab;
  const pinPage = {
    ...(pinnedTitle ? { pinnedTitle } : {}),
    ...(pinnedFavicon ? { pinnedFavicon } : {}),
  };
  if (tab.kind === "essential") return { ...rest, ...pinPage, pinnedUrl: pinnedUrl ?? tab.url };
  // A folder keeps the tabs of its own section: normal tabs below the divider.
  const inFolder = (pinned: boolean) =>
    folderId && folderSections.get(folderId) === pinned ? { folderId } : {};
  if (tab.kind === "normal") return { ...rest, spaceId, ...inFolder(false) };
  return {
    ...rest,
    ...pinPage,
    spaceId,
    pinnedUrl: pinnedUrl ?? tab.url,
    ...inFolder(true),
  };
}

const sessionSchema = v.object({
  links: v.record(v.string(), v.object({ chromeTabId: chromeIdSchema, windowId: chromeIdSchema })),
  windows: v.record(
    v.string(),
    v.object({
      spaceId: v.optional(idSchema),
      activeChromeTabId: v.optional(chromeIdSchema),
      newTabSpaces: v.optional(v.array(idSchema)),
      activeBySpace: v.optional(v.record(v.string(), idSchema)),
    }),
  ),
  placeholders: v.optional(
    v.record(v.string(), v.object({ deckTabId: idSchema, windowId: chromeIdSchema })),
    {},
  ),
  focusedWindowId: v.optional(chromeIdSchema),
  movedAt: v.optional(v.number()),
});

/** A session that does not parse starts empty; the adapter relinks from Chrome. */
export function parseDeckSession(raw: unknown): DeckSession {
  const parsed = v.safeParse(sessionSchema, raw);
  return parsed.success ? parsed.output : emptyDeckSession();
}
