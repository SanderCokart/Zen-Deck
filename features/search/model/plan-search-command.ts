import {
  commandIgnoresEssentials,
  splitCommandDest,
  type SearchCommand,
} from "@/features/search/model/search-command";
import { duplicateTabIdsToClose } from "@/features/search/model/tab-dedupe";
import { parseTimerSchedule, type TimerRepeat } from "@/features/timers/model/repeat";
import { parseTodoPhrase } from "@/features/todos/model/todo-phrase";
import { isEssentialTab, tabBrowserId, type SearchItem, type TabInfo } from "@/shared/types";

export type SearchCommandPlan =
  | { type: "delete"; tabIds: number[] }
  | { type: "todo"; tabIds: number[]; status: "todo" | "none" }
  | { type: "timer"; tabIds: number[]; endAt: number; repeat?: TimerRepeat }
  | { type: "alarm"; title: string; endAt: number; repeat?: TimerRepeat }
  | { type: "open"; tabIds: number[] }
  | { type: "close"; tabIds: number[] }
  | { type: "group"; tabIds: number[]; name: string }
  | { type: "space"; tabIds: number[]; name: string }
  | { type: "reload"; tabIds: number[] }
  | { type: "fold" }
  | { type: "unfold" }
  | { type: "clear-todos" }
  | { type: "dedupe"; tabIds: number[] }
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
  rest: string;
  operators?: unknown;
  tagNames?: readonly string[];
}): SearchCommandPlan {
  const { command } = options;
  if (command.invalid) return { type: "error" };
  if (command.name === "fold") return { type: "fold" };
  if (command.name === "unfold") return { type: "unfold" };
  if (command.name === "clear-todos") return { type: "clear-todos" };
  if (command.name === "alarm") return planAlarm(command.arg);

  let tabs = commandTargetTabs(options);
  if (commandIgnoresEssentials(command.name)) {
    tabs = tabs.filter((tab) => !isEssentialTab(tab));
  }
  if (command.name === "dedupe") {
    const tabIds = duplicateTabIdsToClose(tabs);
    if (tabIds.length === 0) return { type: "noop" };
    return { type: "dedupe", tabIds };
  }

  const tabIds = idsOf(tabs);
  if (tabIds.length === 0) return { type: "noop" };

  if (command.name === "close") {
    return { type: "close", tabIds };
  }
  if (command.name === "delete") {
    return { type: "delete", tabIds };
  }
  if (command.name === "open") return { type: "open", tabIds };
  if (command.name === "reload") return { type: "reload", tabIds };
  if (command.name === "todo") return { type: "todo", tabIds, status: "todo" };
  if (command.name === "done") return { type: "todo", tabIds, status: "none" };
  if (command.name === "group" || command.name === "space") {
    const dest = splitCommandDest(command.arg);
    if (dest === null) return { type: "error" };
    return { type: command.name, tabIds, name: dest.name };
  }
  if (command.name === "timer") {
    const schedule = parseTimerSchedule(command.arg);
    if (schedule === null) return { type: "error" };
    return { type: "timer", tabIds, endAt: schedule.endAt, repeat: schedule.repeat };
  }
  return { type: "noop" };
}
