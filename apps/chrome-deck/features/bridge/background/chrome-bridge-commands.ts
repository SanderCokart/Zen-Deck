/**
 * Executes chrome-mcp bridge commands against Deck state.
 *
 * Every tab is addressed by Deck id. Layout writes go through the same
 * `handleDeckRequest` the search UI uses (or the reducer events beneath
 * it); per-tab values (timers, todos, status, tags) go through the per-tab
 * stores, which already key by Deck id. Dependencies are injected so the
 * executor is unit-testable without a browser.
 */
import {
  buildForgeLabel,
  parseForgeUrl,
  type ForgePageInfo,
} from "@browser-deck/deck/features/forge/model/forge-label";
import {
  TAG_DEFINITIONS_STORAGE_KEY,
  type TagDefinition,
} from "@browser-deck/deck/features/tags/model/tags";
import {
  createCustomTodo,
  customTodoAlarmName,
  deleteCustomTodo,
  setCustomTodoTimer,
  type CustomTodo,
} from "@browser-deck/deck/features/todos/model/custom-todo";
import { parseTimerSchedule } from "@browser-deck/deck/features/timers/model/repeat";
import { isAllowedTimerEnd } from "@browser-deck/deck/features/timers/model/timer";
import type {
  ChromeBridgeCommand,
  ChromeTabSummary,
} from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import type {
  ExtensionRequest,
  TabStatus,
  TabTags,
  TabTimer,
  TabTodo,
  TimerRepeat,
} from "@browser-deck/deck/shared/messaging/protocol";
import { NOT_HANDLED } from "@/features/deck-state/background/ui-requests";
import type { DeckEvent } from "@/features/deck-state/model/reducer";
import type { DeckFolder, DeckModel, DeckTab } from "@/features/deck-state/model/schema";

export type ChromeBridgeTabRef = number | string;

export interface ChromeBridgeDeps {
  readModel(): Promise<DeckModel>;
  dispatch(event: DeckEvent): Promise<void>;
  /** Runs one shared-protocol request through the Deck router core. */
  deckRequest(message: ExtensionRequest, windowId: number): Promise<unknown>;
  focusedWindowId(model: DeckModel): Promise<number>;
  timers: {
    list(): Promise<TabTimer[]>;
    set(ref: ChromeBridgeTabRef, endAt: number, repeat?: TimerRepeat): Promise<unknown>;
    clear(ref: ChromeBridgeTabRef): Promise<unknown>;
  };
  todos: {
    get(deckTabIds: string[]): Promise<TabTodo[]>;
    set(ref: ChromeBridgeTabRef, status: "todo" | "none"): Promise<unknown>;
  };
  statuses: {
    get(deckTabIds: string[]): Promise<TabStatus[]>;
    set(ref: ChromeBridgeTabRef, light: string): Promise<unknown>;
  };
  tags: {
    get(deckTabIds: string[]): Promise<TabTags[]>;
    set(ref: ChromeBridgeTabRef, tagIds: string[]): Promise<unknown>;
    definitions(): Promise<TagDefinition[]>;
  };
  /** Overlay names by Chrome tab id (the auto-label store). */
  overlayLabels(): Promise<Map<number, string>>;
  readCustomTodos(): Promise<CustomTodo[]>;
  writeCustomTodos(todos: CustomTodo[]): Promise<void>;
  createChromeTab(url: string, active: boolean): Promise<number>;
  getChromeTab(
    tabId: number,
  ): Promise<{ id: number; url?: string; title?: string; status?: string } | undefined>;
  forgePageInfo(tabId: number, url: string): Promise<ForgePageInfo | undefined>;
  applyForgeLabel(tab: {
    id: number;
    url: string;
    title?: string;
    status?: string;
  }): Promise<string | undefined>;
  now(): number;
  newId(): string;
}

const TAG_DEFINITIONS_KEY = TAG_DEFINITIONS_STORAGE_KEY;

function requireTab(model: DeckModel, deckTabId: string): DeckTab {
  const tab = model.state.tabs.find((candidate) => candidate.id === deckTabId);
  if (!tab) {
    throw new Error(`Tab not found: ${deckTabId}. Use chrome_list_tabs for current Deck ids.`);
  }
  return tab;
}

function requireSpace(model: DeckModel, spaceId: string) {
  const space = model.state.spaces.find((candidate) => candidate.id === spaceId);
  if (!space) {
    throw new Error(`Space not found: ${spaceId}. Use chrome_list_tabs for current space ids.`);
  }
  return space;
}

function requireFolder(model: DeckModel, folderId: string): DeckFolder {
  const folder = model.state.folders.find((candidate) => candidate.id === folderId);
  if (!folder) {
    throw new Error(`Folder not found: ${folderId}. Use chrome_list_folders for current folder ids.`);
  }
  return folder;
}

function spaceNameOf(model: DeckModel, spaceId: string | undefined): string | undefined {
  return spaceId
    ? model.state.spaces.find((candidate) => candidate.id === spaceId)?.name
    : undefined;
}

async function summaries(
  model: DeckModel,
  deps: ChromeBridgeDeps,
): Promise<ChromeTabSummary[]> {
  const folders = new Map(model.state.folders.map((folder) => [folder.id, folder]));
  const spaces = new Map(model.state.spaces.map((space) => [space.id, space]));
  const allDeckIds = model.state.tabs.map((tab) => tab.id);
  const [statusRows, todoRows, timerRows, overlay] = await Promise.all([
    deps.statuses.get(allDeckIds),
    deps.todos.get(allDeckIds),
    deps.timers.list(),
    deps.overlayLabels(),
  ]);
  const colorById = new Map<string, string>();
  for (const row of statusRows) {
    if (row.domId) colorById.set(row.domId, row.light);
  }
  const todoIds = new Set(
    todoRows.flatMap((row) => (row.domId ? [row.domId] : [])),
  );
  const timerById = new Map<string, TabTimer>();
  for (const timer of timerRows) {
    if (timer.domId) timerById.set(timer.domId, timer);
  }
  return model.state.tabs.map((tab) => {
    const link = model.session.links[tab.id];
    const chromeTabId = link?.chromeTabId ?? null;
    const folder = tab.folderId ? folders.get(tab.folderId) : undefined;
    const timer = timerById.get(tab.id);
    const overlayLabel = chromeTabId != null ? overlay.get(chromeTabId) : undefined;
    const spaceId = tab.kind === "essential" ? null : (tab.spaceId ?? null);
    return {
      deckId: tab.id,
      chromeTabId,
      title: overlayLabel ?? tab.name ?? tab.title,
      ...(tab.name ? { name: tab.name } : {}),
      url: tab.url,
      ...(tab.pinnedUrl ? { pinnedUrl: tab.pinnedUrl } : {}),
      loaded: link != null,
      ...(tab.kind === "essential" ? { essential: true } : {}),
      ...(tab.kind === "pinned" ? { pinned: true } : {}),
      ...(link ? { windowId: link.windowId } : {}),
      spaceId,
      spaceName: spaceId ? (spaces.get(spaceId)?.name ?? null) : null,
      folderId: tab.folderId ?? null,
      ...(folder ? { folderName: folder.name, folderPath: [{ id: folder.id, name: folder.name }] } : {}),
      ...(colorById.get(tab.id) ? { color: colorById.get(tab.id) as ChromeTabSummary["color"] } : {}),
      ...(timer ? { hasTimer: true, timerEndAt: timer.endAt } : {}),
      ...(todoIds.has(tab.id) ? { isTodo: true } : {}),
    } satisfies ChromeTabSummary;
  });
}

function activeDeckIds(model: DeckModel): Set<string> {
  const active = new Set<string>();
  for (const view of Object.values(model.session.windows)) {
    if (view.activeChromeTabId != null) {
      const placeholder = model.session.placeholders[String(view.activeChromeTabId)]?.deckTabId;
      if (placeholder) active.add(placeholder);
    }
  }
  for (const [deckTabId, link] of Object.entries(model.session.links)) {
    const view = model.session.windows[String(link.windowId)];
    if (view?.activeChromeTabId === link.chromeTabId) {
      active.add(deckTabId);
    }
  }
  return active;
}

export async function executeChromeBridgeCommand(
  command: ChromeBridgeCommand,
  deps: ChromeBridgeDeps,
): Promise<unknown> {
  const model = await deps.readModel();
  const windowId = await deps.focusedWindowId(model);
  const deckReq = async (message: ExtensionRequest): Promise<unknown> => {
    const answer = await deps.deckRequest(message, windowId);
    if (answer === NOT_HANDLED) {
      throw new Error(`Chrome Deck could not handle "${message.type}" for this tab.`);
    }
    return answer;
  };
  const parseWhen = (when: string | undefined) => {
    if (when === undefined) return undefined;
    const schedule = parseTimerSchedule(when, new Date(deps.now()));
    if (!schedule || !isAllowedTimerEnd(schedule.endAt, deps.now())) {
      throw new Error(`Could not read timer time "${when}". Use e.g. "45m" or "every 25 minutes" (1 minute to 31 days).`);
    }
    return schedule;
  };

  switch (command.type) {
    case "listSpaces":
      return deckReq({ type: "getSpaces" });
    case "listTabs": {
      const all = await summaries(model, deps);
      const active = activeDeckIds(model);
      return all
        .filter((tab) => command.spaceId === undefined || tab.spaceId === command.spaceId)
        .filter((tab) => command.folderId === undefined || tab.folderId === command.folderId)
        .map((tab) => (active.has(tab.deckId) ? { ...tab, active: true } : tab));
    }
    case "listFolders":
      return model.state.folders.map((folder) => ({
        id: folder.id,
        name: folder.name,
        spaceId: folder.spaceId,
        spaceName: spaceNameOf(model, folder.spaceId) ?? "",
        collapsed: folder.collapsed ?? false,
        pinned: folder.pinned !== false,
      }));
    case "activateTab":
      requireTab(model, command.deckTabId);
      await deckReq({ type: "switchTab", domId: command.deckTabId });
      return { activated: command.deckTabId };
    case "closeTabs":
      for (const id of command.deckTabIds) requireTab(model, id);
      await deckReq({ type: "removeDeckTabs", ids: command.deckTabIds });
      return { closed: command.deckTabIds.length };
    case "unloadTabs":
      for (const id of command.deckTabIds) requireTab(model, id);
      await deps.dispatch({ type: "unload", deckTabIds: command.deckTabIds });
      return { unloaded: command.deckTabIds.length };
    case "switchSpace":
      requireSpace(model, command.spaceId);
      await deckReq({ type: "switchSpace", spaceId: command.spaceId });
      return { switched: command.spaceId };
    case "createSpace": {
      const known = new Set(model.state.spaces.map((space) => space.id));
      await deps.dispatch({ type: "createSpace", name: command.name, windowId });
      const created = (await deps.readModel()).state.spaces.find(
        (space) => !known.has(space.id),
      );
      if (!created) throw new Error("Could not create the space.");
      return { spaceId: created.id };
    }
    case "renameSpace":
      requireSpace(model, command.spaceId);
      await deps.dispatch({ type: "renameSpace", spaceId: command.spaceId, name: command.name });
      return { renamed: command.spaceId };
    case "deleteSpace": {
      for (const id of command.spaceIds) requireSpace(model, id);
      for (const id of command.spaceIds) {
        await deps.dispatch({ type: "deleteSpace", spaceId: id });
      }
      return { deleted: command.spaceIds.length };
    }
    case "createFolder": {
      const spaceId =
        command.spaceId ??
        model.session.windows[String(windowId)]?.spaceId ??
        model.state.lastSpaceId;
      if (!spaceId) throw new Error("No space to add the folder to.");
      requireSpace(model, spaceId);
      const known = new Set(model.state.folders.map((folder) => folder.id));
      await deps.dispatch({
        type: "createFolder",
        spaceId,
        name: command.name,
        ...(command.pinned != null ? { pinned: command.pinned } : {}),
      });
      const created = (await deps.readModel()).state.folders.find(
        (folder) => !known.has(folder.id),
      );
      if (!created) throw new Error("Could not create the folder.");
      if (command.deckTabIds?.length) {
        for (const id of command.deckTabIds) requireTab(model, id);
        await deps.dispatch({
          type: "move",
          deckTabIds: command.deckTabIds,
          to: { section: "pinned", spaceId, folderId: created.id },
        });
      }
      return { folderId: created.id };
    }
    case "renameFolder":
      requireFolder(model, command.folderId);
      await deps.dispatch({
        type: "renameFolder",
        folderId: command.folderId,
        name: command.name,
      });
      return { renamed: command.folderId };
    case "deleteFolder":
      for (const id of command.folderIds) requireFolder(model, id);
      for (const id of command.folderIds) {
        await deps.dispatch({ type: "deleteFolder", folderId: id });
      }
      return { deleted: command.folderIds.length };
    case "moveFolder": {
      const folder = requireFolder(model, command.folderId);
      requireSpace(model, command.spaceId);
      await deps.dispatch({
        type: "placeFolder",
        folderId: folder.id,
        pinned: folder.pinned !== false,
        spaceId: command.spaceId,
      });
      return { moved: command.folderId };
    }
    case "moveTabsToFolder": {
      const folder = requireFolder(model, command.folderId);
      for (const id of command.deckTabIds) requireTab(model, id);
      await deps.dispatch({
        type: "move",
        deckTabIds: command.deckTabIds,
        to: { section: "pinned", spaceId: folder.spaceId, folderId: folder.id },
      });
      return { moved: command.deckTabIds.length };
    }
    case "removeTabsFromFolder": {
      for (const id of command.deckTabIds) {
        const tab = requireTab(model, id);
        if (!tab.folderId || tab.kind === "essential") continue;
        await deps.dispatch({
          type: "move",
          deckTabIds: [id],
          to: { section: tab.kind === "pinned" ? "pinned" : "normal", spaceId: tab.spaceId! },
        });
      }
      return { moved: command.deckTabIds.length };
    }
    case "moveTabsToSpace":
      requireSpace(model, command.spaceId);
      for (const id of command.deckTabIds) requireTab(model, id);
      await deckReq({
        type: "moveDeckTabsToSpace",
        ids: command.deckTabIds,
        spaceId: command.spaceId,
      });
      return { moved: command.deckTabIds.length };
    case "setEssential":
      for (const id of command.deckTabIds) requireTab(model, id);
      await deckReq({ type: "setDeckTabsEssential", ids: command.deckTabIds, essential: command.essential });
      return { updated: command.deckTabIds.length };
    case "setPinned":
      for (const id of command.deckTabIds) requireTab(model, id);
      await deckReq({ type: "setDeckTabsPinned", ids: command.deckTabIds, pinned: command.pinned });
      return { updated: command.deckTabIds.length };
    case "renameTab":
      requireTab(model, command.deckTabId);
      await deps.dispatch({ type: "renameTab", deckTabId: command.deckTabId, name: command.label });
      return { renamed: command.deckTabId };
    case "moveTabAfter": {
      const mover = requireTab(model, command.deckTabId);
      const target = requireTab(model, command.targetDeckTabId);
      const groupOf = (tab: DeckTab) =>
        tab.kind === "essential"
          ? "essential"
          : tab.folderId
            ? `folder:${tab.folderId}`
            : `${tab.spaceId ?? ""}:${tab.kind}`;
      if (groupOf(mover) !== groupOf(target)) {
        throw new Error("moveTabAfter stays within one space section or folder in Chrome Deck.");
      }
      const group = model.state.tabs.filter((tab) => groupOf(tab) === groupOf(target));
      const without = group.filter((tab) => tab.id !== mover.id);
      const at = without.findIndex((tab) => tab.id === target.id);
      if (at < 0) throw new Error("Target tab is not in the same list.");
      const order = [
        ...without.slice(0, at + 1),
        mover,
        ...without.slice(at + 1),
      ].map((tab) => tab.id);
      await deps.dispatch({ type: "reorder", deckTabIds: order });
      return { moved: command.deckTabId };
    }
    case "openTab": {
      if (command.spaceId) requireSpace(model, command.spaceId);
      if (command.folderId) requireFolder(model, command.folderId);
      const chromeTabId = await deps.createChromeTab(command.url, command.active);
      let deckTabId: string | undefined;
      for (let attempt = 0; attempt < 20 && !deckTabId; attempt += 1) {
        const current = await deps.readModel();
        deckTabId = Object.entries(current.session.links).find(
          ([, link]) => link.chromeTabId === chromeTabId,
        )?.[0];
        if (!deckTabId) {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      }
      if (!deckTabId) {
        throw new Error("Chrome Deck did not adopt the new tab.");
      }
      const after = await deps.readModel();
      const tab = requireTab(after, deckTabId);
      if (command.folderId) {
        const folder = requireFolder(after, command.folderId);
        await deps.dispatch({
          type: "move",
          deckTabIds: [deckTabId],
          to: { section: "pinned", spaceId: folder.spaceId, folderId: folder.id },
        });
      } else if (command.spaceId && tab.spaceId !== command.spaceId) {
        await deckReq({ type: "moveDeckTabsToSpace", ids: [deckTabId], spaceId: command.spaceId });
      }
      if (command.pinned && !command.folderId) {
        await deckReq({ type: "setDeckTabsPinned", ids: [deckTabId], pinned: true });
      }
      return { deckTabId, chromeTabId };
    }
    case "listTimers": {
      const byChromeId = new Map<string, string>();
      for (const [deckId, link] of Object.entries(model.session.links)) {
        byChromeId.set(String(link.chromeTabId), deckId);
      }
      const now = deps.now();
      return (await deps.timers.list())
        .filter((timer) => timer.endAt > now)
        .flatMap((timer) => {
          const deckId = timer.domId ?? byChromeId.get(String(timer.tabId));
          return deckId
            ? [{
                deckId,
                chromeTabId: timer.tabId || null,
                title: timer.title,
                url: timer.url,
                endAt: timer.endAt,
                ...(timer.repeat ? { repeat: timer.repeat } : {}),
              }]
            : [];
        });
    }
    case "setTimer": {
      for (const id of command.deckTabIds) requireTab(model, id);
      const schedule = parseWhen(command.when);
      for (const id of command.deckTabIds) {
        if (schedule) {
          await deps.timers.set(id, schedule.endAt, schedule.repeat);
        } else {
          await deps.timers.clear(id);
        }
      }
      return { updated: command.deckTabIds.length };
    }
    case "clearTimer":
      for (const id of command.deckTabIds) {
        await deps.timers.clear(id);
      }
      return { updated: command.deckTabIds.length };
    case "listTodos": {
      const rows = await deps.todos.get(model.state.tabs.map((tab) => tab.id));
      return rows.flatMap((row) => {
        if (!row.domId) return [];
        const tab = model.state.tabs.find((candidate) => candidate.id === row.domId);
        const link = model.session.links[row.domId];
        return [{
          deckId: row.domId,
          chromeTabId: link?.chromeTabId ?? null,
          title: tab?.title ?? "",
          url: tab?.url ?? "",
          status: row.status,
          spaceName: spaceNameOf(model, tab?.spaceId) ?? null,
        }];
      });
    }
    case "setTodo":
      for (const id of command.deckTabIds) {
        requireTab(model, id);
        await deps.todos.set(id, command.status === "done" ? "none" : "todo");
      }
      return { updated: command.deckTabIds.length };
    case "setStatus":
      for (const id of command.deckTabIds) {
        requireTab(model, id);
        await deps.statuses.set(id, command.light);
      }
      return { updated: command.deckTabIds.length };
    case "listTags":
      return deps.tags.definitions();
    case "setTabTags": {
      const known = new Set((await deps.tags.definitions()).map((def) => def.id));
      const tagIds = command.tagIds.filter((id) => known.has(id));
      for (const id of command.deckTabIds) {
        requireTab(model, id);
        await deps.tags.set(id, tagIds);
      }
      return { updated: command.deckTabIds.length };
    }
    case "getPinnedUrl": {
      const tab = requireTab(model, command.deckTabId);
      const link = model.session.links[tab.id];
      const live = link ? await deps.getChromeTab(link.chromeTabId) : undefined;
      return { url: tab.pinnedUrl ?? tab.url, currentUrl: live?.url ?? tab.url };
    }
    case "setPinnedUrl":
      requireTab(model, command.deckTabId);
      await deps.dispatch({ type: "setPinnedUrl", deckTabId: command.deckTabId, url: command.url });
      return { updated: command.deckTabId };
    case "replacePinnedUrlWithCurrent":
      requireTab(model, command.deckTabId);
      await deps.dispatch({ type: "setPinnedUrl", deckTabId: command.deckTabId });
      return { updated: command.deckTabId };
    case "detectForgeTabs": {
      const wanted = command.deckTabIds ? new Set(command.deckTabIds) : undefined;
      const results: unknown[] = [];
      for (const tab of model.state.tabs) {
        if (wanted && !wanted.has(tab.id)) continue;
        const link = model.session.links[tab.id];
        if (!link) continue;
        const ref = parseForgeUrl(tab.url);
        if (!ref) continue;
        const live = await deps.getChromeTab(link.chromeTabId);
        if (!live) continue;
        const pageInfo = await deps.forgePageInfo(link.chromeTabId, tab.url);
        const computed = buildForgeLabel(tab.url, live.title || tab.title, pageInfo) ?? "";
        if (command.dryRun) {
          results.push({
            deckId: tab.id,
            chromeTabId: link.chromeTabId,
            url: tab.url,
            label: computed,
            platform: ref.platform,
            applied: false,
          });
          continue;
        }
        const written = await deps.applyForgeLabel({
          id: link.chromeTabId,
          url: tab.url,
          title: live.title ?? tab.title,
          status: "complete",
        });
        results.push({
          deckId: tab.id,
          chromeTabId: link.chromeTabId,
          url: tab.url,
          label: written ?? computed,
          platform: ref.platform,
          applied: written !== undefined,
        });
      }
      return results;
    }
    case "listCustomTodos":
      return deps.readCustomTodos();
    case "addCustomTodo": {
      const schedule = parseWhen(command.when);
      const created = createCustomTodo(command.title, deps.newId(), deps.now());
      if (!created) throw new Error("A custom todo needs a title.");
      const stored = schedule
        ? (setCustomTodoTimer([created], created.id, schedule.endAt, deps.now(), schedule.repeat)[0] ??
          created)
        : created;
      const todos = await deps.readCustomTodos();
      await deps.writeCustomTodos([...todos, stored]);
      return stored;
    }
    case "deleteCustomTodo": {
      let todos = await deps.readCustomTodos();
      for (const id of command.ids) {
        todos = deleteCustomTodo(todos, id);
      }
      await deps.writeCustomTodos(todos);
      return { deleted: command.ids.length, alarmNames: command.ids.map(customTodoAlarmName) };
    }
    default: {
      const type = (command as { type: string }).type;
      throw new Error(`Chrome Deck bridge does not support "${type}".`);
    }
  }
}

export { TAG_DEFINITIONS_KEY };
