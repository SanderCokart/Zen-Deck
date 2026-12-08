import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import {
  createSearchSessionCache,
  SearchApp,
} from "@browser-deck/deck/features/search/ui/SearchApp";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

/**
 * Zen Deck's search, unchanged. `?overlay` is the in-page frame Alt+F injects
 * (overlay.content.ts), which closes by asking its parent page; otherwise this
 * is the toolbar popup, used where Chrome blocks scripts (New Tab, chrome://).
 */
const inOverlay = new URLSearchParams(location.search).has("overlay");
const REQUEST_CLOSE = "chrome-deck:request-close";

// Inline scripts are blocked in extension pages, so size the frame here.
if (inOverlay) {
  for (const el of [document.documentElement, document.body, document.getElementById("app")!]) {
    el.style.height = "100%";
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
    const onMessage = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type !== REQUEST_CLOSE) return;
      setHideRequest((current) => current + 1);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  return (
    <SearchApp
      onClose={close}
      pageJump={5}
      layout="overlay"
      cache={createSearchSessionCache()}
      reveal={1}
      hideRequest={hideRequest}
    />
  );
}

const root = document.getElementById("app");
if (!root) throw new Error("Missing search app mount.");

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
    />
  ),
  root,
);
