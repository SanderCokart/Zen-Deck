import { describe, expect, it } from "vitest";
import {
  forgeEntryKeyForUrl,
  isSafeCssColor,
  mergeTabForgeLabels,
  normalizeForgeLabels,
  parseStoredForgeLabels,
  rememberForgeLabels,
} from "./forge-labels";
import type { TabInfo } from "../../../shared/types";

const MR = "https://gitlab.com/group/project/-/merge_requests/7";

describe("forge labels", () => {
  it("keys issues and requests the same whatever the URL's tab", () => {
    expect(forgeEntryKeyForUrl(`${MR}/diffs`)).toBe(forgeEntryKeyForUrl(MR));
    expect(forgeEntryKeyForUrl("https://github.com/o/r/issues/3")).toBeDefined();
    expect(forgeEntryKeyForUrl("https://example.com/")).toBeUndefined();
  });

  it("cleans names and drops repeats and unsafe colours", () => {
    expect(
      normalizeForgeLabels([
        { name: "  bug\n fix ", color: "#ff0000" },
        { name: "Bug Fix" },
        { name: "" },
        { name: "ux", color: "red;background:url(x)" },
      ]),
    ).toEqual([{ name: "bug fix", color: "#ff0000" }, { name: "ux" }]);
    expect(isSafeCssColor("rgb(1, 2, 3)")).toBe(true);
    expect(isSafeCssColor("expression(1)")).toBe(false);
  });

  it("writes only when the labels changed", () => {
    const first = rememberForgeLabels({}, "k", [{ name: "bug" }], 1);
    expect(first).toEqual({ k: { labels: [{ name: "bug" }], savedAt: 1 } });
    expect(rememberForgeLabels(first!, "k", [{ name: "bug" }], 2)).toBeUndefined();
    expect(rememberForgeLabels(first!, "k", [], 3)?.k?.labels).toEqual([]);
  });

  it("drops malformed stored entries", () => {
    expect(parseStoredForgeLabels({ a: { labels: [{ name: "x" }], savedAt: 1 }, b: 2 })).toEqual({
      a: { labels: [{ name: "x" }], savedAt: 1 },
    });
  });

  it("gives tabs their labels", () => {
    const key = forgeEntryKeyForUrl(MR)!;
    const tabs = [{ id: 1, url: `${MR}#note`, title: "t" }] as TabInfo[];
    expect(
      mergeTabForgeLabels(tabs, { [key]: { labels: [{ name: "bug" }], savedAt: 1 } })[0]
        ?.forgeLabels,
    ).toEqual([{ name: "bug" }]);
  });
});
