import { describe, expect, it } from "vitest";
import { DECK_STATE_CORRUPT_KEY, loadDeckModel, saveDeckModel, type StorageArea } from "./store";
import { DECK_SESSION_KEY, DECK_STATE_KEY } from "../model/schema";
import { model, normal, testContext } from "../model/test-helpers";

function fakeArea(initial: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = { ...initial };
  const writes: string[] = [];
  const area: StorageArea = {
    get: async (key) => (key in data ? { [key]: structuredClone(data[key]) } : {}),
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) {
        data[key] = structuredClone(value);
        writes.push(key);
      }
    },
  };
  return { area, data, writes };
}

describe("deck store", () => {
  it("starts a first run with one empty space and no links", async () => {
    const local = fakeArea();
    const session = fakeArea();
    const loaded = await loadDeckModel({ local: local.area, session: session.area }, testContext()());
    expect(loaded.state.spaces).toEqual([{ id: "new-1", name: "Default" }]);
    expect(loaded.session).toEqual({ links: {}, windows: {}, placeholders: {} });
  });

  it("round-trips a model", async () => {
    const local = fakeArea();
    const session = fakeArea();
    const areas = { local: local.area, session: session.area };
    const saved = model({ tabs: [normal("a", "s1")], links: { a: 100 } });
    await saveDeckModel(areas, saved);
    expect(await loadDeckModel(areas, testContext()())).toEqual(saved);
  });

  it("writes only the half that changed", async () => {
    const local = fakeArea();
    const session = fakeArea();
    const areas = { local: local.area, session: session.area };
    const before = model({ tabs: [normal("a", "s1")] });
    const after = structuredClone(before);
    after.session.links.a = { chromeTabId: 100, windowId: 1 };
    await saveDeckModel(areas, after, before);
    expect(local.writes).toEqual([]);
    expect(session.writes).toEqual([DECK_SESSION_KEY]);
  });

  it("starts over on a corrupt state, but keeps the raw value aside first", async () => {
    const broken = { version: 1, spaces: "broken" };
    const local = fakeArea({ [DECK_STATE_KEY]: broken });
    const loaded = await loadDeckModel({ local: local.area, session: fakeArea().area }, testContext()());
    expect(loaded.state.spaces).toHaveLength(1);
    expect(local.data[DECK_STATE_CORRUPT_KEY]).toEqual({ at: expect.any(Number), raw: broken });
  });

  it("does not write a backup on a first run", async () => {
    const local = fakeArea();
    await loadDeckModel({ local: local.area, session: fakeArea().area }, testContext()());
    expect(local.writes).toEqual([]);
  });

  it("renames a lone Space 1 from the early beta to Default", async () => {
    const state = { version: 1, spaces: [{ id: "s1", name: "Space 1" }], folders: [], tabs: [] };
    const areas = { local: fakeArea({ deckState: state }).area, session: fakeArea().area };
    expect((await loadDeckModel(areas, testContext()())).state.spaces[0]?.name).toBe("Default");
  });
});
