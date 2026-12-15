/**
 * In-page search overlay. Chrome lets no extension draw over its own UI, so
 * this covers the page area of the window with a frame of the search page
 * (popup.html?overlay). The frame keeps the page's CSS out and gives the
 * search full extension API access.
 *
 * Not declared in the manifest: the background injects it on Alt+F through
 * activeTab, so the extension needs no access to every site. Running it
 * again asks the frame to close (exit motion) instead of ripping it out.
 * Open/close voices play from the offscreen document (the worker has no DOM).
 */
import { MAX_OPEN_TRANSITION_MS } from "@browser-deck/deck/features/settings/model/display-settings";
import { isHideOmnibarMessage } from "@/features/search/overlay-hide";

const HOST_ID = "chrome-deck-overlay";
const REQUEST_CLOSE = "chrome-deck:request-close";
const CLOSED = "chrome-deck:close";

/**
 * The host page's used colour scheme ("light" or "dark"). Chrome paints an
 * iframe with an opaque canvas (black for a dark scheme) when the framed
 * document's used scheme differs from the host page's — YouTube declares no
 * scheme (`normal`, used as light) while this UI's stylesheet resolves
 * `light dark` to dark under a dark OS, so the frame used to cover YouTube
 * in black. The content script can read the host scheme, so it passes the
 * used value to the framed page, which sets it on its root element.
 */
function hostUsedColorScheme(): "light" | "dark" {
  const tokens = getComputedStyle(document.documentElement).colorScheme.trim().split(/\s+/);
  const hasLight = tokens.includes("light");
  const hasDark = tokens.includes("dark");
  if (hasDark && !hasLight) return "dark";
  if (hasLight && hasDark) return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  return "light";
}

function requestOverlayClose(host: Element): void {
  host.dispatchEvent(new Event(REQUEST_CLOSE));
  window.setTimeout(() => {
    if (document.getElementById(HOST_ID) === host) host.remove();
  }, MAX_OPEN_TRANSITION_MS + 100);
}

const overlayGlobal = globalThis as typeof globalThis & { __chromeDeckHideBound?: boolean };
if (!overlayGlobal.__chromeDeckHideBound) {
  overlayGlobal.__chromeDeckHideBound = true;
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (!isHideOmnibarMessage(raw)) return;
    const host = document.getElementById(HOST_ID);
    if (!host) return;
    requestOverlayClose(host);
  });
}

export default defineContentScript({
  matches: ["<all_urls>"],
  registration: "runtime",
  main() {
    const existing = document.getElementById(HOST_ID);
    if (existing) {
      requestOverlayClose(existing);
      return;
    }

    const host = document.createElement("div");
    host.id = HOST_ID;
    // Shadow DOM so page styles cannot reach the frame's box.
    const shadow = host.attachShadow({ mode: "closed" });
    const frame = document.createElement("iframe");
    frame.src = browser.runtime.getURL(`/popup.html?overlay&scheme=${hostUsedColorScheme()}`);
    frame.allow = "clipboard-write";
    frame.style.cssText =
      "position:fixed;inset:0;width:100vw;height:100vh;border:0;margin:0;padding:0;" +
      // No color-scheme on the frame element: that does not reach the framed
      // document's canvas. The scheme travels in the URL instead (see above).
      "z-index:2147483647;background:transparent;";
    shadow.append(frame);

    const previousFocus = document.activeElement as HTMLElement | null;
    const close = () => {
      window.removeEventListener("message", onMessage);
      host.removeEventListener(REQUEST_CLOSE, onRequestClose);
      host.remove();
      previousFocus?.focus?.();
    };
    const onRequestClose = () => {
      frame.contentWindow?.postMessage({ type: REQUEST_CLOSE }, "*");
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) return;
      if ((event.data as { type?: string } | null)?.type === CLOSED) close();
    };
    host.addEventListener(REQUEST_CLOSE, onRequestClose);
    window.addEventListener("message", onMessage);
    frame.addEventListener("load", () => frame.contentWindow?.focus());

    (document.body ?? document.documentElement).append(host);
  },
});
