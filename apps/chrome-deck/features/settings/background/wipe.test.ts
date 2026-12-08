import { describe, expect, it, vi } from "vitest";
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
});
