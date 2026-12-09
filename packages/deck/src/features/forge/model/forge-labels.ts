import * as v from "valibot";
import { parseForgeUrl, type ForgeRef } from "./forge-label";
import { forgeLabelSchema } from "../../../shared/messaging/protocol";
import type { TabInfo } from "../../../shared/types";

export type ForgeLabel = v.InferOutput<typeof forgeLabelSchema>;

/**
 * GitHub/GitLab labels read off issue and request pages. The URL does not
 * carry them, so they are remembered per issue or request, across restarts.
 */
export const FORGE_LABELS_STORAGE_KEY = "forgeLabels";

/** The oldest remembered entries are dropped beyond this many. */
export const MAX_REMEMBERED_LABEL_SETS = 1000;

/** A page lists at most this many; the rest are noise for a row. */
const MAX_LABELS_PER_ENTRY = 20;

const storedLabelsSchema = v.object({
  labels: v.array(forgeLabelSchema),
  savedAt: v.number(),
});

export type StoredForgeLabels = Record<string, v.InferOutput<typeof storedLabelsSchema>>;

/** Identifies an issue, MR or PR whatever its URL's tab, query or fragment. */
export function forgeEntryKey(ref: ForgeRef): string {
  return `${ref.host}/${ref.projectPath}/${ref.kind}/${ref.id}`;
}

export function forgeEntryKeyForUrl(url: string | undefined): string | undefined {
  const ref = url ? parseForgeUrl(url) : null;
  return ref ? forgeEntryKey(ref) : undefined;
}

/**
 * Cleans the labels a page lists: trimmed, whitespace collapsed, empty and
 * repeated names dropped, order kept.
 */
export function normalizeForgeLabels(labels: readonly ForgeLabel[]): ForgeLabel[] {
  const seen = new Set<string>();
  const out: ForgeLabel[] = [];
  for (const label of labels) {
    const name = label.name.replace(/\s+/g, " ").trim();
    if (!name || name.length > 100 || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const color = label.color?.trim();
    out.push(color && isSafeCssColor(color) ? { name, color } : { name });
    if (out.length >= MAX_LABELS_PER_ENTRY) break;
  }
  return out;
}

/** Only plain colour values, since the colour ends up in a style attribute. */
export function isSafeCssColor(color: string): boolean {
  return /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\)|hsla?\([\d\s.,%/deg]+\))$/i.test(color);
}

export function parseStoredForgeLabels(value: unknown): StoredForgeLabels {
  if (!value || typeof value !== "object") {
    return {};
  }
  const stored: StoredForgeLabels = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const parsed = v.safeParse(storedLabelsSchema, entry);
    if (parsed.success) {
      stored[key] = parsed.output;
    }
  }
  return stored;
}

function sameLabels(first: readonly ForgeLabel[], second: readonly ForgeLabel[]): boolean {
  return (
    first.length === second.length &&
    first.every((label, i) => label.name === second[i]?.name && label.color === second[i]?.color)
  );
}

/**
 * The record with `key` set to `labels`, or undefined when it already was, so
 * reloading a page does not write storage (and refresh every UI) each time.
 */
export function rememberForgeLabels(
  stored: StoredForgeLabels,
  key: string,
  labels: readonly ForgeLabel[],
  now: number,
): StoredForgeLabels | undefined {
  const clean = normalizeForgeLabels(labels);
  const current = stored[key];
  if (current && sameLabels(current.labels, clean)) {
    return undefined;
  }
  const next = { ...stored, [key]: { labels: clean, savedAt: now } };
  const keys = Object.keys(next);
  if (keys.length <= MAX_REMEMBERED_LABEL_SETS) {
    return next;
  }
  const kept = keys
    .sort((first, second) => next[second]!.savedAt - next[first]!.savedAt)
    .slice(0, MAX_REMEMBERED_LABEL_SETS);
  return Object.fromEntries(kept.map((keptKey) => [keptKey, next[keptKey]!]));
}

/** Gives each issue/MR/PR tab the labels remembered for it. */
export function mergeTabForgeLabels(tabs: TabInfo[], stored: StoredForgeLabels): TabInfo[] {
  return tabs.map((tab) => {
    const key = forgeEntryKeyForUrl(tab.url);
    const labels = key === undefined ? undefined : stored[key]?.labels;
    return labels?.length ? { ...tab, forgeLabels: labels } : tab;
  });
}
