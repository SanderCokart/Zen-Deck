/**
 * Puts the overlay's custom tab name onto document.title so Chrome's tab strip
 * shows it. Chrome has no tab-title API. The name is keyed by tab id, so it
 * stays on this tab when the URL changes; the page's own title is remembered
 * and restored when the name is cleared.
 *
 * Cannot run on chrome://, New Tab, or the Web Store — same as the overlay.
 */
import { isTabLabelMessage, TAB_LABEL_MESSAGE } from "@/features/labels/tab-label-bridge";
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
      guard.setCustom(name || undefined, document.title, write);
    }

    void browser.runtime.sendMessage({ type: TAB_LABEL_MESSAGE }).then((name: unknown) => {
      apply(typeof name === "string" ? name : null);
    });

    browser.runtime.onMessage.addListener((raw) => {
      if (!isTabLabelMessage(raw)) return;
      apply(raw.name);
    });

    const observer = new MutationObserver(() => {
      guard.onDocumentTitle(document.title, write);
    });

    function watchTitleNode() {
      const titleEl = document.querySelector("title");
      if (titleEl) {
        observer.observe(titleEl, { subtree: true, characterData: true, childList: true });
        return;
      }
      if (document.head) {
        observer.observe(document.head, { childList: true });
        return;
      }
      if (document.documentElement) {
        observer.observe(document.documentElement, { childList: true, subtree: true });
      }
    }

    watchTitleNode();
  },
});
