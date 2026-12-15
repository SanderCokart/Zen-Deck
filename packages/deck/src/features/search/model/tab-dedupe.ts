import { parseForgeUrl } from "../../forge/model/forge-label";
import { isEssentialTab, tabBrowserId, type TabInfo } from "../../../shared/types";

const TRACKING_QUERY = /^(utm_|fbclid|gclid|mc_|ref|source)$/i;

/**
 * Tabs that are the same issue, or the same page with a different hash / campaign
 * query, share this key. Essentials never group. Different spaces never group.
 */
export function tabDedupeKey(tab: TabInfo): string | null {
  if (isEssentialTab(tab)) return null;
  const space = tab.workspaceId ?? "";
  const forge = parseForgeUrl(tab.url || "");
  if (forge) {
    return `${space}|forge:${forge.host}:${forge.projectPath}:${forge.kind}:${forge.id}`;
  }
  try {
    const parsed = new URL(tab.url || "");
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    const params = [...parsed.searchParams.entries()].filter(([key]) => !TRACKING_QUERY.test(key));
    params.sort(([a], [b]) => a.localeCompare(b));
    const query =
      params.length === 0 ? "" : `?${params.map(([key, value]) => `${key}=${value}`).join("&")}`;
    return `${space}|url:${host}${parsed.pathname}${query}`;
  } catch {
    const url = (tab.url || "").trim();
    return url === "" ? null : `${space}|raw:${url}`;
  }
}

function keepTab(group: TabInfo[]): TabInfo {
  const current = group.find((tab) => tab.active === true);
  if (current) return current;
  return group.reduce((best, tab) => {
    const bestOpened = best.lastOpenedAt ?? 0;
    const opened = tab.lastOpenedAt ?? 0;
    return opened > bestOpened ? tab : best;
  });
}

function duplicateGroups(tabs: readonly TabInfo[]): TabInfo[][] {
  const groups = new Map<string, TabInfo[]>();
  for (const tab of tabs) {
    const key = tabDedupeKey(tab);
    if (key === null) continue;
    const group = groups.get(key);
    if (group) group.push(tab);
    else groups.set(key, [tab]);
  }
  return [...groups.values()].filter((group) => group.length >= 2);
}

/** Tabs to close so each duplicate group keeps one tab (NOW, else newest). */
export function duplicateTabsToClose(tabs: readonly TabInfo[]): TabInfo[] {
  const close: TabInfo[] = [];
  for (const group of duplicateGroups(tabs)) {
    const kept = keepTab(group);
    for (const tab of group) {
      if (tab !== kept) close.push(tab);
    }
  }
  return close;
}

/** Browser ids to close so each duplicate group keeps one tab (NOW, else newest). */
export function duplicateTabIdsToClose(tabs: readonly TabInfo[]): number[] {
  const close: number[] = [];
  for (const group of duplicateGroups(tabs)) {
    const keptId = tabBrowserId(keepTab(group));
    for (const tab of group) {
      const id = tabBrowserId(tab);
      if (id !== undefined && id !== keptId) close.push(id);
    }
  }
  return close;
}
