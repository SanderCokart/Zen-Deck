import { describe, expect, it } from "vitest";
import { createTitleGuard } from "./title-guard";

describe("createTitleGuard", () => {
  it("writes the custom name and restores the original when cleared", () => {
    const titles: string[] = [];
    const guard = createTitleGuard();
    guard.setCustom("Handbook", "Docs", (title) => titles.push(title));
    expect(titles).toEqual(["Handbook"]);
    guard.setCustom(undefined, "Handbook", (title) => titles.push(title));
    expect(titles).toEqual(["Handbook", "Docs"]);
  });

  it("puts the custom name back when the page changes the title", () => {
    const titles: string[] = [];
    const guard = createTitleGuard();
    guard.setCustom("Handbook", "Docs", (title) => titles.push(title));
    guard.onDocumentTitle("Inbox (2)", (title) => titles.push(title));
    expect(titles).toEqual(["Handbook", "Handbook"]);
    guard.setCustom(undefined, "Handbook", (title) => titles.push(title));
    expect(titles.at(-1)).toBe("Inbox (2)");
  });

  it("ignores the echo from its own write", () => {
    const titles: string[] = [];
    const guard = createTitleGuard();
    guard.setCustom("Handbook", "Docs", (title) => titles.push(title));
    guard.onDocumentTitle("Handbook", (title) => titles.push(title));
    expect(titles).toEqual(["Handbook"]);
  });

  it("does nothing when no custom name is set", () => {
    const titles: string[] = [];
    const guard = createTitleGuard();
    guard.onDocumentTitle("Docs", (title) => titles.push(title));
    expect(titles).toEqual([]);
  });
});
