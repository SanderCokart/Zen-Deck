import {
  groupForgeIssueEntries,
  type ForgeIssueProjectGroup,
} from "../../search/model/ranking";
import {
  forgeRowParts,
  parseForgeUrl,
  relatedIssueIdFromLabel,
  forgeBranchFolderName,
  forgeRequestsFolderName,
  forgeUnmatchedRequestsFolderName,
  type ForgeIssueEntry,
  type ForgePlatform,
} from "./forge-label";
import { ticketNumbersIn } from "./ticket-number";
import type { ZenFolderInfo } from "../../../shared/messaging/bridge-protocol";
import { pluralize } from "../../../shared/text";
import {
  isEssentialTab,
  tabBrowserId,
  tabBrowserIds,
  type ForgeOrganizeMode,
  type TabInfo,
} from "../../../shared/types";

export const FORGE_ORGANIZE_MODES = [
  "tree",
  "byIssue",
] as const satisfies readonly ForgeOrganizeMode[];
export type { ForgeOrganizeMode };

/** A folder to create (or reuse) and the tabs that belong directly in it. */
export interface ForgeFolderPlan {
  name: string;
  spaceId?: string;
  tabIds: number[];
  children: ForgeFolderPlan[];
}

export function movableForgeTabId(tab: ForgeIssueEntry["tab"]): number | undefined {
  if (isEssentialTab(tab)) {
    return undefined;
  }
  return tabBrowserId(tab);
}

export function countMovableForgeTabs(entries: readonly ForgeIssueEntry[]): number {
  let count = 0;
  for (const entry of entries) {
    if (movableForgeTabId(entry.tab) !== undefined) {
      count += 1;
    }
  }
  return count;
}

export function organizeForgeConfirmMessage(mode: ForgeOrganizeMode, tabCount: number): string {
  const tabs = pluralize(tabCount, "tab");
  if (mode === "pin") {
    return `Pin ${tabs} to the strip?`;
  }
  if (mode === "byIssue") {
    return `Group issues with their MRs/PRs and move ${tabs} into folders?`;
  }
  return `Create folders matching this list and move ${tabs} into them?`;
}

/** Bookmark folder that owns every Chrome Deck stash. */
export const CHROME_DECK_BOOKMARK_ROOT_TITLE = "Chrome Deck";

export type ForgeBookmarkDraft = {
  title: string;
  url?: string;
  children?: ForgeBookmarkDraft[];
};

export function uniqueChildTitle(desired: string, existing: readonly string[]): string {
  const base = desired.trim().slice(0, 80) || "Stash";
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${base} (${n})`.slice(0, 80);
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${Date.now()}`.slice(0, 80);
}

function isHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function folderPlanToBookmarkDraft(
  plan: ForgeFolderPlan,
  tabs: ReadonlyMap<number, Pick<TabInfo, "title" | "url" | "customLabel">>,
): ForgeBookmarkDraft | undefined {
  const children: ForgeBookmarkDraft[] = [];
  for (const id of plan.tabIds) {
    const tab = tabs.get(id);
    const url = tab?.url ?? "";
    if (!isHttpUrl(url)) continue;
    children.push({
      title: (tab?.customLabel?.trim() || tab?.title || url).slice(0, 120),
      url,
    });
  }
  for (const child of plan.children) {
    const node = folderPlanToBookmarkDraft(child, tabs);
    if (node) children.push(node);
  }
  if (children.length === 0) return undefined;
  return { title: plan.name, children };
}

/** Nested bookmark folders matching the issue list, not Chrome's flattened groups. */
export function forgeFolderPlansToBookmarkDrafts(
  plans: readonly ForgeFolderPlan[],
  tabs: ReadonlyMap<number, Pick<TabInfo, "title" | "url" | "customLabel">>,
): ForgeBookmarkDraft[] {
  const drafts: ForgeBookmarkDraft[] = [];
  for (const plan of plans) {
    const node = folderPlanToBookmarkDraft(plan, tabs);
    if (node) drafts.push(node);
  }
  return drafts;
}

const BOOKMARK_TITLE_MAX = 200;
const BOOKMARK_TARGET_MARK = " → ";
const BOOKMARK_TARGET_SUFFIX = /\s+→\s+(\S.*?)\s*$/;

export function parseForgeBookmarkTarget(title: string): {
  title: string;
  targetBranch?: string;
} {
  const match = title.match(BOOKMARK_TARGET_SUFFIX);
  const branch = match?.[1]?.trim();
  if (!branch || match?.index == null) return { title };
  return { title: title.slice(0, match.index).trim(), targetBranch: branch };
}

/** Flat Chrome bookmarks cannot nest groups, so the MR/PR target lives in the title. */
export function forgeBookmarkTitle(
  title: string,
  options: { kind?: ForgeIssueEntry["ref"]["kind"]; targetBranch?: string } = {},
): string {
  const base = parseForgeBookmarkTarget(title.trim() || "Untitled").title;
  const branch = options.targetBranch?.trim();
  if (!branch || options.kind === "issue") return base.slice(0, BOOKMARK_TITLE_MAX);
  const suffix = `${BOOKMARK_TARGET_MARK}${branch}`;
  const room = Math.max(BOOKMARK_TITLE_MAX - suffix.length, 8);
  return `${base.slice(0, room).trimEnd()}${suffix}`;
}

export function forgeTabFromBookmark(
  title: string,
  url: string,
): Pick<TabInfo, "customLabel" | "forgeTargetBranch"> {
  const parsed = parseForgeBookmarkTarget(title);
  const ref = parseForgeUrl(url);
  if (ref && ref.kind !== "issue" && parsed.targetBranch) {
    return { customLabel: parsed.title, forgeTargetBranch: parsed.targetBranch };
  }
  return { customLabel: title };
}

/** Issues and pull requests as bookmarks in one folder; bookmarks cannot nest groups. */
export function forgeIssueBookmarksFlat(
  entries: readonly ForgeIssueEntry[],
  tabs: ReadonlyMap<number, Pick<TabInfo, "title" | "url" | "customLabel" | "forgeTargetBranch">>,
): ForgeBookmarkDraft[] {
  const drafts: ForgeBookmarkDraft[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const id = tabBrowserId(entry.tab);
    if (id === undefined) continue;
    const tab = tabs.get(id) ?? entry.tab;
    const url = tab.url ?? "";
    if (!isHttpUrl(url) || seen.has(url)) continue;
    seen.add(url);
    drafts.push({
      title: forgeBookmarkTitle(tab.customLabel?.trim() || tab.title || url, {
        kind: entry.ref.kind,
        targetBranch: tab.forgeTargetBranch,
      }),
      url,
    });
  }
  return drafts;
}

/** ASCII sketch of the folders that mode creates, for the organize menu hover card. */
export function organizeForgeBookmarkPreviewTree(): string {
  return [
    CHROME_DECK_BOOKMARK_ROOT_TITLE,
    "└─ space name",
    "   ├─ issue",
    "   └─ MR / PR → target",
  ].join("\n");
}

export const FORGE_LAYOUT_OPTIONS = [
  {
    mode: "tree" as const,
    label: "As in this list",
    hint: "Flattened tab groups, named like this list (project / Issues, project / MRs).",
  },
  {
    mode: "byIssue" as const,
    label: "Group with issues",
    hint: "A tab group only when an issue has an MR/PR. Unmatched tabs sit in Issues or Merge requests / Pull requests.",
  },
  {
    mode: "pin" as const,
    label: "Pin everything",
    hint: "Pin every issue and pull request. Pins cannot sit in a tab group.",
  },
] as const;

export function organizeForgePreviewTree(mode: ForgeOrganizeMode | "bookmarks"): string {
  if (mode === "bookmarks") {
    return organizeForgeBookmarkPreviewTree();
  }
  if (mode === "pin") {
    return ["pins", "├─ issue", "└─ MR / PR"].join("\n");
  }
  if (mode === "byIssue") {
    return [
      "project",
      "├─ Issues",
      "│  └─ unmatched issue",
      "├─ Merge requests",
      "│  └─ unmatched MR / PR",
      "└─ #12 Title",
      "   ├─ issue",
      "   └─ MR / PR",
    ].join("\n");
  }
  return [
    "project",
    "├─ Issues",
    "│  └─ issue",
    "└─ MRs / PRs",
    "   └─ branch",
    "      └─ MR / PR",
  ].join("\n");
}

function tabIdsOf(entries: readonly ForgeIssueEntry[]): number[] {
  return tabBrowserIds(entries.map((entry) => entry.tab).filter((tab) => !isEssentialTab(tab)));
}

export function forgeProjectFolderName(
  projectLabel: string,
  siblingLabels: readonly string[],
): string {
  const short = projectLabel.split("/").pop() || projectLabel;
  const clash = siblingLabels.some(
    (other) => other !== projectLabel && (other.split("/").pop() || other) === short,
  );
  return clash ? projectLabel : short;
}

export function issueGroupFolderName(id: string, issue: ForgeIssueEntry | undefined): string {
  if (!issue) {
    return `#${id}`;
  }
  const title = forgeRowParts(issue.ref, issue.tab.customLabel?.trim() || issue.title).title;
  return title ? `#${id} ${title}` : `#${id}`;
}

function treeChildren(platform: ForgePlatform, project: ForgeIssueProjectGroup): ForgeFolderPlan[] {
  const children: ForgeFolderPlan[] = [];
  const issueIds = tabIdsOf(project.issues);
  if (issueIds.length > 0) {
    children.push({ name: "Issues", tabIds: issueIds, children: [] });
  }

  const requestLeaves: ForgeFolderPlan[] = [];
  for (const branch of project.branches) {
    const ids = tabIdsOf(branch.requests);
    if (ids.length === 0) {
      continue;
    }
    requestLeaves.push({
      name: forgeBranchFolderName(branch.targetBranch),
      tabIds: ids,
      children: [],
    });
  }
  if (requestLeaves.length > 0) {
    children.push({
      name: forgeRequestsFolderName(platform),
      tabIds: [],
      children: requestLeaves,
    });
  }
  return children;
}

/**
 * Non-forge tabs in one space, indexed by the ticket numbers in their titles.
 * Each tab joins at most one folder: the first group that claims it.
 */
interface TicketTabs {
  byNumber: ReadonlyMap<string, readonly TabInfo[]>;
  claimed: Set<number>;
}

function tabText(tab: Pick<TabInfo, "customLabel" | "title">): string {
  return [tab.customLabel, tab.title].filter(Boolean).join(" ");
}

function buildTicketTabs(tabs: readonly TabInfo[]): TicketTabs {
  const byNumber = new Map<string, TabInfo[]>();
  for (const tab of tabs) {
    if (isEssentialTab(tab) || tabBrowserId(tab) === undefined) {
      continue;
    }
    for (const ticket of ticketNumbersIn(tabText(tab))) {
      const list = byNumber.get(ticket) ?? [];
      list.push(tab);
      byNumber.set(ticket, list);
    }
  }
  return { byNumber, claimed: new Set() };
}

function entryTicketNumbers(entry: ForgeIssueEntry, related?: string): string[] {
  return ticketNumbersIn(tabText(entry.tab), [entry.ref.id, related]);
}

/** Claims the open ticket tabs for these numbers and returns their ids. */
function claimTicketTabs(tickets: TicketTabs, numbers: readonly string[]): number[] {
  const ids: number[] = [];
  for (const ticket of numbers) {
    for (const tab of tickets.byNumber.get(ticket) ?? []) {
      const id = tabBrowserId(tab);
      if (id === undefined || tickets.claimed.has(id)) {
        continue;
      }
      tickets.claimed.add(id);
      ids.push(id);
    }
  }
  return ids;
}

function byIssueChildren(
  platform: ForgePlatform,
  project: ForgeIssueProjectGroup,
  tickets: TicketTabs,
): ForgeFolderPlan[] {
  const grouped = new Map<string, ForgeIssueEntry[]>();
  const placed = new Set<ForgeIssueEntry>();

  for (const branch of project.branches) {
    for (const request of branch.requests) {
      const related = relatedIssueIdFromLabel(request.tab.customLabel, request.ref.id);
      if (!related) continue;
      const list = grouped.get(related) ?? [];
      list.push(request);
      grouped.set(related, list);
    }
  }

  const matched: ForgeFolderPlan[] = [];
  for (const issue of project.issues) {
    const requests = grouped.get(issue.ref.id) ?? [];
    if (requests.length === 0) continue;
    placed.add(issue);
    for (const request of requests) placed.add(request);
    const members = [issue, ...requests];
    const ticketIds = claimTicketTabs(
      tickets,
      members.flatMap((entry) => entryTicketNumbers(entry, issue.ref.id)),
    );
    const tabs = [...tabIdsOf([issue]), ...ticketIds, ...tabIdsOf(requests)];
    if (tabs.length === 0) continue;
    matched.push({
      name: issueGroupFolderName(issue.ref.id, issue),
      tabIds: tabs,
      children: [],
    });
  }

  const leftoverIssues = project.issues.filter((issue) => !placed.has(issue));
  const leftoverRequests = project.branches.flatMap((branch) =>
    branch.requests.filter((request) => !placed.has(request)),
  );
  const leftoverIssueTickets = claimTicketTabs(
    tickets,
    leftoverIssues.flatMap((entry) => entryTicketNumbers(entry)),
  );
  const leftoverRequestTickets = claimTicketTabs(
    tickets,
    leftoverRequests.flatMap((entry) => entryTicketNumbers(entry)),
  );

  const unmatched: ForgeFolderPlan[] = [];
  const leftoverIssueIds = [...tabIdsOf(leftoverIssues), ...leftoverIssueTickets];
  if (leftoverIssueIds.length > 0) {
    unmatched.push({ name: "Issues", tabIds: leftoverIssueIds, children: [] });
  }
  const leftoverRequestIds = [...tabIdsOf(leftoverRequests), ...leftoverRequestTickets];
  if (leftoverRequestIds.length > 0) {
    unmatched.push({
      name: forgeUnmatchedRequestsFolderName(platform),
      tabIds: leftoverRequestIds,
      children: [],
    });
  }
  return [...unmatched, ...matched];
}

function plansForSpace(
  entries: ForgeIssueEntry[],
  mode: ForgeOrganizeMode,
  spaceId: string | undefined,
  ticketTabs: readonly TabInfo[],
): ForgeFolderPlan[] {
  const providers = groupForgeIssueEntries(entries, "recent");
  const tickets = buildTicketTabs(ticketTabs);
  const plans: ForgeFolderPlan[] = [];
  for (const provider of providers) {
    const siblingLabels = provider.projects.map((project) => project.projectLabel);
    for (const project of provider.projects) {
      const children =
        mode === "tree"
          ? treeChildren(provider.platform, project)
          : byIssueChildren(provider.platform, project, tickets);
      if (children.length === 0) {
        continue;
      }
      plans.push({
        name: forgeProjectFolderName(project.projectLabel, siblingLabels),
        spaceId,
        tabIds: [],
        children,
      });
    }
  }
  return plans;
}

/**
 * Folder trees that match the Issues and requests column (`tree`) or group an
 * issue with the MRs/PRs that mention it (`byIssue`). One top-level project
 * folder per space the tabs already live in.
 *
 * In `byIssue` mode a named group exists only when an open issue has a related
 * request. Unmatched issues and requests sit in Issues and Merge requests /
 * Pull requests, those two first and alphabetically. Ticket tabs from other
 * trackers join the matching issue group, or the unmatched catch-all.
 */
export function planForgeTabFolders(
  entries: readonly ForgeIssueEntry[],
  mode: ForgeOrganizeMode,
  ticketTabs: readonly TabInfo[] = [],
): ForgeFolderPlan[] {
  const bySpace = new Map<string | undefined, ForgeIssueEntry[]>();
  for (const entry of entries) {
    const spaceId = entry.tab.workspaceId;
    const list = bySpace.get(spaceId) ?? [];
    list.push(entry);
    bySpace.set(spaceId, list);
  }
  return [...bySpace.entries()].flatMap(([spaceId, spaceEntries]) =>
    plansForSpace(
      spaceEntries,
      mode,
      spaceId,
      mode === "byIssue" ? ticketTabs.filter((tab) => tab.workspaceId === spaceId) : [],
    ),
  );
}

export function matchExistingFolder(
  folders: readonly Pick<ZenFolderInfo, "id" | "name" | "parentId" | "spaceId">[],
  name: string,
  parentId: string | undefined,
  spaceId: string | undefined,
): string | undefined {
  return folders.find((folder) => {
    const sameParent = (folder.parentId || undefined) === (parentId || undefined);
    const sameName = folder.name === name;
    const sameSpace = spaceId === undefined || spaceId === "" || folder.spaceId === spaceId;
    return sameParent && sameName && sameSpace;
  })?.id;
}

export async function applyForgeFolderPlan(
  plans: readonly ForgeFolderPlan[],
  folders: ZenFolderInfo[],
  workspace: {
    createFolder(
      name: string,
      spaceId: string | undefined,
      tabIds: number[],
      parentId?: string,
      anchorTabId?: number,
    ): Promise<string>;
    moveTabsToFolder(tabIds: number[], folderId: string): Promise<number>;
    moveTab?(
      tabId: number,
      placement: { beforeTabId: number } | { afterTabId: number },
    ): Promise<void>;
  },
  options: {
    anchorTabId?: number;
    /** Tab id → current folder id; tabs already in the destination are left alone. */
    tabFolders?: ReadonlyMap<number, string | undefined>;
  } = {},
): Promise<{ foldersCreated: number; tabsMoved: number }> {
  const known = [...folders];
  let foldersCreated = 0;
  let tabsMoved = 0;

  const applyNode = async (node: ForgeFolderPlan, parentId: string | undefined): Promise<void> => {
    let folderId = matchExistingFolder(known, node.name, parentId, node.spaceId);
    if (!folderId) {
      folderId = await workspace.createFolder(
        node.name,
        node.spaceId,
        [],
        parentId,
        options.anchorTabId,
      );
      foldersCreated += 1;
      known.push({
        id: folderId,
        name: node.name,
        spaceId: node.spaceId ?? "",
        spaceName: "",
        parentId,
        collapsed: false,
      });
    }

    const toMove = node.tabIds.filter((tabId) => options.tabFolders?.get(tabId) !== folderId);
    const lead = node.tabIds[0];
    const leadMove = lead !== undefined && toMove.includes(lead) ? [lead] : [];
    const restMove = toMove.filter((tabId) => tabId !== lead);
    if (leadMove.length > 0) {
      tabsMoved += await workspace.moveTabsToFolder(leadMove, folderId);
    }
    if (restMove.length > 0) {
      tabsMoved += await workspace.moveTabsToFolder(restMove, folderId);
    }
    if (workspace.moveTab && node.tabIds.length > 1) {
      const head = node.tabIds[0];
      const next = node.tabIds[1];
      if (head !== undefined && next !== undefined) {
        await workspace.moveTab(head, { beforeTabId: next });
      }
      for (let index = 1; index < node.tabIds.length; index += 1) {
        const tabId = node.tabIds[index];
        const previous = node.tabIds[index - 1];
        if (tabId === undefined || previous === undefined) {
          continue;
        }
        await workspace.moveTab(tabId, { afterTabId: previous });
      }
    }

    for (const child of node.children) {
      await applyNode({ ...child, spaceId: child.spaceId ?? node.spaceId }, folderId);
    }
  };

  for (const plan of plans) {
    await applyNode(plan, undefined);
  }

  return { foldersCreated, tabsMoved };
}
