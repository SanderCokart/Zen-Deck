import { describe, expect, it, vi } from "vitest";
import { DEFAULT_DISPLAY_SETTINGS } from "@browser-deck/deck/features/settings/model/display-settings";
import { playOverlayTransition } from "./overlay-transition-sound";

const { readDisplaySettings } = vi.hoisted(() => ({
  readDisplaySettings: vi.fn(),
}));

vi.mock("@browser-deck/deck/features/settings/model/display-settings", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@browser-deck/deck/features/settings/model/display-settings")
  >()),
  readDisplaySettings,
}));

describe("playOverlayTransition", () => {
  it("whooshes a fade in and out", async () => {
    const play = vi.fn();
    const engine = { play, setVolume: vi.fn() };
    readDisplaySettings.mockResolvedValue({
      ...DEFAULT_DISPLAY_SETTINGS,
      openTransition: "fade",
      openTransitionMs: 150,
      soundEnabled: true,
      soundVolume: 0.4,
    });
    await playOverlayTransition(engine, undefined, "in");
    expect(play).toHaveBeenCalledWith("whoosh-in");
    play.mockClear();
    await playOverlayTransition(engine, undefined, "out");
    expect(play).toHaveBeenCalledWith("whoosh-out");
  });

  it("whooshes a slide in", async () => {
    const play = vi.fn();
    readDisplaySettings.mockResolvedValue({
      ...DEFAULT_DISPLAY_SETTINGS,
      openTransition: "slide-up",
      openTransitionMs: 300,
      soundEnabled: true,
    });
    await playOverlayTransition({ play, setVolume: vi.fn() }, undefined, "in");
    expect(play).toHaveBeenCalledWith("whoosh-in");
  });

  it("clicks when the transition is none", async () => {
    const play = vi.fn();
    readDisplaySettings.mockResolvedValue({
      ...DEFAULT_DISPLAY_SETTINGS,
      openTransition: "none",
      soundEnabled: true,
    });
    await playOverlayTransition({ play, setVolume: vi.fn() }, undefined, "in");
    expect(play).toHaveBeenCalledWith("down");
    play.mockClear();
    await playOverlayTransition({ play, setVolume: vi.fn() }, undefined, "out");
    expect(play).toHaveBeenCalledWith("up");
  });

  it("stays silent when interface sounds are off", async () => {
    const play = vi.fn();
    readDisplaySettings.mockResolvedValue({
      ...DEFAULT_DISPLAY_SETTINGS,
      soundEnabled: false,
    });
    await playOverlayTransition({ play, setVolume: vi.fn() }, undefined, "in");
    expect(play).not.toHaveBeenCalled();
  });
});
