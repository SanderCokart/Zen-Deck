import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import {
  sendExtensionMessage,
  subscribeToSnapshotChanged,
} from "../../../../shared/messaging/client";
import {
  isActivatableTab,
  itemKey,
  splitTabKeys,
  tabKeys,
  type SpaceInfo,
  type TabInfo,
  type TabTimer,
  type TabTodo,
  type TrafficLight,
  type TabKey,
} from "../../../../shared/types";
import { statusesByTabId } from "../../../status/model/status";
import { todosByTabId } from "../../../todos/model/todo";

export interface SearchSnapshotData {
  tabs: TabInfo[];
  spaces: SpaceInfo[];
  timers: Map<TabKey, TabTimer>;
  todos: Map<TabKey, TabTodo>;
  statuses: Map<TabKey, TrafficLight>;
  /** Tag IDs per tab. */
  tabTags: Map<TabKey, string[]>;
}

/**
 * Holds the last loaded snapshot across remounts, so a reopened search paints
 * from it at once and refreshes in the background.
 */
export interface SearchSnapshotCache {
  snapshot?: SearchSnapshotData;
}

export interface SearchSnapshotState {
  tabs: TabInfo[];
  spaces: SpaceInfo[];
  timers: Map<TabKey, TabTimer>;
  todos: Map<TabKey, TabTodo>;
  statuses: Map<TabKey, TrafficLight>;
  /** Tag IDs per tab. */
  tabTags: Map<TabKey, string[]>;
  loadError: string | null;
  /** True after the first snapshot request finishes, success or failure. */
  loaded: boolean;
  setStatuses: (
    update:
      | Map<TabKey, TrafficLight>
      | ((current: Map<TabKey, TrafficLight>) => Map<TabKey, TrafficLight>),
  ) => void;
  setTabTags: (
    update: Map<TabKey, string[]> | ((current: Map<TabKey, string[]>) => Map<TabKey, string[]>),
  ) => void;
  setTabs: (update: (current: TabInfo[]) => TabInfo[]) => void;
  setTimers: (
    update: Map<TabKey, TabTimer> | ((current: Map<TabKey, TabTimer>) => Map<TabKey, TabTimer>),
  ) => void;
  setTodos: (
    update: Map<TabKey, TabTodo> | ((current: Map<TabKey, TabTodo>) => Map<TabKey, TabTodo>),
  ) => void;
  /** Call when a setTodo / clearTodos message finishes, so a late getTodos can apply. */
  settleTodoWrite: () => void;
}

function tabRankingSignature(tab: TabInfo): string {
  return [
    tab.id ?? "",
    tab.domId ?? "",
    tab.title,
    tab.customLabel ?? "",
    tab.url,
    tab.workspaceName ?? "",
    tab.folderName ?? "",
    tab.folderId ?? "",
    tab.active === true ? "1" : "0",
    tab.essential === true ? "1" : "0",
    tab.pinned === true ? "1" : "0",
    tab.lastOpenedAt ?? "",
    tab.forgeTargetBranch ?? "",
  ].join("\0");
}

function sameRankingTabs(first: TabInfo[], second: TabInfo[]): boolean {
  if (first.length !== second.length) {
    return false;
  }
  return first.every(
    (tab, index) => tabRankingSignature(tab) === tabRankingSignature(second[index]!),
  );
}

/** Same todos for the same tabs, so an identical reload keeps the current Map. */
function sameTodos(first: Map<TabKey, TabTodo>, second: Map<TabKey, TabTodo>): boolean {
  if (first.size !== second.size) {
    return false;
  }
  for (const [tabId, todo] of second) {
    if (first.get(tabId)?.status !== todo.status) {
      return false;
    }
  }
  return true;
}

function sameSpaces(first: SpaceInfo[], second: SpaceInfo[]): boolean {
  if (first.length !== second.length) {
    return false;
  }
  return first.every((space, index) => {
    const other = second[index];
    return (
      other !== undefined &&
      space.id === other.id &&
      space.name === other.name &&
      space.icon === other.icon &&
      space.isActive === other.isActive
    );
  });
}

/**
 * Loads tabs, spaces and timers from the background script and keeps them in
 * sync with the `snapshotChanged` broadcast. With a cache holding an earlier
 * snapshot, it starts from that one, already loaded, and refreshes it.
 */
export function useSearchSnapshot(cache?: SearchSnapshotCache): SearchSnapshotState {
  const cached = cache?.snapshot;
  const [tabs, setTabs] = useState<TabInfo[]>(() => cached?.tabs ?? []);
  const [spaces, setSpaces] = useState<SpaceInfo[]>(() => cached?.spaces ?? []);
  const [timers, setTimers] = useState<Map<TabKey, TabTimer>>(() => cached?.timers ?? new Map());
  const [todos, setTodosState] = useState<Map<TabKey, TabTodo>>(() => cached?.todos ?? new Map());
  const todoEpoch = useRef(0);
  const pendingTodoWrites = useRef(0);
  const [statuses, setStatuses] = useState<Map<TabKey, TrafficLight>>(
    () => cached?.statuses ?? new Map(),
  );
  const [tabTags, setTabTags] = useState<Map<TabKey, string[]>>(() => cached?.tabTags ?? new Map());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(cached !== undefined);

  // Local edits (a timer set, a todo marked) count too, so the next open shows them.
  useEffect(() => {
    if (cache && loaded && loadError === null) {
      cache.snapshot = { tabs, spaces, timers, todos, statuses, tabTags };
    }
  }, [cache, loaded, loadError, tabs, spaces, timers, todos, statuses, tabTags]);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let queued = false;
    // Todos come in their own request. A newer one supersedes an older one still in flight.
    const loadTodos = (keys: TabKey[]) => {
      const request = ++todoEpoch.current;
      sendExtensionMessage({ type: "getTodos", ...splitTabKeys(keys) })
        .then((list) => {
          if (cancelled || request !== todoEpoch.current || pendingTodoWrites.current > 0) {
            return;
          }
          const next = todosByTabId(list);
          setTodosState((current) => (sameTodos(current, next) ? current : next));
        })
        .catch((error) => debugError("Could not load todos:", error));
    };

    const load = () => {
      if (cancelled) {
        return;
      }
      if (inFlight) {
        queued = true;
        return;
      }
      inFlight = true;
      sendExtensionMessage({ type: "getSnapshot" })
        .then((snapshot) => {
          if (cancelled) {
            return;
          }
          const nextTabs = snapshot.tabs.filter(isActivatableTab);
          setTabs((current) => (sameRankingTabs(current, nextTabs) ? current : nextTabs));
          setSpaces((current) =>
            sameSpaces(current, snapshot.spaces) ? current : snapshot.spaces,
          );
          setTimers(new Map(snapshot.timers.map((item) => [itemKey(item), item])));
          setStatuses(statusesByTabId(snapshot.statuses));
          // An older background (mid-update) sends no tag list.
          setTabTags(new Map((snapshot.tags ?? []).map((item) => [itemKey(item), item.tagIds])));
          setLoadError(null);
          loadTodos(tabKeys(nextTabs));
        })
        .catch((error) => {
          debugError("Could not load search data:", error);
          if (!cancelled) {
            setLoadError("Unable to load tabs. Make sure the extension is enabled in Zen Browser.");
          }
        })
        .finally(() => {
          inFlight = false;
          if (cancelled) {
            return;
          }
          setLoaded(true);
          if (queued) {
            queued = false;
            load();
          }
        });
    };

    void load();
    const unsubscribe = subscribeToSnapshotChanged(() => load());
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const setTodos = useCallback(
    (update: Map<TabKey, TabTodo> | ((current: Map<TabKey, TabTodo>) => Map<TabKey, TabTodo>)) => {
      pendingTodoWrites.current += 1;
      todoEpoch.current += 1;
      setTodosState(update);
    },
    [],
  );

  const settleTodoWrite = useCallback(() => {
    pendingTodoWrites.current = Math.max(0, pendingTodoWrites.current - 1);
  }, []);

  return {
    tabs,
    spaces,
    timers,
    todos,
    statuses,
    tabTags,
    loadError,
    loaded,
    setTabs,
    setTimers,
    setTodos,
    settleTodoWrite,
    setStatuses,
    setTabTags,
  };
}
