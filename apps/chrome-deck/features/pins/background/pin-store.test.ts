import { describe, expect, it } from "vitest";
import {
  getPinnedUrl,
  reconcilePins,
  replacePinnedUrlWithCurrent,
  setPinnedUrl,
  type Pins,
} from "./pin-store";

function store(initial: Pins = {}) {
  let pins = { ...initial };
  return {
    load: async () => ({ ...pins }),
    save: async (next: Pins) => {
      pins = { ...next };
    },
    snapshot: () => pins,
  };
}

const pinnedTab = {
  id: 4,
  pinned: true,
  url: "https://mail.example/inbox",
  windowId: 1,
  index: 0,
};

describe("getPinnedUrl", () => {
  it("returns the stored pin url, not the page that is open now", async () => {
    const pins = store({
      "4": { pinnedUrl: "https://mail.example/", windowId: 1, index: 0 },
    });
    await expect(
      getPinnedUrl(4, { load: pins.load, getTab: async () => pinnedTab }),
    ).resolves.toBe("https://mail.example/");
  });

  it("falls back to the live tab url when there is no pin row", async () => {
    await expect(
      getPinnedUrl(4, { load: async () => ({}), getTab: async () => pinnedTab }),
    ).resolves.toBe("https://mail.example/inbox");
  });
});

describe("setPinnedUrl", () => {
  it("writes the url onto a pinned tab", async () => {
    const pins = store();
    await setPinnedUrl(4, "https://mail.example/starred", {
      load: pins.load,
      save: pins.save,
      getTab: async () => pinnedTab,
    });
    expect(pins.snapshot()["4"]).toEqual({
      pinnedUrl: "https://mail.example/starred",
      windowId: 1,
      index: 0,
    });
  });

  it("refuses an unpinned tab", async () => {
    await expect(
      setPinnedUrl(4, "https://mail.example/", {
        load: async () => ({}),
        save: async () => undefined,
        getTab: async () => ({ ...pinnedTab, pinned: false }),
      }),
    ).rejects.toThrow("That tab is not pinned.");
  });
});

describe("reconcilePins", () => {
  it("drops every stored pin when Chrome has none pinned (bulk unpin)", () => {
    expect(
      reconcilePins(
        {
          "1": { pinnedUrl: "https://a.example/", windowId: 1, index: 0 },
          "2": { pinnedUrl: "https://b.example/", windowId: 1, index: 1 },
        },
        [],
      ),
    ).toEqual({});
  });

  it("forgets a pin whose tab was unpinned, even when that tab still shows the pin url", () => {
    expect(
      reconcilePins(
        { "1": { pinnedUrl: "https://a.example/", windowId: 1, index: 0 } },
        [{ id: 2, url: "https://other.example/", windowId: 1, index: 0 }],
      ),
    ).toEqual({
      "2": { pinnedUrl: "https://other.example/", windowId: 1, index: 0 },
    });
  });

  it("re-binds a leftover pin onto a still-pinned tab after a restart", () => {
    expect(
      reconcilePins(
        { "99": { pinnedUrl: "https://mail.example/", windowId: 1, index: 0 } },
        [{ id: 4, url: "https://mail.example/", windowId: 2, index: 0 }],
      ),
    ).toEqual({
      "4": { pinnedUrl: "https://mail.example/", windowId: 2, index: 0 },
    });
  });
});

describe("replacePinnedUrlWithCurrent", () => {
  it("stores the url the tab is on", async () => {
    const pins = store({
      "4": { pinnedUrl: "https://mail.example/", windowId: 1, index: 0 },
    });
    await replacePinnedUrlWithCurrent(4, {
      load: pins.load,
      save: pins.save,
      getTab: async () => pinnedTab,
    });
    expect(pins.snapshot()["4"]?.pinnedUrl).toBe("https://mail.example/inbox");
  });
});
