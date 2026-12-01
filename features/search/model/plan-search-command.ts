import { commandNeedsConfirm, type SearchCommand } from "@/features/search/model/search-command";
import { duplicateTabIdsToClose } from "@/features/search/model/tab-dedupe";
import { parseTimerSchedule, type TimerRepeat } from "@/features/timers/model/repeat";
import { queryHasFilterTerms } from "@/features/search/model/ranking";
import { operatorsActive, type QueryOperators } from "@/features/search/model/query-operators";
import { tabBrowserId, type SearchItem, type TabInfo } from "@/shared/types";

export type SearchCommandPlan =
  | { type: "close"; tabIds: number[]; confirm: boolean }
  | { type: "todo"; tabIds: number[]; status: "todo" | "none" }
  | { type: "timer"; tabIds: number[]; endAt: number; repeat?: TimerRepeat }
  | { type: "fold" }
  | { type: "unfold" }
  | { type: "clear-todos" }
  | { type: "dedupe"; tabIds: number[]; confirm: boolean }
  | { type: "error" }
  | { type: "noop" };

function tabsFromItems(items: readonly SearchItem[]): TabInfo[] {
  return items.flatMap((item) => (item.kind === "tab" ? [item.data] : []));
}

function idsOf(tabs: readonly TabInfo[]): number[] {
  return tabs.flatMap((tab) => {
    const id = tabBrowserId(tab);
    return id === undefined ? [] : [id];
  });
}

/** Tabs a command should touch: the matches when the query filters, else the selected/NOW tab. */
export function commandTargetTabs(options: {
  command: SearchCommand;
  items: readonly SearchItem[];
  selected: SearchItem | undefined;
  current: TabInfo | undefined;
  rest: string;
  operators: QueryOperators;
  tagNames?: readonly string[];
}): TabInfo[] {
  const matches = tabsFromItems(options.items);
  const filtered =
    queryHasFilterTerms(options.rest) ||
    operatorsActive(options.operators) ||
    (options.tagNames?.length ?? 0) > 0 ||
    options.command.name === "dedupe";
  if (filtered) return matches;
  const selectedTab = options.selected?.kind === "tab" ? options.selected.data : undefined;
  const fallback = selectedTab ?? options.current;
  return fallback ? [fallback] : [];
}

export function planSearchCommand(options: {
  command: SearchCommand;
  items: readonly SearchItem[];
  selected: SearchItem | undefined;
  current: TabInfo | undefined;
  rest: string;
  operators: QueryOperators;
  tagNames?: readonly string[];
}): SearchCommandPlan {
  const { command } = options;
  if (command.name === "fold") return { type: "fold" };
  if (command.name === "unfold") return { type: "unfold" };
  if (command.name === "clear-todos") return { type: "clear-todos" };

  const tabs = commandTargetTabs(options);
  if (command.name === "dedupe") {
    const tabIds = duplicateTabIdsToClose(tabs);
    if (tabIds.length === 0) return { type: "noop" };
    return { type: "dedupe", tabIds, confirm: commandNeedsConfirm("dedupe", tabIds.length) };
  }

  const tabIds = idsOf(tabs);
  if (tabIds.length === 0) return { type: "noop" };

  if (command.name === "close") {
    return { type: "close", tabIds, confirm: commandNeedsConfirm("close", tabIds.length) };
  }
  if (command.name === "todo") return { type: "todo", tabIds, status: "todo" };
  if (command.name === "done") return { type: "todo", tabIds, status: "none" };
  if (command.name === "timer") {
    const schedule = parseTimerSchedule(command.arg);
    if (schedule === null) return { type: "error" };
    return { type: "timer", tabIds, endAt: schedule.endAt, repeat: schedule.repeat };
  }
  return { type: "noop" };
}
