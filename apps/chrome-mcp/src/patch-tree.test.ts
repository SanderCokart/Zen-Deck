import { describe, expect, it, vi } from "vitest";
import type { ChromeBridgeCommand } from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import { applyPatchTree, type PatchSnapshot } from "./patch-tree";

const snapshot: PatchSnapshot = {
  spaces: [{ id: "s1", name: "Work" }],
  folders: [{ id: "f1", name: "Docs", spaceId: "s1", pinned: true }],
  tabs: [
    { deckId: "t1", title: "Alpha", spaceId: "s1", folderId: undefined, essential: false, pinned: false },
    { deckId: "t2", title: "Beta", spaceId: "s1", folderId: "f1", essential: false, pinned: true },
  ],
};

function fakeRequest() {
  const commands: ChromeBridgeCommand[] = [];
  const request = vi.fn(async (command: ChromeBridgeCommand) => {
    commands.push(command);
    if (command.type === "createSpace") return { spaceId: "s-new" };
    if (command.type === "createFolder") return { folderId: "f-new" };
    if (command.type === "openTab") return { deckTabId: "t-new", chromeTabId: 500 };
    return undefined;
  });
  return { request, commands };
}

describe("applyPatchTree (Chrome Deck)", () => {
  it("dry-run plans creates without calling the bridge", async () => {
    const { request } = fakeRequest();
    const { dryRun, results } = await applyPatchTree(
      [
        {
          type: "space",
          name: "Trips",
          children: [
            {
              type: "folder",
              name: "Inbox",
              children: [{ type: "tab", name: "Plan", url: "https://example.com/plan" }],
            },
          ],
        },
      ],
      { dryRun: true, snapshot, request },
    );
    expect(dryRun).toBe(true);
    expect(request).not.toHaveBeenCalled();
    expect(results.map((r) => r.status)).toEqual(["created", "created", "created"]);
  });

  it("creates space, folder and tab in order, filing the tab into the new folder", async () => {
    const { request, commands } = fakeRequest();
    const { results } = await applyPatchTree(
      [
        {
          type: "space",
          name: "Trips",
          children: [
            {
              type: "folder",
              name: "Inbox",
              children: [{ type: "tab", name: "Plan", url: "https://example.com/plan" }],
            },
          ],
        },
      ],
      { snapshot, request },
    );
    expect(commands.map((c) => c.type)).toEqual([
      "createSpace",
      "createFolder",
      "openTab",
      "renameTab",
    ]);
    expect(commands[2]).toMatchObject({ type: "openTab", spaceId: "s-new", folderId: "f-new" });
    expect(results.map((r) => [r.type, r.status, r.id])).toEqual([
      ["space", "created", "s-new"],
      ["folder", "created", "f-new"],
      ["tab", "created", "t-new"],
    ]);
  });

  it("renames and moves an existing tab into a folder", async () => {
    const { request, commands } = fakeRequest();
    const { results } = await applyPatchTree(
      [{ type: "tab", id: "t1", name: "Alpha renamed", folderId: "f1" }],
      { snapshot, request },
    );
    expect(commands).toContainEqual({ type: "renameTab", deckTabId: "t1", label: "Alpha renamed" });
    expect(commands).toContainEqual({
      type: "moveTabsToFolder",
      deckTabIds: ["t1"],
      folderId: "f1",
    });
    expect(results[0]).toMatchObject({ status: "moved", id: "t1" });
  });

  it("fails a tab carrying host overrides instead of ignoring them", async () => {
    const { request } = fakeRequest();
    const { results } = await applyPatchTree(
      [
        {
          type: "tab",
          id: "t1",
          hostOverrides: [{ ip: "10.0.0.5", hostnames: ["app.test"] }],
        },
      ],
      { snapshot, request },
    );
    expect(results[0]).toMatchObject({ status: "failed" });
    expect(results[0]?.error).toMatch(/Zen Deck-only/);
  });

  it("fails unpinning a tab that stays in a pinned folder", async () => {
    const { request } = fakeRequest();
    const { results } = await applyPatchTree(
      [{ type: "tab", id: "t2", pinned: false }],
      { snapshot, request },
    );
    expect(results[0]).toMatchObject({ status: "failed" });
    expect(results[0]?.error).toMatch(/pinned folder/);
    expect(request).not.toHaveBeenCalled();
  });
});
