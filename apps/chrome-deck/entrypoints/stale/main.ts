/**
 * The stale placeholder (deck-state plan, story 11): stands in for a Deck
 * tab that is live in another window. A dimmed screenshot of the tab, taken
 * just before it moved, and its title. Focusing this window makes the
 * background move the live tab back here; this page does nothing itself.
 */
import { STALE_SHOT_PREFIX } from "@/features/deck-state/stale-shot";

const params = new URLSearchParams(location.search);
const deckTabId = params.get("deck") ?? "";
const title = params.get("title") || "Tab";

document.title = title;
const heading = document.getElementById("title");
if (heading) heading.textContent = title;

void browser.storage.session
  .get(`${STALE_SHOT_PREFIX}${deckTabId}`)
  .then((items) => {
    const shot = items[`${STALE_SHOT_PREFIX}${deckTabId}`];
    const image = document.getElementById("shot");
    if (typeof shot !== "string" || !(image instanceof HTMLImageElement)) return;
    image.src = shot;
    image.hidden = false;
  })
  .catch(() => undefined);
