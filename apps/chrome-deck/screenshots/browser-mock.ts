import packageJson from "@/package.json";
import type { DisplaySettings } from "@browser-deck/deck/features/settings/model/display-settings";
import type {
  ExtensionRequest,
  SearchSnapshot,
} from "@browser-deck/deck/shared/messaging/protocol";
import type { TabInfo } from "@browser-deck/deck/shared/types";
import { CHROME_REQUIRED_SHORTCUTS } from "@/features/search/required-shortcuts";
import { DEMO_FOLDERS, DEMO_TABS, demoSnapshot, demoStorage, demoTodos } from "@/screenshots/demo-data";

type StorageChangeListener = (
  changes: Record<string, { newValue?: unknown; oldValue?: unknown }>,
  area: string,
) => void;

type MessageListener = (message: unknown) => unknown;

function isRequest(message: unknown): message is ExtensionRequest {
  return Boolean(message && typeof message === "object" && "type" in message);
}

function pickStorage(
  store: Record<string, unknown>,
  keys: string | string[] | Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (keys == null) {
    return { ...store };
  }
  if (typeof keys === "string") {
    return { [keys]: store[keys] };
  }
  if (Array.isArray(keys)) {
    return Object.fromEntries(keys.map((key) => [key, store[key]]));
  }
  return Object.fromEntries(Object.keys(keys).map((key) => [key, store[key] ?? keys[key]]));
}

/**
 * Stands in for the background service worker so the real Chrome surfaces
 * (Alt+F overlay, side panel, New Tab, settings, timer window) can render
 * without Chrome. Replies come from the demo fixtures; every Deck-owned
 * request (pin, folder, space, essential, reorder) is accepted quietly.
 */
export function installBrowserMock(
  displaySettings: DisplaySettings,
  { missingShortcuts = false }: { missingShortcuts?: boolean } = {},
): void {
  const snapshot: SearchSnapshot = demoSnapshot(Date.now());
  const store: Record<string, unknown> = demoStorage(displaySettings);
  const messageListeners = new Set<MessageListener>();

  const tabByDeckId = (deckTabId: string | undefined): TabInfo | undefined =>
    deckTabId ? DEMO_TABS.find((tab) => tab.domId === deckTabId) : undefined;

  const reply = (message: ExtensionRequest): unknown => {
    switch (message.type) {
      case "getSnapshot":
        return snapshot;
      case "getTodos":
        return demoTodos().filter(
          (todo) =>
            message.tabIds.includes(todo.tabId) ||
            (todo.domId !== undefined && (message.deckTabIds?.includes(todo.domId) ?? false)),
        );
      case "getTabs":
        return snapshot.tabs;
      case "getSpaces":
        return snapshot.spaces;
      case "getTimers":
        return snapshot.timers;
      case "getTab":
        return (
          (message.tabId !== undefined
            ? snapshot.tabs.find((tab) => tab.id === message.tabId)
            : undefined) ??
          tabByDeckId(message.deckTabId) ??
          DEMO_TABS[0]!
        );
      case "setTimer":
        return {
          timerId: "demo-new",
          tabId: message.tabId ?? 0,
          ...(message.deckTabId ? { domId: message.deckTabId } : {}),
          endAt: message.endAt ?? Date.now() + 30 * 60_000,
          originalLabel: "",
          title: "",
          url: "",
          ...(message.repeat ? { repeat: message.repeat } : {}),
        };
      case "getTabZoom":
        return 1;
      case "getBridgeStatus":
        return { connected: false };
      case "resetExtensionData":
        return undefined;
      case "getUpdateStatus":
        return {
          currentVersion: packageJson.version,
          latest: null,
          updateAvailable: false,
          demo: false,
          canInstall: false,
          checkedAt: Date.now() - 20 * 60_000,
        };
      case "clearTimer":
        return { success: true as const, cleared: true };
      case "clearAllTimers":
        return { success: true as const, cleared: snapshot.timers.length };
      case "getHostOverrides":
      case "setHostOverrides":
      case "getGlobalHostOverrides":
      case "getAllTabHostOverrides":
      case "getSeenHosts":
        return [];
      case "setGlobalHostOverrides":
        return message.groups;
      case "getHostProxyStatus":
        return { logPath: "", proxies: [] };
      case "getFolders":
        return DEMO_FOLDERS;
      case "createDeckFolder":
        return { id: "demo-folder" };
      case "organizeForgeIssueTabs":
        return { foldersCreated: 0, tabsMoved: 0, skipped: 0 };
      case "stashForgeTabsInBookmarks":
        return { foldersCreated: 0, bookmarksCreated: 0, skipped: 0 };
      case "listChromeDeckSpaces":
        return [];
      case "switchChromeDeckSpace":
        return { tabsOpened: 0, foldersCreated: 0, tabsMoved: 0 };
      case "getPinnedUrl": {
        const tab =
          (message.tabId !== undefined
            ? snapshot.tabs.find((candidate) => candidate.id === message.tabId)
            : undefined) ?? tabByDeckId(message.deckTabId);
        return tab?.pinnedUrl ?? tab?.url ?? "https://example.com/";
      }
      case "switchTab":
      case "switchSpace":
      case "openTimerPopup":
      case "openSettings":
      case "openHostOverridesPopup":
      case "hideOmnibar":
      case "openUpdate":
      case "installUpdate":
      case "setTabLabel":
      case "setTodo":
      case "setTabStatus":
      case "setTabTags":
      case "removeTagFromTabs":
      case "clearTodos":
      case "getDebugInfo":
      case "closeTab":
      case "reloadTabs":
      case "openTabs":
      case "sleepTabs":
      case "groupTabs":
      case "moveTabsToNamedSpace":
      case "moveTabToFolder":
      case "reorderDeckTabs":
      case "arrangeDeckTabs":
      case "toggleDeckFolder":
      case "placeDeckFolder":
      case "renameDeckTab":
      case "moveDeckTabsToFolder":
      case "setDeckTabsPinned":
      case "closeDeckTabs":
      case "reopenClosedDeckTab":
      case "removeDeckTabs":
      case "moveDeckFolderToSpace":
      case "moveDeckTabsToSpace":
      case "setDeckTabsEssential":
      case "createDeckSpace":
      case "renameDeckSpace":
      case "deleteDeckSpace":
      case "setDeckSpaceIcon":
      case "placeDeckEssential":
      case "renameDeckFolder":
      case "deleteDeckFolder":
      case "removeTabFromFolder":
      case "setPinnedUrl":
      case "replacePinnedUrlWithCurrent":
      case "openUrl":
      case "linkOpensNewTab":
      case "leaveChromeDeckSpace":
        return undefined;
      default: {
        const exhaustive: never = message;
        throw new Error(`Unhandled harness message: ${JSON.stringify(exhaustive)}`);
      }
    }
  };

  const storageListeners = new Set<StorageChangeListener>();
  const notify = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => {
    for (const listener of storageListeners) {
      listener(changes, "local");
    }
  };
  const makeArea = (target: Record<string, unknown>) => ({
    async get(keys?: string | string[] | Record<string, unknown> | null) {
      return pickStorage(target, keys);
    },
    async set(items: Record<string, unknown>) {
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      for (const [key, value] of Object.entries(items)) {
        changes[key] = { oldValue: target[key], newValue: value };
        target[key] = value;
      }
      notify(changes);
    },
    async remove(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      for (const key of list) {
        changes[key] = { oldValue: target[key], newValue: undefined };
        delete target[key];
      }
      notify(changes);
    },
  });

  Object.assign(globalThis, {
    browser: {
      runtime: {
        id: "chrome-deck-harness",
        sendMessage: async (message: unknown) => {
          if (!isRequest(message)) {
            return undefined;
          }
          return reply(message);
        },
        onMessage: {
          addListener: (listener: MessageListener) => {
            messageListeners.add(listener);
          },
          removeListener: (listener: MessageListener) => {
            messageListeners.delete(listener);
          },
        },
        getURL: (path: string) => path,
      },
      storage: {
        local: makeArea(store),
        session: makeArea({}),
        onChanged: {
          addListener: (listener: StorageChangeListener) => {
            storageListeners.add(listener);
          },
          removeListener: (listener: StorageChangeListener) => {
            storageListeners.delete(listener);
          },
        },
      },
      windows: {
        getCurrent: async () => ({ id: 1 }),
      },
      tabs: {
        create: async () => ({ id: 999 }),
      },
      commands: {
        // Bound, so the shortcut notice stays out of the shots, unless
        // the scene asks for `?missingShortcuts=1` to show it.
        getAll: async () =>
          missingShortcuts
            ? CHROME_REQUIRED_SHORTCUTS.map((shortcut) => ({ name: shortcut.name, shortcut: "" }))
            : CHROME_REQUIRED_SHORTCUTS.map((shortcut) => ({
                name: shortcut.name,
                shortcut: shortcut.key,
              })),
      },
      bookmarks: {
        getTree: async () => [{ id: "1", title: "Bookmarks bar", children: [] }],
        create: async (node: Record<string, unknown>) => ({ id: "demo-bookmark", ...node }),
      },
    },
  });
}
