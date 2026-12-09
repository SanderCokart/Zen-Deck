import { filterTags, type TagDefinition } from "./tags";
import { uniqueTagNames } from "./searchable-tags";

/**
 * The `tag:` search term. `tag:work` keeps issue and request tabs that carry the
 * Work tag; `tag:work,urgent` chains names, keeping tabs that have all of them. A
 * name with spaces is quoted (`tag:"my tag"`). Names match in any case, exactly
 * when a tag has the name, otherwise by prefix, so the list follows typing.
 */
export const TAG_QUERY_PREFIX = "tag:";

/** `tag:` at the start of a word, then a run of quoted or unquoted, comma-separated names. */
const TAG_TERM_RE = /(^|\s)tag:((?:"[^"]*"?|[^\s",])*(?:,(?:"[^"]*"?|[^\s",])*)*)/gi;

function splitNames(value: string): string[] {
  const names: string[] = [];
  for (const part of value.match(/"[^"]*"?|[^,]+/g) ?? []) {
    const name = part.replace(/^"|"$/g, "").trim();
    if (name !== "") names.push(name);
  }
  return names;
}

/** The query without its `tag:` terms, and the names those terms list. */
export function parseTagQuery(query: string): { rest: string; names: string[] } {
  const names: string[] = [];
  const rest = query.replace(TAG_TERM_RE, (_match, lead: string, value: string) => {
    names.push(...splitNames(value));
    return lead;
  });
  return { rest: rest.trim().replace(/\s+/g, " "), names };
}

/**
 * One group of tag IDs per name, or null when there are no names (no filter).
 * A name selects every tag with that exact name (a custom tag and a forge
 * label can share one), or else every tag it prefixes;
 * an empty group means the name matched no tag, so nothing is kept.
 */
export function resolveTagFilter(
  tags: readonly TagDefinition[],
  names: readonly string[],
): ReadonlySet<string>[] | null {
  if (names.length === 0) return null;
  return names.map((name) => {
    const key = name.toLowerCase();
    const exact = tags.filter((tag) => tag.name.toLowerCase() === key);
    if (exact.length) return new Set(exact.map((tag) => tag.id));
    return new Set(
      tags.filter((tag) => tag.name.toLowerCase().startsWith(key)).map((tag) => tag.id),
    );
  });
}

/** Whether a tab with these tag IDs passes the filter: it has a tag from every group. */
export function tabMatchesTagFilter(
  tabTagIds: readonly string[] | undefined,
  filter: readonly ReadonlySet<string>[],
): boolean {
  return filter.every((group) => tabTagIds?.some((id) => group.has(id)) ?? false);
}

function quoteName(name: string): string {
  return /[\s,"]/.test(name) ? `"${name.replace(/"/g, "")}"` : name;
}

/**
 * The query with `name` added to its `tag:` term, or a new term at the end.
 * A name already listed, in any case, leaves the query as it is.
 */
export function addTagToQuery(query: string, name: string): string {
  const { names } = parseTagQuery(query);
  if (names.some((listed) => listed.toLowerCase() === name.toLowerCase())) return query;
  const quoted = quoteName(name);
  let chained = false;
  const next = query.replace(TAG_TERM_RE, (match, lead: string, value: string) => {
    if (chained) return match;
    chained = true;
    const base = value.replace(/,+$/, "");
    return `${lead}${TAG_QUERY_PREFIX}${base === "" ? "" : `${base},`}${quoted}`;
  });
  if (chained) return next;
  const trimmed = query.trimEnd();
  return `${trimmed}${trimmed === "" ? "" : " "}${TAG_QUERY_PREFIX}${quoted}`;
}

export interface TagQueryCompletion {
  /** Where the name being typed starts in the query. */
  start: number;
  /** What has been typed of it so far, without a leading quote. */
  partial: string;
  suggestions: TagDefinition[];
}

/** The `tag:` term the query ends in: the prefix, then names, the last one being typed. */
const TRAILING_TERM_RE = /(?:^|\s)tag:((?:(?:"[^"]*"|[^\s",]*),)*)("?[^\s",]*|"[^"]*)$/i;

/**
 * Tags to suggest while the query ends inside a `tag:` term: those matching the
 * name being typed, minus the ones the term already lists. Null outside a term.
 */
export function tagQueryCompletion(
  query: string,
  tags: readonly TagDefinition[],
): TagQueryCompletion | null {
  const match = TRAILING_TERM_RE.exec(query);
  if (!match) return null;
  const typed = match[2] ?? "";
  const listed = new Set(splitNames(match[1] ?? "").map((name) => name.toLowerCase()));
  const partial = typed.replace(/^"/, "");
  const suggestions = uniqueTagNames(filterTags(tags, partial)).filter(
    (tag) => !listed.has(tag.name.toLowerCase()),
  );
  return { start: query.length - typed.length, partial, suggestions };
}

/** The query with the typed name replaced by `tag`'s, quoted when it needs to be. */
export function applyTagCompletion(
  query: string,
  completion: TagQueryCompletion,
  tag: TagDefinition,
): string {
  return `${query.slice(0, completion.start)}${quoteName(tag.name)}`;
}
