import { describe, expect, it } from "vitest";
import { PanelToggle } from "./panel-toggle";

describe("PanelToggle", () => {
  it("alternates open and close however fast the presses come", () => {
    const toggle = new PanelToggle();
    expect(toggle.press(1).action).toBe("open");
    expect(toggle.press(1).action).toBe("close");
    expect(toggle.press(1).action).toBe("open");
    expect(toggle.press(1).action).toBe("close");
  });

  it("a close that finishes after a newer open does not mark the window closed", () => {
    const toggle = new PanelToggle();
    toggle.press(1);
    toggle.pageOpened(1, "a");
    const close = toggle.press(1);
    toggle.press(1); // open again before Chrome finished closing
    toggle.settled(1, close.press, true);
    expect(toggle.phase(1)).toBe("opening");
    expect(toggle.press(1).action).toBe("close");
  });

  it("the old page's late 'closed' does not close the new page", () => {
    const toggle = new PanelToggle();
    toggle.press(1);
    toggle.pageOpened(1, "a");
    toggle.press(1);
    toggle.press(1);
    toggle.pageOpened(1, "b");
    toggle.pageClosed(1, "a");
    expect(toggle.phase(1)).toBe("open");
    expect(toggle.press(1).action).toBe("close");
  });

  it("Chrome's list corrects a wrong guess once presses stop", () => {
    const toggle = new PanelToggle();
    const open = toggle.press(1);
    toggle.press(1); // close, but say Chrome ignored it and the panel stayed
    toggle.reconcile(new Set([1]), toggle.lastPress);
    expect(toggle.phase(1)).toBe("open");
    expect(toggle.press(1).action).toBe("close");
    // A reading taken before a newer press is ignored.
    toggle.reconcile(new Set(), open.press);
    expect(toggle.phase(1)).toBe("closing");
  });

  it("closing the panel with Chrome's own button is noticed", () => {
    const toggle = new PanelToggle();
    toggle.press(1);
    toggle.pageOpened(1, "a");
    toggle.pageClosed(1, "a");
    expect(toggle.press(1).action).toBe("open");
  });

  it("a failed open leaves the window closed", () => {
    const toggle = new PanelToggle();
    const open = toggle.press(1);
    toggle.settled(1, open.press, false);
    expect(toggle.press(1).action).toBe("open");
  });
});
