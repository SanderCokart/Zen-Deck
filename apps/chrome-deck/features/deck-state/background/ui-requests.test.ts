import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleDeckRequest, NOT_HANDLED } from "./ui-requests";
import { model, normal, essential } from "../model/test-helpers";
import type { DeckEvent } from "../model/reducer";

const reload = vi.fn(async (_chromeTabId: number) => undefined);

beforeEach(() => {
  reload.mockClear();
  Object.assign(globalThis, {
    browser: {
      runtime: { id: "test-extension" },
      tabs: { reload },
    },
  });
});

function deps(current: ReturnType<typeof model>) {
  const dispatched: DeckEvent[] = [];
  return {
    dispatched,
    deps: {
      read: async () => current,
      dispatch: async (event: DeckEvent) => {
        dispatched.push(event);
      },
      compose: async (tabs: unknown) => ({ tabs }) as never,
      newTabIn: async () => undefined,
    },
  };
}

describe("handleDeckRequest reload/unload by Deck id", () => {
  it("reloads a Deck tab live in another window by its Chrome id, loads an unloaded one", async () => {
    const current = model({
      tabs: [essential("e"), normal("u", "s1")],
      links: { e: 55 },
      linkWindows: { e: 2 },
    });
    const { dispatched, deps: d } = deps(current);
    const result = await handleDeckRequest(
      { type: "reloadTabs", tabIds: [], deckTabIds: ["e", "u"] },
      1,
      d,
    );
    expect(result).toBeUndefined();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith(55);
    expect(dispatched).toContainEqual({ type: "open", deckTabId: "u", windowId: 1 });
  });

  it("plain Chrome-id reloads stay on the Chrome path", async () => {
    const { deps: d } = deps(model());
    expect(
      await handleDeckRequest({ type: "reloadTabs", tabIds: [7] }, 1, d),
    ).toBe(NOT_HANDLED);
  });

  it("unloads Deck tabs named by Deck id, wherever they are live", async () => {
    const current = model({
      tabs: [essential("e")],
      links: { e: 55 },
      linkWindows: { e: 2 },
    });
    const { dispatched, deps: d } = deps(current);
    const result = await handleDeckRequest(
      { type: "sleepTabs", tabIds: [], deckTabIds: ["e", "gone"] },
      1,
      d,
    );
    expect(result).toBeUndefined();
    expect(dispatched).toEqual([{ type: "unload", deckTabIds: ["e"] }]);
  });
});
