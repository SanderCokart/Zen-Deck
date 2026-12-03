import {
  collapseCoveredHostnames,
  createHostOverrideId,
  matchesHostPattern,
  type HostOverrideScope,
} from "@/features/hosts/model/host-override";
import type { HostOverrideGroup } from "@/shared/types";

/** Both lists the overview shows: this tab's groups and the global ones. */
export interface HostOverrideLists {
  tab: HostOverrideGroup[];
  global: HostOverrideGroup[];
}

function sameIp(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** The wildcard in `group` that already matches `hostname`, if any. */
export function findCoveringPattern(
  group: HostOverrideGroup,
  hostname: string,
): string | undefined {
  return group.hostnames.find(
    (pattern) =>
      pattern !== hostname && pattern.startsWith("*.") && matchesHostPattern(pattern, hostname),
  );
}

/**
 * The list with `hostname` routed to `ip`. The group with that IP is reused (its
 * label stays); otherwise a new enabled group named `label` is added. A name a
 * wildcard in the group already covers changes nothing, and adding a wildcard
 * drops the names it covers.
 */
export function addHostname(
  groups: readonly HostOverrideGroup[],
  ip: string,
  label: string,
  hostname: string,
): HostOverrideGroup[] {
  const existing = groups.find((group) => sameIp(group.ip, ip));
  if (!existing) {
    return [
      ...groups,
      {
        id: createHostOverrideId(),
        ip,
        description: label,
        hostnames: [hostname],
        enabled: true,
      },
    ];
  }
  if (findCoveringPattern(existing, hostname)) {
    return [...groups];
  }
  return groups.map((group) =>
    group === existing
      ? { ...group, hostnames: collapseCoveredHostnames([...group.hostnames, hostname]) }
      : group,
  );
}

/** The list without `hostname` in one group; a group left with no names is removed too. */
export function removeHostname(
  groups: readonly HostOverrideGroup[],
  groupId: string,
  hostname: string,
): HostOverrideGroup[] {
  return groups.flatMap((group) => {
    if (group.id !== groupId) {
      return [group];
    }
    const hostnames = group.hostnames.filter((name) => name !== hostname);
    return hostnames.length === 0 ? [] : [{ ...group, hostnames }];
  });
}

/** The list without a group. */
export function removeGroup(
  groups: readonly HostOverrideGroup[],
  groupId: string,
): HostOverrideGroup[] {
  return groups.filter((group) => group.id !== groupId);
}

/** Where the editor saves a hostname: an existing or new IP, in this tab's list or the global one. */
export interface RouteDestination {
  scope: HostOverrideScope;
  ip: string;
  /** Names the group when `ip` is new to that list. */
  label: string;
}

/** The hostname the editor was opened on, when it edits an existing row. */
export interface RouteSource {
  scope: HostOverrideScope;
  groupId: string;
  hostname: string;
}

/**
 * Saves the editor: routes `hostname` to `destination`. With a `source` the
 * old name leaves its group, which disappears if it is left empty. Keeping the
 * same group replaces the name in place, so the group stays where and as it was.
 */
export function applyRouteEdit(
  lists: HostOverrideLists,
  hostname: string,
  destination: RouteDestination,
  source?: RouteSource,
): HostOverrideLists {
  const next: HostOverrideLists = { tab: [...lists.tab], global: [...lists.global] };
  const origin = source && next[source.scope].find((group) => group.id === source.groupId);

  if (source && origin) {
    if (source.scope === destination.scope && sameIp(origin.ip, destination.ip)) {
      next[source.scope] = next[source.scope].map((group) =>
        group === origin
          ? {
              ...group,
              hostnames: collapseCoveredHostnames(
                group.hostnames.map((name) => (name === source.hostname ? hostname : name)),
              ),
            }
          : group,
      );
      return next;
    }
    next[source.scope] = removeHostname(next[source.scope], source.groupId, source.hostname);
  }
  next[destination.scope] = addHostname(
    next[destination.scope],
    destination.ip,
    destination.label,
    hostname,
  );
  return next;
}

/**
 * Saves the group editor: `group` replaces the group with its ID, moving to the
 * other list when `scope` differs from where it was.
 */
export function replaceGroup(
  lists: HostOverrideLists,
  from: HostOverrideScope,
  group: HostOverrideGroup,
  scope: HostOverrideScope,
): HostOverrideLists {
  const next: HostOverrideLists = { tab: [...lists.tab], global: [...lists.global] };
  if (from === scope) {
    next[scope] = next[scope].map((item) => (item.id === group.id ? group : item));
    return next;
  }
  next[from] = next[from].filter((item) => item.id !== group.id);
  next[scope] = [...next[scope], group];
  return next;
}
