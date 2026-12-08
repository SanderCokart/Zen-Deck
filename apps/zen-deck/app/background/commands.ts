import { debugLog } from "@browser-deck/core/debug";
import { formatError, LOG_PREFIX } from "@browser-deck/deck/shared/log";
import { openCustomTimerPopup } from "@/features/timers/background/popup";
import { openSettingsPopup } from "@/features/settings/background/popup";
import type { WorkspaceAdapter } from "@/features/zen/adapter";
import { isUsableBrowserTabId } from "@/features/zen/anchor";
import { changeSelectedTabLabel } from "@/features/forge/background/label-command";
import { toggleOmnibar } from "@/features/search/background/omnibar";

interface OmnibarOptions {
  warmSnapshot?: (anchorTabId: number) => void;
}

/** Toggles the omnibar for the tab the user pressed the shortcut in. */
function toggleOmnibarFromTab(
  tab: { id?: number; url?: string } | undefined,
  options: OmnibarOptions,
): void {
  const commandTabId = isUsableBrowserTabId(tab?.id, tab?.url) ? tab?.id : undefined;
  void toggleOmnibar(commandTabId, {
    preferredUrl: commandTabId === undefined ? undefined : tab?.url,
    warmSnapshot: options.warmSnapshot,
  }).catch((error) => {
    console.error(`${LOG_PREFIX} Error toggling the omnibar:`, formatError(error));
  });
}

export function registerCommands(workspace: WorkspaceAdapter, options: OmnibarOptions = {}): void {
  // A leftover setPopup (or an old build's default_popup) swallows the click.
  void browser.browserAction.setPopup({ popup: "" });
  // The toolbar button has no popup, so a click fires onClicked: it opens settings.
  // The omnibar has its own shortcut (Alt+F). Settings never depend on a tab:
  // with no tab open (an empty Zen space) the click comes without one, and
  // reading `tab.id` then threw before the window opened.
  browser.browserAction.onClicked.addListener((tab?: { id?: number; url?: string }) => {
    void openSettingsPopup();
    debugLog(`${LOG_PREFIX} toolbar button clicked`, { tabId: tab?.id, url: tab?.url });
  });

  browser.commands.onCommand.addListener((command, tab) => {
    const commandTabId = isUsableBrowserTabId(tab?.id, tab?.url) ? tab?.id : undefined;
    debugLog(`${LOG_PREFIX} command ${command}`, {
      tabId: tab?.id,
      url: tab?.url,
      commandTabId,
    });

    if (command === "show-omnibar") {
      toggleOmnibarFromTab(tab, options);
      return;
    }

    if (command === "change-tab-label") {
      void changeSelectedTabLabel(workspace, commandTabId).catch((error) => {
        console.error(`${LOG_PREFIX} Error handling change-tab-label command:`, formatError(error));
      });
      return;
    }

    if (command === "set-tab-timer") {
      void workspace
        .resolveAnchorTabId(commandTabId)
        .then((tabId) => {
          if (!Number.isInteger(tabId) || tabId! < 0) {
            throw new Error("No current tab to set a timer on");
          }
          return openCustomTimerPopup(tabId!);
        })
        .catch((error) => {
          console.error(`${LOG_PREFIX} Error handling set-tab-timer command:`, formatError(error));
        });
    }
  });
}
