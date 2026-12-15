import { describe, expect, it } from "vitest";
import { duplicateTabIdsToClose, duplicateTabsToClose, tabDedupeKey } from "./tab-dedupe";
import type { TabInfo } from "../../../shared/types";

function tab(id: number, extra: Partial<TabInfo> = {}): TabInfo {
  return {
    id,
    title: `Tab ${id}`,
    url: "https://gitlab.com/acme/app/-/merge_requests/84",
    favIconUrl: "",
    windowId: 1,
    active: false,
    workspaceId: "work",
    ...extra,
  };
}

describe("tabDedupeKey", () => {
  it("groups a merge request with hash and tab query", () => {
    const base = tabDedupeKey(tab(1));
    expect(
      tabDedupeKey(tab(2, { url: "https://gitlab.com/acme/app/-/merge_requests/84#note_1" })),
    ).toBe(base);
    expect(
      tabDedupeKey(tab(3, { url: "https://gitlab.com/acme/app/-/merge_requests/84?tab=commits" })),
    ).toBe(base);
    expect(
      tabDedupeKey(tab(4, { url: "https://gitlab.com/acme/app/-/merge_requests/84/diffs" })),
    ).toBe(base);
  });

  it("keeps different spaces apart", () => {
    expect(tabDedupeKey(tab(1))).not.toBe(tabDedupeKey(tab(2, { workspaceId: "home" })));
  });

  it("does not group essentials", () => {
    expect(tabDedupeKey(tab(1, { essential: true }))).toBeNull();
  });
});

describe("duplicateTabIdsToClose", () => {
  it("keeps the current tab and closes the extras", () => {
    expect(
      duplicateTabIdsToClose([
        tab(1, { url: "https://gitlab.com/acme/app/-/merge_requests/84#note_1" }),
        tab(2, { active: true }),
        tab(3, { url: "https://gitlab.com/acme/app/-/merge_requests/84?tab=commits" }),
      ]),
    ).toEqual([1, 3]);
  });

  it("names the spare tabs themselves, unloaded Deck copies included", () => {
    const parked: TabInfo = {
      id: null,
      domId: "deck-copy",
      deckOwned: true,
      loaded: false,
      title: "Parked copy",
      url: "https://gitlab.com/acme/app/-/merge_requests/84?tab=commits",
      favIconUrl: "",
      windowId: 1,
      workspaceId: "work",
    };
    expect(
      duplicateTabsToClose([tab(1, { active: true }), parked]).map((spare) => spare.domId),
    ).toEqual(["deck-copy"]);
    expect(duplicateTabIdsToClose([tab(1, { active: true }), parked])).toEqual([]);
  });
});
