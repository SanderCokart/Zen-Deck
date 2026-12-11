import { describe, expect, it } from "vitest";
import { isDeckNewTabTab, isDeckNewTabUrl, skipOmnibarToolbarPopup } from "./deck-new-tab";

describe("isDeckNewTabUrl", () => {
  it("matches the override page Chrome reports for a Deck New Tab", () => {
    expect(isDeckNewTabUrl("chrome-extension://abc/newtab.html")).toBe(true);
    expect(isDeckNewTabUrl("chrome-extension://abc/newtab.html/")).toBe(false);
    expect(isDeckNewTabUrl("chrome-extension://abc/popup.html")).toBe(false);
  });

  it("leaves the stock NTP and chrome:// pages alone", () => {
    expect(isDeckNewTabUrl("chrome://newtab/")).toBe(false);
    expect(isDeckNewTabUrl("chrome://extensions")).toBe(false);
    expect(isDeckNewTabUrl("https://example.com")).toBe(false);
    expect(isDeckNewTabUrl(undefined)).toBe(false);
  });
});

describe("skipOmnibarToolbarPopup", () => {
  it("skips the toolbar popup on the Deck New Tab", () => {
    expect(skipOmnibarToolbarPopup({ url: "chrome-extension://abc/newtab.html" })).toBe(true);
  });

  it("skips when only pendingUrl is the override (new tab still loading)", () => {
    expect(skipOmnibarToolbarPopup({ pendingUrl: "chrome-extension://abc/newtab.html" })).toBe(
      true,
    );
  });

  it("skips on chrome://newtab/ outside incognito, where Chrome serves the override", () => {
    expect(skipOmnibarToolbarPopup({ url: "chrome://newtab/" })).toBe(true);
    expect(skipOmnibarToolbarPopup({ url: "chrome://newtab/", incognito: false })).toBe(true);
    expect(skipOmnibarToolbarPopup({ pendingUrl: "chrome://newtab/" })).toBe(true);
  });

  it("still allows the popup on incognito stock NTP and other blocked pages", () => {
    expect(skipOmnibarToolbarPopup({ url: "chrome://newtab/", incognito: true })).toBe(false);
    expect(skipOmnibarToolbarPopup({ url: "chrome://settings/" })).toBe(false);
    expect(skipOmnibarToolbarPopup({ url: "https://example.com" })).toBe(false);
  });
});

describe("isDeckNewTabTab", () => {
  it("is false for a missing tab and for ordinary pages", () => {
    expect(isDeckNewTabTab(undefined)).toBe(false);
    expect(isDeckNewTabTab({ url: "https://github.com/" })).toBe(false);
    expect(isDeckNewTabTab({ url: "chrome://extensions/" })).toBe(false);
  });

  it("trusts the extension URL even in incognito", () => {
    expect(isDeckNewTabTab({ url: "chrome-extension://abc/newtab.html", incognito: true })).toBe(
      true,
    );
  });
});
