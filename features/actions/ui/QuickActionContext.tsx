import { createContext } from "preact";
import { useContext } from "preact/hooks";
import type { CustomQuickAction, QuickActionsConfig } from "@/features/actions/model/quick-actions";
import type { TabInfo } from "@/shared/types";

export interface QuickActionContextValue {
  config: QuickActionsConfig;
  run: (tab: TabInfo, action: CustomQuickAction) => void;
}

export const QuickActionContext = createContext<QuickActionContextValue | null>(null);

export function useQuickActionContext(): QuickActionContextValue | null {
  return useContext(QuickActionContext);
}
