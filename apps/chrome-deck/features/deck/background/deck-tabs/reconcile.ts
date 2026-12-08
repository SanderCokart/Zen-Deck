/**
 * Read-only ingest: Chrome tabs attach to Deck rows. Deck order and closed
 * rows stay; a live tab only fills url/title/favicon and `browserTabId`.
 */
import { DECK_TAB_STORE_VERSION, type DeckTab, type DeckTabStore, type DeckWindowTree } from "./schema";

export type LiveBrowserTab = {
  id: number;
  windowId: number;
  url: string;
  title: string;
  favIconUrl?: string;
};

export function emptyWindowTree(windowId: number): DeckWindowTree {
  return { windowId, tabs: [], folders: [] };
}

function rematchableUrl(url: string): boolean {
  if (!url) return false;
  const value = url.toLowerCase();
  return (
    value !== "about:blank" &&
    !value.startsWith("chrome://newtab") &&
    !value.startsWith("chrome://new-tab-page") &&
    !value.startsWith("edge://newtab")
  );
}

function rematchableTitle(title: string): boolean {
  if (!title) return false;
  return title !== "New Tab" && title !== "Untitled";
}

function unusedLive(tabs: LiveBrowserTab[], claimed: Set<number>): LiveBrowserTab | undefined {
  return tabs.find((tab) => !claimed.has(tab.id));
}

function attach(row: DeckTab, live: LiveBrowserTab): DeckTab {
  return {
    ...row,
    url: row.deckPinned ? row.url : live.url || row.url,
    title: live.title || row.title,
    favicon: live.favIconUrl || row.favicon,
    browserTabId: live.id,
    windowId: live.windowId,
  };
}

function detach(row: DeckTab): DeckTab {
  const { browserTabId: _drop, ...rest } = row;
  return rest;
}

function nextSortIndex(tabs: DeckTab[]): number {
  return tabs.reduce((max, tab) => Math.max(max, tab.sortIndex), -1) + 1;
}

function newRow(live: LiveBrowserTab, id: string, sortIndex: number): DeckTab {
  return {
    id,
    url: live.url,
    title: live.title,
    favicon: live.favIconUrl,
    deckPinned: false,
    sortIndex,
    browserTabId: live.id,
    windowId: live.windowId,
  };
}

/** Bind live Chrome tabs onto Deck rows without rewriting user order. */
export function reconcileDeckTabs(
  store: DeckTabStore,
  live: LiveBrowserTab[],
  newId: () => string,
): DeckTabStore {
  const claimed = new Set<number>();
  const byWindow = new Map<number, DeckTab[]>();

  const place = (windowId: number, row: DeckTab) => {
    const tabs = byWindow.get(windowId) ?? [];
    tabs.push({ ...row, windowId });
    byWindow.set(windowId, tabs);
  };

  const existing = store.windows.flatMap((tree) =>
    [...tree.tabs].sort((a, b) => a.sortIndex - b.sortIndex),
  );
  const leftovers: DeckTab[] = [];

  for (const row of existing) {
    const match = live.find((tab) => tab.id === row.browserTabId);
    if (match) {
      claimed.add(match.id);
      place(match.windowId, attach(row, match));
    } else {
      leftovers.push(row);
    }
  }

  const stillLoose: DeckTab[] = [];
  for (const row of leftovers) {
    if (!rematchableUrl(row.url)) {
      stillLoose.push(row);
      continue;
    }
    const match = unusedLive(
      live.filter((tab) => tab.url === row.url),
      claimed,
    );
    if (match) {
      claimed.add(match.id);
      place(match.windowId, attach(row, match));
    } else {
      stillLoose.push(row);
    }
  }

  for (const row of stillLoose) {
    if (!rematchableTitle(row.title)) {
      place(row.windowId, detach(row));
      continue;
    }
    const match = unusedLive(
      live.filter((tab) => tab.title === row.title),
      claimed,
    );
    if (match) {
      claimed.add(match.id);
      place(match.windowId, attach(row, match));
    } else {
      place(row.windowId, detach(row));
    }
  }

  for (const tab of live) {
    if (claimed.has(tab.id)) continue;
    const tabs = byWindow.get(tab.windowId) ?? [];
    tabs.push(newRow(tab, newId(), nextSortIndex(tabs)));
    byWindow.set(tab.windowId, tabs);
  }

  const folderByWindow = new Map(store.windows.map((tree) => [tree.windowId, tree.folders]));
  for (const tab of live) {
    if (!byWindow.has(tab.windowId)) byWindow.set(tab.windowId, []);
  }
  for (const tree of store.windows) {
    if (!byWindow.has(tree.windowId)) byWindow.set(tree.windowId, []);
  }

  const windows: DeckWindowTree[] = [...byWindow.entries()]
    .sort(([a], [b]) => a - b)
    .map(([windowId, tabs]) => ({
      windowId,
      tabs,
      folders: folderByWindow.get(windowId) ?? [],
    }));

  return { version: DECK_TAB_STORE_VERSION, windows };
}
