import { findHostOverride } from "@/features/hosts/model/host-override";
import type { HostOverrideGroup, SeenHost } from "@/shared/types";

/**
 * Whether two hostnames belong to the same site. A heuristic: the last two DNS
 * labels are equal (`gitlab.acme.dev` and `cdn.acme.dev`). It misjudges
 * multi-part suffixes such as `co.uk`, which is fine for a suggestion.
 */
export function sameSite(a: string, b: string): boolean {
  const lastTwo = (hostname: string) => hostname.split(".").slice(-2).join(".");
  return a !== "" && b !== "" && lastTwo(a) === lastTwo(b);
}

/** A hostname a tab contacted that no enabled group routes. */
export interface UnroutedSeenHost {
  host: SeenHost;
  /** Whether it shares the page's site, which is likely to need the same route. */
  sameSite: boolean;
}

/** Whether an enabled group in either list routes `hostname`. */
export function isRouted(
  tabGroups: readonly HostOverrideGroup[],
  globalGroups: readonly HostOverrideGroup[],
  hostname: string,
): boolean {
  return (
    findHostOverride(tabGroups, hostname) !== undefined ||
    findHostOverride(globalGroups, hostname) !== undefined
  );
}

/**
 * The seen hosts nothing routes, except the page's own host (the overview's
 * "Add route" row covers that one). Same-site hosts come first, then the
 * most-requested.
 */
export function unroutedSeenHosts(
  seen: readonly SeenHost[],
  tabGroups: readonly HostOverrideGroup[],
  globalGroups: readonly HostOverrideGroup[],
  pageHostname: string,
): UnroutedSeenHost[] {
  return seen
    .filter(
      (host) => host.hostname !== pageHostname && !isRouted(tabGroups, globalGroups, host.hostname),
    )
    .map((host) => ({ host, sameSite: sameSite(host.hostname, pageHostname) }))
    .sort(
      (a, b) =>
        Number(b.sameSite) - Number(a.sameSite) ||
        b.host.count - a.host.count ||
        a.host.hostname.localeCompare(b.host.hostname),
    );
}
