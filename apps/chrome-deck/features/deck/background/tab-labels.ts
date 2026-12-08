/**
 * Overlay display names. Chrome has no workspace.setLabel and we do not
 * rewrite document.title. Names live in the per-tab store; the snapshot
 * paints them as customLabel in Deck's UI only.
 */
import * as v from "valibot";
import { searchSnapshot } from "./snapshot";
import { tabValueHub, type TabValues } from "./tab-values";

export function normalizeTabLabel(label: string): string {
  return label.replace(/\s+/g, " ").trim();
}

export function createTabLabelStore(values: TabValues<string>) {
  return {
    get: (tabIds: number[]) => values.get(tabIds),
    async all() {
      return (await values.entries()).map((row) => ({
        tabId: row.tabId,
        deckTabId: row.deckTabId,
        value: row.value,
      }));
    },
    async set(tabId: number, label: string): Promise<string | undefined> {
      const name = normalizeTabLabel(label);
      await values.set(tabId, name || undefined);
      return name || undefined;
    },
  };
}

export const tabLabels = createTabLabelStore(tabValueHub.of("labels", v.string()));

searchSnapshot.provide({
  getLabels: (tabIds) => tabLabels.get(tabIds),
  getAllLabels: () => tabLabels.all(),
});
