/**
 * In-page search overlay. Chrome lets no extension draw over its own UI, so
 * this covers the page area of the window with a frame of the search page
 * (popup.html?overlay). The frame keeps the page's CSS out and gives the
 * search full extension API access.
 *
 * Not declared in the manifest: the background injects it on Alt+F through
 * activeTab, so the extension needs no access to every site. Running it
 * again asks the frame to close (sound + exit motion) instead of ripping it
 * out. Open/close voices play from this document: the command is a user
 * gesture here, and the iframe does not inherit it.
 */
import { MAX_OPEN_TRANSITION_MS } from "@browser-deck/deck/features/settings/model/display-settings";
import { isHideOmnibarMessage } from "@/features/search/overlay-hide";
import {
  createGestureAudioContext,
  createOverlayTransitionEngine,
  playOverlayTransition,
} from "@/features/search/overlay-transition-sound";
import type { SoundEngine } from "@browser-deck/ui/sound/engine";

const HOST_ID = "chrome-deck-overlay";
const REQUEST_CLOSE = "chrome-deck:request-close";
const CLOSED = "chrome-deck:close";

let gestureContext: AudioContext | undefined;
let transitionEngine: SoundEngine | undefined;

function unlockOverlayAudio(): void {
  if (gestureContext && gestureContext.state !== "closed") {
    if (gestureContext.state === "suspended") void gestureContext.resume();
    return;
  }
  gestureContext = createGestureAudioContext();
  transitionEngine = gestureContext ? createOverlayTransitionEngine(gestureContext) : undefined;
}

function requestOverlayClose(host: Element): void {
  void playOverlayTransition(transitionEngine, gestureContext, "out");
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
    unlockOverlayAudio();
    requestOverlayClose(host);
  });
}

export default defineContentScript({
  matches: ["<all_urls>"],
  registration: "runtime",
  main() {
    unlockOverlayAudio();

    const existing = document.getElementById(HOST_ID);
    if (existing) {
      requestOverlayClose(existing);
      return;
    }

    void playOverlayTransition(transitionEngine, gestureContext, "in");

    const host = document.createElement("div");
    host.id = HOST_ID;
    // Shadow DOM so page styles cannot reach the frame's box.
    const shadow = host.attachShadow({ mode: "closed" });
    const frame = document.createElement("iframe");
    frame.src = browser.runtime.getURL("/popup.html?overlay");
    frame.allow = "clipboard-write";
    frame.style.cssText =
      "position:fixed;inset:0;width:100vw;height:100vh;border:0;margin:0;padding:0;" +
      // No color-scheme here: Chrome paints a frame opaque when its scheme differs
      // from the page's, which would hide the page behind the backdrop.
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
