import { parseForgeUrl, relatedIssueIdFromLabel } from "@/features/forge/model/forge-label";
import type { TabInfo } from "@/shared/types";

/**
 * A `ref:` query term: `ref:#12` is issue 12 (or a GitHub PR 12), `ref:!7` is
 * GitLab merge request 7. A bare number reads as `#`.
 */
export interface ForgeRefFilter {
  sigil: "#" | "!";
  id: string;
}

/** Reads the value after `ref:`; anything but `#12`, `!12` or `12` is no filter. */
export function parseForgeRefFilter(value: string): ForgeRefFilter | undefined {
  const match = /^([#!]?)(\d+)$/.exec(value.trim());
  if (!match?.[2]) return undefined;
  return { sigil: match[1] === "!" ? "!" : "#", id: match[2] };
}

export function formatForgeRefFilter(filter: ForgeRefFilter): string {
  return `ref:${filter.sigil}${filter.id}`;
}

function tabLabel(tab: TabInfo): string {
  return tab.customLabel?.trim() || tab.title || "";
}

/** `#12` standing alone in a title, not as part of `#123`. */
function titleMentionsIssue(title: string, id: string): boolean {
  return new RegExp(`#${id}(?!\\d)`).test(title);
}

/**
 * The tabs a `ref:` term keeps, strictly: for `#12` the issue (or PR) numbered
 * 12 and every request that belongs to it (its label names issue 12, or its
 * title says `#12`); for `!7` merge request 7 and the issue it belongs to. So
 * right-clicking a number lists an issue together with its requests.
 */
export function forgeRefTabs(tabs: readonly TabInfo[], filter: ForgeRefFilter): Set<TabInfo> {
  const forgeTabs = tabs.flatMap((tab) => {
    const ref = parseForgeUrl(tab.url);
    return ref ? [{ tab, ref, label: tabLabel(tab) }] : [];
  });
  const kept = new Set<TabInfo>();
  if (filter.sigil === "!") {
    const issueIds = new Set<string>();
    for (const { tab, ref, label } of forgeTabs) {
      if (ref.kind !== "merge_request" || ref.id !== filter.id) continue;
      kept.add(tab);
      const issueId = relatedIssueIdFromLabel(label, ref.id);
      if (issueId) issueIds.add(issueId);
    }
    for (const { tab, ref } of forgeTabs) {
      if (ref.kind === "issue" && issueIds.has(ref.id)) kept.add(tab);
    }
    return kept;
  }
  for (const { tab, ref, label } of forgeTabs) {
    if (ref.kind !== "merge_request" && ref.id === filter.id) {
      kept.add(tab);
    } else if (
      ref.kind !== "issue" &&
      (relatedIssueIdFromLabel(label, ref.id) === filter.id || titleMentionsIssue(label, filter.id))
    ) {
      kept.add(tab);
    }
  }
  return kept;
}
