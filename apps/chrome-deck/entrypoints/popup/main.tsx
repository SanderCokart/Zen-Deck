import { render } from "preact";
import { setSenderWindow } from "@browser-deck/deck/shared/messaging/client";
import { useEffect, useState } from "preact/hooks";
import {
  createSearchSessionCache,
  SearchApp,
} from "@browser-deck/deck/features/search/ui/SearchApp";
import {
  CHROME_SEARCH_INTERACTION,
  CHROME_SETTINGS_CAPABILITIES,
} from "@browser-deck/deck/features/settings/model/complexity";
import { isHideOmnibarMessage } from "@/features/search/overlay-hide";
import { CHROME_REQUIRED_SHORTCUTS } from "@/features/search/required-shortcuts";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

/**
 * Zen Deck's search, unchanged. `?overlay` is the in-page frame Alt+F injects
 * (overlay.content.ts), which closes by asking its parent page; otherwise this
 * is the toolbar popup, used where Chrome blocks scripts (chrome://, Web Store,
 * incognito NTP). Deck’s New Tab override is a separate page, not this popup.
 */
const inOverlay = new URLSearchParams(location.search).has("overlay");
const REQUEST_CLOSE = "chrome-deck:request-close";

// Inline scripts are blocked in extension pages, so size the frame here.
// Chrome sizes a toolbar popup to its document, so without an explicit size the
// popup shrinks to its content. 800×600 is Chrome's cap for action popups.
const TOOLBAR_POPUP_WIDTH = "800px";
const TOOLBAR_POPUP_HEIGHT = "600px";

if (inOverlay) {
  for (const el of [document.documentElement, document.body, document.getElementById("app")!]) {
    el.style.height = "100%";
    el.style.overflow = "hidden";
  }
  // The content script passes the host page's used colour scheme: Chrome
  // paints the frame's canvas opaque when it differs from the page's (a
  // dark canvas over YouTube, whose used scheme is light). Matching it
  // keeps the frame transparent outside the deck.
  const scheme = new URLSearchParams(location.search).get("scheme");
  if (scheme === "light" || scheme === "dark") {
    document.documentElement.style.colorScheme = scheme;
  }
} else {
  for (const el of [document.documentElement, document.body, document.getElementById("app")!]) {
    el.style.width = TOOLBAR_POPUP_WIDTH;
    el.style.height = TOOLBAR_POPUP_HEIGHT;
    el.style.overflow = "hidden";
  }
}

function close() {
  if (inOverlay) window.parent.postMessage({ type: "chrome-deck:close" }, "*");
  else window.close();
}

function OverlaySearch() {
  const [hideRequest, setHideRequest] = useState(0);
  useEffect(() => {
    const bumpHide = () => setHideRequest((current) => current + 1);
    const onWindowMessage = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type !== REQUEST_CLOSE) return;
      bumpHide();
    };
    window.addEventListener("message", onWindowMessage);
    return () => window.removeEventListener("message", onWindowMessage);
  }, []);
  return (
    <SearchApp
      onClose={close}
      pageJump={5}
      layout="overlay"
      cache={createSearchSessionCache()}
      reveal={1}
      hideRequest={hideRequest}
      settingsCapabilities={CHROME_SETTINGS_CAPABILITIES}
      searchInteraction={CHROME_SEARCH_INTERACTION}
      requiredShortcuts={CHROME_REQUIRED_SHORTCUTS}
      playOpenTransitionSound={false}
    />
  );
}

const root = document.getElementById("app");
if (!root) throw new Error("Missing search app mount.");

// No tab of its own: every request names this page's window.
setSenderWindow(browser.windows.getCurrent().then((window) => window.id));

render(
  inOverlay ? (
    <OverlaySearch />
  ) : (
    <SearchApp
      onClose={close}
      pageJump={5}
      layout="popup"
      cache={createSearchSessionCache()}
      reveal={1}
      settingsCapabilities={CHROME_SETTINGS_CAPABILITIES}
      searchInteraction={CHROME_SEARCH_INTERACTION}
      requiredShortcuts={CHROME_REQUIRED_SHORTCUTS}
    />
  ),
  root,
);

if (!inOverlay) {
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (isHideOmnibarMessage(raw)) close();
  });
}
