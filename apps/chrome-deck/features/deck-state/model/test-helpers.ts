import type { DeckContext, DeckEvent, DeckEffect } from "./reducer";
import { reduceDeck } from "./reducer";
import type { DeckFolder, DeckModel, DeckSpace, DeckTab } from "./schema";
import { DECK_STATE_VERSION } from "./schema";

/** Deterministic ids (`new-1`, `new-2`, …) and a clock that moves 1000 per event. */
export function testContext(start = 1_000_000): () => DeckContext {
  let now = start;
  let next = 0;
  return () => {
    now += 1000;
    return { now, newId: () => `new-${++next}` };
  };
}

export function space(id: string, name = id): DeckSpace {
  return { id, name };
}

export function folder(id: string, spaceId: string, name = id): DeckFolder {
  return { id, spaceId, name, collapsed: false, pinned: true };
}

export function normal(id: string, spaceId: string, lastUsed = 0, url = `https://x.test/${id}`): DeckTab {
  return { id, url, title: id, kind: "normal", spaceId, lastUsed };
}

export function pinned(
  id: string,
  spaceId: string,
  lastUsed = 0,
  extra: Partial<DeckTab> = {},
): DeckTab {
  const url = `https://x.test/${id}`;
  return { id, url, title: id, kind: "pinned", spaceId, pinnedUrl: url, lastUsed, ...extra };
}

export function essential(id: string, lastUsed = 0): DeckTab {
  const url = `https://x.test/${id}`;
  return { id, url, title: id, kind: "essential", pinnedUrl: url, lastUsed };
}

export type ModelInput = {
  spaces?: DeckSpace[];
  folders?: DeckFolder[];
  tabs?: DeckTab[];
  /** Deck tab id → Chrome tab id; all in window 1 unless `linkWindows` says otherwise. */
  links?: Record<string, number>;
  linkWindows?: Record<string, number>;
  /** Window id → space id. Defaults to window 1 showing the first space. */
  windows?: Record<number, string | undefined>;
  /** Window id → the Chrome tab on screen there. */
  active?: Record<number, number>;
  /** Placeholder Chrome tab id → [Deck tab id, window id]. */
  placeholders?: Record<number, [string, number]>;
  focused?: number;
};

export function model(input: ModelInput = {}): DeckModel {
  const spaces = input.spaces ?? [space("s1")];
  const links: DeckModel["session"]["links"] = {};
  for (const [id, chromeTabId] of Object.entries(input.links ?? {})) {
    links[id] = { chromeTabId, windowId: input.linkWindows?.[id] ?? 1 };
  }
  const windows: DeckModel["session"]["windows"] = {};
  const views = input.windows ?? { 1: spaces[0]?.id };
  for (const [id, spaceId] of Object.entries(views)) windows[id] = spaceId ? { spaceId } : {};
  for (const [id, chromeTabId] of Object.entries(input.active ?? {})) {
    windows[id] = { ...windows[id], activeChromeTabId: chromeTabId };
  }
  const placeholders: DeckModel["session"]["placeholders"] = {};
  for (const [chromeTabId, [deckTabId, windowId]] of Object.entries(input.placeholders ?? {})) {
    placeholders[chromeTabId] = { deckTabId, windowId };
  }
  return {
    state: {
      version: DECK_STATE_VERSION,
      spaces,
      folders: input.folders ?? [],
      tabs: input.tabs ?? [],
      closedTabs: [],
      ...(spaces[0] ? { lastSpaceId: spaces[0].id } : {}),
    },
    session: {
      links,
      windows,
      placeholders,
      ...(input.focused != null ? { focusedWindowId: input.focused } : {}),
    },
  };
}

/** Runs events in order, collecting every effect. */
export function run(
  start: DeckModel,
  events: DeckEvent[],
  ctx = testContext(),
): { model: DeckModel; effects: DeckEffect[]; perEvent: DeckEffect[][] } {
  let current = start;
  const effects: DeckEffect[] = [];
  const perEvent: DeckEffect[][] = [];
  for (const event of events) {
    const result = reduceDeck(current, event, ctx());
    current = result.model;
    effects.push(...result.effects);
    perEvent.push(result.effects);
  }
  return { model: current, effects, perEvent };
}

export function ids(tabs: readonly DeckTab[]): string[] {
  return tabs.map((tab) => tab.id);
}
