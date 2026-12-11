import { describe, expect, it } from "vitest";
import { sidePanelOpenOptions } from "./chrome-side-panel";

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
