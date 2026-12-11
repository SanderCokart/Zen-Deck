import {
  forgeRefTabs,
  parseForgeRefFilter,
  type ForgeRefFilter,
} from "../../forge/model/forge-ref-filter";
import {
  isEssentialTab,
  isPinnedTab,
  tabKey,
  type TabInfo,
  type TrafficLight,
  type TabKey,
} from "../../../shared/types";

export const STATUS_OPERATOR_VALUES = ["red", "orange", "green", "none"] as const;
export const IS_OPERATOR_VALUES = ["essential", "pinned", "todo", "timer"] as const;
export const TIMER_OPERATOR_VALUES = ["on", "off"] as const;

export type StatusOperatorValue = (typeof STATUS_OPERATOR_VALUES)[number];
export type IsOperatorValue = (typeof IS_OPERATOR_VALUES)[number];
export type TimerOperatorValue = (typeof TIMER_OPERATOR_VALUES)[number];

export interface QueryOperators {
  status?: StatusOperatorValue;
  timer?: TimerOperatorValue;
  space?: string;
  folder?: string;
  /** `ref:#12` / `ref:!7`: an issue or request and the ones that belong to it. */
  ref?: ForgeRefFilter;
  is: readonly IsOperatorValue[];
}

const EMPTY_OPERATORS: QueryOperators = { is: [] };

const OPERATOR_RE = /(^|\s)(status|timer|space|in|is|ref):((?:"[^"]*"?|[^\s]*))/gi;

function unquote(value: string): string {
  return value.replace(/^"|"$/g, "").trim();
}

function isStatus(value: string): value is StatusOperatorValue {
  return (STATUS_OPERATOR_VALUES as readonly string[]).includes(value);
}

function isFlag(value: string): value is IsOperatorValue {
  return (IS_OPERATOR_VALUES as readonly string[]).includes(value);
}

function isTimer(value: string): value is TimerOperatorValue {
  return (TIMER_OPERATOR_VALUES as readonly string[]).includes(value);
}

/** The query without `status:` / `timer:` / `space:` / `in:` / `is:` / `ref:` terms. */
export function parseQueryOperators(query: string): { rest: string; operators: QueryOperators } {
  const operators: QueryOperators = { is: [] };
  const flags = new Set<IsOperatorValue>();
  const rest = query.replace(OPERATOR_RE, (_match, lead: string, key: string, raw: string) => {
    const value = unquote(raw).toLowerCase();
    const kind = key.toLowerCase();
    if (kind === "status" && isStatus(value)) operators.status = value;
    else if (kind === "timer" && (value === "" || isTimer(value))) {
      operators.timer = value === "off" ? "off" : "on";
    } else if (kind === "space" && value) operators.space = value;
    else if (kind === "in" && value) operators.folder = value;
    else if (kind === "is" && isFlag(value)) flags.add(value);
    else if (kind === "ref") {
      const ref = parseForgeRefFilter(value);
      if (ref) operators.ref = ref;
    }
    return lead;
  });
  operators.is = [...flags];
  return { rest: rest.trim().replace(/\s+/g, " "), operators };
}

export function operatorsActive(operators: QueryOperators): boolean {
  return (
    operators.status !== undefined ||
    operators.timer !== undefined ||
    operators.space !== undefined ||
    operators.folder !== undefined ||
    operators.ref !== undefined ||
    operators.is.length > 0
  );
}

export interface OperatorContext {
  todos: ReadonlySet<TabKey>;
  timers: ReadonlySet<TabKey>;
  statuses: ReadonlyMap<TabKey, TrafficLight>;
}

function namesMatch(haystack: string | undefined, needle: string): boolean {
  if (!haystack) return false;
  return haystack.toLowerCase().includes(needle);
}

export function tabMatchesOperators(
  tab: TabInfo,
  operators: QueryOperators,
  context: OperatorContext,
): boolean {
  if (!operatorsActive(operators)) return true;
  const tabId = tabKey(tab);
  if (operators.status !== undefined) {
    const light = tabId === undefined ? undefined : context.statuses.get(tabId);
    if (operators.status === "none") {
      if (light !== undefined) return false;
    } else if (light !== operators.status) {
      return false;
    }
  }
  if (operators.timer !== undefined) {
    const on = tabId !== undefined && context.timers.has(tabId);
    if (operators.timer === "on" ? !on : on) return false;
  }
  if (operators.space !== undefined && !namesMatch(tab.workspaceName, operators.space)) {
    return false;
  }
  if (operators.folder !== undefined && !namesMatch(tab.folderName, operators.folder)) {
    return false;
  }
  for (const flag of operators.is) {
    if (flag === "essential" && !isEssentialTab(tab)) return false;
    if (flag === "pinned" && !isPinnedTab(tab)) return false;
    if (flag === "todo" && (tabId === undefined || !context.todos.has(tabId))) return false;
    if (flag === "timer" && (tabId === undefined || !context.timers.has(tabId))) return false;
  }
  return true;
}

export function filterTabsByOperators(
  tabs: readonly TabInfo[],
  operators: QueryOperators,
  context: OperatorContext,
): TabInfo[] {
  if (!operatorsActive(operators)) return [...tabs];
  // `ref:` looks across tabs (a request names its issue), so it is decided here.
  const refTabs = operators.ref ? forgeRefTabs(tabs, operators.ref) : undefined;
  return tabs.filter(
    (tab) =>
      (refTabs === undefined || refTabs.has(tab)) && tabMatchesOperators(tab, operators, context),
  );
}

export const EMPTY_QUERY_OPERATORS = EMPTY_OPERATORS;

const TRAILING_OPERATOR_RE = /(?:^|\s)(status|timer|space|in|is|ref):("?[^\s"]*|"[^"]*)$/i;

export interface OperatorCompletion {
  key: string;
  start: number;
  partial: string;
  suggestions: string[];
}

const SUGGESTIONS: Record<string, readonly string[]> = {
  status: STATUS_OPERATOR_VALUES,
  timer: TIMER_OPERATOR_VALUES,
  is: IS_OPERATOR_VALUES,
};

export interface OperatorNameLists {
  folders?: readonly string[];
  spaces?: readonly string[];
}

function quoteOperatorValue(value: string): string {
  return /[\s,"]/.test(value) ? `"${value.replaceAll('"', "")}"` : value;
}

/** Values to offer while the query ends inside an operator with a known list. */
export function operatorCompletion(
  query: string,
  names: OperatorNameLists = {},
): OperatorCompletion | null {
  const match = TRAILING_OPERATOR_RE.exec(query);
  if (!match) return null;
  const key = (match[1] ?? "").toLowerCase();
  const typed = match[2] ?? "";
  const named = key === "in" ? names.folders : key === "space" ? names.spaces : undefined;
  const options = named ?? SUGGESTIONS[key];
  if (options === undefined) return null;
  const partial = typed.replace(/^"/, "").replace(/"$/, "").toLowerCase();
  const suggestions = options
    .filter((option) => option.toLowerCase().startsWith(partial))
    .slice(0, named === undefined ? options.length : 8);
  // A finished value ("status:green") must not keep the list open: Enter
  // would re-apply it instead of running a `>` command or activating a tab.
  if (suggestions.length === 0) return null;
  if (
    suggestions.length === 1 &&
    suggestions[0] !== undefined &&
    suggestions[0].toLowerCase() === partial
  ) {
    return null;
  }
  return { key, start: query.length - typed.length, partial, suggestions };
}

export function applyOperatorCompletion(
  query: string,
  completion: OperatorCompletion,
  value: string,
): string {
  return `${query.slice(0, completion.start)}${quoteOperatorValue(value)}`;
}

/**
 * The query a right-click on an issue or request number leaves: only that
 * `ref:` term, so the lists show strictly that issue and its requests.
 */
export function refFilterQuery(ref: string): string {
  const filter = parseForgeRefFilter(ref);
  return filter ? `ref:${filter.sigil}${filter.id}` : "";
}
