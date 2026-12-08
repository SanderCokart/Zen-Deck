/**
 * Zen-style pinned tabs for Chrome.
 *
 * Chrome cannot veto a tab close, so "closing" a Zen pin is emulated: when a
 * tracked pinned tab is removed, we recreate it in the same slot, pinned, at
 * its original (pinned) URL, then discard it so it holds no memory — like an
 * unloaded Zen pin.
 *
 * State lives in storage.local because the MV3 service worker sleeps between
 * events. syncPins() reads Chrome's pinned tabs at every start; onUpdated's
 * pinned flag keeps pins in step after that.
 */

import {
  broadcastSnapshotChanges,
  registerDeckMessageRouter,
} from "@/features/deck/background/message-router";
import { forgetWindowName } from "@/features/deck/background/window-spaces";
import { promptAndRenameTab, renameActiveTab } from "@/features/labels/background/rename-prompt";
import {
  pageOverwroteTabLabel,
  reapplyStoredTabLabel,
  registerTabLabelBridge,
  tabLabels,
  titleIsCustomLabel,
} from "@/features/deck/background/tab-labels";
import { liveTabFromBrowserTab, tabValueHub } from "@/features/deck/background/tab-values";
import { loadPins as load, savePins as save, type Pin, type Pins } from "@/features/pins/background/pin-store";
import {
  forgetSettingsPopupWindow,
  openSettingsPopup,
} from "@/features/settings/background/popup";
import { wipeExtensionData } from "@/features/settings/background/wipe";

const MENU_RENAME = "zen-rename";
const MENU_RESET = "zen-reset";
const MENU_USE_CURRENT = "zen-use-current";
const MENU_EDIT = "zen-edit";

/** Every Chrome pin is a Zen pin: remember the URL it was pinned at. */
async function addPin(tab: Browser.tabs.Tab) {
  const url = tab.pendingUrl ?? tab.url;
  if (tab.id == null || !url) return;
  const pins = await load();
  if (pins[tab.id]) return;
  pins[tab.id] = { pinnedUrl: url, windowId: tab.windowId, index: tab.index };
  await save(pins);
}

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
  const old = await load();
  const tabs = await browser.tabs.query({ pinned: true });
  const pins: Pins = {};
  const left: Pin[] = [];
  for (const [id, pin] of Object.entries(old)) {
    const tab = tabs.find((t) => String(t.id) === id);
    if (tab?.id != null) pins[tab.id] = { ...pin, windowId: tab.windowId, index: tab.index };
    else left.push(pin);
  }
  for (const pin of left) {
    const match = tabs.find(
      (t) =>
        t.id != null && !pins[t.id] && (t.url === pin.pinnedUrl || t.pendingUrl === pin.pinnedUrl),
    );
    if (match?.id != null)
      pins[match.id] = { ...pin, windowId: match.windowId, index: match.index };
  }
  for (const t of tabs) {
    const url = t.pendingUrl ?? t.url;
    if (t.id != null && !pins[t.id] && url)
      pins[t.id] = { pinnedUrl: url, windowId: t.windowId, index: t.index };
  }
  await save(pins);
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
async function ensureUnpinnedTab(windowId: number) {
  const tabs = await browser.tabs.query({ windowId }).catch(() => []);
  if (tabs.length > 0 && tabs.every((t) => t.pinned)) {
    await browser.tabs.create({ windowId, active: false }).catch(() => {});
  }
}

/**
 * Replacement for Ctrl+W. Chrome lets the user bind an extension command to
 * Ctrl+W at chrome://extensions/shortcuts, which stops Chrome's own close.
 * - Zen pin away from its pinned URL: go back to that URL.
 * - Zen pin on its pinned URL (or a plain Chrome pin): switch away and unload it.
 * - Other tab: close it, but never the window's last tab (open a new tab first).
 */
async function closeOrUnloadActiveTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id != null) await closeOrUnloadTab(tab.id);
}

/** Ctrl+W for any tab: the search's close key uses it too. */
async function closeOrUnloadTab(tabId: number) {
  const tab = await browser.tabs.get(tabId);
  if (tab.id == null) return;
  const tabs = await browser.tabs.query({ windowId: tab.windowId });
  const others = tabs.filter((t) => t.id !== tab.id);
  const pin = (await load())[tab.id];
  console.info("[chrome-deck] Ctrl+W", { tabId: tab.id, pinned: tab.pinned, zenPin: Boolean(pin) });

  // Any Chrome-pinned tab unloads, even one not pinned through our menu.
  if (!pin && !tab.pinned) {
    if (others.length === 0 || others.every((t) => t.pinned)) {
      await browser.tabs.create({ windowId: tab.windowId, active: true });
    }
    await browser.tabs.remove(tab.id);
    return;
  }

  // First Ctrl+W on a pin that wandered off: go back to its pinned URL and
  // stay. Only Ctrl+W on the pinned URL itself unloads it.
  if (pin && (tab.pendingUrl ?? tab.url) !== pin.pinnedUrl) {
    await browser.tabs.update(tab.id, { url: pin.pinnedUrl });
    return;
  }

  // A background pin needs no neighbour activated.
  if (!tab.active) {
    await unloadWhenReady(tab.id);
    return;
  }

  // Discard refuses the active tab, so activate a neighbour first.
  const next =
    others.find((t) => !t.pinned && t.index > tab.index) ??
    others.find((t) => !t.pinned) ??
    others.find((t) => !t.discarded);
  if (next?.id != null) await browser.tabs.update(next.id, { active: true });
  else await browser.tabs.create({ windowId: tab.windowId, active: true });

  await unloadWhenReady(tab.id);
}

/**
 * Alt+F: toggle the in-page overlay in the active tab. Chrome blocks scripts on
 * chrome://, the New Tab page and the Web Store, so those get the toolbar popup.
 */
async function toggleOmnibar() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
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
  registerDeckMessageRouter({
    closeTab: closeOrUnloadTab,
    sleepTabs: async (tabIds) => {
      await Promise.all(tabIds.map((id) => unloadWhenReady(id)));
    },
    openSettings: openSettingsPopup,
    resetExtensionData: wipeExtensionData,
  });
  registerTabLabelBridge();
  broadcastSnapshotChanges();
  // Every service-worker start: install, update, enable, browser start, wake-up.
  void syncPins();
  void tabValueHub.rematch();
  browser.windows.onRemoved.addListener((windowId) => {
    forgetSettingsPopupWindow(windowId);
    void forgetWindowName(windowId);
  });

  browser.commands.onCommand.addListener((command) => {
    if (command === "close-or-unload") void closeOrUnloadActiveTab();
    if (command === "show-omnibar") void toggleOmnibar();
    if (command === "change-tab-label") void renameActiveTab();
  });

  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.removeAll(() => {
      for (const [id, title] of [
        [MENU_RENAME, "Rename tab…"],
        [MENU_RESET, "Reset to pinned URL"],
        [MENU_USE_CURRENT, "Set current URL as pinned URL"],
        [MENU_EDIT, "Edit pinned URL…"],
      ] as const) {
        browser.contextMenus.create({ id, title, contexts: ["page", "action"] });
      }
    });
  });


  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (tab?.id == null) return;
    if (info.menuItemId === MENU_RENAME) await promptAndRenameTab(tab.id);
    if (info.menuItemId === MENU_RESET) await resetToPinnedUrl(tab.id);
    if (info.menuItemId === MENU_USE_CURRENT && tab.url) await setPinnedUrl(tab, tab.url);
    if (info.menuItemId === MENU_EDIT) await editPinnedUrl(tab);
  });

  // Chrome's own Pin/Unpin make and drop Zen pins; keep slot info fresh.
  browser.tabs.onUpdated.addListener(async (tabId, change, tab) => {
    if (change.url != null || change.title != null) {
      const live = liveTabFromBrowserTab(tab);
      const titleEcho =
        live &&
        change.title != null &&
        change.url == null &&
        (await titleIsCustomLabel(tabId, change.title));
      if (live && !titleEcho) void tabValueHub.touch(live);
    }
    // Discarded pins keep the custom title until they load. The page then
    // writes its own title, often after status complete — put ours back.
    if (change.status === "complete" || change.title != null) {
      const stored = (await tabLabels.get([tabId]))[0]?.value;
      if (change.status === "complete" && stored) void reapplyStoredTabLabel(tabId);
      if (pageOverwroteTabLabel(stored, change.title)) void reapplyStoredTabLabel(tabId);
    }
    if (change.pinned === true) {
      await addPin(tab);
      await ensureUnpinnedTab(tab.windowId);
      return;
    }
    const pins = await load();
    const pin = pins[tabId];
    if (!pin) return;
    if (change.pinned === false) {
      delete pins[tabId];
    } else {
      pin.index = tab.index;
      pin.windowId = tab.windowId;
    }
    await save(pins);
  });
  browser.tabs.onMoved.addListener(async (tabId, { toIndex, windowId }) => {
    const pins = await load();
    if (!pins[tabId]) return;
    pins[tabId] = { ...pins[tabId], index: toIndex, windowId };
    await save(pins);
  });

  // The core trick: a closed pin comes back, unloaded, at its pinned URL.
  browser.tabs.onRemoved.addListener(async (tabId, { isWindowClosing, windowId }) => {
    // Window close keeps rows so a restored session can re-bind by URL/title.
    if (!isWindowClosing) await tabValueHub.forget(tabId);
    const pins = await load();
    const pin = pins[tabId];
    if (!pin) {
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
    await unloadWhenReady(tab.id);
    await ensureUnpinnedTab(pin.windowId);
  });

  browser.runtime.onStartup.addListener(async () => {
    for (const w of await browser.windows.getAll({ windowTypes: ["normal"] })) {
      if (w.id != null) await ensureUnpinnedTab(w.id);
    }
  });
});
