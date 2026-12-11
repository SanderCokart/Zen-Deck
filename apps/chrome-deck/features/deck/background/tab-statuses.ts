/**
 * Per-tab traffic lights. Chrome has no sessions.setTabValue; colours live
 * in the per-tab store and the snapshot paints them.
 */
import * as v from "valibot";
import type { TabStatus, TrafficLight } from "@browser-deck/deck/shared/types";
import { TRAFFIC_LIGHTS } from "@browser-deck/deck/shared/messaging/protocol";
import { searchSnapshot } from "./snapshot";
import { keyedRow, tabValueHub, type TabRef, type TabValues } from "./tab-values";

const lightSchema = v.picklist(TRAFFIC_LIGHTS);

export function createTabStatusStore(values: TabValues<TrafficLight>) {
  return {
    async get(tabIds: number[], deckTabIds?: string[]): Promise<TabStatus[]> {
      return (await values.get(tabIds, deckTabIds)).map((row) => keyedRow(row, (light) => ({ light })));
    },
    set(tabId: TabRef, light: TrafficLight | "none"): Promise<void> {
      return values.set(tabId, light === "none" ? undefined : light);
    },
  };
}

export const tabStatuses = createTabStatusStore(tabValueHub.of("statuses", lightSchema));

searchSnapshot.provide({
  getStatuses: (tabIds, deckTabIds) => tabStatuses.get(tabIds, deckTabIds),
});
