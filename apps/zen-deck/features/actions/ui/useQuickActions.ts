import {
  parseQuickActions,
  QUICK_ACTIONS_STORAGE_KEY,
  sameQuickActions,
  type QuickActionsConfig,
} from "@/features/actions/model/quick-actions";
import { type StoredStateCache, useStoredValue } from "@browser-deck/ui/hooks/useStoredValue";

export function useQuickActions(cache?: StoredStateCache) {
  return useStoredValue<QuickActionsConfig>(QUICK_ACTIONS_STORAGE_KEY, parseQuickActions, cache, {
    label: "quick actions",
    isEqual: sameQuickActions,
  });
}
