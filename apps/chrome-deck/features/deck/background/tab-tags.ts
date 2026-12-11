/**
 * Tag IDs on each tab. Names and colours live in storage.local
 * (`tagDefinitions`); the UI ignores IDs it no longer knows.
 */
import * as v from "valibot";
import type { TabTags } from "@browser-deck/deck/shared/types";
import { searchSnapshot } from "./snapshot";
import { keyedRow, tabValueHub, type TabRef, type TabValues } from "./tab-values";

const tagIdsSchema = v.array(v.pipe(v.string(), v.minLength(1)));

export function createTabTagStore(values: TabValues<string[]>) {
  const set = (tabId: TabRef, tagIds: string[]): Promise<void> => {
    const unique = [...new Set(tagIds)];
    return values.set(tabId, unique.length === 0 ? undefined : unique);
  };

  return {
    set,
    async get(tabIds: number[], deckTabIds?: string[]): Promise<TabTags[]> {
      return (await values.get(tabIds, deckTabIds)).map((row) => keyedRow(row, (tagIds) => ({ tagIds })));
    },
    async removeTag(tagId: string): Promise<void> {
      const rows = await values.entries();
      await Promise.all(
        rows
          .filter(({ value }) => value.includes(tagId))
          .map((row) => {
            const next = row.value.filter((id) => id !== tagId);
            return set(row.deckId, next);
          }),
      );
    },
  };
}

export const tabTags = createTabTagStore(tabValueHub.of("tags", tagIdsSchema));

searchSnapshot.provide({
  getTags: (tabIds, deckTabIds) => tabTags.get(tabIds, deckTabIds),
});
