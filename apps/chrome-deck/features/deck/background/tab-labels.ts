/**
 * Overlay display names. Chrome has no workspace.setLabel, so names live in
 * the per-tab store and the snapshot paints them as customLabel.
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
    async set(tabId: number, label: string): Promise<void> {
      const name = normalizeTabLabel(label);
      await values.set(tabId, name || undefined);
    },
  };
}

export const tabLabels = createTabLabelStore(tabValueHub.of("labels", v.string()));

searchSnapshot.provide({
  getLabels: (tabIds) => tabLabels.get(tabIds),
});
