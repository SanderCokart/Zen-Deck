/** A `>` term in the search field: run this on the current matches. */
export const SEARCH_COMMAND_NAMES = [
  "close",
  "todo",
  "done",
  "timer",
  "fold",
  "unfold",
  "clear-todos",
  "dedupe",
] as const;

export type SearchCommandName = (typeof SEARCH_COMMAND_NAMES)[number];

export interface SearchCommand {
  name: SearchCommandName;
  arg: string;
}

const NAME_PATTERN = SEARCH_COMMAND_NAMES.join("|");
const LEADING_RE = new RegExp(`^>(${NAME_PATTERN})(?:\\s+(.*))?$`, "i");
const TRAILING_RE = new RegExp(`(?:^|\\s)>(${NAME_PATTERN})(?:\\s+(\\S(?:.*\\S)?))?$`, "i");
const TRAILING_PARTIAL_RE = /(?:^|\s)>([a-z-]*)$/i;

function asName(value: string): SearchCommandName | undefined {
  const key = value.toLowerCase();
  return SEARCH_COMMAND_NAMES.find((name) => name === key);
}

function splitLeading(name: SearchCommandName, after: string): { rest: string; arg: string } {
  const arg = after.trim();
  if (name === "timer") return { rest: "", arg };
  return { rest: arg, arg: "" };
}

/** Pulls a `>` command off the start or the end of the query. Leading wins. */
export function parseSearchCommand(query: string): { rest: string; command: SearchCommand | null } {
  const trimmed = query.trim();
  const leading = LEADING_RE.exec(trimmed);
  if (leading) {
    const name = asName(leading[1] ?? "");
    if (name) {
      const split = splitLeading(name, leading[2] ?? "");
      return { rest: split.rest, command: { name, arg: split.arg } };
    }
  }
  const trailing = TRAILING_RE.exec(trimmed);
  if (trailing && trailing.index !== undefined) {
    const name = asName(trailing[1] ?? "");
    if (name) {
      const rest = trimmed.slice(0, trailing.index).trim();
      return { rest, command: { name, arg: (trailing[2] ?? "").trim() } };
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
  const spacer = name === "timer" ? " " : "";
  return `${query.slice(0, completion.start)}${name}${spacer}`;
}

export function commandNeedsConfirm(name: SearchCommandName, count: number): boolean {
  if (count <= 1) return false;
  return name === "close" || name === "dedupe" || name === "clear-todos";
}
