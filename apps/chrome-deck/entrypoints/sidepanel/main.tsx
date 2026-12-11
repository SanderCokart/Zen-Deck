import { render } from "preact";
import { setSenderWindow } from "@browser-deck/deck/shared/messaging/client";
import {
  createSearchSessionCache,
  SearchApp,
} from "@browser-deck/deck/features/search/ui/SearchApp";
import {
  CHROME_SEARCH_INTERACTION,
  CHROME_SETTINGS_CAPABILITIES,
} from "@browser-deck/deck/features/settings/model/complexity";
import {
  CLOSE_SIDE_PANEL,
  SIDE_PANEL_CLOSED,
  SIDE_PANEL_OPENED,
} from "@/features/side-panel/chrome-side-panel";
import { CHROME_REQUIRED_SHORTCUTS } from "@/features/search/required-shortcuts";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

for (const el of [document.documentElement, document.body, document.getElementById("app")!]) {
  el.style.height = "100%";
  el.style.overflow = "hidden";
  el.style.margin = "0";
}

const root = document.getElementById("app");
if (!root) throw new Error("Missing side panel mount.");

void (async () => {
  const windowId = (await browser.windows.getCurrent()).id;
  if (windowId == null) return;
  void browser.runtime.sendMessage({ type: SIDE_PANEL_OPENED, windowId }).catch(() => {});
  const closed = () => {
    void browser.runtime.sendMessage({ type: SIDE_PANEL_CLOSED, windowId }).catch(() => {});
  };
  window.addEventListener("pagehide", closed);
  browser.runtime.onMessage.addListener((raw: unknown) => {
    const message = raw as { type?: string; windowId?: number } | null;
    if (message?.type !== CLOSE_SIDE_PANEL) return;
    if (message.windowId != null && message.windowId !== windowId) return;
    window.close();
  });
})();

// No tab of its own: every request names this page's window.
setSenderWindow(browser.windows.getCurrent().then((window) => window.id));

render(
  <SearchApp
    onClose={() => undefined}
    pageJump={5}
    layout="sidepanel"
    cache={createSearchSessionCache()}
    reveal={1}
    settingsCapabilities={CHROME_SETTINGS_CAPABILITIES}
    searchInteraction={CHROME_SEARCH_INTERACTION}
    requiredShortcuts={CHROME_REQUIRED_SHORTCUTS}
  />,
  root,
);
