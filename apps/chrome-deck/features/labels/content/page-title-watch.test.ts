import { describe, expect, it, vi } from "vitest";
import { installPageTitleWatch, isPageTitleWatchMessage } from "./page-title-watch";
import { PAGE_TITLE_WATCH_SOURCE } from "@/features/labels/tab-label-bridge";

describe("isPageTitleWatchMessage", () => {
  it("accepts the isolated script's postMessage payload", () => {
    expect(isPageTitleWatchMessage({ source: PAGE_TITLE_WATCH_SOURCE, name: "NU" })).toBe(true);
    expect(isPageTitleWatchMessage({ type: "chrome-deck:tab-label", name: "NU" })).toBe(false);
  });
});

describe("installPageTitleWatch", () => {
  it("puts the custom name back when the page assigns document.title", async () => {
    const watch = installPageTitleWatch(window);
    watch.setName("NU");
    document.title = "NU - Het laatste nieuws het eerst op NU.nl";
    await vi.waitFor(() => {
      expect(document.title).toBe("NU");
    });
    watch.setName(null);
    watch.stop();
  });
});
