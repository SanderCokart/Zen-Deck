import { describe, expect, it, vi } from "vitest";
import { DECK_TAB_STORE_KEY } from "@/features/deck/background/deck-tabs/store";
import { wipeExtensionData } from "./wipe";

describe("wipeExtensionData", () => {
  it("clears storage then reloads", async () => {
    const clearStorage = vi.fn(async () => undefined);
    const reload = vi.fn();
    await wipeExtensionData({ clearStorage, reload });
    expect(clearStorage).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
    expect(clearStorage.mock.invocationCallOrder[0]).toBeLessThan(reload.mock.invocationCallOrder[0]!);
  });

  it("drops the Deck tab store with the rest of storage.local", async () => {
    const data: Record<string, unknown> = {
      [DECK_TAB_STORE_KEY]: { version: 1, windows: [] },
      leftover: true,
    };
    await wipeExtensionData({
      clearStorage: async () => {
        for (const key of Object.keys(data)) delete data[key];
      },
      reload: vi.fn(),
    });
    expect(data).toEqual({});
  });
});
