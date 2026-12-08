import { describe, expect, it } from "vitest";
import { asUrl, rankTabs, type SearchTab } from "./ranking";

const tab = (id: number, title: string, url: string, lastAccessed = 0): SearchTab => ({
  id,
  windowId: 1,
  title,
  url,
  pinned: false,
  active: false,
  lastAccessed,
});

describe("rankTabs", () => {
  it("orders by recency without a query", () => {
    const ranked = rankTabs([tab(1, "a", "x", 1), tab(2, "b", "y", 5)], "");
    expect(ranked.map((t) => t.id)).toEqual([2, 1]);
  });

  it("needs every term to match and prefers prefixes", () => {
    const tabs = [
      tab(1, "GitLab merge request", "https://gitlab.com"),
      tab(2, "Mail", "https://mail.com"),
      tab(3, "Legit lab", "https://x.y"),
    ];
    expect(rankTabs(tabs, "git").map((t) => t.id)).toEqual([1, 3]);
    expect(rankTabs(tabs, "git merge").map((t) => t.id)).toEqual([1]);
  });
});

describe("asUrl", () => {
  it("recognises URLs and hosts but not phrases", () => {
    expect(asUrl("example.com")).toBe("https://example.com");
    expect(asUrl("http://x")).toBe("http://x");
    expect(asUrl("hello world")).toBeUndefined();
  });
});
