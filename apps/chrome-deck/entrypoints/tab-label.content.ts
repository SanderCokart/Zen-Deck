/**
 * Puts the overlay's custom tab name onto document.title so Chrome's tab strip
 * shows it. Chrome has no tab-title API. The name is keyed by tab id, so it
 * stays on this tab when the URL changes; the page's own title is remembered
 * and restored when the name is cleared.
 *
 * Cannot run on chrome://, New Tab, or the Web Store — same as the overlay.
 */
import {
  isTabLabelMessage,
  PAGE_TITLE_WATCH_SOURCE,
  TAB_LABEL_MESSAGE,
} from "@/features/labels/tab-label-bridge";
import { createTitleGuard } from "@/features/labels/content/title-guard";

export default defineContentScript({
  matches: ["http://*/*", "https://*/*"],
  runAt: "document_start",
  main() {
    const guard = createTitleGuard();
    const write = (title: string) => {
      document.title = title;
    };

    function apply(name: string | null | undefined) {
      const next = name || undefined;
      guard.setCustom(next, document.title, write);
      window.postMessage({ source: PAGE_TITLE_WATCH_SOURCE, name: next ?? null }, "*");
    }

    function pullStoredName() {
      void browser.runtime
        .sendMessage({ type: TAB_LABEL_MESSAGE })
        .then((name: unknown) => {
          if (typeof name === "string") apply(name);
        })
        .catch(() => undefined);
    }

    pullStoredName();
    document.addEventListener("DOMContentLoaded", pullStoredName);
    window.addEventListener("load", pullStoredName);

    browser.runtime.onMessage.addListener((raw) => {
      if (!isTabLabelMessage(raw)) return;
      apply(raw.name);
    });

    const observer = new MutationObserver(() => {
      guard.onDocumentTitle(document.title, write);
    });

    function watchTitleNode() {
      const root = document.head ?? document.documentElement;
      if (!root) {
        document.addEventListener("DOMContentLoaded", watchTitleNode, { once: true });
        return;
      }
      observer.observe(root, { subtree: true, childList: true, characterData: true });
    }

    watchTitleNode();
  },
});
