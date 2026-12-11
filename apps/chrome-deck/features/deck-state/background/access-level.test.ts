import { describe, expect, it, vi } from "vitest";
import { restrictStorageToTrustedContexts } from "./access-level";

describe("restrictStorageToTrustedContexts", () => {
  it("limits every given area to trusted contexts", async () => {
    const local = { setAccessLevel: vi.fn(async () => {}) };
    const sync = { setAccessLevel: vi.fn(async () => {}) };
    await restrictStorageToTrustedContexts([local, sync]);
    expect(local.setAccessLevel).toHaveBeenCalledWith({ accessLevel: "TRUSTED_CONTEXTS" });
    expect(sync.setAccessLevel).toHaveBeenCalledWith({ accessLevel: "TRUSTED_CONTEXTS" });
  });

  it("survives an area that refuses or lacks the call", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(
      restrictStorageToTrustedContexts([
        { setAccessLevel: async () => Promise.reject(new Error("nope")) },
        {},
      ]),
    ).resolves.toBeUndefined();
    warn.mockRestore();
  });
});
