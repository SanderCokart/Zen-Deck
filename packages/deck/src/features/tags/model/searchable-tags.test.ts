import { describe, expect, it } from "vitest";
import { searchableTags } from "./searchable-tags";
import { parseTagQuery, resolveTagFilter, tabMatchesTagFilter, tagQueryCompletion } from "./tag-query";
import type { TagDefinition } from "./tags";
import type { TabInfo } from "../../../shared/types";

const custom: TagDefinition[] = [{ id: "t1", name: "bug", color: "red" }];
const tabs = [
  { id: 1, title: "PR", url: "https://github.com/o/r/pull/1", forgeLabels: [{ name: "Bug" }] },
  {
    id: 2,
    title: "MR",
    url: "https://gitlab.com/g/p/-/merge_requests/2",
    forgeLabels: [{ name: "Scope::Maintenance", color: "#e6e6fa" }],
  },
  { id: 3, title: "Plain", url: "https://example.com" },
] as TabInfo[];

function search(forgeLabels: boolean) {
  return searchableTags({
    tabs,
    customTags: custom,
    customTabTags: new Map([[3, ["t1"]]]),
    forgeLabels,
  });
}

function kept(query: string, forgeLabels = true): number[] {
  const { tags, tabTags } = search(forgeLabels);
  const filter = resolveTagFilter(tags ?? [], parseTagQuery(query).names)!;
  return tabs
    .flatMap((tab) => (typeof tab.id === "number" ? [tab.id] : []))
    .filter((id) => tabMatchesTagFilter(tabTags?.get(id), filter));
}

describe("searchable tags", () => {
  it("finds tabs by a forge label, and by a custom tag of the same name", () => {
    expect(kept("tag:bug")).toEqual([1, 3]);
    expect(kept('tag:"scope::maint"')).toEqual([2]);
  });

  it("leaves labels out while the setting is off", () => {
    expect(kept("tag:bug", false)).toEqual([3]);
    expect(search(false).tags).toEqual(custom);
  });

  it("completes label names, each name once", () => {
    const { tags } = search(true);
    expect(tagQueryCompletion("tag:b", tags!)?.suggestions.map((tag) => tag.name)).toEqual([
      "bug",
    ]);
    expect(tagQueryCompletion("tag:sco", tags!)?.suggestions.map((tag) => tag.name)).toEqual([
      "Scope::Maintenance",
    ]);
  });

  it("turns tag: on for labels even when custom tags are off", () => {
    const { tags } = searchableTags({
      tabs,
      customTags: undefined,
      customTabTags: undefined,
      forgeLabels: true,
    });
    expect(tags?.map((tag) => tag.name)).toEqual(["Bug", "Scope::Maintenance"]);
  });
});
