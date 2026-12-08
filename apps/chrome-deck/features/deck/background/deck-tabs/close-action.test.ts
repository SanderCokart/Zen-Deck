import { describe, expect, it } from "vitest";
import { pinCloseAction } from "./close-action";

describe("pinCloseAction", () => {
  it("closes an ordinary tab", () => {
    expect(
      pinCloseAction({
        liveUrl: "https://a.example",
        chromePinned: false,
        deckPinned: false,
      }),
    ).toEqual({ kind: "close" });
  });

  it("sends a Zen pin back to its stored URL when it has wandered", () => {
    expect(
      pinCloseAction({
        liveUrl: "https://mail.example/inbox",
        chromePinned: true,
        zenPinnedUrl: "https://mail.example/",
        deckPinned: true,
        deckUrl: "https://mail.example/",
      }),
    ).toEqual({ kind: "restore", url: "https://mail.example/" });
  });

  it("unloads a Zen or Chrome pin that is already on its URL", () => {
    expect(
      pinCloseAction({
        liveUrl: "https://mail.example/",
        chromePinned: true,
        zenPinnedUrl: "https://mail.example/",
        deckPinned: false,
      }),
    ).toEqual({ kind: "unload" });
  });

  it("sends a Deck pin back to its frozen URL, then unloads on the next close", () => {
    expect(
      pinCloseAction({
        liveUrl: "https://docs.example/later",
        chromePinned: false,
        deckPinned: true,
        deckUrl: "https://docs.example/",
      }),
    ).toEqual({ kind: "restore", url: "https://docs.example/" });
    expect(
      pinCloseAction({
        liveUrl: "https://docs.example/",
        chromePinned: false,
        deckPinned: true,
        deckUrl: "https://docs.example/",
      }),
    ).toEqual({ kind: "unload" });
  });
});
