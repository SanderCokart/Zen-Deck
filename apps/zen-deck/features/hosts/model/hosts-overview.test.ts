import { describe, expect, it } from "vitest";
import {
  collapseCoveredHostnames,
  parseHostOverrideDraft,
} from "@browser-deck/deck/features/hosts/model/host-override";
import {
  applyHostsImport,
  countImportable,
  parseHostsFile,
  planHostsImport,
} from "@browser-deck/deck/features/hosts/model/hosts-file";
import { summarizeProxyHealth } from "@browser-deck/deck/features/hosts/model/proxy-status";
import {
  addHostname,
  applyRouteEdit,
  removeHostname,
  replaceGroup,
} from "@browser-deck/deck/features/hosts/model/route-edit";
import { sameSite, unroutedSeenHosts } from "@browser-deck/deck/features/hosts/model/seen-hosts";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";

function group(overrides: Partial<HostOverrideGroup> = {}): HostOverrideGroup {
  return {
    id: "g1",
    ip: "10.0.0.1",
    description: "Staging",
    hostnames: ["app.acme.dev"],
    enabled: true,
    ...overrides,
  };
}

describe("collapseCoveredHostnames", () => {
  it("drops names a wildcard covers, but not the apex or the wildcard itself", () => {
    expect(
      collapseCoveredHostnames(["gitlab.acme.dev", "a.b.acme.dev", "acme.dev", "*.acme.dev"]),
    ).toEqual(["acme.dev", "*.acme.dev"]);
    expect(collapseCoveredHostnames(["x.test", "x.test"])).toEqual(["x.test"]);
  });

  it("is applied when a draft is parsed", () => {
    const result = parseHostOverrideDraft({
      ip: "10.0.0.1",
      description: "",
      hostnames: "a.acme.dev *.acme.dev",
      enabled: true,
      scope: "tab",
    });
    expect(result).toMatchObject({ group: { hostnames: ["*.acme.dev"] } });
  });
});

describe("list edits", () => {
  it("adds to the group with that IP, or makes a new enabled group", () => {
    const added = addHostname([group()], "10.0.0.1", "ignored", "api.acme.dev");
    expect(added[0]?.hostnames).toEqual(["app.acme.dev", "api.acme.dev"]);

    const made = addHostname([group()], "10.0.0.2", "QA", "qa.test");
    expect(made).toHaveLength(2);
    expect(made[1]).toMatchObject({ ip: "10.0.0.2", description: "QA", enabled: true });
  });

  it("does nothing for a name a wildcard in the group covers, and a wildcard absorbs names", () => {
    const wild = [group({ hostnames: ["*.acme.dev"] })];
    expect(addHostname(wild, "10.0.0.1", "", "x.acme.dev")).toEqual(wild);
    expect(addHostname([group()], "10.0.0.1", "", "*.acme.dev")[0]?.hostnames).toEqual([
      "*.acme.dev",
    ]);
  });

  it("removes a name and the group when it is left empty", () => {
    const two = group({ hostnames: ["a.test", "b.test"] });
    expect(removeHostname([two], "g1", "a.test")[0]?.hostnames).toEqual(["b.test"]);
    expect(removeHostname([group({ hostnames: ["a.test"] })], "g1", "a.test")).toEqual([]);
  });

  it("moves a hostname between groups and lists", () => {
    const lists = {
      tab: [group({ hostnames: ["a.test"] })],
      global: [group({ id: "g2", ip: "10.0.0.2", hostnames: ["b.test"] })],
    };
    const moved = applyRouteEdit(
      lists,
      "a.test",
      { scope: "global", ip: "10.0.0.2", label: "" },
      { scope: "tab", groupId: "g1", hostname: "a.test" },
    );
    expect(moved.tab).toEqual([]);
    expect(moved.global[0]?.hostnames).toEqual(["b.test", "a.test"]);
  });

  it("renames in place when the destination stays", () => {
    const lists = { tab: [group({ enabled: false, hostnames: ["a.test"] })], global: [] };
    const next = applyRouteEdit(
      lists,
      "b.test",
      { scope: "tab", ip: "10.0.0.1", label: "" },
      { scope: "tab", groupId: "g1", hostname: "a.test" },
    );
    expect(next.tab[0]).toMatchObject({ id: "g1", enabled: false, hostnames: ["b.test"] });
  });

  it("moves a whole group to the other list", () => {
    const next = replaceGroup({ tab: [group()], global: [] }, "tab", group(), "global");
    expect(next.tab).toEqual([]);
    expect(next.global).toHaveLength(1);
  });
});

describe("hosts file", () => {
  const text = [
    "# Staging",
    "10.0.0.12 app.acme.dev api.acme.dev",
    "",
    "127.0.0.1 localhost",
    "# not a label",
    "",
    "nonsense host.test",
    "10.0.0.40 qa.test # qa box",
  ].join("\n");

  it("reads entries, labels and skipped names", () => {
    const entries = parseHostsFile(text);
    expect(entries[0]).toMatchObject({
      line: 2,
      ip: "10.0.0.12",
      hostnames: ["app.acme.dev", "api.acme.dev"],
      label: "Staging",
    });
    expect(entries[1]).toMatchObject({ hostnames: [], skipped: ["localhost"] });
    expect(entries[2]?.error).toBeTruthy();
    expect(entries[3]).toMatchObject({ line: 8, label: "qa box" });
  });

  it("plans adds, new groups, already routed and conflicts", () => {
    const groups = [
      group({ hostnames: ["app.acme.dev"] }),
      group({ id: "g2", ip: "10.0.0.9", hostnames: ["taken.test"] }),
    ];
    const plan = planHostsImport(
      groups,
      parseHostsFile(
        [
          "10.0.0.1 app.acme.dev new.acme.dev",
          "# qa",
          "10.0.0.40 qa.test taken.test",
          "bad host.test",
          "10.0.0.5 localhost",
        ].join("\n"),
      ),
    );
    expect(plan.map((item) => item.status)).toEqual([
      "already",
      "add",
      "new-group",
      "conflict",
      "invalid",
      "skipped",
    ]);
    expect(countImportable(plan)).toBe(2);

    const next = applyHostsImport(groups, plan);
    expect(next[0]?.hostnames).toEqual(["app.acme.dev", "new.acme.dev"]);
    expect(next[2]).toMatchObject({ ip: "10.0.0.40", description: "qa", enabled: true });
    expect(next[2]?.hostnames).toEqual(["qa.test"]);
  });
});

describe("seen hosts", () => {
  it("compares the last two labels", () => {
    expect(sameSite("a.acme.dev", "b.c.acme.dev")).toBe(true);
    expect(sameSite("acme.dev", "other.dev")).toBe(false);
    expect(sameSite("", "")).toBe(false);
  });

  it("lists unrouted hosts, same site first, then by count", () => {
    const seen = [
      { hostname: "cdn.other.com", count: 50, lastSeen: 1 },
      { hostname: "gitlab.acme.dev", count: 2, lastSeen: 1 },
      { hostname: "api.acme.dev", count: 9, lastSeen: 1 },
      { hostname: "routed.acme.dev", count: 99, lastSeen: 1 },
      { hostname: "page.acme.dev", count: 1, lastSeen: 1 },
    ];
    const result = unroutedSeenHosts(
      seen,
      [group({ hostnames: ["page.acme.dev"] })],
      [group({ id: "g", ip: "10.0.0.7", hostnames: ["routed.acme.dev"] })],
      "page.acme.dev",
    );
    expect(result.map((item) => item.host.hostname)).toEqual([
      "api.acme.dev",
      "gitlab.acme.dev",
      "cdn.other.com",
    ]);
    expect(result.map((item) => item.sameSite)).toEqual([true, true, false]);
  });
});

describe("proxy health", () => {
  const proxy = { ip: "10.0.0.1", routed: 1, connected: 0, open: 0, lastError: "" };
  it("reports stopped, running and error", () => {
    expect(summarizeProxyHealth({ logPath: "", proxies: [] }).state).toBe("stopped");
    expect(summarizeProxyHealth({ logPath: "", proxies: [{ ...proxy, port: 1 }] }).state).toBe(
      "running",
    );
    expect(
      summarizeProxyHealth({ logPath: "", proxies: [{ ...proxy, lastError: "boom" }] }).state,
    ).toBe("error");
  });
});
