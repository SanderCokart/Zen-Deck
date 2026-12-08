import type { TabHostOverrides } from "../../../shared/types";

/**
 * The tabs with routes other than the one being viewed, for the "Other tabs"
 * section. Entries without groups are dropped, and the viewed tab never
 * lists itself.
 */
export function otherTabsWithRoutes(
  all: readonly TabHostOverrides[],
  viewedTabId: number,
): TabHostOverrides[] {
  return all.filter((entry) => entry.tabId !== viewedTabId && entry.groups.length > 0);
}
