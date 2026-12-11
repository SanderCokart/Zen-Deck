/**
 * Runs the Deck model against Chrome (plan phase 2). One queue: every
 * Chrome event, command and UI message becomes a `DeckEvent`, and events are
 * handled strictly one after another. Each step loads nothing new (the model
 * is kept in memory while the worker is awake), reduces, saves, then runs the
 * effects in order. Effects that create a Chrome tab report it back
 * (`linked`, `placeholderLinked`) inside the same step, before the next
 * queued event, so Chrome's own `onCreated` for that tab is already known.
 */
import { reduceDeck, type DeckContext, type DeckEffect, type DeckEvent } from "../model/reducer";
import type { DeckModel } from "../model/schema";
import { loadDeckModel, saveDeckModel, type DeckStoreAreas } from "./store";
import { STALE_SHOT_PREFIX } from "../stale-shot";

export { STALE_SHOT_PREFIX };

/** The Chrome calls the effects need, so tests can run without a browser. */
export type DeckChromePort = {
  createTab(options: {
    windowId?: number;
    url?: string;
    active: boolean;
    index?: number;
  }): Promise<{ id?: number; windowId?: number }>;
  updateTab(chromeTabId: number, options: { active?: boolean; url?: string; pinned?: boolean }): Promise<void>;
  removeTab(chromeTabId: number): Promise<void>;
  focusWindow(windowId: number): Promise<void>;
  moveTabs(chromeTabIds: number[], windowId: number): Promise<void>;
  tabIndex(chromeTabId: number): Promise<number | undefined>;
  /** JPEG data URL of what `windowId` shows, or undefined when Chrome refuses. */
  captureWindow(windowId: number): Promise<string | undefined>;
  /** Keeps a placeholder's screenshot where its page can read it. */
  saveShot(deckTabId: string, dataUrl: string): Promise<void>;
  placeholderUrl(deckTabId: string, title: string): string;
  /** The window a Chrome tab is in now, or undefined when it is gone. */
  tabWindow(chromeTabId: number): Promise<number | undefined>;
  sleep(ms: number): Promise<void>;
};

/**
 * Chrome refuses tab edits while the mouse is down on the tab strip (a click
 * may become a drag), and `onActivated` fires on mouse-down. So the effects
 * of picking a placeholder on the strip arrive while Chrome still refuses.
 */
export function isTabsBusy(error: unknown): boolean {
  return /cannot be edited right now/i.test(error instanceof Error ? error.message : String(error));
}

/** Retry every `TABS_BUSY_RETRY_MS` while Chrome is busy, for up to ~5 s. */
export const TABS_BUSY_RETRY_MS = 75;
const TABS_BUSY_TRIES = 70;

function isWindowGone(error: unknown): boolean {
  return /no window with id/i.test(error instanceof Error ? error.message : String(error));
}

export type DeckAdapterDeps = {
  areas: DeckStoreAreas;
  chrome: DeckChromePort;
  now?: () => number;
  newId?: () => string;
  warn?: (message: string, error?: unknown) => void;
  /** After an event that changed the model, so open lists can re-fetch. */
  onChange?: () => void;
  /** A Deck tab was removed: drop its labels, timers, todos, tags and status. */
  forgetTabValues?: (deckTabId: string) => Promise<void>;
};

export type DeckAdapter = {
  /** Queue an event. The promise settles once it and its effects ran. */
  dispatch(event: DeckEvent): Promise<void>;
  /** The model after everything queued so far. */
  read(): Promise<DeckModel>;
};

export function createDeckAdapter(deps: DeckAdapterDeps): DeckAdapter {
  const now = deps.now ?? (() => Date.now());
  const newId = deps.newId ?? (() => crypto.randomUUID());
  const warn = deps.warn ?? ((message, error) => console.warn(`[chrome-deck] ${message}`, error));
  const ctx = (): DeckContext => ({ now: now(), newId });

  let model: DeckModel | undefined;
  let chain: Promise<unknown> = Promise.resolve();

  async function current(): Promise<DeckModel> {
    model ??= await loadDeckModel(deps.areas, ctx());
    return model;
  }

  async function apply(event: DeckEvent): Promise<void> {
    const before = await current();
    const result = reduceDeck(before, event, ctx());
    model = result.model;
    await saveDeckModel(deps.areas, result.model, before);
    if (JSON.stringify(before) !== JSON.stringify(result.model)) deps.onChange?.();
    let failed = false;
    for (const effect of result.effects) {
      try {
        await attempt(effect);
      } catch (error) {
        failed = true;
        warn(`effect ${effect.kind} failed`, error);
      }
    }
    if (failed) await repair();
  }

  async function attempt(effect: DeckEffect): Promise<void> {
    for (let tries = 1; ; tries++) {
      try {
        return await run(effect);
      } catch (error) {
        if (!isTabsBusy(error) || tries >= TABS_BUSY_TRIES) throw error;
        await deps.chrome.sleep(TABS_BUSY_RETRY_MS);
      }
    }
  }

  /**
   * An effect failed for good: the model may say a tab moved or closed when
   * Chrome did not. Ask Chrome where each linked tab and placeholder really
   * is and correct the model to match.
   */
  async function repair(): Promise<void> {
    const { session } = await current();
    const checks = [
      ...Object.values(session.links).map((link) => link.chromeTabId),
      ...Object.keys(session.placeholders).map(Number),
    ];
    for (const chromeTabId of checks) {
      const windowId = await deps.chrome.tabWindow(chromeTabId).catch(() => undefined);
      if (windowId == null) {
        await apply({ type: "chromeTabRemoved", chromeTabId, windowClosing: false, wasActive: false });
      } else {
        await apply({ type: "chromeTabAttached", chromeTabId, windowId });
      }
    }
  }

  async function run(effect: DeckEffect): Promise<void> {
    const chrome = deps.chrome;
    switch (effect.kind) {
      case "createTab": {
        const tab = await chrome
          .createTab({ windowId: effect.windowId, url: effect.url, active: effect.active })
          // The window went away: any window will do.
          .catch((error: unknown) => {
            if (!isWindowGone(error)) throw error;
            return chrome.createTab({ url: effect.url, active: effect.active });
          });
        if (tab.id != null) {
          await apply({
            type: "linked",
            deckTabId: effect.deckTabId,
            chromeTabId: tab.id,
            windowId: tab.windowId ?? effect.windowId,
          });
        }
        return;
      }
      case "createPlaceholder": {
        // Chrome only captures what a window shows: a background tab keeps
        // the last picture Deck took of it, if any.
        if (effect.active) {
          const shot = await chrome.captureWindow(effect.windowId).catch(() => undefined);
          if (shot) await chrome.saveShot(effect.deckTabId, shot).catch(() => undefined);
        }
        const index = await chrome.tabIndex(effect.chromeTabId).catch(() => undefined);
        const title = (await current()).state.tabs.find((tab) => tab.id === effect.deckTabId)?.title ?? "";
        const tab = await chrome.createTab({
          windowId: effect.windowId,
          url: chrome.placeholderUrl(effect.deckTabId, title),
          active: effect.active,
          ...(index != null ? { index } : {}),
        });
        if (tab.id != null) {
          await apply({
            type: "placeholderLinked",
            deckTabId: effect.deckTabId,
            chromeTabId: tab.id,
            windowId: tab.windowId ?? effect.windowId,
            active: effect.active,
          });
        }
        return;
      }
      case "activateTab":
        return chrome.updateTab(effect.chromeTabId, { active: true });
      case "removeTab":
        return chrome.removeTab(effect.chromeTabId);
      case "navigateTab":
        return chrome.updateTab(effect.chromeTabId, { url: effect.url });
      case "unpinChromeTab":
        return chrome.updateTab(effect.chromeTabId, { pinned: false });
      case "moveTabs":
        return chrome.moveTabs(effect.chromeTabIds, effect.windowId);
      case "openNewTab":
        await chrome.createTab({ windowId: effect.windowId, active: true });
        return;
      case "focusWindow":
        return chrome.focusWindow(effect.windowId);
      case "forgetTab":
        return deps.forgetTabValues?.(effect.deckTabId);
    }
  }

  return {
    dispatch(event) {
      const job = chain.then(() => apply(event));
      chain = job.catch((error: unknown) => warn(`event ${event.type} failed`, error));
      return job;
    },
    async read() {
      await chain;
      return current();
    },
  };
}

/** The real Chrome behind `DeckChromePort`. */
export function browserDeckChromePort(): DeckChromePort {
  return {
    async createTab(options) {
      const tab = await browser.tabs.create(options);
      return { id: tab.id, windowId: tab.windowId };
    },
    async updateTab(chromeTabId, options) {
      await browser.tabs.update(chromeTabId, options);
    },
    async removeTab(chromeTabId) {
      await browser.tabs.remove(chromeTabId);
    },
    async focusWindow(windowId) {
      await browser.windows.update(windowId, { focused: true });
    },
    async tabWindow(chromeTabId) {
      const tab = await browser.tabs.get(chromeTabId).catch(() => undefined);
      return tab?.windowId;
    },
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    async moveTabs(chromeTabIds, windowId) {
      await browser.tabs.move(chromeTabIds, { windowId, index: -1 });
    },
    async tabIndex(chromeTabId) {
      return (await browser.tabs.get(chromeTabId)).index;
    },
    async captureWindow(windowId) {
      return browser.tabs.captureVisibleTab(windowId, { format: "jpeg", quality: 50 });
    },
    async saveShot(deckTabId, dataUrl) {
      await browser.storage.session.set({ [`${STALE_SHOT_PREFIX}${deckTabId}`]: dataUrl });
    },
    placeholderUrl(deckTabId, title) {
      const params = new URLSearchParams({ deck: deckTabId, title });
      return `${browser.runtime.getURL("/stale.html")}?${params.toString()}`;
    },
  };
}
