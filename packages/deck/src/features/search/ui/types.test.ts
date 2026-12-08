import { describe, expect, it } from "vitest";
import { layoutHasIssueColumns, layoutStaysOpen } from "./types";

describe("search layouts", () => {
  it("gives overlay, side panel, and New Tab the issue columns", () => {
    expect(layoutHasIssueColumns("overlay")).toBe(true);
    expect(layoutHasIssueColumns("sidepanel")).toBe(true);
    expect(layoutHasIssueColumns("newtab")).toBe(true);
    expect(layoutHasIssueColumns("popup")).toBe(false);
  });

  it("keeps the side panel and New Tab mounted after a tab switch", () => {
    expect(layoutStaysOpen("sidepanel")).toBe(true);
    expect(layoutStaysOpen("newtab")).toBe(true);
    expect(layoutStaysOpen("overlay")).toBe(false);
    expect(layoutStaysOpen("popup")).toBe(false);
  });
});
