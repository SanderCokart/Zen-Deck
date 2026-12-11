/**
 * The search UI's tab-list requests, answered from Deck state while Deck
 * owns the tabs (plan phase 3). `handleDeckRequest` returns `NOT_HANDLED`
 * for requests that stay on the Chrome path (timers, labels, forge, …).
 */
import type {
  ExtensionRequest,
  SearchSnapshot,
  TabInfo,
} from "@browser-deck/deck/shared/messaging/protocol";
import { findTab, findTabByChromeId, windowSpaceId, type DeckEvent } from "../model/reducer";
import type { DeckModel, DeckTab } from "../model/schema";
import { deckFolderInfos, deckSpaceInfos, deckTabInfos } from "./snapshot";

export const NOT_HANDLED = Symbol("not handled");

export type DeckRequestDeps = {
  read(): Promise<DeckModel>;
  dispatch(event: DeckEvent): Promise<void>;
  /** Adds timers, labels and forge data to the rows, as the Chrome path does. */
  compose(tabs: TabInfo[]): Promise<SearchSnapshot>;
  /** The window's active tab when it is Deck's New Tab page. */
  newTabIn(windowId: number): Promise<number | undefined>;
};

/** Whether the tab is the one on screen in the window it is live in. */
export function isOnScreen(model: DeckModel, deckTabId: string): boolean {
  const link = model.session.links[deckTabId];
  if (!link) return false;
  return model.session.windows[String(link.windowId)]?.activeChromeTabId === link.chromeTabId;
}

function closeEvent(model: DeckModel, tab: DeckTab, windowId: number): DeckEvent {
  const link = model.session.links[tab.id];
  return {
    type: "closeOrUnload",
    windowId: link?.windowId ?? windowId,
    deckTabId: tab.id,
    active: isOnScreen(model, tab.id),
  };
}

function byChromeIds(model: DeckModel, chromeTabIds: readonly number[]) {
  const deck: DeckTab[] = [];
  const chrome: number[] = [];
  for (const id of chromeTabIds) {
    const tab = findTabByChromeId(model, id);
    if (tab) deck.push(tab);
    else chrome.push(id);
  }
  return { deck, chrome };
}

/** The Deck tab a pinned-URL request names: by Deck id, else by Chrome id. */
function pinnedTarget(model: DeckModel, message: { tabId?: number; deckTabId?: string }) {
  if (message.deckTabId) return model.state.tabs.find((tab) => tab.id === message.deckTabId);
  return message.tabId == null ? undefined : findTabByChromeId(model, message.tabId);
}

export async function handleDeckRequest(
  message: ExtensionRequest,
  windowId: number,
  deps: DeckRequestDeps,
): Promise<unknown> {
  switch (message.type) {
    case "getSnapshot": {
      const model = await deps.read();
      // Zen's Spaces grid: the Deck spaces, the window's own marked active.
      return { ...(await deps.compose(deckTabInfos(model, windowId))), spaces: deckSpaceInfos(model, windowId) };
    }
    case "getSpaces":
      return deckSpaceInfos(await deps.read(), windowId);
    case "switchSpace":
      await deps.dispatch({ type: "switchSpace", windowId, spaceId: message.spaceId });
      return undefined;
    case "getTabs":
      return (await deps.compose(deckTabInfos(await deps.read(), windowId))).tabs;
    case "getTab": {
      const rows = (await deps.compose(deckTabInfos(await deps.read(), windowId))).tabs;
      const row = rows.find(
        (candidate) =>
          (message.deckTabId != null && candidate.domId === message.deckTabId) ||
          (message.tabId != null && candidate.id === message.tabId),
      );
      return row ?? NOT_HANDLED;
    }
    case "getFolders":
      return deckFolderInfos(await deps.read(), windowId);
    case "switchTab": {
      const model = await deps.read();
      const tab = message.domId
        ? findTab(model.state, message.domId)
        : message.tabId != null
          ? findTabByChromeId(model, message.tabId)
          : undefined;
      if (!tab) return NOT_HANDLED;
      const newTab = await deps.newTabIn(windowId).catch(() => undefined);
      await deps.dispatch({
        type: "open",
        deckTabId: tab.id,
        windowId,
        ...(newTab != null ? { replaceChromeTabId: newTab } : {}),
      });
      return undefined;
    }
    case "closeTab": {
      const model = await deps.read();
      const tab = findTabByChromeId(model, message.tabId);
      if (!tab) return NOT_HANDLED;
      await deps.dispatch(closeEvent(model, tab, windowId));
      return undefined;
    }
    case "closeDeckTabs": {
      for (const id of message.ids) {
        const model = await deps.read();
        const tab = findTab(model.state, id);
        if (tab) await deps.dispatch(closeEvent(model, tab, windowId));
      }
      return undefined;
    }
    case "createDeckSpace":
      await deps.dispatch({ type: "createSpace", name: message.name, windowId });
      return undefined;
    case "renameDeckSpace":
      await deps.dispatch({ type: "renameSpace", spaceId: message.id, name: message.name });
      return undefined;
    case "deleteDeckSpace":
      await deps.dispatch({ type: "deleteSpace", spaceId: message.id });
      return undefined;
    case "setDeckSpaceIcon":
      await deps.dispatch({ type: "setSpaceIcon", spaceId: message.id, icon: message.icon });
      return undefined;
    case "placeDeckEssential":
      await deps.dispatch({
        type: "move",
        deckTabIds: [message.id],
        to: { section: "essentials", ...(message.beforeId ? { beforeId: message.beforeId } : {}) },
      });
      return undefined;
    case "moveDeckTabsToSpace": {
      const model = await deps.read();
      // Pins stay pins, normal tabs stay normal; an essential lands as a pin.
      for (const id of message.ids) {
        const tab = findTab(model.state, id);
        if (!tab || tab.spaceId === message.spaceId) continue;
        await deps.dispatch({
          type: "move",
          deckTabIds: [id],
          to: { section: tab.kind === "normal" ? "normal" : "pinned", spaceId: message.spaceId },
        });
      }
      return undefined;
    }
    case "setDeckTabsEssential": {
      if (message.essential) {
        await deps.dispatch({ type: "move", deckTabIds: message.ids, to: { section: "essentials" } });
        return undefined;
      }
      const model = await deps.read();
      const spaceId = windowSpaceId(model.session, windowId) ?? model.state.lastSpaceId;
      if (!spaceId) return undefined;
      await deps.dispatch({ type: "move", deckTabIds: message.ids, to: { section: "pinned", spaceId } });
      return undefined;
    }
    case "removeDeckTabs":
      await deps.dispatch({ type: "removeTabs", deckTabIds: message.ids });
      return undefined;
    case "reopenClosedDeckTab":
      await deps.dispatch({ type: "reopenClosedTab", windowId });
      return undefined;
    case "reloadTabs": {
      if (!message.deckTabIds?.length) return NOT_HANDLED;
      const model = await deps.read();
      const chromeIds: number[] = [];
      for (const id of message.deckTabIds) {
        const link = model.session.links[id];
        if (link) chromeIds.push(link.chromeTabId);
        // Unloaded: reloading loads it in this window.
        else if (findTab(model.state, id)) {
          await deps.dispatch({ type: "open", deckTabId: id, windowId });
        }
      }
      await Promise.all(
        [...message.tabIds, ...chromeIds].map((chromeTabId) => browser.tabs.reload(chromeTabId)),
      );
      return undefined;
    }
    case "sleepTabs": {
      const model = await deps.read();
      const { deck, chrome } = byChromeIds(model, message.tabIds);
      const deckIds = [
        ...deck.map((tab) => tab.id),
        ...(message.deckTabIds ?? []).filter((id) => findTab(model.state, id)),
      ];
      if (deckIds.length > 0) {
        await deps.dispatch({ type: "unload", deckTabIds: deckIds });
      }
      return chrome.length > 0 ? NOT_HANDLED : undefined;
    }
    case "reorderDeckTabs":
      await deps.dispatch({ type: "reorder", deckTabIds: message.ids });
      return undefined;
    case "renameDeckTab":
      await deps.dispatch({ type: "renameTab", deckTabId: message.deckTabId, name: message.name });
      return undefined;
    case "placeDeckFolder": {
      // Placed in this window's space: a folder brought over from another
      // space (held on its icon while dragging) moves here with its tabs.
      const spaceId = windowSpaceId((await deps.read()).session, windowId);
      await deps.dispatch({
        type: "placeFolder",
        folderId: message.folderId,
        pinned: message.pinned,
        ...(message.beforeFolderId ? { beforeFolderId: message.beforeFolderId } : {}),
        ...(spaceId ? { spaceId } : {}),
      });
      return undefined;
    }
    case "moveDeckFolderToSpace": {
      const folder = (await deps.read()).state.folders.find((row) => row.id === message.id);
      if (!folder || folder.spaceId === message.spaceId) return undefined;
      await deps.dispatch({
        type: "placeFolder",
        folderId: folder.id,
        pinned: folder.pinned !== false,
        spaceId: message.spaceId,
      });
      return undefined;
    }
    case "toggleDeckFolder":
      await deps.dispatch({ type: "toggleFolder", folderId: message.folderId });
      return undefined;
    case "arrangeDeckTabs": {
      const spaceId = windowSpaceId((await deps.read()).session, windowId);
      if (!spaceId) return undefined;
      await deps.dispatch({ type: "arrange", spaceId, pinned: message.pinned, normal: message.normal });
      return undefined;
    }
    case "setDeckTabsPinned": {
      const spaceId = windowSpaceId((await deps.read()).session, windowId);
      await deps.dispatch(
        message.pinned
          ? { type: "pin", deckTabIds: message.ids }
          : { type: "unpin", deckTabIds: message.ids, ...(spaceId ? { spaceId } : {}) },
      );
      return undefined;
    }
    case "moveDeckTabsToFolder": {
      const model = await deps.read();
      const spaceId = windowSpaceId(model.session, windowId) ?? model.state.lastSpaceId;
      if (!spaceId) return undefined;
      await deps.dispatch({
        type: "move",
        deckTabIds: message.ids,
        to: {
          section: "pinned",
          spaceId,
          ...(message.folderId ? { folderId: message.folderId } : {}),
        },
      });
      return undefined;
    }
    case "removeTabFromFolder": {
      const model = await deps.read();
      const tab = findTabByChromeId(model, message.tabId);
      if (!tab?.spaceId) return NOT_HANDLED;
      await deps.dispatch({
        type: "move",
        deckTabIds: [tab.id],
        to: { section: "pinned", spaceId: tab.spaceId },
      });
      return undefined;
    }
    case "createDeckFolder": {
      const before = await deps.read();
      const spaceId = windowSpaceId(before.session, windowId) ?? before.state.lastSpaceId;
      if (!spaceId) throw new Error("No space to add the folder to.");
      const known = new Set(before.state.folders.map((folder) => folder.id));
      await deps.dispatch({
        type: "createFolder",
        spaceId,
        name: message.name,
        ...(message.pinned != null ? { pinned: message.pinned } : {}),
      });
      const created = (await deps.read()).state.folders.find((folder) => !known.has(folder.id));
      if (!created) throw new Error("Could not create the folder.");
      return { id: created.id };
    }
    case "renameDeckFolder":
      await deps.dispatch({ type: "renameFolder", folderId: message.id, name: message.name });
      return undefined;
    case "deleteDeckFolder":
      await deps.dispatch({ type: "deleteFolder", folderId: message.id });
      return undefined;
    case "getPinnedUrl": {
      const tab = pinnedTarget(await deps.read(), message);
      if (!tab) return NOT_HANDLED;
      return tab.pinnedUrl ?? tab.url;
    }
    case "setPinnedUrl": {
      const tab = pinnedTarget(await deps.read(), message);
      if (!tab) return NOT_HANDLED;
      await deps.dispatch({ type: "setPinnedUrl", deckTabId: tab.id, url: message.url });
      return undefined;
    }
    case "replacePinnedUrlWithCurrent": {
      const tab = pinnedTarget(await deps.read(), message);
      if (!tab) return NOT_HANDLED;
      await deps.dispatch({ type: "setPinnedUrl", deckTabId: tab.id });
      return undefined;
    }
    default:
      return NOT_HANDLED;
  }
}
