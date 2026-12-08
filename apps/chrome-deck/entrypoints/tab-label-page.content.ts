/**
 * Runs in the page's JS world so NU.nl's document.title = "…" cannot stick.
 * The isolated tab-label script posts the stored name here.
 */
import { installPageTitleWatch } from "@/features/labels/content/page-title-watch";

export default defineContentScript({
  matches: ["http://*/*", "https://*/*"],
  runAt: "document_start",
  world: "MAIN",
  main() {
    installPageTitleWatch(window);
  },
});
