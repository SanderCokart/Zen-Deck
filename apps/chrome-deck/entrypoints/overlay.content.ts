/**
 * In-page search overlay. Chrome lets no extension draw over its own UI, so
 * this covers the page area of the window with a frame of the search page
 * (popup.html?overlay). The frame keeps the page's CSS out and gives the
 * search full extension API access.
 *
 * Not declared in the manifest: the background injects it on Alt+F through
 * activeTab, so the extension needs no access to every site. Running it
 * again toggles the overlay off.
 */
const HOST_ID = "chrome-deck-overlay";

export default defineContentScript({
  matches: ["<all_urls>"],
  registration: "runtime",
  main() {
    const existing = document.getElementById(HOST_ID);
    if (existing) {
      existing.remove();
      return;
    }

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
      host.remove();
      previousFocus?.focus?.();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) return;
      if ((event.data as { type?: string } | null)?.type === "chrome-deck:close") close();
    };
    window.addEventListener("message", onMessage);
    frame.addEventListener("load", () => frame.contentWindow?.focus());

    (document.body ?? document.documentElement).append(host);
  },
});
