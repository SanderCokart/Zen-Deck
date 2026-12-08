/**
 * Serialized load/reconcile/save so overlapping tab events cannot clobber
 * Deck order. The MV3 worker must not keep this in a module variable as truth;
 * storage.local is the store, this chain is only a write lock.
 */
import { liveTabFromBrowserTab } from "../tab-values";
import { reconcileDeckTabs, type LiveBrowserTab } from "./reconcile";
import { createDeckTabStore, type DeckTabStore, type DeckTabStoreStorage } from "./store";

export type DeckTabHubDeps = {
  storage?: DeckTabStoreStorage;
  queryLiveTabs?: () => Promise<LiveBrowserTab[]>;
  newId?: () => string;
  onChange?: () => void;
};

function defaultQueryLiveTabs(): Promise<LiveBrowserTab[]> {
  return browser.tabs.query({ windowType: "normal" }).then((tabs) =>
    tabs.flatMap((tab) => {
      const live = liveTabFromBrowserTab(tab);
      if (!live || tab.windowId == null) return [];
      return [
        {
          id: live.id,
          windowId: tab.windowId,
          url: live.url,
          title: live.title,
          favIconUrl: tab.favIconUrl,
        },
      ];
    }),
  );
}

let changeListener: (() => void) | undefined;

/** Avoid importing the message router from this module (cycle). */
export function setDeckTabHubListener(fn: () => void): void {
  changeListener = fn;
}

export function createDeckTabHub({
  storage,
  queryLiveTabs = defaultQueryLiveTabs,
  newId = () => crypto.randomUUID(),
  onChange,
}: DeckTabHubDeps = {}) {
  const store = createDeckTabStore(storage);
  let chain = Promise.resolve();
  const emit = () => {
    onChange?.();
    changeListener?.();
  };

  function enqueue<R>(work: () => Promise<R>): Promise<R> {
    const next = chain.then(work, work);
    chain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  return {
    load: () => store.load(),
    save: (value: DeckTabStore) => store.save(value),
    update(mutate: (value: DeckTabStore) => DeckTabStore): Promise<DeckTabStore> {
      return enqueue(async () => {
        const next = mutate(await store.load());
        await store.save(next);
        emit();
        return next;
      });
    },
    reconcile(): Promise<DeckTabStore> {
      return enqueue(async () => {
        const [current, live] = await Promise.all([store.load(), queryLiveTabs()]);
        const next = reconcileDeckTabs(current, live, newId);
        await store.save(next);
        emit();
        return next;
      });
    },
  };
}

export const deckTabHub = createDeckTabHub();
