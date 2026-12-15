import * as v from "valibot";
import type { ForgeKindFilter } from "./forge-filter";
import {
  forgeBranchFolderName,
  forgeRequestsFolderName,
  forgeUnmatchedRequestsFolderName,
  issueGroupFolderName,
  relatedIssueIdFromLabel,
  type ForgeIssueEntry,
} from "./forge-label";
import type { ForgeIssueProjectGroup, ForgeIssueProviderGroup } from "../../search/model/ranking";

/** The groups that were collapsed, by key; disposable UI state. */
export type ForgeCollapsedSet = ReadonlySet<string>;

const FORGE_COLLAPSED_STORAGE_KEY = "forgeCollapsedGroups";

/**
 * Where each All / Issues / Requests view keeps its collapsed groups. They are
 * independent, so collapsing everything under All leaves Issues and Requests
 * open, and switching back to All finds it as it was.
 */
export const FORGE_COLLAPSED_STORAGE_KEYS: Record<ForgeKindFilter, string> = {
  all: FORGE_COLLAPSED_STORAGE_KEY,
  issues: `${FORGE_COLLAPSED_STORAGE_KEY}:issues`,
  requests: `${FORGE_COLLAPSED_STORAGE_KEY}:requests`,
};

/** Enough for any real workspace; older keys fall off the front. */
export const MAX_COLLAPSED_GROUPS = 200;

/** The navigator grouping preference (by issue vs by branch), stored as a boolean. */
export const FORGE_GROUP_BY_ISSUE_KEY = "forgeGroupByIssue";

const collapsedGroupsSchema = v.fallback(v.array(v.string()), []);

/** Whatever storage holds, as a list of keys; anything unreadable is "nothing collapsed". */
export function parseCollapsedGroups(value: unknown): string[] {
  return v.parse(collapsedGroupsSchema, value).slice(-MAX_COLLAPSED_GROUPS);
}

export function forgeProjectKey(platform: string, projectLabel: string): string {
  return `project:${platform}:${projectLabel}`;
}

export function forgeIssuesKey(platform: string, projectLabel: string): string {
  return `issues:${platform}:${projectLabel}`;
}

/** The Todos folder at the top of All on a stacked overlay. */
export const FORGE_TODOS_GROUP_KEY = "todos";

export function forgeUnmatchedRequestsKey(platform: string, projectLabel: string): string {
  return `requests:${platform}:${projectLabel}`;
}

export function forgeIssueGroupKey(platform: string, projectLabel: string, refId: string): string {
  return `issue:${platform}:${projectLabel}:${refId}`;
}

/** One collapsible section of a project in the navigator. */
export type ForgeProjectSection = {
  key: string;
  label: string;
  chip?: string;
  entries: ForgeIssueEntry[];
};

/**
 * A project's sections in navigator order. Tree mode: Issues, then one
 * folder per target branch. By-issue mode: unmatched issues, unmatched
 * requests, then one collapsible section per issue with its matching
 * requests (the issue first).
 */
export function forgeProjectSections(
  platform: ForgeIssueProviderGroup["platform"],
  project: ForgeIssueProjectGroup,
  groupByIssue = false,
): ForgeProjectSection[] {
  if (!groupByIssue) {
    return [
      ...(project.issues.length > 0
        ? [
            {
              key: forgeIssuesKey(platform, project.projectLabel),
              label: "Issues",
              entries: project.issues,
            },
          ]
        : []),
      ...project.branches.map((branch) => ({
        key: forgeBranchKey(platform, project.projectLabel, branch.targetBranch),
        label: forgeRequestsFolderName(platform),
        chip: branch.targetBranch ? `→ ${branch.targetBranch}` : forgeBranchFolderName(),
        entries: branch.requests,
      })),
    ];
  }
  const requestsByIssue = new Map<string, ForgeIssueEntry[]>();
  const placed = new Set<ForgeIssueEntry>();
  for (const branch of project.branches) {
    for (const request of branch.requests) {
      const related = relatedIssueIdFromLabel(request.tab.customLabel, request.ref.id);
      const issue = related ? project.issues.find((entry) => entry.ref.id === related) : undefined;
      if (!related || !issue) continue;
      const list = requestsByIssue.get(related) ?? [];
      list.push(request);
      requestsByIssue.set(related, list);
      placed.add(request);
    }
  }
  const unmatchedIssues = project.issues.filter((issue) => !requestsByIssue.has(issue.ref.id));
  const unmatchedRequests = project.branches.flatMap((branch) =>
    branch.requests.filter((request) => !placed.has(request)),
  );
  return [
    ...(unmatchedIssues.length > 0
      ? [
          {
            key: forgeIssuesKey(platform, project.projectLabel),
            label: "Issues",
            entries: unmatchedIssues,
          },
        ]
      : []),
    ...(unmatchedRequests.length > 0
      ? [
          {
            key: forgeUnmatchedRequestsKey(platform, project.projectLabel),
            label: forgeUnmatchedRequestsFolderName(platform),
            entries: unmatchedRequests,
          },
        ]
      : []),
    ...project.issues
      .filter((issue) => requestsByIssue.has(issue.ref.id))
      .map((issue) => ({
        key: forgeIssueGroupKey(platform, project.projectLabel, issue.ref.id),
        label: issueGroupFolderName(issue.ref.id, issue),
        entries: [issue, ...(requestsByIssue.get(issue.ref.id) ?? [])],
      })),
  ];
}

/** Every project and section key, in the order the tree draws them. */
export function forgeTreeKeys(
  providers: readonly ForgeIssueProviderGroup[],
  includeTodos = false,
  groupByIssue = false,
): string[] {
  const keys: string[] = includeTodos ? [FORGE_TODOS_GROUP_KEY] : [];
  for (const provider of providers) {
    for (const project of provider.projects) {
      keys.push(forgeProjectKey(provider.platform, project.projectLabel));
      for (const section of forgeProjectSections(provider.platform, project, groupByIssue)) {
        keys.push(section.key);
      }
    }
  }
  return keys;
}

export function forgeBranchKey(
  platform: string,
  projectLabel: string,
  targetBranch: string | undefined,
): string {
  return `branch:${platform}:${projectLabel}:${targetBranch ?? "?"}`;
}

/** Every key an entry sits under, outermost first: project, then Issues or its branch. */
export function forgeGroupKeys(entry: ForgeIssueEntry): {
  project: string;
  folder: string;
} {
  const { platform } = entry.ref;
  return {
    project: forgeProjectKey(platform, entry.projectLabel),
    folder:
      entry.ref.kind === "issue"
        ? forgeIssuesKey(platform, entry.projectLabel)
        : forgeBranchKey(platform, entry.projectLabel, entry.targetBranch),
  };
}

/** The tab the overlay was opened over; a collapsed group still shows its entry. */
export function isCurrentForgeEntry(entry: ForgeIssueEntry): boolean {
  return entry.tab.active === true;
}

/** A closed group's entries: only the current one, which stays in view. */
export function collapsedForgeEntries(
  entries: readonly ForgeIssueEntry[],
  closed: boolean,
): readonly ForgeIssueEntry[] {
  return closed ? entries.filter(isCurrentForgeEntry) : entries;
}

function projectEntries(
  platform: ForgeIssueProviderGroup["platform"],
  project: ForgeIssueProjectGroup,
  collapsed: ForgeCollapsedSet,
  groupByIssue = false,
): ForgeIssueEntry[] {
  const projectClosed = collapsed.has(forgeProjectKey(platform, project.projectLabel));
  const sections = forgeProjectSections(platform, project, groupByIssue);
  // Closed at either level, a group still shows the current entry, and only it.
  return sections.flatMap((section) =>
    collapsedForgeEntries(section.entries, projectClosed || collapsed.has(section.key)),
  );
}

/** The section key `entry` sits under in the current grouping. */
export function forgeFolderKeyFor(
  entry: ForgeIssueEntry,
  providers: readonly ForgeIssueProviderGroup[],
  groupByIssue = false,
): string {
  if (!groupByIssue) return forgeGroupKeys(entry).folder;
  for (const provider of providers) {
    if (provider.platform !== entry.ref.platform) continue;
    for (const project of provider.projects) {
      if (project.projectLabel !== entry.projectLabel) continue;
      const section = forgeProjectSections(provider.platform, project, true).find((candidate) =>
        candidate.entries.includes(entry),
      );
      if (section) return section.key;
    }
  }
  return forgeGroupKeys(entry).folder;
}

/**
 * The entries a user can see, in the navigator's order: collapsed projects,
 * Issues folders and branch folders contribute only the current entry. Takes the grouped
 * entries so this file needs only the types of `ranking.ts`, which calls it.
 */
/**
 * Groups a `#` or `!` query needs open: the project, and the Issues or
 * request folders of that kind. Stored collapse is left as it was.
 */
export function openedForgeCollapsed(
  collapsed: ForgeCollapsedSet,
  kind: ForgeKindFilter | undefined,
): ForgeCollapsedSet {
  if (!kind) {
    return collapsed;
  }
  const next = new Set<string>();
  for (const key of collapsed) {
    if (key.startsWith("project:")) continue;
    if (
      kind === "all" ||
      (kind === "issues" && (key.startsWith("issues:") || key.startsWith("issue:")))
    ) {
      continue;
    }
    if (
      kind === "requests" &&
      (key.startsWith("branch:") || key.startsWith("requests:") || key.startsWith("issue:"))
    ) {
      continue;
    }
    next.add(key);
  }
  return next;
}

export function visibleForgeEntries(
  providers: readonly ForgeIssueProviderGroup[],
  collapsed: ForgeCollapsedSet,
  groupByIssue = false,
): ForgeIssueEntry[] {
  return providers.flatMap((provider) =>
    provider.projects.flatMap((project) =>
      projectEntries(provider.platform, project, collapsed, groupByIssue),
    ),
  );
}

/**
 * Toggles `key` in `collapsed`, returning the new array for storage. The oldest
 * keys are dropped past {@link MAX_COLLAPSED_GROUPS}.
 */
export function toggleCollapsedKey(collapsed: readonly string[], key: string): string[] {
  const next = collapsed.includes(key)
    ? collapsed.filter((item) => item !== key)
    : [...collapsed, key];
  return next.slice(-MAX_COLLAPSED_GROUPS);
}

/**
 * The group a Left key collapses for `entry`: its folder, or, when that is
 * already collapsed, its project. Undefined when both are collapsed.
 */
export function groupToCollapse(
  entry: ForgeIssueEntry,
  collapsed: ForgeCollapsedSet,
  folderKey?: string,
): string | undefined {
  const { project, folder } = forgeGroupKeys(entry);
  const section = folderKey ?? folder;
  if (!collapsed.has(section)) return section;
  return collapsed.has(project) ? undefined : project;
}

/**
 * The group a Right key expands for `entry`: the outermost collapsed one, so a
 * collapsed project opens before the folder inside it.
 */
export function groupToExpand(
  entry: ForgeIssueEntry,
  collapsed: ForgeCollapsedSet,
  folderKey?: string,
): string | undefined {
  const { project, folder } = forgeGroupKeys(entry);
  const section = folderKey ?? folder;
  if (collapsed.has(project)) return project;
  return collapsed.has(section) ? section : undefined;
}

/**
 * The collapsed group nearest to the visible entry at `anchor`, for a key that
 * opens it again. Only groups a user can see count: a collapsed folder inside
 * a collapsed project is not one. A group just after the entry beats one just
 * before it.
 */
export function nearestCollapsedGroup(
  providers: readonly ForgeIssueProviderGroup[],
  collapsed: ForgeCollapsedSet,
  anchor: number,
  groupByIssue = false,
): string | undefined {
  /** Each group with the number of visible entries that come before it. */
  const slots: { key: string; before: number }[] = [];
  let visible = 0;
  for (const provider of providers) {
    for (const project of provider.projects) {
      const projectKey = forgeProjectKey(provider.platform, project.projectLabel);
      if (collapsed.has(projectKey)) {
        slots.push({ key: projectKey, before: visible });
        continue;
      }
      const sections = forgeProjectSections(provider.platform, project, groupByIssue);
      for (const section of sections) {
        if (section.entries.length === 0) continue;
        if (collapsed.has(section.key)) slots.push({ key: section.key, before: visible });
        else visible += section.entries.length;
      }
    }
  }

  const position = Math.max(0, anchor);
  let best: { key: string; distance: number } | undefined;
  for (const slot of slots) {
    // A group above the entry is one step away when it sits right above it.
    const distance = slot.before <= position ? position - slot.before + 1 : slot.before - position;
    if (
      !best ||
      distance < best.distance ||
      (distance === best.distance && slot.before > position)
    ) {
      best = { key: slot.key, distance };
    }
  }
  return best?.key;
}
