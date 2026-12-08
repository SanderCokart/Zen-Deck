import { describe, expect, it } from "vitest";
import type { BridgeCommand } from "@browser-deck/deck/shared/messaging/bridge-protocol";
import { applyPatchTree, type PatchRequest, type PatchSnapshot } from "./patch-tree";

const snapshot: PatchSnapshot = {
  spaces: [
    { id: "general", name: "General" },
    { id: "work", name: "Work" },
  ],
  folders: [
    {
      id: "docs",
      name: "Docs",
      spaceId: "work",
      spaceName: "Work",
      collapsed: false,
    },
  ],
  tabs: [
    { id: 1, title: "Mail", spaceId: "general" },
    { id: 2, title: "Issue", spaceId: "work", folderId: "docs" },
    { id: 3, title: "Chat", essential: true },
  ],
};

function recorder() {
  const commands: BridgeCommand[] = [];
  let spaces = 1;
  let folders = 1;
  let tabs = 200;
  const request: PatchRequest = async (command) => {
    commands.push(command);
    if (command.type === "createSpace") {
      return { spaceId: `space-new-${spaces++}`, name: command.name };
    }
    if (command.type === "createFolder") {
      return { folderId: `folder-new-${folders++}` };
    }
    if (command.type === "openTab") {
      return { id: tabs++, title: "New Tab", url: command.url, windowId: 1 };
    }
    return {};
  };
  return { commands, request };
}

describe("applyPatchTree pinned tabs", () => {
  it("opens a new tab pinned at a space root", async () => {
    const { commands, request } = recorder();
    await applyPatchTree(
      [{ type: "tab", name: "Odoo", url: "https://github.com/", spaceId: "work", pinned: true }],
      { snapshot, request },
    );
    expect(commands[0]).toMatchObject({ type: "openTab", spaceId: "work", pinned: true });
  });

  it("leaves pinning to the folder for a new tab inside one", async () => {
    const { commands, request } = recorder();
    await applyPatchTree(
      [
        {
          type: "tab",
          name: "Odoo",
          url: "https://github.com/",
          spaceId: "work",
          folderId: "docs",
          pinned: true,
        },
      ],
      { snapshot, request },
    );
    expect(commands[0]).toMatchObject({ type: "openTab", folderId: "docs", pinned: false });
    expect(commands.some((command) => command.type === "setPinned")).toBe(false);
  });

  it("pins and unpins existing tabs only when the state changes", async () => {
    const { commands, request } = recorder();
    await applyPatchTree(
      [
        { type: "tab", id: 1, pinned: true },
        { type: "tab", id: 1, pinned: false },
      ],
      { snapshot, request },
    );
    expect(commands.filter((command) => command.type === "setPinned")).toEqual([
      { type: "setPinned", tabIds: [1], pinned: true },
    ]);
  });

  it("refuses to unpin a tab that stays in a folder", async () => {
    const { commands, request } = recorder();
    const result = await applyPatchTree([{ type: "tab", id: 2, pinned: false }], {
      snapshot,
      request,
    });
    expect(result.results[0]).toMatchObject({ status: "failed" });
    expect(commands).toEqual([]);
  });

  it("unpins a tab it moves out of a folder to a space root", async () => {
    const { commands, request } = recorder();
    await applyPatchTree(
      [{ type: "space", id: "work", children: [{ type: "tab", id: 2, pinned: false }] }],
      { snapshot, request },
    );
    expect(commands.map((command) => command.type)).toEqual(
      expect.arrayContaining(["removeTabsFromFolder", "setPinned"]),
    );
    expect(commands.at(-1)).toEqual({ type: "setPinned", tabIds: [2], pinned: false });
  });
});

describe("applyPatchTree", () => {
  it("lets nested children inherit space and folder, and creates instead of patching when id is omitted", async () => {
    const { commands, request } = recorder();
    const result = await applyPatchTree(
      [
        {
          type: "space",
          name: "Client",
          children: [
            {
              type: "folder",
              name: "Docs",
              children: [
                {
                  type: "folder",
                  name: "API",
                  children: [{ type: "tab", name: "Drive", url: "https://drive.google.com/" }],
                },
              ],
            },
          ],
        },
      ],
      { snapshot, request },
    );

    expect(result.results.map((entry) => entry.status)).toEqual([
      "created",
      "created",
      "created",
      "created",
    ]);
    expect(commands.map((command) => command.type)).toEqual([
      "createSpace",
      "createFolder",
      "createFolder",
      "openTab",
      "renameTab",
    ]);
    expect(commands[1]).toMatchObject({
      type: "createFolder",
      name: "Docs",
      spaceId: "space-new-1",
    });
    expect(commands[1]).not.toHaveProperty("parentId");
    expect(commands[2]).toMatchObject({
      type: "createFolder",
      name: "API",
      spaceId: "space-new-1",
      parentId: "folder-new-1",
    });
    expect(commands[3]).toMatchObject({
      type: "openTab",
      url: "https://drive.google.com/",
      folderId: "folder-new-2",
    });
  });

  it("patches an existing tab by id without requiring location on the node", async () => {
    const { commands, request } = recorder();
    const result = await applyPatchTree([{ type: "tab", id: 1, name: "Inbox" }], {
      snapshot,
      request,
    });
    expect(result.results[0]).toMatchObject({ status: "patched", id: 1 });
    expect(commands).toEqual([{ type: "renameTab", tabId: 1, label: "Inbox" }]);
  });

  it("clears essential before moving a tab, then sets it last when requested", async () => {
    const { commands, request } = recorder();
    await applyPatchTree([{ type: "tab", id: 3, spaceId: "work", essential: true }], {
      snapshot,
      request,
    });
    expect(commands.map((command) => command.type)).toEqual([
      "clearEssential",
      "removeTabsFromFolder",
      "moveTabsToSpace",
      "setEssential",
    ]);
    expect(commands[0]).toEqual({ type: "clearEssential", tabIds: [3] });
    expect(commands[2]).toEqual({ type: "moveTabsToSpace", tabIds: [3], spaceId: "work" });
    expect(commands.at(-1)).toEqual({ type: "setEssential", tabIds: [3] });
  });

  it("fails a new tab that has no url", async () => {
    const { commands, request } = recorder();
    const result = await applyPatchTree([{ type: "tab", name: "Broken", spaceId: "work" }], {
      snapshot,
      request,
    });
    expect(result.results[0]).toMatchObject({
      status: "failed",
      error: "New tabs need a url (http or https).",
    });
    expect(commands).toEqual([]);
  });

  it("returns the plan on dryRun without calling the bridge", async () => {
    const { commands, request } = recorder();
    const result = await applyPatchTree(
      [
        {
          type: "space",
          name: "Client",
          children: [{ type: "folder", name: "Docs", children: [{ type: "tab", name: "Drive" }] }],
        },
      ],
      { dryRun: true, snapshot, request },
    );
    expect(result.dryRun).toBe(true);
    expect(commands).toEqual([]);
    expect(result.results.map((entry) => entry.status)).toEqual(["created", "created", "failed"]);
    expect(result.results[2]?.error).toMatch(/url/);
  });
});

describe("applyPatchTree host overrides", () => {
  it("replaces the tab's host overrides with generated group ids", async () => {
    const { commands, request } = recorder();
    const result = await applyPatchTree(
      [
        {
          type: "tab",
          id: 1,
          hostOverrides: [
            { ip: "10.0.0.5", hostnames: ["app.test", "*.app.test"], description: "Staging" },
            { ip: "10.0.0.6", hostnames: ["api.test"], enabled: false },
          ],
        },
      ],
      { snapshot, request },
    );
    expect(result.results[0]?.status).toBe("patched");
    const sent = commands.find((command) => command.type === "setHostOverrides");
    expect(sent).toMatchObject({
      type: "setHostOverrides",
      tabId: 1,
      groups: [
        {
          ip: "10.0.0.5",
          hostnames: ["app.test", "*.app.test"],
          description: "Staging",
          enabled: true,
        },
        { ip: "10.0.0.6", hostnames: ["api.test"], description: "", enabled: false },
      ],
    });
    const ids = sent?.type === "setHostOverrides" ? sent.groups.map((group) => group.id) : [];
    expect(new Set(ids).size).toBe(2);
    expect(ids.every((id) => id.length > 0 && id.length <= 64)).toBe(true);
  });

  it("clears with an empty list and targets newly created tabs", async () => {
    const { commands, request } = recorder();
    await applyPatchTree(
      [
        { type: "tab", id: 1, hostOverrides: [] },
        {
          type: "tab",
          name: "New",
          url: "https://example.com/",
          spaceId: "work",
          hostOverrides: [],
        },
      ],
      { snapshot, request },
    );
    const sent = commands.filter((command) => command.type === "setHostOverrides");
    expect(sent).toEqual([
      { type: "setHostOverrides", tabId: 1, groups: [] },
      { type: "setHostOverrides", tabId: 200, groups: [] },
    ]);
  });

  it("sends nothing on dryRun", async () => {
    const { commands, request } = recorder();
    await applyPatchTree(
      [{ type: "tab", id: 1, hostOverrides: [{ ip: "10.0.0.5", hostnames: ["app.test"] }] }],
      { dryRun: true, snapshot, request },
    );
    expect(commands).toEqual([]);
  });

  it("marks the node failed when the bridge rejects", async () => {
    const result = await applyPatchTree(
      [{ type: "tab", id: 1, hostOverrides: [{ ip: "nope", hostnames: ["a.test"] }] }],
      {
        snapshot,
        request: async () => {
          throw new Error("Enter a valid IPv4 or IPv6 address.");
        },
      },
    );
    expect(result.results[0]).toMatchObject({
      status: "failed",
      error: "Enter a valid IPv4 or IPv6 address.",
    });
  });
});

describe("applyPatchTree space fallback", () => {
  it("creates a tab and a folder under an existing folder using the folder's space", async () => {
    const { commands, request } = recorder();
    const result = await applyPatchTree(
      [
        {
          type: "folder",
          id: "docs",
          children: [
            { type: "tab", name: "Drive", url: "https://example.com/" },
            { type: "folder", name: "Sub" },
          ],
        },
      ],
      { snapshot, request },
    );
    expect(result.results.map((entry) => entry.status)).not.toContain("failed");
    expect(commands).toContainEqual(
      expect.objectContaining({ type: "openTab", spaceId: "work", folderId: "docs" }),
    );
    expect(commands).toContainEqual(
      expect.objectContaining({
        type: "createFolder",
        name: "Sub",
        spaceId: "work",
        parentId: "docs",
      }),
    );
  });
});
