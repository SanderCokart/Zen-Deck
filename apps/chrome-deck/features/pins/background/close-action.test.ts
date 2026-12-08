import { describe, expect, it } from "vitest";
import { pickTabToActivateAfterClose, pinCloseAction } from "./close-action";

describe("pinCloseAction", () => {
  it("closes an ordinary tab", () => {
    expect(
      pinCloseAction({
        liveUrl: "https://a.example",
        chromePinned: false,
      }),
    ).toEqual({ kind: "close" });
  });

  it("sends a Zen pin back to its stored URL when it has wandered", () => {
    expect(
      pinCloseAction({
        liveUrl: "https://mail.example/inbox",
        chromePinned: true,
        zenPinnedUrl: "https://mail.example/",
      }),
    ).toEqual({ kind: "restore", url: "https://mail.example/" });
  });

  it("unloads a Zen or Chrome pin that is already on its URL", () => {
    expect(
      pinCloseAction({
        liveUrl: "https://mail.example/",
        chromePinned: true,
        zenPinnedUrl: "https://mail.example/",
      }),
    ).toEqual({ kind: "unload" });
  });
});

describe("pickTabToActivateAfterClose", () => {
  it("picks the most recently used tab that is still loaded", () => {
    expect(
      pickTabToActivateAfterClose([
        { id: 1, index: 0, lastAccessed: 10 },
        { id: 2, index: 1, lastAccessed: 50 },
        { id: 3, index: 2, lastAccessed: 30 },
      ]),
    ).toBe(2);
  });

  it("skips discarded tabs when another tab is still loaded", () => {
    expect(
      pickTabToActivateAfterClose([
        { id: 1, index: 0, lastAccessed: 90, discarded: true },
        { id: 2, index: 1, lastAccessed: 20, discarded: false },
      ]),
    ).toBe(2);
  });

  it("never picks New Tab when another page is still loaded", () => {
    expect(
      pickTabToActivateAfterClose([
        { id: 9, index: 2, lastAccessed: 99, newTab: true, discarded: false },
        { id: 3, index: 1, lastAccessed: 20, discarded: false },
      ]),
    ).toBe(3);
  });

  it("wakes a sleeping unpinned tab instead of New Tab after closing a page", () => {
    expect(
      pickTabToActivateAfterClose(
        [
          { id: 9, index: 2, lastAccessed: 99, newTab: true, discarded: false },
          { id: 3, index: 1, lastAccessed: 20, discarded: true, pinned: false },
        ],
        { allowDiscarded: true },
      ),
    ).toBe(3);
  });

  it("reuses the existing New Tab instead of implying a second one", () => {
    expect(
      pickTabToActivateAfterClose(
        [
          { id: 9, index: 1, newTab: true, discarded: false },
          { id: 1, index: 0, lastAccessed: 80, discarded: true, pinned: true },
        ],
        { allowDiscarded: true },
      ),
    ).toBe(9);
  });

  it("lets Ctrl+W close a duplicate New Tab onto the other one", () => {
    expect(
      pickTabToActivateAfterClose(
        [
          { id: 8, index: 1, newTab: true, discarded: false },
          { id: 1, index: 0, discarded: true, pinned: true },
        ],
        { allowDiscarded: false },
      ),
    ).toBe(8);
  });

  it("stays put on New Tab when only unloaded pins remain", () => {
    expect(
      pickTabToActivateAfterClose(
        [{ id: 1, index: 0, discarded: true, pinned: true }],
        { allowDiscarded: false },
      ),
    ).toBeUndefined();
  });

  it("will go to a loaded pin", () => {
    expect(
      pickTabToActivateAfterClose([
        { id: 1, index: 0, lastAccessed: 40, discarded: false, pinned: true },
        { id: 9, index: 1, newTab: true, discarded: false },
      ]),
    ).toBe(1);
  });
});
