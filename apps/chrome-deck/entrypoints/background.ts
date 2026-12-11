/**
 * Zen-style pinned tabs for Chrome.
 *
 * Chrome cannot veto a tab close, so "closing" a Zen pin is emulated: when a
 * tracked pinned tab is removed, we recreate it in the same slot, pinned, at
 * its original (pinned) URL, then discard it so it holds no memory — like an
 * unloaded Zen pin.
 *
 * State lives in storage.local because the MV3 service worker sleeps between
 * events. syncPins() reads Chrome's pinned tabs at every start and after
 * pin/unpin bursts (Chrome fires one onUpdated per tab; those used to race).
 */

import {
  broadcastSnapshotChanges,
  registerDeckMessageRouter,
} from "@/features/deck/background/message-router";
import {
  pickTabToActivateAfterClose,
  pinCloseAction,
} from "@/features/pins/background/close-action";
import { liveTabFromBrowserTab, tabValueHub } from "@/features/deck/background/tab-values";
import {
  loadPins as load,
  reconcilePins,
  savePins as save,
} from "@/features/pins/background/pin-store";
import { forgetSettingsPopupWindow, openSettingsPopup } from "@/features/settings/background/popup";
import { forgetTimerPopupWindow } from "@/features/timers/background/popup";
import { registerTablessTimers } from "@/features/timers/background/tabless-timers";
import { wipeExtensionData } from "@/features/settings/background/wipe";
import { registerTabTimers } from "@/features/deck/background/tab-timers";
import { registerForgeAutoLabels } from "@/features/forge/background/auto-label";
import { registerTargetBranchCollection } from "@/features/forge/background/target-branch-service";
import { registerForgeLabelCollection } from "@/features/forge/background/forge-label-service";
import { registerCustomTodoTimers } from "@/features/todos/background/custom-todo-timers";
import {
  chromeSidePanel,
  registerOpenSidePanelCommand,
  registerSidePanelLifecycle,
  toggleSidePanelFromGesture,
} from "@/features/side-panel/chrome-side-panel";
import {
  chromeActiveSpaceStorage,
  removeClosedPinFromActiveSpace,
  setActiveSpace,
} from "@/features/forge/background/active-space";
import { chromeBookmarkPort } from "@/features/forge/background/stash-forge-bookmarks";
import { createWindowQueue } from "@/features/pins/background/window-queue";
import { registerChromeExternalTabReuse } from "@/features/intercept/background/external-tab";
import { restrictStorageToTrustedContexts } from "@/features/deck-state/background/access-level";
import {
  DECK_STATE_ENABLED_KEY,
  deckCtrlW,
  deckReopenClosed,
  isDeckStateOn,
  registerDeckState,
  setDeckStateOn,
} from "@/features/deck-state/background/register";
import { isDeckNewTabUrl, skipOmnibarToolbarPopup } from "@/features/search/deck-new-tab";

const MENU_RESET = "zen-reset";
const MENU_USE_CURRENT = "zen-use-current";
const MENU_EDIT = "zen-edit";
const MENU_SIDE_PANEL = "chrome-deck-open-side-panel";
const MENU_DECK_STATE = "chrome-deck-deck-state";

async function resetToPinnedUrl(tabId: number) {
  const pin = (await load())[tabId];
  if (pin) await browser.tabs.update(tabId, { url: pin.pinnedUrl });
}

/** Make a pinned tab's current URL its pinned URL. */
async function setPinnedUrl(tab: Browser.tabs.Tab, url: string) {
  if (tab.id == null || !tab.pinned) return;
  const pins = await load();
  pins[tab.id] = { pinnedUrl: url, windowId: tab.windowId, index: tab.index };
  await save(pins);
}

/**
 * Ask for a new pinned URL with the page's own prompt(). The context-menu click
 * grants activeTab, so the script can run; Chrome blocks it on chrome:// pages
 * and the New Tab page, where the edit does nothing.
 */
async function editPinnedUrl(tab: Browser.tabs.Tab) {
  if (tab.id == null || !tab.pinned) return;
  const current = (await load())[tab.id]?.pinnedUrl ?? tab.url ?? "";
  const [result] = await browser.scripting
    .executeScript({
      target: { tabId: tab.id },
      func: (value: string) => window.prompt("Pinned URL", value),
      args: [current],
    })
    .catch(() => []);
  const answer = typeof result?.result === "string" ? result.result.trim() : "";
  if (!answer) return;
  try {
    const url = new URL(/^[a-z][a-zd+.-]*:/i.test(answer) ? answer : `https://${answer}`);
    await setPinnedUrl(tab, url.href);
  } catch {
    console.warn("[chrome-deck] not a URL", answer);
  }
}

/**
 * Brings the stored pins in line with the tabs Chrome has pinned now. Runs every
 * time the service worker starts, so it must not disturb pins that are fine:
 * 1. A pin whose tab ID is still a pinned tab keeps its pinned URL.
 * 2. After a restart tab IDs are new, so the rest re-match by pinned URL.
 * 3. A pinned tab with no pin (pinned before install, or while the extension
 *    was off) becomes one at the URL it shows now.
 */
async function syncPins() {
  const [old, tabs] = await Promise.all([load(), browser.tabs.query({ pinned: true })]);
  await save(reconcilePins(old, tabs));
}

let pinSyncTimer: ReturnType<typeof setTimeout> | undefined;
let pinSyncChain = Promise.resolve();

/** One reconcile after a burst of pin/unpin events, so bulk unpin cannot lose updates. */
function scheduleSyncPins() {
  clearTimeout(pinSyncTimer);
  pinSyncTimer = setTimeout(() => {
    pinSyncChain = pinSyncChain.then(syncPins, syncPins);
  }, 50);
}

/**
 * Discard fails while a tab is still loading, so wait for it to finish (or
 * give up after 10s). Older Chrome versions give a discarded tab a new ID, so
 * re-key the pin if that happens.
 */
async function unloadWhenReady(tabId: number) {
  const current = await browser.tabs.get(tabId).catch(() => null);
  if (!current || current.discarded) return;
  if (current.status !== "complete")
    await new Promise<void>((resolve) => {
      const done = () => {
        browser.tabs.onUpdated.removeListener(onUpdated);
        clearTimeout(timer);
        resolve();
      };
      const onUpdated = (id: number, change: Browser.tabs.OnUpdatedInfo) => {
        if (id === tabId && change.status === "complete") done();
      };
      const timer = setTimeout(done, 10_000);
      browser.tabs.onUpdated.addListener(onUpdated);
    });
  try {
    const discarded = await browser.tabs.discard(tabId);
    if (discarded?.id != null && discarded.id !== tabId) {
      const pins = await load();
      const pin = pins[tabId];
      if (pin) {
        delete pins[tabId];
        pins[discarded.id] = pin;
        await save(pins);
      }
      await tabValueHub.rematch();
    }
  } catch (error) {
    console.warn("[chrome-deck] discard failed", tabId, error);
  }
}

/**
 * Chrome closes a window when its last tab closes and has no setting to stop
 * that. Zen never shows that problem because pins live outside the tab list.
 * Emulate it: whenever a window holds only pinned tabs, add a new-tab page so
 * Ctrl+W on a pin never closes the window.
 */
const inWindowQueue = createWindowQueue();

/**
 * Log each New Tab Deck opens, and warn if a window ends up with more than one
 * (the bulk-close race this queue fixes). Check the service-worker console.
 */
async function openNewTab(windowId: number, active: boolean, reason: string) {
  const tab = await browser.tabs.create({ windowId, active }).catch(() => null);
  console.info("[chrome-deck] opened New Tab", { reason, windowId, tabId: tab?.id });
  const tabs = await browser.tabs.query({ windowId }).catch(() => []);
  const newTabs = tabs.filter((t) => isNewTabPage(t));
  if (newTabs.length > 1) {
    console.warn("[chrome-deck] duplicate New Tabs in window", {
      reason,
      windowId,
      tabIds: newTabs.map((t) => t.id),
    });
  }
}

async function ensureUnpinnedTab(windowId: number) {
  await inWindowQueue(windowId, async () => {
    const tabs = await browser.tabs.query({ windowId }).catch(() => []);
    if (tabs.length > 0 && tabs.every((t) => t.pinned)) {
      await openNewTab(windowId, false, "window holds only pins");
    }
  });
}

/**
 * Replacement for Ctrl+W. Chrome lets the user bind an extension command to
 * Ctrl+W at chrome://extensions/shortcuts, which stops Chrome's own close.
 * - Zen pin away from its pinned URL: go back to that URL.
 * - Zen pin on its pinned URL (or a plain Chrome pin): switch away and unload it.
 * - Other tab: close it. Activate another tab that is not discarded
 *   (`tabs.Tab.discarded`). On New Tab with no live tabs, stay put.
 */
async function closeOrUnloadActiveTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id != null) await closeOrUnloadTab(tab.id);
}

function isNewTabPage(tab: { url?: string; pendingUrl?: string }) {
  const url = tab.url ?? tab.pendingUrl ?? "";
  return (
    isDeckNewTabUrl(tab.url) ||
    isDeckNewTabUrl(tab.pendingUrl) ||
    url.startsWith("chrome://newtab")
  );
}

/** Ctrl+W for any tab: the search's close key uses it too. */
async function closeOrUnloadTab(tabId: number) {
  const tab = await browser.tabs.get(tabId);
  if (tab.id == null) return;
  const tabs = await browser.tabs.query({ windowId: tab.windowId });
  const others = tabs.filter((t) => t.id !== tab.id);
  const onNewTab = isNewTabPage(tab);
  const nextId = pickTabToActivateAfterClose(
    others.map((t) => ({
      id: t.id,
      index: t.index,
      lastAccessed: t.lastAccessed,
      discarded: t.discarded,
      pinned: t.pinned,
      newTab: isNewTabPage(t),
    })),
    { allowDiscarded: !onNewTab },
  );
  const pin = (await load())[tab.id];
  const action = pinCloseAction({
    liveUrl: tab.pendingUrl ?? tab.url,
    chromePinned: tab.pinned === true,
    zenPinnedUrl: pin?.pinnedUrl,
  });
  console.info("[chrome-deck] Ctrl+W", {
    tabId: tab.id,
    pinned: tab.pinned,
    discarded: tab.discarded,
    nextId,
    zenPin: Boolean(pin),
    action: action.kind,
  });

  if (action.kind === "restore") {
    await browser.tabs.update(tab.id, { url: action.url });
    return;
  }

  const focus = async (id: number) => {
    await browser.tabs.update(id, { active: true });
  };

  // Queued with ensureUnpinnedTab: a bulk close must not open one New Tab per tab.
  const focusExistingNewTabOrCreate = () =>
    inWindowQueue(tab.windowId, async () => {
      const leftover = await browser.tabs.query({ windowId: tab.windowId }).catch(() => []);
      const ntp = leftover.find((t) => t.id != null && t.id !== tab.id && isNewTabPage(t));
      if (ntp?.id != null) {
        await focus(ntp.id);
        return;
      }
      await openNewTab(tab.windowId, true, "closed the last live tab");
    });

  if (action.kind === "close") {
    // Sole New Tab + only pins: keep it. A second NTP can still close onto the first.
    if (onNewTab && nextId == null) return;
    if (others.length === 0) await focusExistingNewTabOrCreate();
    await browser.tabs.remove(tab.id);
    // Activate after remove so Chrome's own "last active" does not stick.
    if (nextId != null) await focus(nextId);
    else if (!onNewTab) await focusExistingNewTabOrCreate();
    return;
  }

  // Discard refuses the active tab; a background pin needs no neighbour.
  if (tab.active) {
    if (nextId != null) await focus(nextId);
    else await focusExistingNewTabOrCreate();
  }
  await unloadWhenReady(tab.id);
}

/**
 * Deck's "Close tab" really closes, pins too, and the tab leaves the window's
 * active bookmark space (pinned or grouped). Chrome respawns a closed pin
 * (onRemoved above), so forget the Zen pin and unpin before removing.
 */
async function closeTabFromDeck(tabId: number) {
  const tab = await browser.tabs.get(tabId).catch(() => null);
  if (tab?.id == null) return;
  const pins = await load();
  const pinnedUrl = pins[tab.id]?.pinnedUrl;
  // The active bookmark space is the source of truth: a closed tab leaves it.
  await removeClosedPinFromActiveSpace({
    windowId: tab.windowId,
    tabId: tab.id,
    urls: [pinnedUrl ?? "", tab.url ?? tab.pendingUrl ?? ""],
    storage: chromeActiveSpaceStorage(),
    bookmarks: chromeBookmarkPort(),
    removeBookmark: (id) => browser.bookmarks.remove(id),
  }).catch((error: unknown) => console.warn("[chrome-deck] could not update the space", error));
  if (pins[tab.id]) {
    delete pins[tab.id];
    await save(pins);
  }
  if (tab.pinned) await browser.tabs.update(tab.id, { pinned: false });
  await closeOrUnloadTab(tab.id);
}

/**
 * Alt+F: toggle the in-page overlay in the active tab. Chrome blocks scripts on
 * chrome://, the New Tab page and the Web Store. Deck's New Tab already is the
 * search, so skip the toolbar popup there. Incognito keeps the stock NTP and
 * still gets the popup.
 */
async function toggleOmnibar() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (skipOmnibarToolbarPopup(tab)) return;
  try {
    if (tab?.id == null) throw new Error("no active tab");
    await browser.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["/content-scripts/overlay.js"],
    });
  } catch {
    await browser.action.openPopup().catch((error: unknown) => {
      console.warn("[chrome-deck] could not open the search", error);
    });
  }
}

export default defineBackground(() => {
  // Content scripts must not read Deck's storage (deck-state plan, "Storage").
  void restrictStorageToTrustedContexts();
  registerDeckMessageRouter({
    closeTab: closeTabFromDeck,
    sleepTabs: async (tabIds) => {
      await Promise.all(tabIds.map((id) => unloadWhenReady(id)));
    },
    openSettings: openSettingsPopup,
    resetExtensionData: wipeExtensionData,
  });
  broadcastSnapshotChanges();
  registerCustomTodoTimers();
  registerTabTimers();
  registerTablessTimers();
  registerForgeAutoLabels();
  registerTargetBranchCollection();
  registerForgeLabelCollection();
  registerChromeExternalTabReuse();
  // Toolbar click stays the 800×600 popup; the side panel is a separate surface.
  void chromeSidePanel().setPanelBehavior({ openPanelOnActionClick: false });
  registerSidePanelLifecycle();
  // Deck-owned tabs (experimental, deck-state plan phase 2). While it is on,
  // the Zen-pin listeners below stand aside.
  registerDeckState();
  // Every service-worker start: install, update, enable, browser start, wake-up.
  void isDeckStateOn().then((on) => {
    if (!on) void syncPins();
  });
  void tabValueHub.rematch();
  browser.windows.onRemoved.addListener((windowId) => {
    forgetSettingsPopupWindow(windowId);
    forgetTimerPopupWindow(windowId);
    void setActiveSpace(chromeActiveSpaceStorage(), windowId, undefined);
  });

  browser.commands.onCommand.addListener((command) => {
    if (command === "close-or-unload") {
      void deckCtrlW().then((handled) => {
        if (!handled) void closeOrUnloadActiveTab();
      });
    }
    if (command === "reopen-closed-tab") {
      // Deck-owned tabs only; with them off, Chrome's own Ctrl+Shift+T is there.
      void deckReopenClosed();
    }
    if (command === "show-omnibar") void toggleOmnibar();
  });
  // Native chrome.commands so the active tab is still on the user gesture.
  registerOpenSidePanelCommand();

  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.removeAll(() => {
      for (const [id, title] of [
        [MENU_RESET, "Reset to pinned URL"],
        [MENU_USE_CURRENT, "Set current URL as pinned URL"],
        [MENU_EDIT, "Edit pinned URL…"],
        [MENU_SIDE_PANEL, "Open Chrome Deck side panel"],
      ] as const) {
        browser.contextMenus.create({ id, title, contexts: ["page", "action"] });
      }
      void isDeckStateOn().then((checked) => {
        browser.contextMenus.create({
          id: MENU_DECK_STATE,
          title: "Deck-owned tabs (experimental)",
          type: "checkbox",
          checked,
          contexts: ["action"],
        });
      });
    });
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !(DECK_STATE_ENABLED_KEY in changes)) return;
    const checked = changes[DECK_STATE_ENABLED_KEY]?.newValue !== false;
    void browser.contextMenus.update(MENU_DECK_STATE, { checked }).catch(() => undefined);
  });

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId === MENU_DECK_STATE) {
      await setDeckStateOn(info.checked === true);
      return;
    }
    if (info.menuItemId === MENU_SIDE_PANEL) {
      toggleSidePanelFromGesture(tab);
      return;
    }
    if (tab?.id == null) return;
    if (info.menuItemId === MENU_RESET) await resetToPinnedUrl(tab.id);
    if (info.menuItemId === MENU_USE_CURRENT && tab.url) await setPinnedUrl(tab, tab.url);
    if (info.menuItemId === MENU_EDIT) await editPinnedUrl(tab);
  });

  // Chrome's own Pin/Unpin make and drop Zen pins; keep slot info fresh.
  browser.tabs.onUpdated.addListener(async (tabId, change, tab) => {
    if (change.url != null || change.title != null) {
      const live = liveTabFromBrowserTab(tab);
      if (live) void tabValueHub.touch(live);
    }
    if (await isDeckStateOn()) return;
    if (change.pinned !== undefined) {
      scheduleSyncPins();
      if (change.pinned === true) void ensureUnpinnedTab(tab.windowId);
      return;
    }
    const pins = await load();
    const pin = pins[tabId];
    if (!pin) return;
    pin.index = tab.index;
    pin.windowId = tab.windowId;
    await save(pins);
  });
  browser.tabs.onMoved.addListener(async (tabId, { toIndex, windowId }) => {
    if (await isDeckStateOn()) return;
    const pins = await load();
    if (!pins[tabId]) return;
    pins[tabId] = { ...pins[tabId], index: toIndex, windowId };
    await save(pins);
  });

  // The core trick: a closed pin comes back, unloaded, at its pinned URL.
  browser.tabs.onRemoved.addListener(async (tabId, { isWindowClosing, windowId }) => {
    // Deck-owned tabs: per-tab values stay (unloading removes the Chrome tab);
    // they move to Deck ids in plan phase 6.
    if (await isDeckStateOn()) return;
    const pins = await load();
    const pin = pins[tabId];
    if (!pin) {
      void tabValueHub.forget(tabId);
      if (!isWindowClosing && Object.keys(pins).length > 0) await ensureUnpinnedTab(windowId);
      return;
    }
    delete pins[tabId];
    if (isWindowClosing) {
      // Window closing: keep the pin so a restored session re-matches it.
      if (isWindowClosing) pins[tabId] = pin;
      await save(pins);
      return;
    }
    const tab = await browser.tabs.create({
      url: pin.pinnedUrl,
      pinned: true,
      active: false,
      windowId: pin.windowId,
      index: pin.index,
    });
    if (tab.id == null) return;
    pins[tab.id] = { ...pin, index: tab.index };
    await save(pins);
    void tabValueHub.rematch();
    await unloadWhenReady(tab.id);
    await ensureUnpinnedTab(pin.windowId);
  });

  browser.runtime.onStartup.addListener(async () => {
    if (await isDeckStateOn()) return;
    for (const w of await browser.windows.getAll({ windowTypes: ["normal"] })) {
      if (w.id != null) await ensureUnpinnedTab(w.id);
    }
  });
});
