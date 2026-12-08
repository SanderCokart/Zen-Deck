import { describe, expect, it, vi } from "vitest";
import { hideOmnibarFromSender, isHideOmnibarMessage } from "./overlay-hide";

describe("hideOmnibarFromSender", () => {
  it("asks the overlay's tab to close when the search is in the page frame", async () => {
    const sendToTab = vi.fn(async () => undefined);
    const sendToExtension = vi.fn(async () => undefined);
    await hideOmnibarFromSender({ tab: { id: 4 } }, { sendToTab, sendToExtension });
    expect(sendToTab).toHaveBeenCalledWith(4);
    expect(sendToExtension).not.toHaveBeenCalled();
  });

  it("asks the toolbar popup to close when there is no tab", async () => {
    const sendToTab = vi.fn(async () => undefined);
    const sendToExtension = vi.fn(async () => undefined);
    await hideOmnibarFromSender({}, { sendToTab, sendToExtension });
    expect(sendToTab).not.toHaveBeenCalled();
    expect(sendToExtension).toHaveBeenCalledOnce();
  });

  it("does not throw when the overlay script is missing", async () => {
    await expect(
      hideOmnibarFromSender(
        { tab: { id: 4 } },
        { sendToTab: async () => Promise.reject(new Error("no receiver")) },
      ),
    ).resolves.toBeUndefined();
  });
});

describe("isHideOmnibarMessage", () => {
  it("accepts the close message and rejects others", () => {
    expect(isHideOmnibarMessage({ type: "chrome-deck:hide-omnibar" })).toBe(true);
    expect(isHideOmnibarMessage({ type: "chrome-deck:close" })).toBe(false);
    expect(isHideOmnibarMessage(null)).toBe(false);
  });
});
