import { describe, expect, it } from "vitest";
import { otherTabsWithRoutes } from "@/features/hosts/model/other-tabs";

const group = { id: "g", ip: "10.0.0.1", description: "", hostnames: ["a.dev"], enabled: true };

describe("otherTabsWithRoutes", () => {
  it("leaves out the viewed tab and tabs without groups", () => {
    const all = [
      { tabId: 1, groups: [group] },
      { tabId: 2, groups: [group] },
      { tabId: 3, groups: [] },
    ];
    expect(otherTabsWithRoutes(all, 1).map((entry) => entry.tabId)).toEqual([2]);
  });

  it("returns every tab when the viewed one has no routes", () => {
    const all = [
      { tabId: 2, groups: [group] },
      { tabId: 3, groups: [group] },
    ];
    expect(otherTabsWithRoutes(all, 9)).toHaveLength(2);
  });
});
