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
 * - A window shows one space; a space shows in at most one window. Loaded
 *   tabs of every space stay loaded when the window switches space.
 */
import { ctrlWLanding } from "./landing";
import type {
  DeckFolder,
  DeckModel,
  DeckSession,
  DeckSpace,
  DeckState,
  DeckTab,
} from "./schema";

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
  | { kind: "moveTabs"; chromeTabIds: number[]; windowId: number }
  | { kind: "openNewTab"; windowId: number }
  /** Drop the tab's labels, timers, todos, tags and status. */
  | { kind: "forgetTab"; deckTabId: string };

export type MoveTarget =
  | { section: "essentials"; beforeId?: string }
  | { section: "pinned"; spaceId: string; folderId?: string; beforeId?: string }
  | { section: "normal"; spaceId: string; beforeId?: string };

export type DeckEvent =
  // From the side panel, search and commands.
  | { type: "open"; deckTabId: string; windowId: number }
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
  | { type: "resetPinnedUrl"; deckTabId: string }
  /** No `url`: the page the tab shows now becomes its pinned URL. */
  | { type: "setPinnedUrl"; deckTabId: string; url?: string }
  | { type: "createFolder"; spaceId: string; name: string }
  | { type: "renameFolder"; folderId: string; name: string }
  | { type: "deleteFolder"; folderId: string }
  | { type: "toggleFolder"; folderId: string }
  | { type: "createSpace"; name: string; windowId?: number }
  | { type: "renameSpace"; spaceId: string; name: string }
  | { type: "deleteSpace"; spaceId: string }
  | { type: "switchSpace"; windowId: number; spaceId: string }
  // From Chrome.
  /** The Chrome tab a `createTab` effect made. */
  | { type: "linked"; deckTabId: string; chromeTabId: number; windowId: number }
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
    }
  | { type: "chromeTabActivated"; chromeTabId: number; windowId: number }
  | { type: "chromeTabRemoved"; chromeTabId: number; windowClosing: boolean; wasActive: boolean }
  | { type: "windowOpened"; windowId: number }
  | { type: "windowClosed"; windowId: number };

export type DeckResult = { model: DeckModel; effects: DeckEffect[] };

const NAME_MAX = 80;

export function cleanName(name: string): string | undefined {
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (cleaned.length === 0 || cleaned.length > NAME_MAX) return undefined;
  return cleaned;
}

/** Pages that are not a tab of their own: Deck's New Tab, blanks. */
export function isPlaceholderUrl(url: string): boolean {
  if (url === "" || url === "about:blank") return true;
  if (url.startsWith("chrome://newtab")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "chrome-extension:" && parsed.pathname.endsWith("/newtab.html");
  } catch {
    return false;
  }
}

/** First run or a corrupt store: one empty space. */
export function ensureSpace(state: DeckState, ctx: DeckContext): DeckState {
  if (state.spaces.length > 0) return state;
  const space: DeckSpace = { id: ctx.newId(), name: "Space 1" };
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

/** The window showing `spaceId`, if any. */
export function windowShowing(session: DeckSession, spaceId: string): number | undefined {
  for (const [windowId, view] of Object.entries(session.windows)) {
    if (view.spaceId === spaceId) return Number(windowId);
  }
  return undefined;
}

/** Everything a space shows: the essentials, then its own tabs. */
export function spaceTabs(state: DeckState, spaceId: string | undefined): DeckTab[] {
  return state.tabs.filter((tab) => tab.kind === "essential" || tab.spaceId === spaceId);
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
      case "open":
        return this.open(event.deckTabId, event.windowId);
      case "closeOrUnload":
        return this.closeOrUnload(event);
      case "pin":
        return this.pin(event.deckTabIds);
      case "unpin":
        return this.unpin(event.deckTabIds, event.spaceId);
      case "move":
        return this.move(event.deckTabIds, event.to);
      case "resetPinnedUrl":
        return this.resetPinnedUrl(event.deckTabId);
      case "setPinnedUrl":
        return this.setPinnedUrl(event.deckTabId, event.url);
      case "createFolder":
        return this.createFolder(event.spaceId, event.name);
      case "renameFolder":
        return this.renameFolder(event.folderId, event.name);
      case "deleteFolder":
        return this.deleteFolder(event.folderId);
      case "toggleFolder":
        return this.toggleFolder(event.folderId);
      case "createSpace":
        return this.createSpace(event.name, event.windowId);
      case "renameSpace":
        return this.renameSpace(event.spaceId, event.name);
      case "deleteSpace":
        return this.deleteSpace(event.spaceId);
      case "switchSpace":
        return this.switchSpace(event.windowId, event.spaceId);
      case "linked":
        return this.linked(event.deckTabId, event.chromeTabId, event.windowId);
      case "chromeTabChanged":
        return this.chromeTabChanged(event);
      case "chromeTabActivated":
        return this.chromeTabActivated(event.chromeTabId, event.windowId);
      case "chromeTabRemoved":
        return this.chromeTabRemoved(event);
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

  private removeTabRow(id: string): void {
    this.state.tabs = this.state.tabs.filter((tab) => tab.id !== id);
    this.unlink(id);
    this.effects.push({ kind: "forgetTab", deckTabId: id });
  }

  private setWindowSpace(windowId: number, spaceId: string | undefined): void {
    this.session.windows[String(windowId)] = spaceId ? { spaceId } : {};
  }

  /**
   * Make `windowId` show `spaceId`. A space shows in one window only, so if
   * another window had it, the two windows swap spaces, and the loaded tabs
   * of each follow their space into its window.
   */
  private showSpace(windowId: number, spaceId: string): void {
    this.state.lastSpaceId = spaceId;
    const previous = windowSpaceId(this.session, windowId);
    if (previous === spaceId) return;
    const other = windowShowing(this.session, spaceId);
    this.setWindowSpace(windowId, spaceId);
    if (other != null && other !== windowId) this.setWindowSpace(other, previous);
    this.moveLoadedTabs(spaceId, windowId);
    if (other != null && other !== windowId && previous) this.moveLoadedTabs(previous, other);
  }

  /** Loaded tabs of `spaceId` that live in another window move to `windowId`. */
  private moveLoadedTabs(spaceId: string, windowId: number): void {
    const chromeTabIds: number[] = [];
    for (const tab of this.state.tabs) {
      if (tab.kind === "essential" || tab.spaceId !== spaceId) continue;
      const link = this.link(tab.id);
      if (!link || link.windowId === windowId) continue;
      link.windowId = windowId;
      chromeTabIds.push(link.chromeTabId);
    }
    if (chromeTabIds.length > 0) this.effects.push({ kind: "moveTabs", chromeTabIds, windowId });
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

  private open(deckTabId: string, windowId: number): void {
    const tab = this.tab(deckTabId);
    if (!tab) return;
    this.touch(tab);
    const link = this.link(tab.id);
    if (link) {
      if (tab.spaceId) this.showSpace(link.windowId, tab.spaceId);
      this.effects.push({ kind: "activateTab", chromeTabId: link.chromeTabId, windowId: link.windowId });
      return;
    }
    let target = windowId;
    if (tab.spaceId) {
      target = windowShowing(this.session, tab.spaceId) ?? windowId;
      this.showSpace(target, tab.spaceId);
    }
    this.effects.push({
      kind: "createTab",
      deckTabId: tab.id,
      windowId: target,
      url: tab.url,
      active: true,
    });
  }

  // ------------------------------------------------------------ Ctrl+W

  private closeOrUnload(event: Extract<DeckEvent, { type: "closeOrUnload" }>): void {
    const tab = event.deckTabId
      ? this.tab(event.deckTabId)
      : event.chromeTabId != null
        ? findTabByChromeId(this.model, event.chromeTabId)
        : undefined;
    // Not a Deck tab: Deck's New Tab page. Ctrl+W does nothing there.
    if (!tab) return;
    const link = this.link(tab.id);
    const windowId = link?.windowId ?? event.windowId;
    if (event.active) this.land(tab, windowId);
    if (link) this.effects.push({ kind: "removeTab", chromeTabId: link.chromeTabId });
    this.dropOrUnload(tab);
  }

  /** Ctrl+W's landing spot, opened before the current tab goes (story 4). */
  private land(leaving: DeckTab, windowId: number): void {
    const spaceId = windowSpaceId(this.session, windowId) ?? leaving.spaceId;
    const landing = ctrlWLanding({
      leaving,
      spaceTabs: spaceTabs(this.state, spaceId),
      isLoaded: (id) => this.link(id) != null,
    });
    if (landing) this.open(landing.id, windowId);
    else this.effects.push({ kind: "openNewTab", windowId });
  }

  private dropOrUnload(tab: DeckTab): void {
    if (isKept(tab)) this.unlink(tab.id);
    else this.removeTabRow(tab.id);
  }

  // ------------------------------------------------------------ pins

  private pin(ids: string[]): void {
    const moving = ids.map((id) => this.tab(id)).filter((tab) => tab?.kind === "normal");
    for (const tab of moving) {
      if (!tab?.spaceId) continue;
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
      this.followSpace(tab.id, target);
    }
  }

  private move(ids: string[], to: MoveTarget): void {
    const wanted = new Set(ids);
    if (to.beforeId && wanted.has(to.beforeId)) return;
    if (to.section !== "essentials" && !this.state.spaces.some((space) => space.id === to.spaceId)) return;
    if (
      to.section === "pinned" &&
      to.folderId &&
      !this.state.folders.some((folder) => folder.id === to.folderId && folder.spaceId === to.spaceId)
    ) {
      return;
    }
    const moving = this.state.tabs.filter((tab) => wanted.has(tab.id));
    if (moving.length === 0) return;
    this.state.tabs = this.state.tabs.filter((tab) => !wanted.has(tab.id));
    const moved = moving.map((tab) => {
      if (to.section === "essentials") return asKind(tab, "essential", undefined);
      if (to.section === "normal") return asKind(tab, "normal", to.spaceId);
      const pinned = asKind(tab, "pinned", to.spaceId);
      return to.folderId ? { ...pinned, folderId: to.folderId } : pinned;
    });
    this.insertBefore(moved, to.beforeId);
    if (to.section !== "essentials") for (const tab of moved) this.followSpace(tab.id, to.spaceId);
  }

  /** A loaded tab that changed space goes to the window showing that space, if any. */
  private followSpace(deckTabId: string, spaceId: string): void {
    const link = this.link(deckTabId);
    const windowId = windowShowing(this.session, spaceId);
    if (!link || windowId == null || link.windowId === windowId) return;
    link.windowId = windowId;
    this.effects.push({ kind: "moveTabs", chromeTabIds: [link.chromeTabId], windowId });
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
    if (next) tab.pinnedUrl = next;
  }

  // ------------------------------------------------------------ folders

  private createFolder(spaceId: string, name: string): void {
    const cleaned = cleanName(name);
    if (!cleaned || !this.state.spaces.some((space) => space.id === spaceId)) return;
    const folder: DeckFolder = { id: this.ctx.newId(), spaceId, name: cleaned, collapsed: false };
    this.state.folders.push(folder);
  }

  private renameFolder(id: string, name: string): void {
    const folder = this.state.folders.find((row) => row.id === id);
    const cleaned = cleanName(name);
    if (folder && cleaned) folder.name = cleaned;
  }

  /** The folder goes; its pins stay pinned, outside any folder. */
  private deleteFolder(id: string): void {
    this.state.folders = this.state.folders.filter((folder) => folder.id !== id);
    for (const tab of this.state.tabs) if (tab.folderId === id) delete tab.folderId;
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
    const windowId = windowShowing(this.session, id);
    if (windowId != null) {
      this.setWindowSpace(windowId, this.unshownSpace()?.id);
      const next = windowSpaceId(this.session, windowId);
      if (next) this.switchSpace(windowId, next, true);
    }
  }

  /**
   * Show `spaceId` in the window and focus its last-used tab, loading it if
   * needed, or Deck's New Tab when the space is empty (story 9).
   */
  private switchSpace(windowId: number, spaceId: string, force = false): void {
    if (!this.state.spaces.some((space) => space.id === spaceId)) return;
    if (!force && windowSpaceId(this.session, windowId) === spaceId) return;
    this.showSpace(windowId, spaceId);
    let best: DeckTab | undefined;
    for (const tab of this.state.tabs) {
      if (tab.spaceId !== spaceId) continue;
      if (!best || tab.lastUsed > best.lastUsed) best = tab;
    }
    if (best) this.open(best.id, windowId);
    else this.effects.push({ kind: "openNewTab", windowId });
  }

  /** The space a new window should show: the last one used, else the first not shown anywhere. */
  private unshownSpace(): DeckSpace | undefined {
    const shown = new Set(Object.values(this.session.windows).map((view) => view.spaceId));
    const last = this.state.spaces.find((space) => space.id === this.state.lastSpaceId);
    if (last && !shown.has(last.id)) return last;
    return this.state.spaces.find((space) => !shown.has(space.id));
  }

  // ------------------------------------------------------------ Chrome events

  private linked(deckTabId: string, chromeTabId: number, windowId: number): void {
    const tab = this.tab(deckTabId);
    if (!tab) {
      // Closed while Chrome was still creating it.
      this.effects.push({ kind: "removeTab", chromeTabId });
      return;
    }
    this.session.links[deckTabId] = { chromeTabId, windowId };
  }

  private chromeTabChanged(event: Extract<DeckEvent, { type: "chromeTabChanged" }>): void {
    const tab = findTabByChromeId(this.model, event.chromeTabId);
    if (tab) {
      if (event.url && !isPlaceholderUrl(event.url)) tab.url = event.url;
      if (event.title) tab.title = event.title;
      if (event.favicon) tab.favicon = event.favicon;
      return;
    }
    if (isPlaceholderUrl(event.url)) return;
    this.adopt(event);
  }

  /** A Chrome tab Deck did not create becomes a normal tab (story 6). */
  private adopt(event: Extract<DeckEvent, { type: "chromeTabChanged" }>): void {
    const spaceId = windowSpaceId(this.session, event.windowId) ?? this.ensureWindowSpace(event.windowId);
    if (!spaceId) return;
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
  }

  private chromeTabActivated(chromeTabId: number, windowId: number): void {
    const tab = findTabByChromeId(this.model, chromeTabId);
    if (!tab) return;
    this.touch(tab);
    if (tab.spaceId) this.showSpace(windowId, tab.spaceId);
    else this.state.lastSpaceId = windowSpaceId(this.session, windowId) ?? this.state.lastSpaceId;
  }

  /** Chrome's ×, middle-click, "Close other tabs": the Ctrl+W rule, after the fact (story 5). */
  private chromeTabRemoved(event: Extract<DeckEvent, { type: "chromeTabRemoved" }>): void {
    const tab = findTabByChromeId(this.model, event.chromeTabId);
    if (!tab) return;
    const link = this.link(tab.id);
    if (event.windowClosing) {
      this.unlink(tab.id);
      return;
    }
    this.unlink(tab.id);
    if (event.wasActive && link) this.land(tab, link.windowId);
    if (!isKept(tab)) this.removeTabRow(tab.id);
  }

  private windowOpened(windowId: number): void {
    if (this.session.windows[String(windowId)]) return;
    this.ensureWindowSpace(windowId);
  }

  private ensureWindowSpace(windowId: number): string | undefined {
    let space = this.unshownSpace();
    if (!space) {
      space = { id: this.ctx.newId(), name: `Space ${this.state.spaces.length + 1}` };
      this.state.spaces.push(space);
    }
    this.setWindowSpace(windowId, space.id);
    this.state.lastSpaceId = space.id;
    return space.id;
  }

  /** Every tab in it unloads; nothing is removed from Deck (story 10). */
  private windowClosed(windowId: number): void {
    delete this.session.windows[String(windowId)];
    for (const [id, link] of Object.entries(this.session.links)) {
      if (link.windowId === windowId) this.unlink(id);
    }
  }
}

/** The tab as another kind, with the fields that kind keeps (no folder on normal tabs, etc). */
function asKind(tab: DeckTab, kind: DeckTab["kind"], spaceId: string | undefined): DeckTab {
  const { folderId: _folder, pinnedUrl, spaceId: _space, ...rest } = tab;
  if (kind === "normal") return { ...rest, kind, ...(spaceId ? { spaceId } : {}) };
  const kept = { ...rest, kind, pinnedUrl: pinnedUrl ?? tab.url };
  return kind === "essential" ? kept : { ...kept, ...(spaceId ? { spaceId } : {}) };
}
