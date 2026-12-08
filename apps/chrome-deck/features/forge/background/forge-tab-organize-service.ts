import { buildForgeIssueEntries } from "@browser-deck/deck/features/search/model/ranking";
import {
  countMovableForgeTabs,
  planForgeTabFolders,
  type ForgeFolderPlan,
  type ForgeOrganizeMode,
} from "@browser-deck/deck/features/forge/model/forge-tab-organize";
import type { OrganizeForgeIssueTabsResult, TabInfo } from "@browser-deck/deck/shared/types";
import { tabBrowserId } from "@browser-deck/deck/shared/types";
import type { GroupTabsResult } from "@/features/deck/background/tab-groups";

/** Chrome tab groups are one level: each leaf folder becomes a named group. */
export function flattenForgeGroupLeaves(
  plans: readonly ForgeFolderPlan[],
  prefix = "",
): { name: string; tabIds: number[] }[] {
  const leaves: { name: string; tabIds: number[] }[] = [];
  for (const node of plans) {
    const name = prefix ? `${prefix} / ${node.name}` : node.name;
    if (node.tabIds.length > 0) {
      leaves.push({ name, tabIds: node.tabIds });
    }
    if (node.children.length > 0) {
      leaves.push(...flattenForgeGroupLeaves(node.children, name));
    }
  }
  return leaves;
}

export async function organizeForgeIssueTabs(options: {
  tabs: TabInfo[];
  mode: ForgeOrganizeMode;
  tabIds?: number[];
  groupTabs: (tabIds: number[], name: string) => Promise<GroupTabsResult>;
  pinTabs?: (tabIds: number[]) => Promise<number>;
  moveGroups?: (groupIds: number[]) => Promise<void>;
}): Promise<OrganizeForgeIssueTabsResult> {
  const allowed = options.tabIds ? new Set(options.tabIds) : undefined;
  const entries = buildForgeIssueEntries(options.tabs).filter((entry) => {
    if (!allowed) return true;
    const id = tabBrowserId(entry.tab);
    return id !== undefined && allowed.has(id);
  });
  const skipped = entries.length - countMovableForgeTabs(entries);
  if (options.mode === "pin") {
    const ids = entries.flatMap((entry) => {
      const id = tabBrowserId(entry.tab);
      return id === undefined ? [] : [id];
    });
    if (ids.length === 0 || !options.pinTabs) {
      return { foldersCreated: 0, tabsMoved: 0, skipped };
    }
    const tabsMoved = await options.pinTabs(ids);
    return { foldersCreated: 0, tabsMoved, skipped };
  }
  const forgeTabs = new Set(buildForgeIssueEntries(options.tabs).map((entry) => entry.tab));
  const ticketTabs = options.tabs.filter((tab) => !forgeTabs.has(tab));
  const plans = planForgeTabFolders(entries, options.mode, ticketTabs);
  const leaves = flattenForgeGroupLeaves(plans);
  if (leaves.length === 0) {
    return { foldersCreated: 0, tabsMoved: 0, skipped };
  }

  let foldersCreated = 0;
  let tabsMoved = 0;
  const groupIds: number[] = [];
  for (const leaf of leaves) {
    const result = await options.groupTabs(leaf.tabIds, leaf.name);
    foldersCreated += result.groupsCreated;
    tabsMoved += result.tabsMoved;
    groupIds.push(...(result.groupIds ?? []));
  }
  if (groupIds.length > 0) await options.moveGroups?.(groupIds);
  return { foldersCreated, tabsMoved, skipped };
}
