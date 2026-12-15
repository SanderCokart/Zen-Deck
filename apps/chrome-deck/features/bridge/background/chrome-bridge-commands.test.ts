import { describe, expect, it, vi } from "vitest";
import type { ExtensionRequest } from "@browser-deck/deck/shared/messaging/protocol";
import type { CustomTodo } from "@browser-deck/deck/features/todos/model/custom-todo";
import type { DeckModel } from "@/features/deck-state/model/schema";
import type { DeckEvent } from "@/features/deck-state/model/reducer";
import {
  executeChromeBridgeCommand,
  type ChromeBridgeDeps,
} from "./chrome-bridge-commands";

const NOW = 1_700_000_000_000;

function fakeModel(): DeckModel {
  return {
    state: {
      version: 1,
      spaces: [{ id: "s1", name: "Work" }],
      folders: [{ id: "f1", spaceId: "s1", name: "Docs", collapsed: false, pinned: true }],
      tabs: [
        {
          id: "d-alpha",
          url: "https://example.com/",
          title: "Alpha",
          kind: "normal",
          spaceId: "s1",
          folderId: "f1",
          lastUsed: 3,
        },
        {
          id: "d-gamma",
          url: "https://www.iana.org/",
          title: "Gamma",
          kind: "pinned",
          spaceId: "s1",
          pinnedUrl: "https://www.iana.org/",
          lastUsed: 2,
        },
        {
          id: "d-issue",
          url: "https://gitlab.com/acme/app/-/issues/123",
          title: "Fix",
          kind: "normal",
          spaceId: "s1",
          lastUsed: 1,
        },
        {
          id: "d-mail",
          url: "https://mail.example.com/",
          title: "Mail",
          kind: "essential",
          lastUsed: 0,
        },
      ],
      lastSpaceId: "s1",
      closedTabs: [],
    },
    session: {
      links: {
        "d-alpha": { chromeTabId: 101, windowId: 1 },
        "d-issue": { chromeTabId: 102, windowId: 1 },
        "d-mail": { chromeTabId: 103, windowId: 1 },
      },
      windows: { "1": { spaceId: "s1", activeChromeTabId: 101 } },
      placeholders: {},
    },
  } as unknown as DeckModel;
}

function fakeDeps(model: DeckModel) {
  const calls = {
    deckRequests: [] as ExtensionRequest[],
    dispatches: [] as DeckEvent[],
    timerSets: [] as Array<{ ref: number | string; endAt: number }>,
    timerClears: [] as Array<number | string>,
    todoSets: [] as Array<{ ref: number | string; status: string }>,
    statusSets: [] as Array<{ ref: number | string; light: string }>,
    tagSets: [] as Array<{ ref: number | string; tagIds: string[] }>,
  };
  let customTodos: CustomTodo[] = [];

  const deps: ChromeBridgeDeps = {
    readModel: async () => model,
    dispatch: async (event) => {
      calls.dispatches.push(event);
      if (event.type === "createSpace") {
        model.state.spaces.push({ id: "s-new", name: event.name });
      }
      if (event.type === "createFolder") {
        model.state.folders.push({
          id: "f-new",
          spaceId: event.spaceId,
          name: event.name,
          collapsed: false,
          pinned: event.pinned !== false,
        });
      }
      if (event.type === "renameTab") {
        const tab = model.state.tabs.find((candidate) => candidate.id === event.deckTabId);
        if (tab) tab.name = event.name || undefined;
      }
    },
    deckRequest: async (message) => {
      calls.deckRequests.push(message);
      if (message.type === "getSpaces") {
        return [{ id: "s1", name: "Work", isActive: true }];
      }
      return undefined;
    },
    focusedWindowId: async () => 1,
    timers: {
      list: async () => [
        {
          timerId: "t1",
          tabId: 101,
          domId: "d-alpha",
          title: "Alpha",
          url: "https://example.com/",
          endAt: NOW + 60_000,
          originalLabel: "",
        },
      ],
      set: async (ref, endAt) => {
        calls.timerSets.push({ ref, endAt });
        return undefined;
      },
      clear: async (ref) => {
        calls.timerClears.push(ref);
        return true;
      },
    },
    todos: {
      get: async (deckTabIds) =>
        deckTabIds.includes("d-alpha")
          ? [{ tabId: 101, domId: "d-alpha", status: "todo" as const }]
          : [],
      set: async (ref, status) => {
        calls.todoSets.push({ ref, status });
      },
    },
    statuses: {
      get: async (deckTabIds) =>
        deckTabIds.includes("d-alpha")
          ? [{ tabId: 101, domId: "d-alpha", light: "green" as const }]
          : [],
      set: async (ref, light) => {
        calls.statusSets.push({ ref, light });
      },
    },
    tags: {
      get: async () => [],
      set: async (ref, tagIds) => {
        calls.tagSets.push({ ref, tagIds });
      },
      definitions: async () => [{ id: "bug", name: "Bug", color: "red" }],
    },
    overlayLabels: async () => new Map([[102, "ISSUE: #123 - Fix"]]),
    readCustomTodos: async () => customTodos,
    writeCustomTodos: async (todos) => {
      customTodos = todos;
    },
    createChromeTab: async () => {
      model.state.tabs.push({
        id: "d-new",
        url: "https://example.com/new",
        title: "",
        kind: "normal",
        spaceId: "s1",
        lastUsed: 0,
      });
      model.session.links["d-new"] = { chromeTabId: 555, windowId: 1 };
      return 555;
    },
    getChromeTab: async (id) => ({
      id,
      url: "https://gitlab.com/acme/app/-/issues/123",
      title: "Fix",
      status: "complete",
    }),
    forgePageInfo: async () => undefined,
    applyForgeLabel: async () => "ISSUE: #123 - Fix",
    now: () => NOW,
    newId: () => "custom-1",
  };
  return { deps, calls, customTodos: () => customTodos };
}

describe("executeChromeBridgeCommand", () => {
  it("lists tabs with Deck ids, loaded state and per-tab enrichment", async () => {
    const { deps } = fakeDeps(fakeModel());
    const tabs = (await executeChromeBridgeCommand({ type: "listTabs" }, deps)) as Array<
      Record<string, unknown>
    >;
    const alpha = tabs.find((tab) => tab.deckId === "d-alpha")!;
    expect(alpha).toMatchObject({
      chromeTabId: 101,
      loaded: true,
      color: "green",
      hasTimer: true,
      isTodo: true,
      folderId: "f1",
    });
    const gamma = tabs.find((tab) => tab.deckId === "d-gamma")!;
    expect(gamma).toMatchObject({ chromeTabId: null, loaded: false, pinned: true });
    const issue = tabs.find((tab) => tab.deckId === "d-issue")!;
    expect(issue.title).toBe("ISSUE: #123 - Fix");
  });

  it("activates by Deck id through switchTab with domId", async () => {
    const { deps, calls } = fakeDeps(fakeModel());
    await executeChromeBridgeCommand({ type: "activateTab", deckTabId: "d-gamma" }, deps);
    expect(calls.deckRequests).toContainEqual({ type: "switchTab", domId: "d-gamma" });
  });

  it("close deletes the Deck row, unload keeps it", async () => {
    const { deps, calls } = fakeDeps(fakeModel());
    await executeChromeBridgeCommand({ type: "closeTabs", deckTabIds: ["d-alpha"] }, deps);
    expect(calls.deckRequests).toContainEqual({ type: "removeDeckTabs", ids: ["d-alpha"] });
    await executeChromeBridgeCommand({ type: "unloadTabs", deckTabIds: ["d-gamma"] }, deps);
    expect(calls.dispatches).toContainEqual({ type: "unload", deckTabIds: ["d-gamma"] });
  });

  it("rejects unknown Deck ids before touching state", async () => {
    const { deps, calls } = fakeDeps(fakeModel());
    await expect(
      executeChromeBridgeCommand({ type: "activateTab", deckTabId: "d-nope" }, deps),
    ).rejects.toThrow("Tab not found: d-nope");
    expect(calls.deckRequests).toHaveLength(0);
  });

  it("parses timer language, and clears when when is omitted", async () => {
    const { deps, calls } = fakeDeps(fakeModel());
    await executeChromeBridgeCommand(
      { type: "setTimer", deckTabIds: ["d-gamma"], when: "25m" },
      deps,
    );
    expect(calls.timerSets).toEqual([{ ref: "d-gamma", endAt: NOW + 25 * 60_000 }]);
    await executeChromeBridgeCommand({ type: "setTimer", deckTabIds: ["d-gamma"] }, deps);
    expect(calls.timerClears).toEqual(["d-gamma"]);
    await expect(
      executeChromeBridgeCommand(
        { type: "setTimer", deckTabIds: ["d-gamma"], when: "whenever" },
        deps,
      ),
    ).rejects.toThrow("Could not read timer time");
  });

  it("maps todo done to clearing the store value", async () => {
    const { deps, calls } = fakeDeps(fakeModel());
    await executeChromeBridgeCommand(
      { type: "setTodo", deckTabIds: ["d-alpha"], status: "done" },
      deps,
    );
    expect(calls.todoSets).toEqual([{ ref: "d-alpha", status: "none" }]);
  });

  it("creates spaces and folders and returns their new ids", async () => {
    const { deps } = fakeDeps(fakeModel());
    await expect(
      executeChromeBridgeCommand({ type: "createSpace", name: "Trips" }, deps),
    ).resolves.toEqual({ spaceId: "s-new" });
    await expect(
      executeChromeBridgeCommand({ type: "createFolder", name: "Inbox", pinned: false }, deps),
    ).resolves.toEqual({ folderId: "f-new" });
  });

  it("moves a tab after its neighbour within the section", async () => {
    const model = fakeModel();
    // alpha is alone in f1; use the space's loose normal tabs instead.
    model.state.tabs.push({
      id: "d-beta",
      url: "https://example.org/",
      title: "Beta",
      kind: "normal",
      spaceId: "s1",
      lastUsed: 0,
    });
    const { deps, calls } = fakeDeps(model);
    await executeChromeBridgeCommand(
      { type: "moveTabAfter", deckTabId: "d-beta", targetDeckTabId: "d-issue" },
      deps,
    );
    const reorder = calls.dispatches.find((event) => event.type === "reorder");
    expect(reorder).toMatchObject({ type: "reorder", deckTabIds: ["d-issue", "d-beta"] });
  });

  it("adopts a created tab and files it into the requested folder", async () => {
    const { deps, calls } = fakeDeps(fakeModel());
    const created = (await executeChromeBridgeCommand(
      {
        type: "openTab",
        url: "https://example.com/new",
        spaceId: "s1",
        folderId: "f1",
        active: false,
        pinned: false,
      },
      deps,
    )) as { deckTabId: string; chromeTabId: number };
    expect(created).toEqual({ deckTabId: "d-new", chromeTabId: 555 });
    expect(calls.dispatches).toContainEqual(
      expect.objectContaining({
        type: "move",
        to: expect.objectContaining({ folderId: "f1" }),
      }),
    );
  });

  it("detects forge tabs dry-run without applying, and applies on request", async () => {
    const { deps } = fakeDeps(fakeModel());
    const apply = vi.spyOn(deps, "applyForgeLabel");
    const dry = (await executeChromeBridgeCommand(
      { type: "detectForgeTabs", dryRun: true },
      deps,
    )) as Array<Record<string, unknown>>;
    expect(dry).toEqual([
      expect.objectContaining({ deckId: "d-issue", platform: "gitlab", applied: false }),
    ]);
    expect(String(dry[0]?.label)).toContain("#123");
    expect(apply).not.toHaveBeenCalled();

    const live = (await executeChromeBridgeCommand(
      { type: "detectForgeTabs", dryRun: false },
      deps,
    )) as Array<Record<string, unknown>>;
    expect(live[0]).toMatchObject({ deckId: "d-issue", applied: true, label: "ISSUE: #123 - Fix" });
  });

  it("adds and deletes tabless todos with their timer", async () => {
    const { deps, customTodos } = fakeDeps(fakeModel());
    const created = (await executeChromeBridgeCommand(
      { type: "addCustomTodo", title: "Call Sam", when: "20m" },
      deps,
    )) as CustomTodo;
    expect(created).toMatchObject({ id: "custom-1", title: "Call Sam", endAt: NOW + 20 * 60_000 });
    expect(customTodos()).toHaveLength(1);
    await executeChromeBridgeCommand({ type: "deleteCustomTodo", ids: ["custom-1"] }, deps);
    expect(customTodos()).toHaveLength(0);
  });

  it("rejects unsupported command types", async () => {
    const { deps } = fakeDeps(fakeModel());
    await expect(
      executeChromeBridgeCommand({ type: "setHostOverrides" } as never, deps),
    ).rejects.toThrow('does not support "setHostOverrides"');
  });
});
