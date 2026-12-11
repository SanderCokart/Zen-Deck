/**
 * The stale placeholder (deck-state plan, story 11): stands in for a Deck
 * tab that is live in another window. A dimmed screenshot of the tab, taken
 * just before it moved, and its current title and address. Focusing this window makes the
 * background move the live tab back here; this page does nothing itself.
 */
import { STALE_SHOT_PREFIX } from "@/features/deck-state/stale-shot";
import { DECK_STATE_KEY, parseDeckState } from "@/features/deck-state/model/schema";

const params = new URLSearchParams(location.search);
const deckTabId = params.get("deck") ?? "";
const title = params.get("title") || "Tab";

const heading = document.getElementById("title");
const address = document.getElementById("url");

function show(nextTitle: string, url?: string): void {
  document.title = nextTitle;
  if (heading) heading.textContent = nextTitle;
  if (address && url != null) address.textContent = url;
}
show(title);

/**
 * Follow the live tab: when it navigates in the other window, Deck state
 * changes, and this page shows the new title and address. The screenshot
 * stays as it was taken.
 */
function follow(raw: unknown): void {
  const state = parseDeckState(raw);
  const tab = state?.tabs.find((candidate) => candidate.id === deckTabId);
  if (tab) show(tab.title || tab.url || "Tab", tab.url);
}
void browser.storage.local
  .get(DECK_STATE_KEY)
  .then((items) => follow(items[DECK_STATE_KEY]))
  .catch(() => undefined);
browser.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && DECK_STATE_KEY in changes) follow(changes[DECK_STATE_KEY]?.newValue);
});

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
