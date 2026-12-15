import { commandIgnoresEssentials, splitCommandDest, type SearchCommand } from "./search-command";
import { duplicateTabsToClose } from "./tab-dedupe";
import { parseTimerSchedule, type TimerRepeat } from "../../timers/model/repeat";
import { parseTodoPhrase } from "../../todos/model/todo-phrase";
import {
  isActivatableTab,
  isEssentialTab,
  tabBrowserId,
  type SearchItem,
  type TabInfo,
} from "../../../shared/types";

/**
 * `tabs` are the targets as rows (browser id and/or Deck id), so execution
 * can address tabs that have no live browser tab in this window; `tabIds`
 * stays the browser ids only, which is all Zen's handlers take.
 */
export type SearchCommandPlan =
  | { type: "delete"; tabIds: number[]; tabs: TabInfo[] }
  | { type: "todo"; tabIds: number[]; tabs: TabInfo[]; status: "todo" | "none" }
  | { type: "timer"; tabIds: number[]; tabs: TabInfo[]; endAt: number; repeat?: TimerRepeat }
  | { type: "alarm"; title: string; endAt: number; repeat?: TimerRepeat }
  | { type: "open"; tabIds: number[]; tabs: TabInfo[] }
  | { type: "close"; tabIds: number[]; tabs: TabInfo[] }
  | { type: "group"; tabIds: number[]; tabs: TabInfo[]; name: string }
  | { type: "space"; tabIds: number[]; tabs: TabInfo[]; name: string }
  | { type: "reload"; tabIds: number[]; tabs: TabInfo[] }
  | { type: "fold" }
  | { type: "unfold" }
  | { type: "clear-todos" }
  | { type: "dedupe"; tabIds: number[]; tabs: TabInfo[] }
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

/**
 * Tabs a command should touch. Without `*`, that is the selected/NOW tab.
 * With `*`, every current match. Dedupe always looks at the visible list.
 */
export function commandTargetTabs(options: {
  command: SearchCommand;
  items: readonly SearchItem[];
  selected: SearchItem | undefined;
  current: TabInfo | undefined;
}): TabInfo[] {
  const matches = tabsFromItems(options.items);
  if (options.command.name === "dedupe" || options.command.all) return matches;
  const selectedTab = options.selected?.kind === "tab" ? options.selected.data : undefined;
  const fallback = selectedTab ?? options.current;
  return fallback ? [fallback] : [];
}

/**
 * A timer that is not on a tab. The argument is read like a todo typed in the
 * search field: "call Sam in 20m", "stretch every 30m". It needs a time.
 */
function planAlarm(arg: string): SearchCommandPlan {
  const phrase = parseTodoPhrase(arg);
  if (phrase === null || phrase.endAt === undefined) return { type: "error" };
  return { type: "alarm", title: phrase.title, endAt: phrase.endAt, repeat: phrase.repeat };
}

export function planSearchCommand(options: {
  command: SearchCommand;
  items: readonly SearchItem[];
  selected: SearchItem | undefined;
  current: TabInfo | undefined;
}): SearchCommandPlan {
  const { command } = options;
  if (command.invalid) return { type: "error" };
  if (command.name === "fold") return { type: "fold" };
  if (command.name === "unfold") return { type: "unfold" };
  if (command.name === "clear-todos") return { type: "clear-todos" };
  if (command.name === "alarm") return planAlarm(command.arg);

  let tabs = commandTargetTabs(options).filter(isActivatableTab);
  if (commandIgnoresEssentials(command.name)) {
    tabs = tabs.filter((tab) => !isEssentialTab(tab));
  }
  if (command.name === "dedupe") {
    const targets = duplicateTabsToClose(tabs);
    if (targets.length === 0) return { type: "noop" };
    return { type: "dedupe", tabIds: idsOf(targets), tabs: targets };
  }

  if (tabs.length === 0) return { type: "noop" };
  const tabIds = idsOf(tabs);

  if (
    command.name === "close" ||
    command.name === "delete" ||
    command.name === "open" ||
    command.name === "reload"
  ) {
    return { type: command.name, tabIds, tabs };
  }
  if (command.name === "todo") return { type: "todo", tabIds, tabs, status: "todo" };
  if (command.name === "done") return { type: "todo", tabIds, tabs, status: "none" };
  if (command.name === "group" || command.name === "space") {
    const dest = splitCommandDest(command.arg);
    if (dest === null) return { type: "error" };
    return { type: command.name, tabIds, tabs, name: dest.name };
  }
  if (command.name === "timer") {
    const schedule = parseTimerSchedule(command.arg);
    if (schedule === null) return { type: "error" };
    return { type: "timer", tabIds, tabs, endAt: schedule.endAt, repeat: schedule.repeat };
  }
  return { type: "noop" };
}
