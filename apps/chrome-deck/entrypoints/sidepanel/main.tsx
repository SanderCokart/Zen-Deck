import { render } from "preact";
import { setSenderWindow } from "@browser-deck/deck/shared/messaging/client";
import {
  CLOSE_SIDE_PANEL,
  PING_SIDE_PANEL,
  SIDE_PANEL_CLOSED,
  SIDE_PANEL_OPENED,
} from "@/features/side-panel/chrome-side-panel";
import { TabSidebar } from "@/features/sidebar/ui/TabSidebar";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";
import "@/features/sidebar/ui/sidebar.css";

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
  // Tells this page's reports apart from an older panel page's late ones.
  const pageId = crypto.randomUUID();
  void browser.runtime.sendMessage({ type: SIDE_PANEL_OPENED, windowId, pageId }).catch(() => {});
  const closed = () => {
    void browser.runtime.sendMessage({ type: SIDE_PANEL_CLOSED, windowId, pageId }).catch(() => {});
  };
  window.addEventListener("pagehide", closed);
  browser.runtime.onMessage.addListener((raw: unknown, _sender, sendResponse) => {
    const message = raw as { type?: string; windowId?: number } | null;
    if (message?.type === PING_SIDE_PANEL) {
      // Only this window's panel answers; others stay silent.
      if (message.windowId === windowId) sendResponse(true);
      return;
    }
    if (message?.type !== CLOSE_SIDE_PANEL) return;
    if (message.windowId != null && message.windowId !== windowId) return;
    window.close();
  });
})();

// No tab of its own: every request names this page's window.
setSenderWindow(browser.windows.getCurrent().then((window) => window.id));

// Deck's tab list and nothing else; search, issues and timers live in Alt+F.
render(<TabSidebar />, root);
