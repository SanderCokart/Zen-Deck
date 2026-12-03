import * as v from "valibot";
import { hostOverrideGroupSchema, hostPatternSchema } from "@/shared/messaging/protocol";
import { describeHostOverride } from "@/features/hosts/model/host-override";
import { addHostname, findCoveringPattern } from "@/features/hosts/model/route-edit";
import type { HostOverrideGroup } from "@/shared/types";

/** Names every hosts file carries for the machine itself; they are never routed. */
const IGNORED_HOSTNAMES = new Set(["localhost", "ip6-localhost", "ip6-loopback", "broadcasthost"]);

/** One line of a hosts file that holds an address and names. */
export interface HostsFileEntry {
  /** 1-based line number in the pasted text. */
  line: number;
  ip: string;
  hostnames: string[];
  /** The names dropped because they are the machine's own (`localhost`, ...). */
  skipped: string[];
  /** The comment line directly above the entry, or its trailing comment. */
  label?: string;
  /** Why the line cannot be imported. */
  error?: string;
}

const ipSchema = hostOverrideGroupSchema.entries.ip;

/**
 * Reads hosts file text: one entry per line with an address and names. `#` starts
 * a comment; a whole-line comment directly above an entry becomes its label
 * (a trailing comment is used when there is none). Blank lines are skipped.
 */
export function parseHostsFile(text: string): HostsFileEntry[] {
  const entries: HostsFileEntry[] = [];
  let pendingLabel: string | undefined;

  text.split(/\r?\n/).forEach((raw, index) => {
    const trimmed = raw.trim();
    if (trimmed === "") {
      pendingLabel = undefined;
      return;
    }
    if (trimmed.startsWith("#")) {
      pendingLabel = trimmed.replace(/^#+\s*/, "").trim() || undefined;
      return;
    }

    const hashAt = trimmed.indexOf("#");
    const code = hashAt === -1 ? trimmed : trimmed.slice(0, hashAt);
    const trailing =
      hashAt === -1
        ? undefined
        : trimmed
            .slice(hashAt)
            .replace(/^#+\s*/, "")
            .trim();
    const [rawIp = "", ...names] = code.trim().split(/\s+/);
    const label = pendingLabel ?? (trailing || undefined);
    pendingLabel = undefined;

    const hostnames: string[] = [];
    const skipped: string[] = [];
    for (const name of names) {
      const hostname = name.toLowerCase().replace(/\.$/, "");
      if (IGNORED_HOSTNAMES.has(hostname)) {
        skipped.push(hostname);
      } else if (hostname && !hostnames.includes(hostname)) {
        hostnames.push(hostname);
      }
    }

    const parsedIp = v.safeParse(ipSchema, rawIp);
    const entry: HostsFileEntry = {
      line: index + 1,
      ip: parsedIp.success ? parsedIp.output : rawIp,
      hostnames,
      skipped,
      ...(label ? { label } : {}),
    };
    if (!parsedIp.success) {
      entry.error = parsedIp.issues[0]?.message ?? "Enter a valid IPv4 or IPv6 address.";
    } else if (names.length === 0) {
      entry.error = "No hostnames on this line.";
    }
    entries.push(entry);
  });
  return entries;
}

/** What importing one hostname would do. */
export type HostsImportStatus =
  | "add"
  | "new-group"
  | "already"
  | "conflict"
  | "skipped"
  | "invalid";

/** One hostname of the import preview. */
export interface HostsImportItem {
  line: number;
  ip: string;
  hostname: string;
  status: HostsImportStatus;
  /** The label a new group gets: the comment above the entry, or empty. */
  label: string;
  /** The group involved, named for the user (label, or IP when it has none). */
  groupName: string;
  /** Why it is invalid or in conflict. */
  message?: string;
}

function sameIp(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * Decides, hostname by hostname, what pasting `parsed` into `groups` would do.
 * Entries are applied in order, so a second line for a new IP adds to the group
 * the first line created.
 */
export function planHostsImport(
  groups: readonly HostOverrideGroup[],
  parsed: readonly HostsFileEntry[],
): HostsImportItem[] {
  let working = [...groups];
  const items: HostsImportItem[] = [];

  for (const entry of parsed) {
    const base = { line: entry.line, ip: entry.ip, label: entry.label ?? "" };
    for (const hostname of entry.skipped) {
      items.push({ ...base, hostname, status: "skipped", groupName: "" });
    }
    for (const hostname of entry.hostnames) {
      const invalid = (message: string): HostsImportItem => ({
        ...base,
        hostname,
        status: "invalid",
        groupName: "",
        message,
      });
      if (entry.error) {
        items.push(invalid(entry.error));
        continue;
      }
      const pattern = v.safeParse(hostPatternSchema, hostname);
      if (!pattern.success) {
        items.push(invalid(pattern.issues[0]?.message ?? "Not a valid hostname."));
        continue;
      }

      const name = pattern.output;
      const target = working.find((group) => sameIp(group.ip, entry.ip));
      if (
        target?.enabled &&
        (target.hostnames.includes(name) || findCoveringPattern(target, name) !== undefined)
      ) {
        items.push({
          ...base,
          hostname: name,
          status: "already",
          groupName: describeHostOverride(target),
        });
        continue;
      }
      const other = working.find(
        (group) => group !== target && group.enabled && group.hostnames.includes(name),
      );
      if (other) {
        items.push({
          ...base,
          hostname: name,
          status: "conflict",
          groupName: describeHostOverride(other),
          message: `Already routed to ${other.ip}. Turn that group off first.`,
        });
        continue;
      }

      working = addHostname(working, entry.ip, entry.label ?? "", name);
      items.push({
        ...base,
        hostname: name,
        status: target ? "add" : "new-group",
        groupName: target ? describeHostOverride(target) : entry.label || entry.ip,
      });
    }
  }
  return items;
}

/** How many hostnames the plan would route. */
export function countImportable(plan: readonly HostsImportItem[]): number {
  return plan.filter((item) => item.status === "add" || item.status === "new-group").length;
}

/** The list with every importable hostname of the plan routed; new groups start enabled. */
export function applyHostsImport(
  groups: readonly HostOverrideGroup[],
  plan: readonly HostsImportItem[],
): HostOverrideGroup[] {
  return plan
    .filter((item) => item.status === "add" || item.status === "new-group")
    .reduce((list, item) => addHostname(list, item.ip, item.label, item.hostname), [...groups]);
}
