import { describe, expect, it, vi } from "vitest";
import { forgetTimerPopupWindow, openTimerPopup } from "./popup";

describe("openTimerPopup", () => {
  it("opens timer-popup.html for the tab in a focused popup window", async () => {
    const create = vi.fn(async () => ({ id: 42 }));
    Object.assign(globalThis, {
      browser: {
        runtime: { getURL: (path: string) => `chrome-extension://id${path}` },
        windows: { create, remove: vi.fn() },
      },
    });
    await openTimerPopup(9);
    expect(create).toHaveBeenCalledWith({
      url: "chrome-extension://id/timer-popup.html?tabId=9",
      type: "popup",
      width: 920,
      height: 720,
      focused: true,
    });
    forgetTimerPopupWindow(42);
  });

  it("closes an already-open timer window before opening another tab's", async () => {
    const create = vi.fn(async () => ({ id: 7 }));
    const remove = vi.fn(async () => undefined);
    Object.assign(globalThis, {
      browser: {
        runtime: { getURL: (path: string) => `chrome-extension://id${path}` },
        windows: { create, remove },
      },
    });
    await openTimerPopup(1);
    await openTimerPopup(2);
    expect(remove).toHaveBeenCalledWith(7);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: "chrome-extension://id/timer-popup.html?tabId=2" }),
    );
    forgetTimerPopupWindow(7);
  });
});
