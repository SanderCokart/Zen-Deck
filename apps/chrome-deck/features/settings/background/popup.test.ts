import { describe, expect, it, vi } from "vitest";
import { forgetSettingsPopupWindow, openSettingsPopup } from "./popup";

describe("openSettingsPopup", () => {
  it("opens settings.html in a focused popup window", async () => {
    const create = vi.fn(async () => ({ id: 42 }));
    Object.assign(globalThis, {
      browser: {
        runtime: { getURL: (path: string) => `chrome-extension://id${path}` },
        windows: {
          create,
          update: vi.fn(),
        },
      },
    });
    await openSettingsPopup();
    expect(create).toHaveBeenCalledWith({
      url: "chrome-extension://id/settings.html",
      type: "popup",
      focused: true,
      width: 940,
      height: 820,
    });
    forgetSettingsPopupWindow(42);
  });

  it("focuses an already-open settings window instead of opening another", async () => {
    const create = vi.fn(async () => ({ id: 7 }));
    const update = vi.fn(async () => ({ id: 7 }));
    Object.assign(globalThis, {
      browser: {
        runtime: { getURL: (path: string) => `chrome-extension://id${path}` },
        windows: { create, update },
      },
    });
    await openSettingsPopup();
    await openSettingsPopup();
    expect(create).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith(7, {
      focused: true,
      width: 940,
      height: 820,
    });
    forgetSettingsPopupWindow(7);
  });
});
