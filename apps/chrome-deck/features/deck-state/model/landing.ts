/**
 * Where Ctrl+W lands, taken from Zen (plan story 4). "Most recent" is the
 * highest `lastUsed` within the space; ties keep list order.
 *
 * 1. Closing a normal tab: the most recent other normal tab, loaded or not.
 *    Pins are never the landing spot, even loaded ones.
 * 2. Unloading a pin or essential: the most recent tab among the normal tabs
 *    and the loaded pins and essentials. Unloaded pins are never the spot.
 *
 * `undefined` means Deck's New Tab page.
 */
import type { DeckTab } from "./schema";

export type LandingInput = {
  /** The tab Ctrl+W is acting on. */
  leaving: DeckTab;
  /** Every tab the window's space shows: its pins, folders, normal tabs, and the essentials. */
  spaceTabs: readonly DeckTab[];
  isLoaded: (deckTabId: string) => boolean;
  /** Tabs that may not be landed on (the rest of a batch unload). */
  excludeIds?: ReadonlySet<string>;
};

export function ctrlWLanding({ leaving, spaceTabs, isLoaded, excludeIds }: LandingInput): DeckTab | undefined {
  const candidates = spaceTabs.filter((tab) => {
    if (tab.id === leaving.id || excludeIds?.has(tab.id)) return false;
    if (tab.kind === "normal") return true;
    return leaving.kind !== "normal" && isLoaded(tab.id);
  });
  let best: DeckTab | undefined;
  for (const tab of candidates) {
    if (!best || tab.lastUsed > best.lastUsed) best = tab;
  }
  return best;
}
