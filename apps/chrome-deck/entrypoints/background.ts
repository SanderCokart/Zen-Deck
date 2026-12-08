/**
 * Zen-style pinned tabs for Chrome.
 *
 * Chrome cannot veto a tab close, so "closing" a Zen pin is emulated: when a
 * tracked pinned tab is removed, we recreate it in the same slot, pinned, at
 * its original (pinned) URL, then discard it so it holds no memory — like an
 * unloaded Zen pin.
 *
 * State lives in storage.local because the MV3 service worker sleeps between
 * events. Tab IDs change across browser restarts, so on startup pins are
 * re-matched to live pinned tabs by URL.
 */

type Pin = { pinnedUrl: string; windowId: number; index: number };
type Pins = Record<string, Pin>; // keyed by tabId

const KEY = "zenPins";
const MENU_PIN = "zen-pin";
const MENU_UNPIN = "zen-unpin";
const MENU_RESET = "zen-reset";

async function load(): Promise<Pins> {
  return ((await browser.storage.local.get(KEY))[KEY] as Pins) ?? {};
}
async function save(pins: Pins) {
  await browser.storage.local.set({ [KEY]: pins });
}

/** Tabs being closed by our own code (unpin / window close) must not respawn. */
const suppressed = new Set<number>();

async function addPin(tab: Browser.tabs.Tab) {
  if (tab.id == null || !tab.url) return;
  const pins = await load();
  pins[tab.id] = { pinnedUrl: tab.url, windowId: tab.windowId, index: tab.index };
  await save(pins);
  if (!tab.pinned) await browser.tabs.update(tab.id, { pinned: true });
}

async function removePin(tabId: number) {
  const pins = await load();
  delete pins[tabId];
  await save(pins);
}

async function resetToPinnedUrl(tabId: number) {
  const pin = (await load())[tabId];
  if (pin) await browser.tabs.update(tabId, { url: pin.pinnedUrl });
}

/** After a restart, tab IDs are new: re-key pins by matching URL among pinned tabs. */
async function rematchAfterStartup() {
  const old = Object.values(await load());
  const tabs = await browser.tabs.query({ pinned: true });
  const pins: Pins = {};
  for (const pin of old) {
    const match = tabs.find(
      (t) => t.id != null && !pins[t.id] && (t.url === pin.pinnedUrl || t.pendingUrl === pin.pinnedUrl),
    );
    if (match?.id != null) pins[match.id] = { ...pin, windowId: match.windowId, index: match.index };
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
  if (current.status !== "complete") await new Promise<void>((resolve) => {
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
 * - Zen pin: switch away, send it back to its pinned URL, then unload it.
 * - Other tab: close it, but never the window's last tab (open a new tab first).
 */
async function closeOrUnloadActiveTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id == null) return;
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

  // Discard refuses the active tab, so activate a neighbour first.
  const next =
    others.find((t) => !t.pinned && t.index > tab.index) ??
    others.find((t) => !t.pinned) ??
    others.find((t) => !t.discarded);
  if (next?.id != null) await browser.tabs.update(next.id, { active: true });
  else await browser.tabs.create({ windowId: tab.windowId, active: true });

  if (pin && tab.url !== pin.pinnedUrl) await browser.tabs.update(tab.id, { url: pin.pinnedUrl });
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

  browser.commands.onCommand.addListener((command) => {
    if (command === "close-or-unload") void closeOrUnloadActiveTab();
    if (command === "show-omnibar") void toggleOmnibar();
  });

  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.removeAll(() => {
      for (const [id, title] of [
        [MENU_PIN, "Zen pin this tab"],
        [MENU_RESET, "Reset to pinned URL"],
        [MENU_UNPIN, "Remove Zen pin"],
      ] as const) {
        browser.contextMenus.create({ id, title, contexts: ["page", "action"] });
      }
    });
  });

  browser.runtime.onStartup.addListener(rematchAfterStartup);

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (tab?.id == null) return;
    if (info.menuItemId === MENU_PIN) await addPin(tab);
    if (info.menuItemId === MENU_RESET) await resetToPinnedUrl(tab.id);
    if (info.menuItemId === MENU_UNPIN) {
      suppressed.add(tab.id);
      await removePin(tab.id);
    }
  });

  // Keep slot info fresh; drop the pin if the user unpins via Chrome's UI.
  browser.tabs.onUpdated.addListener(async (tabId, change, tab) => {
    const pins = await load();
    const pin = pins[tabId];
    if (!pin) return;
    if (change.pinned === true) await ensureUnpinnedTab(tab.windowId);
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
    const pins = await load();
    const pin = pins[tabId];
    if (!pin) {
      if (!isWindowClosing && Object.keys(pins).length > 0) await ensureUnpinnedTab(windowId);
      return;
    }
    delete pins[tabId];
    if (isWindowClosing || suppressed.delete(tabId)) {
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
