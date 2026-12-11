/**
 * A small Chrome for tests: windows, tabs, focus, and the events Chrome
 * sends back for each call, in Chrome's order. It drives the real adapter
 * and reducer the way `register.ts` does: Chrome events queue behind the
 * running step, and focus is reported once events settle, as the window
 * that really has focus.
 *
 * Chrome behaviours it copies (Windows desktop):
 * - Removing or moving out the active tab activates its right neighbour,
 *   else the left one.
 * - A moved tab is not active in its new window until activated.
 * - Creating an active tab in a window without focus raises that window,
 *   late: after the calls that follow, for `RAISE_MS`. Then the OS gives
 *   focus back to the window Deck focused last.
 */
import { createDeckAdapter, type DeckAdapter, type DeckChromePort } from "./adapter";
import type { StorageArea } from "./store";
import type { DeckEvent } from "../model/reducer";
import { DECK_SESSION_KEY, DECK_STATE_KEY, type DeckModel } from "../model/schema";
import { FOCUS_QUIET_MS, FOCUS_RECHECK_MS, focusedShowsPlaceholder } from "./focus";

/** How long a window Chrome raised by itself keeps focus. */
const RAISE_MS = 300;

type FakeTab = { id: number; windowId: number; url: string; title: string };
type FakeWindow = { tabs: number[]; active?: number };

function memoryArea(initial: Record<string, unknown> = {}): StorageArea {
  const data = structuredClone(initial);
  return {
    get: async (key) => (key in data ? { [key]: structuredClone(data[key]) } : {}),
    set: async (items) => {
      Object.assign(data, structuredClone(items));
    },
  };
}

export class FakeChrome {
  readonly tabs = new Map<number, FakeTab>();
  readonly windows = new Map<number, FakeWindow>();
  focused: number | undefined;
  /** A window Chrome raised on its own, holding focus until `raisedUntil`. */
  private raised: number | undefined;
  private raisedUntil = 0;
  clock = 1_000_000;
  private nextId = 500;
  private pending: DeckEvent[] = [];
  private focusDirty = false;
  readonly deck: DeckAdapter;
  readonly log: string[] = [];

  constructor(start: DeckModel, chromeTabs: { id: number; windowId: number; url: string; active?: boolean }[]) {
    for (const tab of chromeTabs) {
      this.tabs.set(tab.id, { id: tab.id, windowId: tab.windowId, url: tab.url, title: tab.url });
      const window = this.window(tab.windowId);
      window.tabs.push(tab.id);
      if (tab.active) window.active = tab.id;
    }
    this.focused = start.session.focusedWindowId;
    let id = 0;
    this.deck = createDeckAdapter({
      areas: {
        local: memoryArea({ [DECK_STATE_KEY]: start.state }),
        session: memoryArea({ [DECK_SESSION_KEY]: start.session }),
      },
      chrome: this.port(),
      now: () => this.clock,
      newId: () => `id-${++id}`,
      warn: (message, error) => this.log.push(`WARN ${message} ${String(error)}`),
    });
  }

  private window(id: number): FakeWindow {
    let window = this.windows.get(id);
    if (!window) {
      window = { tabs: [] };
      this.windows.set(id, window);
    }
    return window;
  }

  private emit(event: DeckEvent): void {
    this.pending.push(event);
  }

  private focus(windowId: number): void {
    this.raised = undefined;
    if (this.focused === windowId) return;
    this.focused = windowId;
    this.focusDirty = true;
  }

  private activate(windowId: number, tabId: number | undefined): void {
    const window = this.window(windowId);
    if (tabId == null || window.active === tabId) return;
    window.active = tabId;
    this.emit({ type: "chromeTabActivated", chromeTabId: tabId, windowId });
  }

  /** Take `tabId` out of its window; Chrome activates a neighbour if it was active. */
  private detach(tabId: number): void {
    const tab = this.tabs.get(tabId);
    if (!tab) return;
    const window = this.window(tab.windowId);
    const index = window.tabs.indexOf(tabId);
    window.tabs.splice(index, 1);
    if (window.active === tabId) {
      window.active = undefined;
      this.activate(tab.windowId, window.tabs[index] ?? window.tabs[index - 1]);
    }
  }

  port(): DeckChromePort {
    return {
      createTab: async ({ windowId, url, active, index }) => {
        const target = windowId ?? this.focused ?? 1;
        const id = this.nextId++;
        const tab = { id, windowId: target, url: url ?? "chrome://newtab/", title: url ?? "New Tab" };
        this.tabs.set(id, tab);
        const window = this.window(target);
        window.tabs.splice(index ?? window.tabs.length, 0, id);
        this.log.push(`create ${id} in ${target}${active ? " active" : ""}`);
        this.emit({ type: "chromeTabChanged", chromeTabId: id, windowId: target, url: tab.url, title: tab.title });
        if (active) {
          this.activate(target, id);
          if (this.focused !== target) {
            this.raised = target;
            this.raisedUntil = this.clock + RAISE_MS;
          }
        }
        return { id, windowId: target };
      },
      updateTab: async (id, { active, url }) => {
        const tab = this.tabs.get(id);
        if (!tab) throw new Error(`No tab with id: ${id}.`);
        if (url) {
          tab.url = url;
          this.emit({ type: "chromeTabChanged", chromeTabId: id, windowId: tab.windowId, url, title: url });
        }
        if (active) this.activate(tab.windowId, id);
      },
      removeTab: async (id) => {
        const tab = this.tabs.get(id);
        if (!tab) throw new Error(`No tab with id: ${id}.`);
        this.log.push(`remove ${id}`);
        this.detach(id);
        this.tabs.delete(id);
        this.emit({ type: "chromeTabRemoved", chromeTabId: id, windowClosing: false });
      },
      moveTabs: async (ids, windowId) => {
        for (const id of ids) {
          const tab = this.tabs.get(id);
          if (!tab) throw new Error(`No tab with id: ${id}.`);
          this.log.push(`move ${id} to ${windowId}`);
          this.detach(id);
          tab.windowId = windowId;
          this.window(windowId).tabs.push(id);
          this.emit({ type: "chromeTabAttached", chromeTabId: id, windowId });
        }
      },
      focusWindow: async (windowId) => {
        // Deck's own focus call; a raise Chrome does late still wins for a while.
        if (this.focused === windowId) return;
        this.focused = windowId;
        this.focusDirty = true;
      },
      tabIndex: async (id) => {
        const tab = this.tabs.get(id);
        return tab ? this.window(tab.windowId).tabs.indexOf(id) : undefined;
      },
      captureWindow: async () => "data:image/jpeg;base64,xx",
      saveShot: async () => undefined,
      placeholderUrl: (id) => `chrome-extension://deck/stale.html?deck=${id}`,
    };
  }

  /** What the OS says has focus right now. */
  private realFocus(): number | undefined {
    if (this.raised != null && this.clock < this.raisedUntil) return this.raised;
    this.raised = undefined;
    return this.focused;
  }

  /**
   * Deliver Chrome's queued events, then report focus the way `register.ts`
   * does: after `FOCUS_QUIET_MS` of quiet, the window that really has focus,
   * and again later while that window still shows a placeholder.
   */
  async settle(): Promise<void> {
    let recheck = false;
    for (let rounds = 0; rounds < 200; rounds++) {
      const event = this.pending.shift();
      if (event) {
        await this.deck.dispatch(event);
        continue;
      }
      if (this.raised != null && this.focused !== this.raised) this.focusDirty = true;
      if (!this.focusDirty && !recheck) return;
      this.clock += recheck ? FOCUS_RECHECK_MS : FOCUS_QUIET_MS;
      this.focusDirty = false;
      const windowId = this.realFocus();
      await this.deck.dispatch({ type: "windowFocused", ...(windowId != null ? { windowId } : {}) });
      recheck = await focusedShowsPlaceholder(this.deck);
    }
    throw new Error("Chrome and Deck did not settle");
  }

  // ------------------------------------------------------------ the user

  /** Click a tab on a window's strip. */
  async clickTab(windowId: number, tabId: number): Promise<void> {
    this.focus(windowId);
    this.activate(windowId, tabId);
    await this.settle();
  }

  /** Click into a window (its page, its title bar, Alt+Tab). */
  async focusWindow(windowId: number): Promise<void> {
    this.focus(windowId);
    await this.settle();
  }

  /** Pick a Deck tab in a window's side panel or Alt+F list. */
  async openFromList(windowId: number, deckTabId: string): Promise<void> {
    this.focus(windowId);
    await this.deck.dispatch({ type: "open", deckTabId, windowId });
    await this.settle();
  }

  active(windowId: number): FakeTab | undefined {
    const id = this.windows.get(windowId)?.active;
    return id != null ? this.tabs.get(id) : undefined;
  }
}
