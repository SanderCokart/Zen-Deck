import packageJson from "@/package.json";
import type { DisplaySettings } from "@browser-deck/deck/features/settings/model/display-settings";
import type { ExtensionRequest, SearchSnapshot } from "@browser-deck/deck/shared/messaging/protocol";
import type { HostOverrideGroup, TabInfo } from "@browser-deck/deck/shared/types";
import {
  DEMO_FOLDERS,
  DEMO_GLOBAL_HOST_GROUPS,
  DEMO_HOST_GROUPS,
  DEMO_OTHER_TAB_HOST_OVERRIDES,
  DEMO_PROXY_REPORT,
  DEMO_SEEN_HOSTS,
  DEMO_TABS,
  demoSnapshot,
  demoStorage,
  demoTodos,
} from "@/screenshots/demo-data";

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
 * Stands in for the background script so the real UI can render without Zen.
 * Snapshot, storage and host-override replies come from the demo fixtures.
 */
export function installBrowserMock(
  displaySettings: DisplaySettings,
  { updateAvailable = false }: { updateAvailable?: boolean } = {},
): void {
  const busy = new URLSearchParams(window.location.search).get("busy") === "1";
  const snapshot: SearchSnapshot = demoSnapshot(Date.now(), { busy });
  const store: Record<string, unknown> = demoStorage(displaySettings);
  let tabGroups = DEMO_HOST_GROUPS.map((group) => ({ ...group }));
  const otherTabOverrides = DEMO_OTHER_TAB_HOST_OVERRIDES.map((entry) => ({
    tabId: entry.tabId,
    groups: entry.groups.map((group) => ({ ...group })),
  }));
  let globalGroups = DEMO_GLOBAL_HOST_GROUPS.map((group) => ({ ...group }));
  const storageListeners = new Set<StorageChangeListener>();
  const messageListeners = new Set<MessageListener>();

  const reply = (message: ExtensionRequest): unknown => {
    switch (message.type) {
      case "getSnapshot":
        return snapshot;
      case "getTodos":
        return demoTodos({ busy }).filter((todo) => message.tabIds.includes(todo.tabId));
      case "getTabs":
        return snapshot.tabs;
      case "getSpaces":
        return snapshot.spaces;
      case "getTimers":
        return snapshot.timers;
      case "getTab":
        if (message.tabId === undefined) return fallbackTab(0);
        return snapshot.tabs.find((tab) => tab.id === message.tabId) ?? fallbackTab(message.tabId);
      case "getHostOverrides":
        return otherTabOverrides.find((entry) => entry.tabId === message.tabId)?.groups ?? tabGroups;
      case "getGlobalHostOverrides":
        return globalGroups;
      case "setHostOverrides": {
        const other = otherTabOverrides.find((entry) => entry.tabId === message.tabId);
        if (other) {
          other.groups = message.groups as HostOverrideGroup[];
          return other.groups;
        }
        tabGroups = message.groups as HostOverrideGroup[];
        return tabGroups;
      }
      case "setGlobalHostOverrides":
        globalGroups = message.groups as HostOverrideGroup[];
        return globalGroups;
      case "getHostProxyStatus":
        return DEMO_PROXY_REPORT;
      case "getAllTabHostOverrides":
        return otherTabOverrides.map(({ tabId, groups }) => ({
          tabId,
          groups: groups.map((group) => ({ ...group })),
        }));
      case "getSeenHosts":
        return DEMO_SEEN_HOSTS;
      case "setTimer":
        return {
          tabId: message.tabId,
          endAt: message.endAt ?? Date.now() + 30 * 60_000,
          originalLabel: "",
          title: "",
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
          latest: updateAvailable
            ? {
                version: "4.1.0",
                zipUrl: "https://github.com/demo/releases/download/v4.1.0/demo-firefox.zip",
                releaseUrl: "https://github.com/demo/releases/tag/v4.1.0",
              }
            : null,
          updateAvailable,
          demo: false,
          canInstall: true,
          checkedAt: Date.now() - 20 * 60_000,
        };
      case "clearTimer":
        return { success: true as const, cleared: true };
      case "clearAllTimers":
        return { success: true as const, cleared: snapshot.timers.length };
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
        return undefined;
      case "createDeckFolder":
        return { id: "folder" };
      case "getFolders":
        return DEMO_FOLDERS;
      case "organizeForgeIssueTabs":
        return { foldersCreated: 0, tabsMoved: 0, skipped: 0 };
      case "stashForgeTabsInBookmarks":
        return { foldersCreated: 0, bookmarksCreated: 0, skipped: 0 };
      case "listChromeDeckSpaces":
        return [];
      case "switchChromeDeckSpace":
        return { tabsOpened: 0, foldersCreated: 0, tabsMoved: 0 };
      case "leaveChromeDeckSpace":
        return undefined;
      case "getPinnedUrl":
        return snapshot.tabs.find((tab) => tab.id === message.tabId)?.url ?? "https://example.com/";
      default: {
        const exhaustive: never = message;
        throw new Error(`Unhandled harness message: ${JSON.stringify(exhaustive)}`);
      }
    }
  };

  const local = {
    async get(keys?: string | string[] | Record<string, unknown> | null) {
      return pickStorage(store, keys);
    },
    async set(items: Record<string, unknown>) {
      const changes: Record<string, { newValue?: unknown; oldValue?: unknown }> = {};
      for (const [key, value] of Object.entries(items)) {
        changes[key] = { oldValue: store[key], newValue: value };
        store[key] = value;
      }
      for (const listener of storageListeners) {
        listener(changes, "local");
      }
    },
    async remove(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      const changes: Record<string, { newValue?: unknown; oldValue?: unknown }> = {};
      for (const key of list) {
        changes[key] = { oldValue: store[key], newValue: undefined };
        delete store[key];
      }
      for (const listener of storageListeners) {
        listener(changes, "local");
      }
    },
  };

  Object.assign(globalThis, {
    browser: {
      runtime: {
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
        local,
        onChanged: {
          addListener: (listener: StorageChangeListener) => {
            storageListeners.add(listener);
          },
          removeListener: (listener: StorageChangeListener) => {
            storageListeners.delete(listener);
          },
        },
      },
    },
  });
}

function fallbackTab(tabId: number): TabInfo {
  return DEMO_TABS[0] ?? { id: tabId, title: "Tab", url: "", favIconUrl: "", windowId: 1 };
}
