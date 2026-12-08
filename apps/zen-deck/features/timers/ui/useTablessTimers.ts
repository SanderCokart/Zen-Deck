import {
  createTablessTimer,
  parseTablessTimers,
  removeTablessTimer,
  sortTablessTimers,
  TABLESS_TIMERS_STORAGE_KEY,
  type TablessTimer,
} from "@/features/timers/model/tabless-timer";
import { type StoredStateCache, useStoredValue } from "@browser-deck/ui/hooks/useStoredValue";

/**
 * The timers that are not on a tab, in storage.local. The background watches the
 * same key to keep their alarms in step, so a write here is all it takes.
 */
export function useTablessTimers(cache?: StoredStateCache) {
  const stored = useStoredValue<TablessTimer[]>(
    TABLESS_TIMERS_STORAGE_KEY,
    parseTablessTimers,
    cache,
    {
      label: "timers",
    },
  );

  return {
    timers: sortTablessTimers(stored.value),
    loaded: stored.loaded,
    /** Starts a timer. Returns false when the title is blank or the end is out of range. */
    add: (title: string, endAt: number, repeat?: TablessTimer["repeat"]): boolean => {
      const now = Date.now();
      const timer = createTablessTimer(title, endAt, crypto.randomUUID(), now, repeat);
      if (timer === null) return false;
      stored.set([...stored.latest(), timer]);
      return true;
    },
    remove: (id: string) => {
      stored.set(removeTablessTimer(stored.latest(), id));
    },
  };
}
