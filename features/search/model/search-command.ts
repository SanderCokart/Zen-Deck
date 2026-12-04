import { parseTagQuery } from "@/features/tags/model/tag-query";
import {
  parseQueryOperators,
  type IsOperatorValue,
  type QueryOperators,
} from "@/features/search/model/query-operators";
import {
  formatTimerRepeat,
  parseTimerSchedule,
  type TimerSchedule,
} from "@/features/timers/model/repeat";
import { formatHumanDuration, formatTimerEndShort } from "@/features/timers/model/timer";
import { parseTodoPhrase } from "@/features/todos/model/todo-phrase";

/** A `>` term in the search field: run this on the current matches. */
export const SEARCH_COMMAND_NAMES = [
  "close",
  "delete",
  "todo",
  "done",
  "timer",
  "alarm",
  "open",
  "group",
  "space",
  "reload",
  "fold",
  "unfold",
  "clear-todos",
  "dedupe",
] as const;

export type SearchCommandName = (typeof SEARCH_COMMAND_NAMES)[number];

/** One line on the right of the `>` list: what the command does. */
export const COMMAND_BLURB: Record<SearchCommandName, string> = {
  close: "Unload the tab",
  delete: "Remove the tab",
  todo: "Mark as todo",
  done: "Clear the todo",
  timer: "Set a timer",
  alarm: "Timer with no tab",
  open: "Switch to the tab",
  group: "Put in a folder",
  space: "Move to a space",
  reload: "Reload the tab",
  fold: "Collapse folders",
  unfold: "Expand folders",
  "clear-todos": "Clear every todo",
  dedupe: "Delete extra copies",
};

export function commandBlurb(name: SearchCommandName): string {
  return COMMAND_BLURB[name];
}

/** Placeholders shown after the caret, like a shell's remaining usage. */
export const COMMAND_TOKEN_HINT = {
  star: "[*]",
  query: "[query]",
  more: "[, query]",
  dest: "[-- dest]",
  destName: "[dest]",
  time: "[when]",
  phrase: "[what] [when]",
} as const;

export type CommandSyntaxToken = keyof typeof COMMAND_TOKEN_HINT;

export function commandSyntax(name: SearchCommandName): CommandSyntaxToken[] {
  switch (name) {
    case "close":
    case "delete":
    case "todo":
    case "done":
    case "open":
    case "reload":
      return ["star", "query", "more"];
    case "group":
    case "space":
      return ["star", "query", "more", "dest"];
    case "dedupe":
      return ["query", "more"];
    case "timer":
      return ["star", "time"];
    case "alarm":
      return ["phrase"];
    default:
      return [];
  }
}

function formatTokens(tokens: readonly CommandSyntaxToken[]): string {
  return tokens.map((token) => COMMAND_TOKEN_HINT[token]).join(" ");
}

function textAfterCommandName(query: string, name: SearchCommandName): string {
  const match = new RegExp(`>${name}\\b`, "i").exec(query);
  if (match === null || match.index === undefined) return "";
  return query.slice(match.index + match[0].length);
}

function leftoverSyntax(command: SearchCommand, after: string): CommandSyntaxToken[] {
  const syntax = commandSyntax(command.name);
  if (syntax.length === 0) return [];

  let rest = after.replace(/^\s+/, "");
  const leftover = [...syntax];
  const take = (kind: CommandSyntaxToken) => {
    if (leftover[0] === kind) leftover.shift();
  };

  if (leftover[0] === "star") {
    if (command.all || rest.startsWith("*")) {
      take("star");
      rest = rest.replace(/^\*\s*/, "");
    } else if (rest !== "") {
      take("star");
    } else {
      return leftover;
    }
  }

  if (leftover[0] === "time") {
    return parseTimerSchedule(command.arg) === null ? leftover : [];
  }
  if (leftover[0] === "phrase") {
    const phrase = parseTodoPhrase(command.arg);
    return phrase?.endAt === undefined ? leftover : [];
  }

  if (DEST_SEPARATOR_RE.test(command.arg)) {
    const dest = splitCommandDest(command.arg);
    while (leftover[0] === "query" || leftover[0] === "more") leftover.shift();
    if (dest?.name) return [];
    return leftover[0] === "dest" ? ["destName"] : leftover;
  }

  if (rest === "") return leftover;

  take("query");
  if (rest.trimEnd().endsWith(",")) {
    return ["query", ...leftover.filter((token) => token !== "more" && token !== "query")];
  }
  return leftover;
}

/**
 * Ghost text after the caret: the rest of a highlighted command name, then
 * unused placeholders. `[, query]` is another filter term, comma-separated.
 */
export function remainingCommandHint(query: string, completingName?: SearchCommandName): string {
  const completion = commandCompletion(query);
  if (completion !== null && completingName !== undefined) {
    const nameRest = completingName.startsWith(completion.partial)
      ? completingName.slice(completion.partial.length)
      : "";
    const tokens = formatTokens(commandSyntax(completingName));
    return `${nameRest}${tokens === "" ? "" : ` ${tokens}`}`;
  }

  const { command } = parseSearchCommand(query);
  if (command === null) return "";
  const tokens = leftoverTokens(query, command);
  if (tokens.length === 0) return "";
  const hint = formatTokens(tokens);
  return query.endsWith(" ") || query.endsWith(",") ? hint : ` ${hint}`;
}

function leftoverTokens(query: string, command: SearchCommand): CommandSyntaxToken[] {
  return leftoverSyntax(command, textAfterCommandName(query, command.name));
}

export interface SearchCommand {
  name: SearchCommandName;
  /** Remainder after the optional `*` scope: a time, a dest name, or extra filter terms. */
  arg: string;
  /** True when a single leading `*` asked for every current match. */
  all: boolean;
  /** A second `*`, which is not allowed. */
  invalid?: boolean;
}

const NAME_PATTERN = SEARCH_COMMAND_NAMES.join("|");
const LEADING_RE = new RegExp(`^>(${NAME_PATTERN})(?:\\s+(.*))?$`, "i");
const TRAILING_RE = new RegExp(`(?:^|\\s)>(${NAME_PATTERN})(?:\\s+(\\S(?:.*\\S)?))?$`, "i");
const TRAILING_PARTIAL_RE = /(?:^|\s)>([a-z-]*)$/i;

const ARG_COMMANDS: ReadonlySet<SearchCommandName> = new Set(["timer", "alarm", "group", "space"]);

function asName(value: string): SearchCommandName | undefined {
  const key = value.toLowerCase();
  return SEARCH_COMMAND_NAMES.find((name) => name === key);
}

/**
 * A single leading `*` means every match. A second `*` is invalid. `*` glued to
 * a word (`*Work`) is ordinary text, not a wildcard.
 */
export function parseCommandScope(after: string): {
  all: boolean;
  remainder: string;
  invalid?: boolean;
} {
  const trimmed = after.trim();
  if (trimmed === "*") return { all: true, remainder: "" };
  if (trimmed.startsWith("* ")) {
    const remainder = trimmed.slice(2).trim();
    if (remainder === "*" || remainder.startsWith("* ")) {
      return { all: true, remainder, invalid: true };
    }
    return { all: true, remainder };
  }
  return { all: false, remainder: trimmed };
}

/** `--`, em dash or en dash as a dest separator. With none, the whole arg is the name. */
const DEST_SEPARATOR_RE = /(?:^|\s)(?:--|—|–)(?:\s|$)/;

export function splitCommandDest(arg: string): { target: string; name: string } | null {
  const trimmed = arg.trim();
  const match = DEST_SEPARATOR_RE.exec(trimmed);
  if (!match) {
    return trimmed === "" ? null : { target: "", name: trimmed };
  }
  const target = trimmed.slice(0, match.index).trim();
  const name = trimmed.slice(match.index + match[0].length).trim();
  return name === "" ? null : { target, name };
}

/**
 * The query that still ranks the list. `>group Google` has no `--`, so Google
 * is both the dest name and the filter. `>group * -- Work` has an empty target,
 * so the list is unfiltered. A trailing `gitlab >group Work` keeps gitlab.
 */
function normalizeQueryTerms(value: string): string {
  return value.replace(/,/g, " ").replace(/\s+/g, " ").trim();
}

function restFor(name: SearchCommandName, remainder: string, prefixRest: string): string {
  if (name === "timer" || name === "alarm") return normalizeQueryTerms(prefixRest);
  if (name === "group" || name === "space") {
    const dest = splitCommandDest(remainder);
    if (dest === null) return normalizeQueryTerms(prefixRest);
    if (DEST_SEPARATOR_RE.test(remainder.trim())) {
      return normalizeQueryTerms([prefixRest, dest.target].filter(Boolean).join(" "));
    }
    return normalizeQueryTerms(prefixRest || dest.name);
  }
  return normalizeQueryTerms(remainder || prefixRest);
}

function asCommand(
  name: SearchCommandName,
  after: string,
  prefixRest = "",
): { rest: string; command: SearchCommand } {
  const scope = parseCommandScope(after);
  const command: SearchCommand = {
    name,
    arg: scope.remainder,
    all: scope.all,
    ...(scope.invalid ? { invalid: true } : {}),
  };
  return { rest: restFor(name, scope.remainder, prefixRest), command };
}

/** Pulls a `>` command off the start or the end of the query. Leading wins. */
export function parseSearchCommand(query: string): { rest: string; command: SearchCommand | null } {
  const trimmed = query.trim();
  const leading = LEADING_RE.exec(trimmed);
  if (leading) {
    const name = asName(leading[1] ?? "");
    if (name) return asCommand(name, leading[2] ?? "");
  }
  const trailing = TRAILING_RE.exec(trimmed);
  if (trailing && trailing.index !== undefined) {
    const name = asName(trailing[1] ?? "");
    if (name) {
      const prefixRest = trimmed.slice(0, trailing.index).trim();
      return asCommand(name, trailing[2] ?? "", prefixRest);
    }
  }
  return { rest: trimmed, command: null };
}

export interface CommandCompletion {
  start: number;
  partial: string;
  suggestions: SearchCommandName[];
}

/** Commands to offer while the query ends in `>`. */
export function commandCompletion(query: string): CommandCompletion | null {
  const match = TRAILING_PARTIAL_RE.exec(query);
  if (!match) return null;
  const partial = (match[1] ?? "").toLowerCase();
  const suggestions = SEARCH_COMMAND_NAMES.filter((name) => name.startsWith(partial));
  return { start: query.length - partial.length, partial, suggestions };
}

export function applyCommandCompletion(
  query: string,
  completion: CommandCompletion,
  name: SearchCommandName,
): string {
  const spacer = ARG_COMMANDS.has(name) ? " " : "";
  return `${query.slice(0, completion.start)}${name}${spacer}`;
}

/**
 * Whether the end of `query` is a filter term of `command`, so a `tag:` there
 * narrows the targets and may be completed. A timer's time, an alarm's phrase
 * and a group/space destination after `--` are not filter terms.
 */
export function commandAcceptsFilterTerm(query: string, command: SearchCommand): boolean {
  if (!commandSyntax(command.name).includes("query")) return false;
  return !DEST_SEPARATOR_RE.test(textAfterCommandName(query, command.name));
}

export interface CommandOption {
  id: string;
  insert: string;
  label: string;
  hint: string;
}

export interface CommandOptionCompletion {
  start: number;
  partial: string;
  suggestions: CommandOption[];
}

export interface CommandNameLists {
  folders?: readonly string[];
  spaces?: readonly string[];
}

const MAX_DEST_SUGGESTIONS = 8;

const COMMAND_FILTER_OPTIONS: CommandOption[] = [
  { id: "star", insert: "*", label: "*", hint: "every matching tab" },
  { id: "exclude", insert: "-", label: "-", hint: "exclude a word, or words with a comma" },
  { id: "is", insert: "is:", label: "is:", hint: "essential · pinned · todo · timer" },
  { id: "status", insert: "status:", label: "status:", hint: "red · orange · green · none" },
  { id: "in", insert: "in:", label: "in:", hint: "folder" },
  { id: "space-op", insert: "space:", label: "space:", hint: "space" },
  { id: "timer", insert: "timer:", label: "timer:", hint: "on · off" },
  { id: "tag", insert: "tag:", label: "tag:", hint: "tag name" },
  { id: "ref", insert: "ref:", label: "ref:", hint: "issue or request" },
];

const OPERATOR_VALUE_RE = /^(is|status|in|space|timer|tag|ref):/i;

export function uniqueCommandNames(values: readonly (string | undefined)[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const value of values) {
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(value);
  }
  names.sort((left, right) => left.localeCompare(right));
  return names;
}

export function quoteCommandToken(value: string): string {
  return /[\s,"]/.test(value) ? `"${value.replaceAll('"', "")}"` : value;
}

function commandArgTail(
  query: string,
  command: SearchCommand,
): { start: number; partial: string; dest: boolean } {
  const match = new RegExp(`>${command.name}\\b`, "i").exec(query);
  const afterIndex =
    match === null || match.index === undefined ? query.length : match.index + match[0].length;
  let cursor = afterIndex;
  while (query[cursor] === " ") cursor += 1;
  if (command.all && query[cursor] === "*") {
    const next = query[cursor + 1];
    if (next === undefined || next === " ") {
      cursor += 1;
      while (query[cursor] === " ") cursor += 1;
    }
  }

  const destMatch = DEST_SEPARATOR_RE.exec(query.slice(cursor));
  if (destMatch && destMatch.index !== undefined) {
    let destStart = cursor + destMatch.index + destMatch[0].length;
    while (query[destStart] === " ") destStart += 1;
    return { start: destStart, partial: query.slice(destStart), dest: true };
  }

  const tail = query.slice(cursor);
  const tokenMatch = /(?:^|[\s,])([^\s,]*)$/.exec(tail);
  if (tokenMatch === null || tokenMatch.index === undefined) {
    return { start: query.length, partial: "", dest: false };
  }
  const token = tokenMatch[1] ?? "";
  return { start: cursor + tail.length - token.length, partial: token, dest: false };
}

function nameOptions(
  names: readonly string[] | undefined,
  partial: string,
  kind: "folder" | "space",
): CommandOption[] {
  if (names === undefined || names.length === 0) return [];
  const needle = partial.toLowerCase();
  return names
    .filter((name) => name.toLowerCase().startsWith(needle))
    .slice(0, MAX_DEST_SUGGESTIONS)
    .map((name) => ({
      id: `${kind}:${name}`,
      insert: quoteCommandToken(name),
      label: name,
      hint: kind === "folder" ? "folder" : "space",
    }));
}

/**
 * Remaining `>` arguments as a pick list: filters, `-` excludes, and folder/space
 * dest names. A finished operator (`is:todo`) is left to `operatorCompletion`.
 */
export function commandOptionCompletion(
  query: string,
  names: CommandNameLists = {},
): CommandOptionCompletion | null {
  const { command } = parseSearchCommand(query);
  if (command === null || command.invalid) return null;
  const leftover = leftoverTokens(query, command);
  const destCommand = command.name === "group" || command.name === "space";
  if (!destCommand && leftover.length === 0) return null;
  const tail = commandArgTail(query, command);
  if (OPERATOR_VALUE_RE.test(tail.partial)) return null;

  const suggestions: CommandOption[] = [];
  const needle = tail.partial.toLowerCase();
  const filter = leftover.includes("query") || leftover.includes("more");
  const wantStar = leftover.includes("star");
  const wantDest =
    destCommand && (tail.dest || leftover.includes("dest") || leftover.includes("destName"));

  if (!tail.dest && filter) {
    for (const option of COMMAND_FILTER_OPTIONS) {
      if (option.id === "star" && !wantStar) continue;
      if (option.id === "exclude") {
        if (needle !== "" && needle !== "-") continue;
      } else if (needle !== "" && !option.insert.toLowerCase().startsWith(needle)) {
        continue;
      }
      suggestions.push(option);
    }
  }

  if (wantDest) {
    if (!tail.dest && needle === "") {
      suggestions.push({
        id: "dest-sep",
        insert: "-- ",
        label: "--",
        hint: command.name === "space" ? "name the space" : "name the folder",
      });
    }
    const destNames = command.name === "space" ? names.spaces : names.folders;
    const destOptions = nameOptions(
      destNames,
      tail.dest ? tail.partial : needle,
      command.name === "space" ? "space" : "folder",
    );
    if (
      destOptions.length !== 1 ||
      destOptions[0] === undefined ||
      destOptions[0].label.toLowerCase() !== needle
    ) {
      suggestions.push(...destOptions);
    }
  }

  if (suggestions.length === 0) return null;
  return { start: tail.start, partial: tail.partial, suggestions };
}

export function applyCommandOption(
  query: string,
  completion: CommandOptionCompletion,
  insert: string,
): string {
  const prefix = query.slice(0, completion.start);
  const pad = prefix === "" || /[\s,]$/.test(prefix) || insert.startsWith(",") ? "" : " ";
  const token = insert === "*" ? "* " : insert;
  return `${prefix}${pad}${token}`;
}

const IGNORES_ESSENTIALS: ReadonlySet<SearchCommandName> = new Set([
  "open",
  "close",
  "delete",
  "group",
  "space",
]);

const RESKINS_TAB_PANE: ReadonlySet<SearchCommandName> = new Set([
  "close",
  "delete",
  "group",
  "space",
  "dedupe",
]);

/** Essentials stay out of open, close, delete, group, and space. */
export function commandIgnoresEssentials(name: SearchCommandName): boolean {
  return IGNORES_ESSENTIALS.has(name);
}

/** Flatten folders, hide spaces, and retitle the Tabs pane. */
export function commandReskinsTabPane(name: SearchCommandName): boolean {
  return RESKINS_TAB_PANE.has(name);
}

function andList(items: readonly string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function unquoteDisplay(value: string): string {
  return value.replace(/^"|"$/g, "").trim();
}

function displayOperatorValue(query: string, key: string): string | undefined {
  const match = new RegExp(`(?:^|\\s)${key}:((?:"[^"]*"?|[^\\s]*))`, "i").exec(query);
  const raw = match?.[1];
  if (raw === undefined) return undefined;
  const value = unquoteDisplay(raw);
  return value === "" ? undefined : value;
}

function displayWords(rest: string): { include: string[]; exclude: string[] } {
  const include: string[] = [];
  const exclude: string[] = [];
  for (const token of rest.trim().split(/\s+/).filter(Boolean)) {
    if (token === "-") continue;
    if (token.startsWith("-")) {
      const word = token.slice(1);
      if (word) exclude.push(word);
      continue;
    }
    include.push(token);
  }
  return { include, exclude };
}

const IS_CLAUSE: Record<IsOperatorValue, { tab: string; pages: string }> = {
  essential: { tab: "is essential", pages: "are essential" },
  pinned: { tab: "is pinned", pages: "are pinned" },
  todo: { tab: "is marked todo", pages: "are marked todo" },
  timer: { tab: "has a timer", pages: "have a timer" },
};

function operatorClauses(query: string, operators: QueryOperators, pages: boolean): string[] {
  const clauses: string[] = [];
  const folder = displayOperatorValue(query, "in") ?? operators.folder;
  if (folder) clauses.push(pages ? `are in the ${folder} folder` : `is in the ${folder} folder`);
  const space = displayOperatorValue(query, "space") ?? operators.space;
  if (space) clauses.push(pages ? `are in the ${space} space` : `is in the ${space} space`);
  if (operators.status === "none") {
    clauses.push(pages ? "have no status color" : "has no status color");
  } else if (operators.status !== undefined) {
    clauses.push(pages ? `are marked ${operators.status}` : `is marked ${operators.status}`);
  }
  if (operators.timer === "off") {
    clauses.push(pages ? "have no timer" : "has no timer");
  } else if (operators.timer === "on") {
    clauses.push(pages ? "have a timer" : "has a timer");
  }
  for (const flag of operators.is) {
    const clause = IS_CLAUSE[flag];
    clauses.push(pages ? clause.pages : clause.tab);
  }
  if (operators.ref) {
    const kind = operators.ref.sigil === "!" ? "request" : "issue";
    clauses.push(`${pages ? "are" : "is"} ${kind} ${operators.ref.sigil}${operators.ref.id}`);
  }
  return clauses;
}

/** Relative clause after "tab that" / "pages that": contains, excludes, folder, … */
function describeFilter(rest: string, pages = false): string | null {
  if (rest === "") return null;
  const parsed = parseQueryOperators(rest);
  const tags = parseTagQuery(parsed.rest);
  const { include, exclude } = displayWords(tags.rest);
  const clauses: string[] = [];
  if (include.length > 0) {
    clauses.push(`${pages ? "contain" : "contains"} ${andList(include)}`);
  }
  if (exclude.length > 0) {
    clauses.push(`${pages ? "do not contain" : "does not contain"} ${andList(exclude)}`);
  }
  clauses.push(...operatorClauses(rest, parsed.operators, pages));
  if (tags.names.length > 0) {
    clauses.push(`${pages ? "are tagged" : "is tagged"} ${andList(tags.names)}`);
  }
  return clauses.length === 0 ? null : clauses.join(" and ");
}

function tabTarget(all: boolean, rest: string): string {
  const that = describeFilter(rest);
  if (all) {
    return that === null ? "every matching tab" : `every tab that ${that}`;
  }
  return that === null ? "the selected tab" : `the selected tab that ${that}`;
}

const MINUTE = 60_000;

/** Ways to say when, shared by the timer and alarm usage lines. */
const WHEN_EXAMPLES = "20m · 3pm · tomorrow at 9am · every 30m · every weekday at 9am";

/** "in 20 minutes · Mon 10:10 AM", or "every 30 minutes, first Mon 10:10 AM". */
function describeSchedule(schedule: TimerSchedule, now: Date): string {
  const end = formatTimerEndShort(schedule.endAt);
  if (schedule.repeat !== undefined) {
    return `${formatTimerRepeat(schedule.repeat)}, first ${end}`;
  }
  // Rounded to the minute so the line does not tick while typing.
  const remaining = Math.max(
    MINUTE,
    Math.round((schedule.endAt - now.getTime()) / MINUTE) * MINUTE,
  );
  return `in ${formatHumanDuration(remaining)} · ${end}`;
}

function timerSummary(arg: string, target: string, now: Date): string {
  if (arg === "") return `Set a timer on ${target}. Type when, e.g.\n${WHEN_EXAMPLES}`;
  const schedule = parseTimerSchedule(arg, now);
  if (schedule === null) return `“${arg}” is not a time yet. Try\n${WHEN_EXAMPLES}`;
  return `This will set a timer on ${target}, ${describeSchedule(schedule, now)}.`;
}

function alarmSummary(arg: string, now: Date): string {
  if (arg === "") {
    return [
      "A timer with no tab. Type what it is for and when, in plain words:",
      "call Sam in 20m · standup tomorrow at 9am",
      "stretch every 30m · review every weekday at 9am",
    ].join("\n");
  }
  const phrase = parseTodoPhrase(arg, now);
  if (phrase === null) return "Add what it is for, e.g. “tea in 20m”.";
  if (phrase.endAt === undefined) {
    return `Add when, e.g. “${phrase.title} in 20m” or “${phrase.title} every 30m”.`;
  }
  const when = describeSchedule({ endAt: phrase.endAt, repeat: phrase.repeat }, now);
  return `This will create a tabless timer “${phrase.title}”, ${when}.`;
}

function intoDest(arg: string): string {
  const dest = splitCommandDest(arg);
  return dest === null ? "" : ` into ${dest.name}`;
}

function withDest(title: string, arg: string): string {
  const dest = splitCommandDest(arg);
  return dest === null ? title : `${title} · ${dest.name}`;
}

/** Plain-language summary of what Shift+Enter will do with the typed command. */
export function commandActionSummary(query: string, now = new Date()): string | null {
  const { rest, command } = parseSearchCommand(query);
  if (command === null) return null;
  if (command.invalid) return "A second * is not allowed.";

  const target = tabTarget(command.all, rest);
  switch (command.name) {
    case "close":
      return `This will close ${target}.`;
    case "delete":
      return `This will delete ${target}.`;
    case "open":
      return command.all ? `This will open ${target}.` : `This will switch to ${target}.`;
    case "reload":
      return `This will reload ${target}.`;
    case "todo":
      return `This will mark ${target} as todo.`;
    case "done":
      return `This will clear the todo on ${target}.`;
    case "timer":
      return timerSummary(command.arg, target, now);
    case "alarm":
      return alarmSummary(command.arg, now);
    case "group":
      return `This will group ${target}${intoDest(command.arg)}.`;
    case "space":
      return `This will move ${target}${intoDest(command.arg)}.`;
    case "dedupe": {
      const that = describeFilter(rest, true);
      return that === null
        ? "This will delete extra copies of the same page."
        : `This will delete extra copies of pages that ${that}.`;
    }
    case "fold":
      return "This will collapse folders.";
    case "unfold":
      return "This will expand folders.";
    case "clear-todos":
      return "This will clear every todo.";
  }
}

/** Overlay pane title while a close/move command is typed. */
export function commandPaneTitle(command: SearchCommand): string | null {
  switch (command.name) {
    case "close":
      return "To close";
    case "delete":
    case "dedupe":
      return "To delete";
    case "group":
      return withDest("To group", command.arg);
    case "space":
      return withDest("To move", command.arg);
    default:
      return null;
  }
}
