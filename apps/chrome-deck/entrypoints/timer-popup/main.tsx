import { render } from "preact";
import { TimerPopup } from "@browser-deck/deck/features/timers/ui/TimerPopup";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

const root = document.getElementById("app");
if (!root) {
  throw new Error("Missing timer popup app mount.");
}

const params = new URLSearchParams(window.location.search);
// A Deck tab with no live tab comes by its Deck id.
const tabId = params.get("deckTabId") ?? Number(params.get("tabId"));
render(<TimerPopup tabId={tabId} onClose={() => window.close()} />, root);
