/**
 * Chrome Deck's background worker: Deck-owned tabs (deck-state), the Alt+F
 * overlay, the side panel, and the timers/todos/forge services behind the
 * search UI. State lives in storage.local because the MV3 worker sleeps
 * between events.
 */

import {
  broadcastSnapshotChanges,
  registerDeckMessageRouter,
} from "@/features/deck/background/message-router";
import { forgetSettingsPopupWindow, openSettingsPopup } from "@/features/settings/background/popup";
import { forgetTimerPopupWindow, openTimerPopup } from "@/features/timers/background/popup";
import { registerTablessTimers } from "@/features/timers/background/tabless-timers";
import { wipeExtensionData } from "@/features/settings/background/wipe";
import {
  deckTabOfTimerNotification,
  registerTabTimers,
} from "@/features/deck/background/tab-timers";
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
import { restrictStorageToTrustedContexts } from "@/features/deck-state/background/access-level";
import {
  deckCtrlW,
  deckStepSpace,
  registerDeckState,
  deckOpenTab,
  deckRenameActiveTab,
} from "@/features/deck-state/background/register";
import { skipOmnibarToolbarPopup } from "@/features/search/deck-new-tab";
import {
  overlayHostIsOpen,
  playOverlayWhooshFromCommand,
  registerOverlayWhoosh,
} from "@/features/search/overlay-whoosh";
import { registerChromeBridge } from "@/features/bridge/background/chrome-bridge";

const MENU_SIDE_PANEL = "chrome-deck-open-side-panel";

/**
 * Alt+F: toggle the in-page overlay in the active tab. Chrome blocks scripts on
 * chrome://, the New Tab page and the Web Store. Deck's New Tab already is the
 * search, so skip the toolbar popup there. Incognito keeps the stock NTP and
 * still gets the popup.
 */
async function toggleOmnibar() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (skipOmnibarToolbarPopup(tab)) return;
  const closing = tab?.id != null && (await overlayHostIsOpen(tab.id));
  playOverlayWhooshFromCommand(closing ? "out" : "in");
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
  registerOverlayWhoosh();
  registerChromeBridge();
  registerDeckMessageRouter({
    // Only tabs Deck state did not claim reach these: close/discard outright;
    // the reducer hears about a linked tab's removal through its own events.
    closeTab: async (tabId) => {
      await browser.tabs.remove(tabId).catch(() => undefined);
    },
    sleepTabs: async (tabIds) => {
      await Promise.all(tabIds.map((id) => browser.tabs.discard(id).catch(() => undefined)));
    },
    openSettings: openSettingsPopup,
    resetExtensionData: wipeExtensionData,
  });
  broadcastSnapshotChanges();
  registerCustomTodoTimers();
  registerTabTimers();
  // Clicking "Tab timer finished" opens that tab, loading it if needed (as Zen does).
  browser.notifications.onClicked.addListener((notificationId) => {
    const deckTabId = deckTabOfTimerNotification(notificationId);
    if (!deckTabId) return;
    void browser.notifications.clear(notificationId);
    void deckOpenTab(deckTabId);
  });
  registerTablessTimers();
  registerForgeAutoLabels();
  registerTargetBranchCollection();
  registerForgeLabelCollection();
  // Toolbar click stays the 800×600 popup; the side panel is a separate surface.
  void chromeSidePanel().setPanelBehavior({ openPanelOnActionClick: false });
  registerSidePanelLifecycle();
  registerDeckState();

  browser.windows.onRemoved.addListener((windowId) => {
    forgetSettingsPopupWindow(windowId);
    forgetTimerPopupWindow(windowId);
  });

  browser.commands.onCommand.addListener((command) => {
    if (command === "close-or-unload") void deckCtrlW();
    if (command === "next-space") void deckStepSpace(1);
    if (command === "rename-tab") void deckRenameActiveTab();
    if (command === "set-tab-timer") {
      void browser.tabs
        .query({ active: true, lastFocusedWindow: true })
        .then(([tab]) => (tab?.id != null ? openTimerPopup(tab.id) : undefined));
    }
    if (command === "previous-space") void deckStepSpace(-1);
    if (command === "show-omnibar") void toggleOmnibar();
  });
  // Native chrome.commands so the active tab is still on the user gesture.
  registerOpenSidePanelCommand();

  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.removeAll(() => {
      browser.contextMenus.create({
        id: MENU_SIDE_PANEL,
        title: "Open Chrome Deck side panel",
        contexts: ["page", "action"],
      });
    });
  });

  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === MENU_SIDE_PANEL) toggleSidePanelFromGesture(tab);
  });
});
