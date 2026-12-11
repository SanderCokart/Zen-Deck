import { describe, expect, it, vi } from "vitest";
import { createDeckAdapter, type DeckChromePort } from "./adapter";
import type { StorageArea } from "./store";
import { DECK_SESSION_KEY, DECK_STATE_KEY } from "../model/schema";
import { model, normal } from "../model/test-helpers";

function memoryArea(initial: Record<string, unknown> = {}): StorageArea {
  const data = structuredClone(initial);
  return {
    get: async (key) => (key in data ? { [key]: structuredClone(data[key]) } : {}),
    set: async (items) => {
      Object.assign(data, structuredClone(items));
    },
  };
}

function fakeChrome() {
  let nextId = 500;
  const calls: string[] = [];
  const port: DeckChromePort = {
    createTab: vi.fn(async (options) => {
      calls.push(`create ${options.url ?? "newtab"} in ${options.windowId}`);
      return { id: nextId++, windowId: options.windowId ?? 1 };
    }),
    updateTab: vi.fn(async (id, options) => {
      calls.push(`update ${id} ${JSON.stringify(options)}`);
    }),
    removeTab: vi.fn(async (id) => {
      calls.push(`remove ${id}`);
    }),
    focusWindow: vi.fn(async (id) => {
      calls.push(`focus ${id}`);
    }),
    moveTabs: vi.fn(async (ids, windowId) => {
      calls.push(`move ${ids.join(",")} to ${windowId}`);
    }),
    tabIndex: vi.fn(async () => 3),
    captureWindow: vi.fn(async (windowId) => {
      calls.push(`capture ${windowId}`);
      return "data:image/jpeg;base64,xx";
    }),
    saveShot: vi.fn(async (id) => {
      calls.push(`shot ${id}`);
    }),
    placeholderUrl: (id, title) => `stale:${id}:${title}`,
    tabWindow: vi.fn(async () => 1),
    sleep: vi.fn(async () => undefined),
  };
  return { port, calls };
}

function adapterWith(start = model(), chrome = fakeChrome()) {
  let id = 0;
  const deck = createDeckAdapter({
    areas: {
      local: memoryArea({ [DECK_STATE_KEY]: start.state }),
      session: memoryArea({ [DECK_SESSION_KEY]: start.session }),
    },
    chrome: chrome.port,
    now: () => 1_000_000 + id * 1000,
    newId: () => `id-${++id}`,
    warn: () => undefined,
  });
  return { deck, chrome };
}

describe("deck adapter", () => {
  it("links a created tab before the next event, so Chrome's onCreated for it is not adopted", async () => {
    const { deck, chrome } = adapterWith(model({ tabs: [normal("a", "s1")] }));
    const open = deck.dispatch({ type: "open", deckTabId: "a", windowId: 1 });
    const created = deck.dispatch({
      type: "chromeTabChanged",
      chromeTabId: 500,
      windowId: 1,
      url: "https://x.test/a",
      title: "a",
    });
    await Promise.all([open, created]);
    const after = await deck.read();
    expect(after.session.links.a).toEqual({ chromeTabId: 500, windowId: 1 });
    expect(after.state.tabs.map((tab) => tab.id)).toEqual(["a"]);
    expect(chrome.calls).toEqual(["create https://x.test/a in 1"]);
  });

  it("captures, then opens the placeholder at the live tab's index, then moves the tab", async () => {
    const start = model({
      tabs: [normal("a", "s1")],
      links: { a: 100 },
      windows: { 1: "s1", 2: "s1" },
      active: { 1: 100 },
      focused: 2,
    });
    const { deck, chrome } = adapterWith(start);
    await deck.dispatch({ type: "open", deckTabId: "a", windowId: 2 });
    expect(chrome.calls).toEqual([
      "capture 1",
      "shot a",
      "create stale:a:a in 1",
      "move 100 to 2",
      'update 100 {"active":true}',
      "focus 2",
    ]);
    expect(chrome.port.createTab).toHaveBeenCalledWith({
      windowId: 1,
      url: "stale:a:a",
      active: true,
      index: 3,
    });
    expect((await deck.read()).session.placeholders).toEqual({ 500: { deckTabId: "a", windowId: 1 } });
  });

  it("a failing effect does not stop the ones after it", async () => {
    const chrome = fakeChrome();
    chrome.port.removeTab = vi.fn(async () => {
      throw new Error("No tab with id");
    });
    const start = model({ tabs: [normal("a", "s1")], links: { a: 100 }, active: { 1: 100 } });
    const { deck } = adapterWith(start, chrome);
    await deck.dispatch({ type: "closeOrUnload", windowId: 1, chromeTabId: 100, active: true });
    expect(chrome.port.createTab).toHaveBeenCalledWith({ windowId: 1, active: true });
    expect((await deck.read()).state.tabs).toEqual([]);
  });

  it("falls back to any window when the target window is gone", async () => {
    const chrome = fakeChrome();
    const create = vi.fn(async (options: { windowId?: number }) => {
      if (options.windowId === 9) throw new Error("No window with id: 9");
      return { id: 777, windowId: 4 };
    });
    chrome.port.createTab = create;
    const { deck } = adapterWith(model({ tabs: [normal("a", "s1")], windows: { 9: "s1" } }), chrome);
    await deck.dispatch({ type: "open", deckTabId: "a", windowId: 9 });
    expect(create).toHaveBeenCalledTimes(2);
    expect((await deck.read()).session.links.a).toEqual({ chromeTabId: 777, windowId: 4 });
  });

  it("keeps working after an event throws", async () => {
    const { deck } = adapterWith(model({ tabs: [normal("a", "s1")] }));
    // @ts-expect-error: a malformed event the reducer does not know
    await deck.dispatch({ type: "nonsense" }).catch(() => undefined);
    await deck.dispatch({ type: "pin", deckTabIds: ["a"] });
    expect((await deck.read()).state.tabs[0]?.kind).toBe("pinned");
  });
});

describe("background placeholders", () => {
  it("takes no screenshot for a tab that was not on screen, and opens it in the background", async () => {
    const start = model({
      tabs: [normal("a", "s1")],
      links: { a: 100 },
      windows: { 1: "s1", 2: "s1" },
      active: { 1: 555 },
    });
    const { deck, chrome } = adapterWith(start);
    await deck.dispatch({ type: "open", deckTabId: "a", windowId: 2 });
    expect(chrome.port.captureWindow).not.toHaveBeenCalled();
    expect(chrome.port.createTab).toHaveBeenCalledWith({
      windowId: 1,
      url: "stale:a:a",
      active: false,
      index: 3,
    });
    expect((await deck.read()).session.windows["1"]?.activeChromeTabId).toBe(555);
  });
});

describe("Chrome busy with a tab-strip click", () => {
  it("retries a move Chrome refuses while the mouse is down", async () => {
    const chrome = fakeChrome();
    let refusals = 2;
    const move = chrome.port.moveTabs;
    chrome.port.moveTabs = vi.fn(async (ids, windowId) => {
      if (refusals-- > 0) throw new Error("Tabs cannot be edited right now (user may be dragging a tab).");
      return move(ids, windowId);
    });
    const start = model({ tabs: [normal("a", "s1")], links: { a: 100 }, windows: { 1: "s1", 2: "s1" } });
    const { deck } = adapterWith(start, chrome);
    await deck.dispatch({ type: "open", deckTabId: "a", windowId: 2 });
    expect(chrome.port.moveTabs).toHaveBeenCalledTimes(3);
    expect(chrome.port.sleep).toHaveBeenCalledTimes(2);
    expect(chrome.calls).toContain("move 100 to 2");
  });

  it("when a move fails for good, the model follows where Chrome really has the tab", async () => {
    const chrome = fakeChrome();
    chrome.port.moveTabs = vi.fn(async () => {
      throw new Error("No tab with id: 100.");
    });
    chrome.port.tabWindow = vi.fn(async (id) => (id === 100 ? 1 : undefined));
    const start = model({ tabs: [normal("a", "s1")], links: { a: 100 }, windows: { 1: "s1", 2: "s1" } });
    const { deck } = adapterWith(start, chrome);
    await deck.dispatch({ type: "open", deckTabId: "a", windowId: 2 });
    const after = await deck.read();
    expect(after.session.links.a).toEqual({ chromeTabId: 100, windowId: 1 });
    // The placeholder Deck made in window 1 is gone too: no real tab behind it.
    expect(after.session.placeholders).toEqual({});
  });
});

describe("per-tab values", () => {
  it("a removed Deck tab's labels, timers and todos are forgotten", async () => {
    const forgetTabValues = vi.fn(async () => undefined);
    const start = model({ tabs: [normal("a", "s1"), normal("b", "s1")] });
    const deck = createDeckAdapter({
      areas: {
        local: memoryArea({ [DECK_STATE_KEY]: start.state }),
        session: memoryArea({ [DECK_SESSION_KEY]: start.session }),
      },
      chrome: fakeChrome().port,
      forgetTabValues,
    });
    await deck.dispatch({ type: "removeTabs", deckTabIds: ["a"] });
    expect(forgetTabValues).toHaveBeenCalledWith("a");
  });
});
