/**
 * The Deck tab model: `reduceDeck(model, event, ctx) → { model, effects }`.
 * Pure: no `browser.*`, no clock, no random ids (both come in `ctx`). The
 * Chrome adapter (phase 2) feeds it Chrome events, commands and UI messages
 * one at a time through a single queue, saves the model, then runs the
 * effects in order.
 *
 * Rules (`.agents/deck-state-plan.md`):
 * - Deck state is the truth. A Chrome tab exists only while its Deck tab is
 *   loaded (`session.links`). Deck never discards and never Chrome-pins.
 * - Nothing is removed unless the user closes it. Ctrl+W closes a normal
 *   tab and unloads a pin or essential.
 * - A window shows one space; several windows may show the same space.
 *   A Deck tab is live in one window; another window showing it gets a
 *   placeholder, and focusing that window pulls the live tab over (story 11).
 */
import { normalizeComparableUrl } from "@browser-deck/core/search/reuse-url";
import { MAX_DECK_ESSENTIALS } from "@browser-deck/deck/shared/types";
import { ctrlWLanding } from "./landing";
import { MAX_CLOSED_TABS } from "./schema";
import type { DeckFolder, DeckModel, DeckSession, DeckSpace, DeckState, DeckTab } from "./schema";

export type { DeckModel } from "./schema";

export type DeckContext = {
  now: number;
  newId: () => string;
};

/** What the adapter does to Chrome after saving the model, in order. */
export type DeckEffect =
  | { kind: "createTab"; deckTabId: string; windowId: number; url: string; active: boolean }
  | { kind: "activateTab"; chromeTabId: number; windowId: number }
  | { kind: "removeTab"; chromeTabId: number }
  | { kind: "navigateTab"; chromeTabId: number; url: string }
  /** Deck's pins replace Chrome's: a tab pinned on Chrome's strip is unpinned there. */
  | { kind: "unpinChromeTab"; chromeTabId: number }
  | { kind: "moveTabs"; chromeTabIds: number[]; windowId: number }
  | { kind: "openNewTab"; windowId: number }
  /**
   * Stand-in for `deckTabId` in `windowId`, which is about to lose the live
   * tab: every window keeps the tabs it had, stale when live elsewhere. When
   * `active` (the tab is on screen there) capture it first; then open the
   * placeholder page at the live tab's index and report `placeholderLinked`.
   */
  | {
      kind: "createPlaceholder";
      deckTabId: string;
      windowId: number;
      chromeTabId: number;
      active: boolean;
    }
  /** Bring a window to the front (after Deck moved a tab into it). */
  | { kind: "focusWindow"; windowId: number }
  /** Drop the tab's labels, timers, todos, tags and status. */
  | { kind: "forgetTab"; deckTabId: string };

export type MoveTarget =
  | { section: "essentials"; beforeId?: string }
  | { section: "pinned"; spaceId: string; folderId?: string; beforeId?: string }
  | { section: "normal"; spaceId: string; folderId?: string; beforeId?: string };

export type DeckEvent =
  // From the side panel, search and commands.
  | {
      type: "open";
      deckTabId: string;
      windowId: number;
      /**
       * The New Tab page the pick was made from (or over): it gives way to
       * the tab, as in Zen, once that tab is on screen.
       */
      replaceChromeTabId?: number;
    }
  /**
   * Ctrl+W, or a row's close button. `chromeTabId` for the command (the
   * active Chrome tab), `deckTabId` for a row. `active` is whether the tab is
   * the one on screen, which is when Ctrl+W picks where to land.
   */
  | {
      type: "closeOrUnload";
      windowId: number;
      chromeTabId?: number;
      deckTabId?: string;
      active: boolean;
    }
  | { type: "pin"; deckTabIds: string[] }
  | { type: "unpin"; deckTabIds: string[]; spaceId?: string }
  | { type: "move"; deckTabIds: string[]; to: MoveTarget }
  /**
   * A drag inside one list: `deckTabIds` in their new order. They keep the
   * slots they hold in the stored order, so tabs outside the list stay put.
   */
  | { type: "reorder"; deckTabIds: string[] }
  /**
   * The side panel's one list of loose pins and normal tabs, split by the
   * divider: `pinned` above it, `normal` below, each in its new order. A
   * tab dragged across the divider is pinned or unpinned (as in Zen).
   */
  | { type: "arrange"; spaceId: string; pinned: string[]; normal: string[] }
  /**
   * Unload, Zen's "Unload tab": the Chrome tab goes, the row stays (normal
   * tabs too). A tab on screen lands like Ctrl+W first.
   */
  | { type: "unload"; deckTabIds: string[] }
  /** Deletes the tabs whatever their kind (Remove on a pin or essential). */
  | { type: "removeTabs"; deckTabIds: string[] }
  /** Bring back the most recently closed tab (Deck's own stack, unloaded ones included). */
  | { type: "reopenClosedTab"; windowId: number }
  | { type: "resetPinnedUrl"; deckTabId: string }
  /** No `url`: the page the tab shows now becomes its pinned URL. */
  | { type: "setPinnedUrl"; deckTabId: string; url?: string }
  /** The tab's own name, any kind; blank clears it. */
  | { type: "renameTab"; deckTabId: string; name: string }
  | { type: "createFolder"; spaceId: string; name: string; pinned?: boolean }
  | { type: "renameFolder"; folderId: string; name: string }
  /** The folder and every tab in it go (closed for good). */
  | { type: "deleteFolder"; folderId: string }
  /**
   * Drag a folder: into the pinned or the normal section, before another
   * folder or last. Its tabs become pins or normal tabs with it.
   */
  /** `spaceId`: the folder and its tabs move to that space too. */
  | { type: "placeFolder"; folderId: string; pinned: boolean; beforeFolderId?: string; spaceId?: string }
  | { type: "toggleFolder"; folderId: string }
  | { type: "createSpace"; name: string; windowId?: number }
  | { type: "renameSpace"; spaceId: string; name: string }
  /** An emoji (or any short text) as the space's icon; blank goes back to the plain dot. */
  | { type: "setSpaceIcon"; spaceId: string; icon: string }
  /** The next or previous space in the window, wrapping around (Zen's space shortcuts). */
  | { type: "stepSpace"; windowId: number; step: 1 | -1 }
  | { type: "deleteSpace"; spaceId: string }
  | { type: "switchSpace"; windowId: number; spaceId: string }
  // From Chrome.
  /** The Chrome tab a `createTab` effect made. */
  | { type: "linked"; deckTabId: string; chromeTabId: number; windowId: number }
  /** The Chrome tab a `createPlaceholder` effect made. */
  | {
      type: "placeholderLinked";
      deckTabId: string;
      chromeTabId: number;
      windowId: number;
      /** Opened as the window's active tab. Default true. */
      active?: boolean;
    }
  /** `tabs.onCreated` / `onUpdated` for any tab, linked or not. */
  | {
      type: "chromeTabChanged";
      chromeTabId: number;
      windowId: number;
      url: string;
      title: string;
      favicon?: string;
      openerChromeTabId?: number;
      active?: boolean;
      /**
       * Opened by another app (no opener, not a New Tab page): a Deck tab of
       * the window's space with the same URL is used instead (story 6).
       */
      external?: boolean;
    }
  | { type: "chromeTabActivated"; chromeTabId: number; windowId: number }
  /**
   * `wasActive` defaults to whether the session had it on screen in its
   * window (Chrome's `onRemoved` does not say).
   */
  | { type: "chromeTabRemoved"; chromeTabId: number; windowClosing: boolean; wasActive?: boolean }
  /** `tabs.onAttached`: a tab landed in another window (a drag, or Deck's own move). */
  | { type: "chromeTabAttached"; chromeTabId: number; windowId: number }
  /** `tabs.onReplaced`: Chrome swapped a tab's id (prerender, instant pages). */
  | { type: "chromeTabReplaced"; addedChromeTabId: number; removedChromeTabId: number }
  /**
   * A Chrome tab found when the worker starts with no session (browser start,
   * extension reload). It links to an unloaded Deck tab with the same URL,
   * else it is adopted as a normal tab (plan story 2).
   */
  | {
      type: "chromeTabFound";
      chromeTabId: number;
      windowId: number;
      url: string;
      title: string;
      favicon?: string;
      active: boolean;
      /** Pinned on Chrome's strip: imported as a Deck pin (story 1). */
      pinned?: boolean;
    }
  /** The user pinned a tab on Chrome's strip: it becomes a Deck pin instead. */
  | { type: "chromeTabPinned"; chromeTabId: number }
  /** `windows.onFocusChanged`; `windowId` undefined when no Chrome window has focus. */
  | { type: "windowFocused"; windowId?: number }
  | { type: "windowOpened"; windowId: number }
  | { type: "windowClosed"; windowId: number };

export type DeckResult = { model: DeckModel; effects: DeckEffect[] };

const NAME_MAX = 80;
/** Essentials fill at most a 4 by 3 grid. */
export const MAX_ESSENTIALS = MAX_DECK_ESSENTIALS;
/** Room for one emoji, family and flag sequences included. */
const ICON_MAX = 16;

export function cleanName(name: string): string | undefined {
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (cleaned.length === 0 || cleaned.length > NAME_MAX) return undefined;
  return cleaned;
}

/** Pages that are not a tab of their own: Deck's New Tab, placeholders, blanks. */
export function isPlaceholderUrl(url: string): boolean {
  if (url === "" || url === "about:blank") return true;
  if (url.startsWith("chrome://newtab")) return true;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "chrome-extension:" &&
      (parsed.pathname.endsWith("/newtab.html") || parsed.pathname.endsWith("/stale.html"))
    );
  } catch {
    return false;
  }
}

/** After Deck moves a tab between windows, focus is not acted on for this long. */
export const MOVE_SETTLE_MS = 500;

/** The space every window starts in, as in Zen. */
export const DEFAULT_SPACE_NAME = "Default";

/** First run or a corrupt store: one empty space. */
export function ensureSpace(state: DeckState, ctx: DeckContext): DeckState {
  if (state.spaces.length > 0) return state;
  const space: DeckSpace = { id: ctx.newId(), name: DEFAULT_SPACE_NAME };
  return { ...state, spaces: [space], lastSpaceId: space.id };
}

// ---------------------------------------------------------------- queries

export function findTab(state: DeckState, id: string): DeckTab | undefined {
  return state.tabs.find((tab) => tab.id === id);
}

export function findTabByChromeId(model: DeckModel, chromeTabId: number): DeckTab | undefined {
  for (const [deckTabId, link] of Object.entries(model.session.links)) {
    if (link.chromeTabId === chromeTabId) return findTab(model.state, deckTabId);
  }
  return undefined;
}

export function windowSpaceId(session: DeckSession, windowId: number): string | undefined {
  return session.windows[String(windowId)]?.spaceId;
}

/** Everything a space shows: the essentials, then its own tabs. */
export function spaceTabs(state: DeckState, spaceId: string | undefined): DeckTab[] {
  return state.tabs.filter((tab) => tab.kind === "essential" || tab.spaceId === spaceId);
}

function findTabIdByChromeId(session: DeckSession, chromeTabId: number): string | undefined {
  return Object.entries(session.links).find(([, link]) => link.chromeTabId === chromeTabId)?.[0];
}

function isKept(tab: DeckTab): boolean {
  return tab.kind !== "normal";
}

// ---------------------------------------------------------------- reducer

/** One event in, the next model and the Chrome effects out. Never mutates `model`. */
export function reduceDeck(model: DeckModel, event: DeckEvent, ctx: DeckContext): DeckResult {
  const draft = new Draft(structuredClone(model), ctx);
  draft.apply(event);
  return { model: draft.model, effects: draft.effects };
}

class Draft {
  readonly effects: DeckEffect[] = [];

  constructor(
    readonly model: DeckModel,
    private readonly ctx: DeckContext,
  ) {}

  private get state(): DeckState {
    return this.model.state;
  }

  private get session(): DeckSession {
    return this.model.session;
  }

  apply(event: DeckEvent): void {
    switch (event.type) {
      case "open": {
        this.open(event.deckTabId, event.windowId);
        const replaced = event.replaceChromeTabId;
        if (
          replaced != null &&
          this.tab(event.deckTabId) &&
          !findTabByChromeId(this.model, replaced) &&
          !this.placeholder(replaced)
        ) {
          this.effects.push({ kind: "removeTab", chromeTabId: replaced });
        }
        return;
      }
      case "closeOrUnload":
        return this.closeOrUnload(event);
      case "pin":
        return this.pin(event.deckTabIds);
      case "unpin":
        return this.unpin(event.deckTabIds, event.spaceId);
      case "move":
        return this.move(event.deckTabIds, event.to);
      case "reorder":
        return this.reorder(event.deckTabIds);
      case "arrange":
        return this.arrange(event.spaceId, event.pinned, event.normal);
      case "unload":
        return this.unload(event.deckTabIds);
      case "resetPinnedUrl":
        return this.resetPinnedUrl(event.deckTabId);
      case "setPinnedUrl":
        return this.setPinnedUrl(event.deckTabId, event.url);
      case "removeTabs":
        return this.removeTabs(event.deckTabIds.flatMap((id) => this.tab(id) ?? []));
      case "reopenClosedTab":
        return this.reopenClosedTab(event.windowId);
      case "renameTab":
        return this.renameTab(event.deckTabId, event.name);
      case "createFolder":
        return this.createFolder(event.spaceId, event.name, event.pinned);
      case "renameFolder":
        return this.renameFolder(event.folderId, event.name);
      case "deleteFolder":
        return this.deleteFolder(event.folderId);
      case "placeFolder":
        return this.placeFolder(event.folderId, event.pinned, event.beforeFolderId, event.spaceId);
      case "toggleFolder":
        return this.toggleFolder(event.folderId);
      case "createSpace":
        return this.createSpace(event.name, event.windowId);
      case "renameSpace":
        return this.renameSpace(event.spaceId, event.name);
      case "setSpaceIcon":
        return this.setSpaceIcon(event.spaceId, event.icon);
      case "stepSpace":
        return this.stepSpace(event.windowId, event.step);
      case "deleteSpace":
        return this.deleteSpace(event.spaceId);
      case "switchSpace":
        return this.switchSpace(event.windowId, event.spaceId);
      case "linked":
        return this.linked(event.deckTabId, event.chromeTabId, event.windowId);
      case "placeholderLinked":
        return this.placeholderLinked(
          event.deckTabId,
          event.chromeTabId,
          event.windowId,
          event.active ?? true,
        );
      case "chromeTabChanged":
        return this.chromeTabChanged(event);
      case "chromeTabActivated":
        return this.chromeTabActivated(event.chromeTabId, event.windowId);
      case "chromeTabRemoved":
        return this.chromeTabRemoved(event);
      case "chromeTabAttached":
        return this.chromeTabAttached(event.chromeTabId, event.windowId);
      case "chromeTabReplaced":
        return this.chromeTabReplaced(event.addedChromeTabId, event.removedChromeTabId);
      case "chromeTabFound":
        return this.chromeTabFound(event);
      case "chromeTabPinned":
        return this.chromeTabPinned(event.chromeTabId);
      case "windowFocused":
        return this.windowFocused(event.windowId);
      case "windowOpened":
        return this.windowOpened(event.windowId);
      case "windowClosed":
        return this.windowClosed(event.windowId);
    }
  }

  // ------------------------------------------------------------ helpers

  private tab(id: string): DeckTab | undefined {
    return findTab(this.state, id);
  }

  private link(id: string) {
    return this.session.links[id];
  }

  private unlink(id: string): void {
    delete this.session.links[id];
  }

  private view(windowId: number) {
    const key = String(windowId);
    this.session.windows[key] ??= {};
    return this.session.windows[key];
  }

  private placeholder(chromeTabId: number) {
    return this.session.placeholders[String(chromeTabId)];
  }

  /** Removes the placeholders of `deckTabId`, all of them or only those in one window. */
  private dropPlaceholders(deckTabId: string, windowId?: number): void {
    for (const [chromeTabId, placeholder] of Object.entries(this.session.placeholders)) {
      if (placeholder.deckTabId !== deckTabId) continue;
      if (windowId != null && placeholder.windowId !== windowId) continue;
      delete this.session.placeholders[chromeTabId];
      this.effects.push({ kind: "removeTab", chromeTabId: Number(chromeTabId) });
    }
  }

  private removeTabRow(id: string): void {
    const gone = this.tab(id);
    if (gone) this.rememberClosed(gone);
    this.state.tabs = this.state.tabs.filter((row) => row.id !== id);
    this.unlink(id);
    this.dropPlaceholders(id);
    this.effects.push({ kind: "forgetTab", deckTabId: id });
  }

  /** Deck's own reopen stack: every row that leaves for good is remembered, loaded or not. */
  private rememberClosed(tab: DeckTab): void {
    const stack = (this.state.closedTabs ??= []);
    const at = stack.findIndex((row) => row.id === tab.id);
    if (at >= 0) stack.splice(at, 1);
    stack.push({ ...tab });
    if (stack.length > MAX_CLOSED_TABS) stack.splice(0, stack.length - MAX_CLOSED_TABS);
  }

  /**
   * Bring the last closed tab back where it was, as far as it still exists:
   * its folder decides its section, a gone space falls back to the window's.
   */
  private reopenClosedTab(windowId: number): void {
    const stack = this.state.closedTabs ?? [];
    const closed = stack.pop();
    if (!closed) return;
    const tab: DeckTab = { ...closed };
    const folder = tab.folderId
      ? this.state.folders.find((row) => row.id === tab.folderId)
      : undefined;
    if (tab.folderId && !folder) delete tab.folderId;
    if (folder) {
      tab.kind = folder.pinned === false ? "normal" : "pinned";
      tab.spaceId = folder.spaceId;
    }
    if (tab.kind === "essential") delete tab.spaceId;
    else if (!tab.spaceId || !this.state.spaces.some((space) => space.id === tab.spaceId)) {
      tab.spaceId =
        windowSpaceId(this.session, windowId) ??
        this.state.lastSpaceId ??
        this.state.spaces[0]?.id;
    }
    if (this.tab(tab.id)) tab.id = this.ctx.newId();
    this.state.tabs.push(tab);
    this.open(tab.id, windowId);
  }

  private showSpace(windowId: number, spaceId: string): void {
    this.view(windowId).spaceId = spaceId;
    this.state.lastSpaceId = spaceId;
  }

  /**
   * Remember the tab on screen for its space (an essential counts for the
   * window's current space), so switching away and back lands on it again
   * rather than on the space's most recent tab.
   */
  private rememberActive(windowId: number, tab: DeckTab): void {
    const spaceId = tab.spaceId ?? windowSpaceId(this.session, windowId) ?? this.state.lastSpaceId;
    if (!spaceId) return;
    const view = this.view(windowId);
    view.activeBySpace = { ...view.activeBySpace, [spaceId]: tab.id };
  }

  /** Insert `tabs` at the top of a list (before its first tab), or at the end when it is empty. */
  private insertAtTop(tabs: DeckTab[], inList: (tab: DeckTab) => boolean): void {
    const index = this.state.tabs.findIndex(inList);
    if (index === -1) this.state.tabs.push(...tabs);
    else this.state.tabs.splice(index, 0, ...tabs);
  }

  private insertBefore(tabs: DeckTab[], beforeId: string | undefined): void {
    const index = beforeId ? this.state.tabs.findIndex((tab) => tab.id === beforeId) : -1;
    if (index === -1) this.state.tabs.push(...tabs);
    else this.state.tabs.splice(index, 0, ...tabs);
  }

  private touch(tab: DeckTab): void {
    tab.lastUsed = Math.max(this.ctx.now, tab.lastUsed + 1);
  }

  // ------------------------------------------------------------ open

  /**
   * Put the tab on screen in `windowId`: focus it there, pull it over from
   * the window it is live in (leaving a placeholder if it was on screen
   * there), or load it.
   */
  private open(deckTabId: string, windowId: number): void {
    const tab = this.tab(deckTabId);
    if (!tab) return;
    this.touch(tab);
    if (tab.spaceId) this.showSpace(windowId, tab.spaceId);
    const link = this.link(tab.id);
    if (!link) {
      this.effects.push({ kind: "createTab", deckTabId: tab.id, windowId, url: tab.url, active: true });
      this.dropPlaceholders(tab.id, windowId);
      return;
    }
    const moved = link.windowId !== windowId;
    if (moved) {
      const from = link.windowId;
      // The other window keeps the tab, stale; on screen there or not.
      this.effects.push({
        kind: "createPlaceholder",
        deckTabId: tab.id,
        windowId: from,
        chromeTabId: link.chromeTabId,
        active: this.session.windows[String(from)]?.activeChromeTabId === link.chromeTabId,
      });
      this.effects.push({ kind: "moveTabs", chromeTabIds: [link.chromeTabId], windowId });
      link.windowId = windowId;
      this.session.movedAt = this.ctx.now;
    }
    this.effects.push({ kind: "activateTab", chromeTabId: link.chromeTabId, windowId });
    this.view(windowId).activeChromeTabId = link.chromeTabId;
    this.dropPlaceholders(tab.id, windowId);
    // Opening the placeholder in the other window can raise that window
    // (Windows does); focus stays where the user just clicked.
    if (moved) this.effects.push({ kind: "focusWindow", windowId });
  }

  // ------------------------------------------------------------ Ctrl+W

  private closeOrUnload(event: Extract<DeckEvent, { type: "closeOrUnload" }>): void {
    let tab: DeckTab | undefined;
    if (event.deckTabId) tab = this.tab(event.deckTabId);
    else if (event.chromeTabId != null) {
      const placeholder = this.placeholder(event.chromeTabId);
      tab = placeholder
        ? this.tab(placeholder.deckTabId)
        : findTabByChromeId(this.model, event.chromeTabId);
    }
    // Not a Deck tab: Deck's New Tab page. Ctrl+W does nothing there.
    if (!tab) return;
    const link = this.link(tab.id);
    if (event.active) this.land(tab, event.windowId);
    if (link) this.effects.push({ kind: "removeTab", chromeTabId: link.chromeTabId });
    // This window is done with the tab; other windows keep a pin's placeholder.
    if (isKept(tab)) this.dropPlaceholders(tab.id, event.windowId);
    this.dropOrUnload(tab);
  }

  /** Ctrl+W's landing spot, opened before the current tab goes (story 4). */
  private land(leaving: DeckTab, windowId: number, excludeIds?: ReadonlySet<string>): void {
    const spaceId = windowSpaceId(this.session, windowId) ?? leaving.spaceId;
    const landing = ctrlWLanding({
      leaving,
      spaceTabs: spaceTabs(this.state, spaceId),
      isLoaded: (id) => this.link(id) != null,
      excludeIds,
    });
    if (landing) this.open(landing.id, windowId);
    else this.effects.push({ kind: "openNewTab", windowId });
  }

  /** A normal tab closes everywhere; a pin unloads and keeps its placeholders. */
  private dropOrUnload(tab: DeckTab): void {
    if (isKept(tab)) {
      this.unlink(tab.id);
      backToPin(tab);
      return;
    }
    else this.removeTabRow(tab.id);
  }

  private unload(ids: string[]): void {
    // Landing must not reopen a tab that is itself being unloaded in this batch.
    const batch = new Set(ids);
    for (const id of ids) {
      const tab = this.tab(id);
      const link = tab ? this.link(tab.id) : undefined;
      if (!tab || !link) continue;
      const onScreen = this.view(link.windowId).activeChromeTabId === link.chromeTabId;
      this.unlink(tab.id);
      if (onScreen) this.land(tab, link.windowId, batch);
      this.effects.push({ kind: "removeTab", chromeTabId: link.chromeTabId });
    }
  }

  private arrange(spaceId: string, pinned: string[], normal: string[]): void {
    // An essential, or a tab dragged over from another space (the sidebar
    // switches space while dragging), joins this space.
    const inSpace = (id: string) => this.tab(id) != null;
    const pins = pinned.filter(inSpace);
    const rest = normal.filter(inSpace);
    const elsewhere = (id: string) => this.tab(id)?.spaceId !== spaceId;
    const toPin = pins.filter(
      (id) => this.tab(id)?.kind !== "pinned" || this.tab(id)?.folderId || elsewhere(id),
    );
    const toUnpin = rest.filter(
      (id) => this.tab(id)?.kind !== "normal" || this.tab(id)?.folderId || elsewhere(id),
    );
    if (toPin.length > 0) this.move(toPin, { section: "pinned", spaceId });
    if (toUnpin.length > 0) this.move(toUnpin, { section: "normal", spaceId });
    if (pins.length > 0) this.reorder(pins);
    if (rest.length > 0) this.reorder(rest);
  }

  private reorder(ids: string[]): void {
    const wanted = new Set(ids);
    const moving = ids.flatMap((id) => {
      const tab = this.tab(id);
      return tab ? [tab] : [];
    });
    if (moving.length !== wanted.size) return;
    let next = 0;
    this.state.tabs = this.state.tabs.map((tab) => (wanted.has(tab.id) ? moving[next++]! : tab));
  }

  // ------------------------------------------------------------ pins

  private pin(ids: string[]): void {
    for (const id of ids) {
      const tab = this.tab(id);
      if (tab?.kind !== "normal" || !tab.spaceId) continue;
      this.move([tab.id], { section: "pinned", spaceId: tab.spaceId });
    }
  }

  private unpin(ids: string[], spaceId: string | undefined): void {
    for (const id of ids) {
      const tab = this.tab(id);
      if (!tab || tab.kind === "normal") continue;
      const target = tab.spaceId ?? spaceId ?? this.state.lastSpaceId ?? this.state.spaces[0]?.id;
      if (!target) continue;
      const list = (row: DeckTab) => row.kind === "normal" && row.spaceId === target;
      this.state.tabs = this.state.tabs.filter((row) => row.id !== id);
      this.insertAtTop([asKind(tab, "normal", target)], list);
    }
  }

  private move(ids: string[], to: MoveTarget): void {
    if (to.section === "essentials") {
      // Zen's grid: 4 columns by 3 rows. Essentials already there can reorder.
      let room = MAX_ESSENTIALS - this.state.tabs.filter((tab) => tab.kind === "essential").length;
      ids = ids.filter((id) => this.tab(id)?.kind === "essential" || room-- > 0);
      if (ids.length === 0) return;
    }
    const wanted = new Set(ids);
    if (to.beforeId && wanted.has(to.beforeId)) return;
    if (to.section !== "essentials" && !this.state.spaces.some((space) => space.id === to.spaceId)) return;
    const folder =
      to.section !== "essentials" && to.folderId
        ? this.state.folders.find((row) => row.id === to.folderId && row.spaceId === to.spaceId)
        : undefined;
    if (to.section !== "essentials" && to.folderId && !folder) return;
    // A folder decides its tabs' kind, whatever section was asked for.
    const section = folder ? (folder.pinned === false ? "normal" : "pinned") : to.section;
    const moving = this.state.tabs.filter((tab) => wanted.has(tab.id));
    if (moving.length === 0) return;
    this.state.tabs = this.state.tabs.filter((tab) => !wanted.has(tab.id));
    const moved = moving.map((tab) => {
      if (to.section === "essentials") return asKind(tab, "essential", undefined);
      const kinded = asKind(tab, section === "normal" ? "normal" : "pinned", to.spaceId);
      return folder ? { ...kinded, folderId: folder.id } : kinded;
    });
    this.insertBefore(moved, to.beforeId);
  }

  private renameTab(id: string, name: string): void {
    const tab = this.tab(id);
    if (!tab) return;
    const cleaned = name.trim().replace(/\s+/g, " ");
    if (cleaned) tab.name = cleaned;
    else delete tab.name;
  }

  private resetPinnedUrl(id: string): void {
    const tab = this.tab(id);
    if (!tab?.pinnedUrl || tab.url === tab.pinnedUrl) return;
    tab.url = tab.pinnedUrl;
    const link = this.link(id);
    if (link) this.effects.push({ kind: "navigateTab", chromeTabId: link.chromeTabId, url: tab.url });
  }

  private setPinnedUrl(id: string, url: string | undefined): void {
    const tab = this.tab(id);
    if (!tab || tab.kind === "normal") return;
    const next = (url ?? tab.url).trim();
    if (!next) return;
    tab.pinnedUrl = next;
    if (next === tab.url) {
      tab.pinnedTitle = tab.title;
      if (tab.favicon) tab.pinnedFavicon = tab.favicon;
      else delete tab.pinnedFavicon;
    } else {
      delete tab.pinnedTitle;
      delete tab.pinnedFavicon;
      // Not loaded: it already shows the new pinned page.
      if (!this.link(id)) backToPin(tab);
    }
  }

  // ------------------------------------------------------------ folders

  private createFolder(spaceId: string, name: string, pinned?: boolean): void {
    const cleaned = cleanName(name);
    if (!cleaned || !this.state.spaces.some((space) => space.id === spaceId)) return;
    const folder: DeckFolder = { id: this.ctx.newId(), spaceId, name: cleaned, collapsed: false, pinned: pinned ?? true };
    this.state.folders.push(folder);
  }

  private renameFolder(id: string, name: string): void {
    const folder = this.state.folders.find((row) => row.id === id);
    const cleaned = cleanName(name);
    if (folder && cleaned) folder.name = cleaned;
  }

  /** The folder and its tabs go. A window showing one of them lands first. */
  private deleteFolder(id: string): void {
    if (!this.state.folders.some((folder) => folder.id === id)) return;
    this.state.folders = this.state.folders.filter((folder) => folder.id !== id);
    this.removeTabs(this.state.tabs.filter((tab) => tab.folderId === id));
  }

  /**
   * Deletes the rows and their Chrome tabs and placeholders. A window showing
   * one of them lands elsewhere first (story 4's rule).
   */
  private removeTabs(doomed: DeckTab[]): void {
    if (doomed.length === 0) return;
    // Remember before the rows go (removeTabRow below then finds nothing to remember).
    for (const tab of doomed) this.rememberClosed(tab);
    const doomedIds = new Set(doomed.map((tab) => tab.id));
    this.state.tabs = this.state.tabs.filter((tab) => !doomedIds.has(tab.id));
    for (const [key, view] of Object.entries(this.session.windows)) {
      const shown = view.activeChromeTabId;
      if (shown == null) continue;
      const deckTabId =
        this.placeholder(shown)?.deckTabId ?? findTabIdByChromeId(this.session, shown);
      const leaving = doomed.find((tab) => tab.id === deckTabId);
      if (leaving) this.land(leaving, Number(key));
    }
    for (const tab of doomed) {
      const link = this.link(tab.id);
      if (link) this.effects.push({ kind: "removeTab", chromeTabId: link.chromeTabId });
      for (const [chromeTabId, placeholder] of Object.entries(this.session.placeholders)) {
        if (placeholder.deckTabId === tab.id) {
          this.effects.push({ kind: "removeTab", chromeTabId: Number(chromeTabId) });
        }
      }
      this.removeTabRow(tab.id);
    }
  }

  private placeFolder(
    id: string,
    pinned: boolean,
    beforeFolderId: string | undefined,
    spaceId?: string,
  ): void {
    const folder = this.state.folders.find((row) => row.id === id);
    if (!folder || beforeFolderId === id) return;
    if (spaceId && !this.state.spaces.some((space) => space.id === spaceId)) return;
    const target = spaceId ?? folder.spaceId;
    folder.pinned = pinned;
    folder.spaceId = target;
    this.state.folders = this.state.folders.filter((row) => row !== folder);
    const at = beforeFolderId ? this.state.folders.findIndex((row) => row.id === beforeFolderId) : -1;
    if (at === -1) this.state.folders.push(folder);
    else this.state.folders.splice(at, 0, folder);
    const kind = pinned ? "pinned" : "normal";
    this.state.tabs = this.state.tabs.map((tab) =>
      tab.folderId === id && (tab.kind !== kind || tab.spaceId !== target)
        ? { ...asKind(tab, kind, target), folderId: id }
        : tab,
    );
  }

  private toggleFolder(id: string): void {
    const folder = this.state.folders.find((row) => row.id === id);
    if (folder) folder.collapsed = !folder.collapsed;
  }

  // ------------------------------------------------------------ spaces

  private createSpace(name: string, windowId: number | undefined): void {
    const cleaned = cleanName(name);
    if (!cleaned) return;
    const space: DeckSpace = { id: this.ctx.newId(), name: cleaned };
    this.state.spaces.push(space);
    if (windowId != null) this.switchSpace(windowId, space.id);
  }

  private renameSpace(id: string, name: string): void {
    const space = this.state.spaces.find((row) => row.id === id);
    const cleaned = cleanName(name);
    if (space && cleaned) space.name = cleaned;
  }

  private setSpaceIcon(id: string, icon: string): void {
    const space = this.state.spaces.find((row) => row.id === id);
    if (!space) return;
    const cleaned = icon.trim();
    if (cleaned && cleaned.length <= ICON_MAX) space.icon = cleaned;
    else if (!cleaned) delete space.icon;
  }

  private stepSpace(windowId: number, step: 1 | -1): void {
    const spaces = this.state.spaces;
    if (spaces.length < 2) return;
    const current = windowSpaceId(this.session, windowId) ?? this.state.lastSpaceId;
    const at = Math.max(
      0,
      spaces.findIndex((space) => space.id === current),
    );
    const next = spaces[(at + step + spaces.length) % spaces.length];
    if (next) this.switchSpace(windowId, next.id);
  }

  /** Deletes the space with its tabs. The last space cannot be deleted. */
  private deleteSpace(id: string): void {
    if (this.state.spaces.length <= 1 || !this.state.spaces.some((space) => space.id === id)) return;
    for (const tab of this.state.tabs.filter((row) => row.spaceId === id)) {
      const link = this.link(tab.id);
      if (link) this.effects.push({ kind: "removeTab", chromeTabId: link.chromeTabId });
      this.removeTabRow(tab.id);
    }
    this.state.folders = this.state.folders.filter((folder) => folder.spaceId !== id);
    this.state.spaces = this.state.spaces.filter((space) => space.id !== id);
    if (this.state.lastSpaceId === id) this.state.lastSpaceId = this.state.spaces[0]?.id;
    const fallback = this.state.spaces[0]?.id;
    for (const [windowId, view] of Object.entries(this.session.windows)) {
      if (view.spaceId === id && fallback) this.switchSpace(Number(windowId), fallback, true);
    }
  }

  /**
   * Show `spaceId` in the window and put back the tab that was on screen
   * when it was left (else its last-used tab), loading it or pulling it
   * from another window if needed, or Deck's New Tab when the space is
   * empty (story 9).
   */
  private switchSpace(windowId: number, spaceId: string, force = false): void {
    if (!this.state.spaces.some((space) => space.id === spaceId)) return;
    const leaving = windowSpaceId(this.session, windowId);
    if (!force && leaving === spaceId) return;
    // Left on a New Tab, a space comes back on a New Tab, not its last tab.
    const view = this.view(windowId);
    const onScreen = view.activeChromeTabId;
    const onNewTab =
      onScreen != null &&
      !findTabByChromeId(this.model, onScreen) &&
      !this.session.placeholders[String(onScreen)];
    // Capture the tab on screen for the space being left, whatever path got
    // it there, so coming back lands on it again.
    if (leaving && leaving !== spaceId && !onNewTab && onScreen != null) {
      const onScreenTab = findTabByChromeId(this.model, onScreen);
      if (onScreenTab) this.rememberActive(windowId, onScreenTab);
    }
    const marked = new Set(view.newTabSpaces ?? []);
    if (leaving && leaving !== spaceId) {
      if (onNewTab) marked.add(leaving);
      else marked.delete(leaving);
    }
    const backToNewTab = marked.delete(spaceId);
    if (marked.size > 0) view.newTabSpaces = [...marked];
    else delete view.newTabSpaces;
    this.showSpace(windowId, spaceId);
    if (backToNewTab) {
      this.effects.push({ kind: "openNewTab", windowId });
      return;
    }
    // Land on the tab that was on screen when this space was left (an
    // essential counts), else its most recent tab, else Deck's New Tab.
    const rememberedId = view.activeBySpace?.[spaceId];
    const remembered = rememberedId ? this.tab(rememberedId) : undefined;
    let best: DeckTab | undefined;
    if (remembered && (remembered.kind === "essential" || remembered.spaceId === spaceId)) {
      best = remembered;
    } else {
      if (rememberedId && view.activeBySpace) {
        const activeBySpace = { ...view.activeBySpace };
        delete activeBySpace[spaceId];
        view.activeBySpace = activeBySpace;
      }
      for (const tab of this.state.tabs) {
        if (tab.spaceId !== spaceId) continue;
        if (!best || tab.lastUsed > best.lastUsed) best = tab;
      }
    }
    if (best) this.open(best.id, windowId);
    else this.effects.push({ kind: "openNewTab", windowId });
  }

  // ------------------------------------------------------------ Chrome events

  private linked(deckTabId: string, chromeTabId: number, windowId: number): void {
    if (!this.tab(deckTabId)) {
      // Closed while Chrome was still creating it.
      this.effects.push({ kind: "removeTab", chromeTabId });
      return;
    }
    this.session.links[deckTabId] = { chromeTabId, windowId };
  }

  private placeholderLinked(
    deckTabId: string,
    chromeTabId: number,
    windowId: number,
    active: boolean,
  ): void {
    if (!this.tab(deckTabId)) {
      this.effects.push({ kind: "removeTab", chromeTabId });
      return;
    }
    this.session.placeholders[String(chromeTabId)] = { deckTabId, windowId };
    if (active) this.view(windowId).activeChromeTabId = chromeTabId;
  }

  private chromeTabChanged(event: Extract<DeckEvent, { type: "chromeTabChanged" }>): void {
    if (this.placeholder(event.chromeTabId)) return;
    const tab = findTabByChromeId(this.model, event.chromeTabId);
    if (tab) {
      if (event.url && !isPlaceholderUrl(event.url)) tab.url = event.url;
      if (event.title) tab.title = event.title;
      if (event.favicon) tab.favicon = event.favicon;
      // A pin on its pinned page keeps that page's title and icon for when it closes.
      if (tab.pinnedUrl && tab.url === tab.pinnedUrl) {
        if (event.title) tab.pinnedTitle = tab.title;
        if (event.favicon) tab.pinnedFavicon = event.favicon;
      }
      return;
    }
    if (isPlaceholderUrl(event.url)) return;
    if (event.external && this.reuseFor(event)) return;
    this.adopt(event);
  }

  /**
   * A link from another app for a page Deck already has in this window's
   * space: that tab shows it. A loaded one is brought here and the new Chrome
   * tab closes; an unloaded one takes the new Chrome tab as its own.
   */
  private reuseFor(event: Extract<DeckEvent, { type: "chromeTabChanged" }>): boolean {
    const target = normalizeComparableUrl(event.url);
    const spaceId = windowSpaceId(this.session, event.windowId) ?? this.state.lastSpaceId;
    if (!target || !spaceId) return false;
    let match: DeckTab | undefined;
    for (const tab of spaceTabs(this.state, spaceId)) {
      if (normalizeComparableUrl(tab.url) !== target) continue;
      if (!match || tab.lastUsed > match.lastUsed) match = tab;
    }
    if (!match) return false;
    if (this.link(match.id)) {
      this.open(match.id, event.windowId);
      this.effects.push({ kind: "removeTab", chromeTabId: event.chromeTabId });
      return true;
    }
    this.session.links[match.id] = { chromeTabId: event.chromeTabId, windowId: event.windowId };
    this.dropPlaceholders(match.id, event.windowId);
    this.touch(match);
    if (match.spaceId) this.showSpace(event.windowId, match.spaceId);
    match.url = event.url;
    if (event.title) match.title = event.title;
    return true;
  }

  /** A Chrome tab Deck did not create becomes a normal tab (story 6). */
  private adopt(event: Extract<DeckEvent, { type: "chromeTabChanged" }>): DeckTab | undefined {
    const spaceId = windowSpaceId(this.session, event.windowId) ?? this.ensureWindowSpace(event.windowId);
    if (!spaceId) return undefined;
    const tab: DeckTab = {
      id: this.ctx.newId(),
      url: event.url,
      title: event.title || event.url,
      kind: "normal",
      spaceId,
      lastUsed: event.active ? this.ctx.now : 0,
      ...(event.favicon ? { favicon: event.favicon } : {}),
    };
    const opener =
      event.openerChromeTabId != null ? findTabByChromeId(this.model, event.openerChromeTabId) : undefined;
    if (opener?.kind === "normal" && opener.spaceId === spaceId) {
      const index = this.state.tabs.indexOf(opener);
      this.state.tabs.splice(index + 1, 0, tab);
    } else {
      this.insertAtTop([tab], (row) => row.kind === "normal" && row.spaceId === spaceId);
    }
    this.session.links[tab.id] = { chromeTabId: event.chromeTabId, windowId: event.windowId };
    return tab;
  }

  private chromeTabActivated(chromeTabId: number, windowId: number): void {
    const view = this.view(windowId);
    const already = view.activeChromeTabId === chromeTabId;
    view.activeChromeTabId = chromeTabId;
    const placeholder = this.placeholder(chromeTabId);
    if (placeholder) {
      // Chrome echoing a placeholder Deck just opened (it is already the
      // window's active tab here): stay put. The user switching to it from
      // another tab: bring the live tab here.
      if (!already) this.open(placeholder.deckTabId, windowId);
      return;
    }
    const tab = findTabByChromeId(this.model, chromeTabId);
    if (!tab) return;
    this.touch(tab);
    if (tab.spaceId) this.showSpace(windowId, tab.spaceId);
    else this.state.lastSpaceId = windowSpaceId(this.session, windowId) ?? this.state.lastSpaceId;
    this.rememberActive(windowId, tab);
  }

  /** Chrome's ×, middle-click, "Close other tabs": the Ctrl+W rule, after the fact (story 5). */
  private chromeTabRemoved(event: Extract<DeckEvent, { type: "chromeTabRemoved" }>): void {
    const key = String(event.chromeTabId);
    if (this.session.placeholders[key]) {
      delete this.session.placeholders[key];
      return;
    }
    const tab = findTabByChromeId(this.model, event.chromeTabId);
    if (!tab) return;
    const link = this.link(tab.id);
    this.unlink(tab.id);
    if (event.windowClosing) return;
    const wasActive =
      event.wasActive ??
      (link != null &&
        this.session.windows[String(link.windowId)]?.activeChromeTabId === event.chromeTabId);
    if (wasActive && link) this.land(tab, link.windowId);
    if (!isKept(tab)) this.removeTabRow(tab.id);
    // Closed by the user (not with its window): the pin goes back to its URL.
    else backToPin(tab);
  }

  private chromeTabAttached(chromeTabId: number, windowId: number): void {
    for (const link of Object.values(this.session.links)) {
      if (link.chromeTabId === chromeTabId) link.windowId = windowId;
    }
    const placeholder = this.placeholder(chromeTabId);
    if (placeholder) placeholder.windowId = windowId;
  }

  private chromeTabReplaced(added: number, removed: number): void {
    for (const link of Object.values(this.session.links)) {
      if (link.chromeTabId === removed) link.chromeTabId = added;
    }
    const placeholder = this.session.placeholders[String(removed)];
    if (placeholder) {
      delete this.session.placeholders[String(removed)];
      this.session.placeholders[String(added)] = placeholder;
    }
    for (const view of Object.values(this.session.windows)) {
      if (view.activeChromeTabId === removed) view.activeChromeTabId = added;
    }
  }

  private chromeTabFound(event: Extract<DeckEvent, { type: "chromeTabFound" }>): void {
    if (findTabByChromeId(this.model, event.chromeTabId) || this.placeholder(event.chromeTabId)) return;
    if (event.active) this.view(event.windowId).activeChromeTabId = event.chromeTabId;
    if (isPlaceholderUrl(event.url)) return;
    const spaceId = windowSpaceId(this.session, event.windowId);
    const unloaded = (tab: DeckTab) => tab.url === event.url && this.link(tab.id) == null;
    const match =
      this.state.tabs.find((tab) => unloaded(tab) && (tab.kind === "essential" || tab.spaceId === spaceId)) ??
      this.state.tabs.find(unloaded);
    if (event.pinned) this.effects.push({ kind: "unpinChromeTab", chromeTabId: event.chromeTabId });
    if (match) {
      this.session.links[match.id] = { chromeTabId: event.chromeTabId, windowId: event.windowId };
      if (event.title) match.title = event.title;
      return;
    }
    const { pinned, ...found } = event;
    const adopted = this.adopt({ ...found, type: "chromeTabChanged" });
    if (pinned && adopted?.spaceId) this.move([adopted.id], { section: "pinned", spaceId: adopted.spaceId });
  }

  private chromeTabPinned(chromeTabId: number): void {
    const tab = findTabByChromeId(this.model, chromeTabId);
    if (!tab) return;
    this.effects.push({ kind: "unpinChromeTab", chromeTabId });
    if (tab.kind === "normal" && tab.spaceId) this.move([tab.id], { section: "pinned", spaceId: tab.spaceId });
  }

  /** Focusing a window whose tab on screen is a placeholder pulls the live tab over. */
  private windowFocused(windowId: number | undefined): void {
    if (windowId == null) {
      delete this.session.focusedWindowId;
      return;
    }
    // The adapter reports the window that really has focus once Chrome's
    // events are quiet, and asks again while it shows a placeholder. Right
    // after Deck's own move that may be a window Chrome raised by itself, so
    // wait it out; the next report decides.
    this.session.focusedWindowId = windowId;
    if (this.ctx.now - (this.session.movedAt ?? 0) < MOVE_SETTLE_MS) return;
    const active = this.session.windows[String(windowId)]?.activeChromeTabId;
    const placeholder = active != null ? this.placeholder(active) : undefined;
    if (placeholder) this.open(placeholder.deckTabId, windowId);
  }

  private windowOpened(windowId: number): void {
    if (this.session.windows[String(windowId)]?.spaceId) return;
    this.ensureWindowSpace(windowId);
  }

  /** A new window shows the last space used (story 11). */
  private ensureWindowSpace(windowId: number): string | undefined {
    let spaceId = this.state.lastSpaceId ?? this.state.spaces[0]?.id;
    if (!spaceId) {
      const space: DeckSpace = { id: this.ctx.newId(), name: DEFAULT_SPACE_NAME };
      this.state.spaces.push(space);
      spaceId = space.id;
    }
    this.showSpace(windowId, spaceId);
    return spaceId;
  }

  /** Every tab in it unloads; nothing is removed from Deck (story 10). */
  private windowClosed(windowId: number): void {
    delete this.session.windows[String(windowId)];
    if (this.session.focusedWindowId === windowId) delete this.session.focusedWindowId;
    for (const [id, link] of Object.entries(this.session.links)) {
      if (link.windowId === windowId) this.unlink(id);
    }
    for (const [chromeTabId, placeholder] of Object.entries(this.session.placeholders)) {
      if (placeholder.windowId === windowId) delete this.session.placeholders[chromeTabId];
    }
  }
}

/** The tab as another kind, with the fields that kind keeps (no folder on normal tabs, etc). */
/** A closed pin shows its pinned page again: URL, and its title and icon when known. */
function backToPin(tab: DeckTab): void {
  if (!tab.pinnedUrl || tab.url === tab.pinnedUrl) return;
  tab.url = tab.pinnedUrl;
  tab.title = tab.pinnedTitle ?? tab.pinnedUrl;
  if (tab.pinnedFavicon) tab.favicon = tab.pinnedFavicon;
  else delete tab.favicon;
}

function asKind(tab: DeckTab, kind: DeckTab["kind"], spaceId: string | undefined): DeckTab {
  const {
    folderId: _folder,
    pinnedUrl,
    pinnedTitle,
    pinnedFavicon,
    name,
    spaceId: _space,
    ...rest
  } = tab;
  const named = name ? { name } : {};
  if (kind === "normal") return { ...rest, ...named, kind, ...(spaceId ? { spaceId } : {}) };
  // Pinning remembers the page it is on now (Zen).
  const pin = pinnedUrl
    ? {
        pinnedUrl,
        ...(pinnedTitle ? { pinnedTitle } : {}),
        ...(pinnedFavicon ? { pinnedFavicon } : {}),
      }
    : {
        pinnedUrl: tab.url,
        pinnedTitle: tab.title,
        ...(tab.favicon ? { pinnedFavicon: tab.favicon } : {}),
      };
  const kept = { ...rest, kind, ...pin, ...named };
  return kind === "essential" ? kept : { ...kept, ...(spaceId ? { spaceId } : {}) };
}
