import { describe, expect, it } from "vitest";
import { isExternalOpen } from "./external";

describe("isExternalOpen", () => {
  it("a web address with no opener came from another app", () => {
    expect(isExternalOpen({ pendingUrl: "https://docs.test/" })).toBe(true);
    expect(isExternalOpen({ url: "about:blank" })).toBe(true);
  });

  it("a link from a page, Ctrl+T, incognito and chrome pages are not", () => {
    expect(isExternalOpen({ pendingUrl: "https://docs.test/", openerTabId: 4 })).toBe(false);
    expect(isExternalOpen({ pendingUrl: "chrome://newtab/" })).toBe(false);
    expect(isExternalOpen({ pendingUrl: "https://docs.test/", incognito: true })).toBe(false);
    expect(isExternalOpen({ pendingUrl: "chrome://settings/" })).toBe(false);
  });
});
