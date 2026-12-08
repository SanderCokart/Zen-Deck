import { describe, expect, it } from "vitest";
import { sidePanelOpenOptions, sidePanelToggleAction } from "./chrome-side-panel";

describe("sidePanelOpenOptions", () => {
  it("prefers tabId so open() can run in the same turn as the command", () => {
    expect(sidePanelOpenOptions({ id: 7, windowId: 2 })).toEqual({ tabId: 7 });
  });

  it("falls back to windowId when the tab has no id", () => {
    expect(sidePanelOpenOptions({ windowId: 2 })).toEqual({ windowId: 2 });
  });

  it("returns nothing when there is no gesture target", () => {
    expect(sidePanelOpenOptions()).toBeUndefined();
    expect(sidePanelOpenOptions({})).toBeUndefined();
  });
});

describe("sidePanelToggleAction", () => {
  it("closes when that window already shows the panel", () => {
    expect(sidePanelToggleAction(new Set([2]), { id: 7, windowId: 2 })).toBe("close");
  });

  it("opens when the panel is not showing in that window", () => {
    expect(sidePanelToggleAction(new Set([3]), { id: 7, windowId: 2 })).toBe("open");
    expect(sidePanelToggleAction(new Set(), { id: 7, windowId: 2 })).toBe("open");
  });
});
