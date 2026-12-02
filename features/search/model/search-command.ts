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
export function remainingCommandHint(
  query: string,
  completingName?: SearchCommandName,
): string {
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
  const tokens = leftoverSyntax(command, textAfterCommandName(query, command.name));
  if (tokens.length === 0) return "";
  const hint = formatTokens(tokens);
  return query.endsWith(" ") || query.endsWith(",") ? hint : ` ${hint}`;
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

function tabTarget(all: boolean, rest: string): string {
  if (all) {
    return rest === "" ? "every matching tab" : `every tab that contains ${rest}`;
  }
  return rest === "" ? "the selected tab" : `the selected tab matching ${rest}`;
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
      return `This will switch to ${target}.`;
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
    case "dedupe":
      return rest === ""
        ? "This will delete extra copies of the same page."
        : `This will delete extra copies of pages matching ${rest}.`;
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
