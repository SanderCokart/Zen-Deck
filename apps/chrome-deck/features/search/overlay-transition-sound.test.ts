import { describe, expect, it } from "vitest";
import {
  isOverlayWhooshPlayMessage,
  overlayWhooshPlayMessage,
} from "./overlay-transition-sound";

describe("overlay whoosh play messages", () => {
  it("names the voice the offscreen page should play", () => {
    expect(overlayWhooshPlayMessage("whoosh-in", 0.4)).toEqual({
      type: "chrome-deck:overlay-whoosh-play",
      voice: "whoosh-in",
      volume: 0.4,
    });
    expect(isOverlayWhooshPlayMessage(overlayWhooshPlayMessage("down", 1))).toBe(true);
    expect(isOverlayWhooshPlayMessage({ type: "chrome-deck:overlay-whoosh-play", phase: "in" })).toBe(
      false,
    );
  });
});
