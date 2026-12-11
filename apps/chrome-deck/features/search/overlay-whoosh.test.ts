import { describe, expect, it, vi } from "vitest";
import { DEFAULT_DISPLAY_SETTINGS } from "@browser-deck/deck/features/settings/model/display-settings";
import { overlayWhooshPlayMessage, OVERLAY_WHOOSH_PLAY_TYPE } from "./overlay-transition-sound";
import {
  ensureOverlayWhooshDocument,
  overlayHostIsOpen,
  overlayWhooshPlayPayload,
  playOverlayWhoosh,
} from "./overlay-whoosh";

const { readDisplaySettings } = vi.hoisted(() => ({
  readDisplaySettings: vi.fn(),
}));

vi.mock("@browser-deck/deck/features/settings/model/display-settings", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@browser-deck/deck/features/settings/model/display-settings")
  >()),
  readDisplaySettings,
}));

describe("ensureOverlayWhooshDocument", () => {
  it("creates the offscreen page once", async () => {
    const offscreen = {
      hasDocument: vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true),
      createDocument: vi.fn(async () => undefined),
    };
    expect(await ensureOverlayWhooshDocument(offscreen, (path) => `ext://${path}`)).toBe(true);
    expect(offscreen.createDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "ext://offscreen.html",
        reasons: ["AUDIO_PLAYBACK"],
      }),
    );
    expect(await ensureOverlayWhooshDocument(offscreen, (path) => path)).toBe(true);
    expect(offscreen.createDocument).toHaveBeenCalledTimes(1);
  });
});

describe("overlayWhooshPlayPayload", () => {
  it("whooshes a fade in and out", async () => {
    readDisplaySettings.mockResolvedValue({
      ...DEFAULT_DISPLAY_SETTINGS,
      openTransition: "fade",
      openTransitionMs: 150,
      soundEnabled: true,
      soundVolume: 0.4,
    });
    await expect(overlayWhooshPlayPayload("in")).resolves.toEqual({
      type: OVERLAY_WHOOSH_PLAY_TYPE,
      voice: "whoosh-in",
      volume: 0.4,
    });
    await expect(overlayWhooshPlayPayload("out")).resolves.toMatchObject({ voice: "whoosh-out" });
  });

  it("clicks when the transition is none", async () => {
    readDisplaySettings.mockResolvedValue({
      ...DEFAULT_DISPLAY_SETTINGS,
      openTransition: "none",
      soundEnabled: true,
    });
    await expect(overlayWhooshPlayPayload("in")).resolves.toMatchObject({ voice: "down" });
    await expect(overlayWhooshPlayPayload("out")).resolves.toMatchObject({ voice: "up" });
  });

  it("stays silent when interface sounds are off", async () => {
    readDisplaySettings.mockResolvedValue({
      ...DEFAULT_DISPLAY_SETTINGS,
      soundEnabled: false,
    });
    await expect(overlayWhooshPlayPayload("in")).resolves.toBeUndefined();
  });
});

describe("playOverlayWhoosh", () => {
  it("asks the offscreen page to play after it exists", async () => {
    const send = vi.fn(async () => undefined);
    const offscreen = {
      hasDocument: vi.fn().mockResolvedValue(true),
      createDocument: vi.fn(),
    };
    const payload = vi.fn(async (phase: "in" | "out") =>
      overlayWhooshPlayMessage(phase === "in" ? "whoosh-in" : "whoosh-out", 0.4),
    );
    await playOverlayWhoosh("in", { offscreen, send, payload });
    expect(offscreen.createDocument).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith({
      type: OVERLAY_WHOOSH_PLAY_TYPE,
      voice: "whoosh-in",
      volume: 0.4,
    });
    await playOverlayWhoosh("out", { offscreen, send, payload });
    expect(send).toHaveBeenCalledWith({
      type: OVERLAY_WHOOSH_PLAY_TYPE,
      voice: "whoosh-out",
      volume: 0.4,
    });
  });

  it("waits until the offscreen page is listening before the first play", async () => {
    const send = vi.fn(async () => undefined);
    const offscreen = {
      hasDocument: vi.fn().mockResolvedValue(false),
      createDocument: vi.fn(async () => undefined),
    };
    let markReady = () => {};
    const waitUntilReady = () =>
      new Promise<void>((resolve) => {
        markReady = () => resolve();
      });
    const payload = async () => overlayWhooshPlayMessage("whoosh-in", 0.4);
    const pending = playOverlayWhoosh("in", { offscreen, send, waitUntilReady, payload });
    await vi.waitFor(() => {
      expect(offscreen.createDocument).toHaveBeenCalled();
    });
    expect(send).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: OVERLAY_WHOOSH_PLAY_TYPE }),
    );
    markReady();
    await pending;
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ type: OVERLAY_WHOOSH_PLAY_TYPE, voice: "whoosh-in" }),
    );
  });

  it("does nothing when Chrome has no offscreen API", async () => {
    const send = vi.fn(async () => undefined);
    await playOverlayWhoosh("in", {
      offscreen: undefined,
      send,
      payload: async () => overlayWhooshPlayMessage("whoosh-in", 0.4),
    });
    expect(send).not.toHaveBeenCalled();
  });
});

describe("overlayHostIsOpen", () => {
  it("reads the overlay host from the tab without waiting for the iframe", async () => {
    const execute = vi.fn(async () => [{ result: true }]);
    expect(await overlayHostIsOpen(9, execute)).toBe(true);
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({ target: { tabId: 9 } }),
    );
  });

  it("treats a blocked script as closed", async () => {
    expect(
      await overlayHostIsOpen(9, async () => {
        throw new Error("cannot access");
      }),
    ).toBe(false);
  });
});
