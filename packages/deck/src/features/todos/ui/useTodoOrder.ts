import type { TabKey } from "../../../shared/types";
import { parseTodoOrder, TODO_ORDER_STORAGE_KEY } from "../model/todo";
import { type StoredStateCache, useStoredValue } from "@browser-deck/ui/hooks/useStoredValue";

function sameOrder(a: readonly TabKey[], b: readonly TabKey[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/**
 * The user's todo-column order, kept in `storage.local`. It is not a setting
 * and is not part of the settings backup: tab IDs only last for a session.
 */
export function useTodoOrder(cache?: StoredStateCache): {
  order: readonly TabKey[];
  setOrder: (next: readonly TabKey[]) => void;
  loaded: boolean;
} {
  const { value, set, loaded } = useStoredValue<readonly TabKey[]>(
    TODO_ORDER_STORAGE_KEY,
    parseTodoOrder,
    cache,
    { label: "todo order", isEqual: sameOrder },
  );
  return { order: value, setOrder: (next) => set([...next]), loaded };
}
