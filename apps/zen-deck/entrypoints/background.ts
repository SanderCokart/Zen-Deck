import { DEBUG, debugLog, debugWarn } from "@browser-deck/core/debug";
import { registerCommands } from "@/app/background/commands";
import { registerMessageRouter } from "@/app/background/message-router";
import { registerContextMenus } from "@/app/background/context-menus";
import { formatError, LOG_PREFIX } from "@browser-deck/deck/shared/log";
import { registerPopupWindowTracking } from "@/app/background/popup-tracking";
import { openSettingsPopup } from "@/features/settings/background/popup";
import {
  startSettingsBackup,
  wipeExtensionData,
} from "@/features/settings/background/settings-backup";
import { openCustomTimerPopup } from "@/features/timers/background/popup";
import { openHostOverridesPopup } from "@/features/hosts/background/popup";
import {
  getOmnibarAnchorTabId,
  hideOmnibar,
  OMNIBAR_PAGE,
  openOmnibarView,
  preloadOmnibar,
} from "@/features/search/background/omnibar";
import {
  createCachedSnapshotReader,
  createSnapshotReader,
  notifySnapshotChanged,
  registerSnapshotChangeNotifications,
} from "@/features/search/background/snapshot";
import {
  BRIDGE_STATUS_CHANGED_TYPE,
  searchSnapshotSchema,
  TAB_ZOOM_CHANGED_TYPE,
} from "@browser-deck/deck/shared/messaging/protocol";
import * as v from "valibot";
import { createTabQuery } from "@/features/zen/tabs-query";
import { createTabSwitcher } from "@/features/zen/tabs-switch";
import { createTimerService } from "@/features/timers/background/timer-service";
import { createZenWorkspaceAdapter } from "@/features/zen/adapter";
import { enableEmptyTabHome } from "@/features/zen/empty-tab-home";
import { organizeForgeIssueTabs } from "@/features/forge/background/forge-tab-organize-service";
import { logZenDebugInfo, warmUpZenTabsApi } from "@/features/zen/debug";
import { isAllowedTimerEnd } from "@browser-deck/deck/features/timers/model/timer";
import { isUsableTabId } from "@browser-deck/deck/shared/types";
import {
  readTabLastOpened,
  recordTabLastOpened,
  registerTabLastOpenedTracking,
} from "@/features/zen/tab-last-opened";
import { registerBrowserExternalTabReuse } from "@/features/intercept/background/external-tab";
import { registerBrowserPageLinkReuse } from "@/features/intercept/background/page-link";
import { startBridgeClient } from "@/features/bridge/background/bridge-client";
import { createBridgeCommandHandler } from "@/features/bridge/background/zen-commands";
import {
  ESSENTIAL_TAB_NAMES_KEY,
  parseEssentialTabNames,
} from "@browser-deck/deck/features/search/model/essential-tab-names";
import { BRIDGE_TOKEN_STORAGE_KEY } from "@browser-deck/deck/shared/messaging/bridge-protocol";
import { createTodoService } from "@/features/todos/background/todo-service";
import { createCustomTodoTimers } from "@/features/todos/background/custom-todo-timers";
import { createTablessTimers } from "@/features/timers/background/tabless-timers";
import {
  TABLESS_TIMERS_STORAGE_KEY,
  parseTablessTimers,
  tablessTimerIdFromAlarm,
} from "@browser-deck/deck/features/timers/model/tabless-timer";
import {
  CUSTOM_TODOS_STORAGE_KEY,
  customTodoIdFromAlarm,
  parseCustomTodos,
} from "@browser-deck/deck/features/todos/model/custom-todo";
import { createStatusService } from "@/features/status/background/status-service";
import { createTagService } from "@/features/tags/background/tag-service";
import { detectForgeLabels } from "@/features/forge/background/label-command";
import { getForgePageInfo } from "@/features/forge/background/page-info";
import {
  createTargetBranchService,
  registerTargetBranchCollection,
} from "@/features/forge/background/target-branch-service";
import {
  createForgeLabelService,
  registerForgeLabelCollection,
} from "@/features/forge/background/forge-label-service";
import {
  createHostOverrideService,
  parseHostOverrideNotificationTabId,
  registerHostOverrides,
} from "@/features/hosts/background/host-override-service";
import {
  createUpdateService,
  registerUpdateChecks,
} from "@/features/updates/background/update-service";

export default defineBackground(() => {
  debugLog(`${LOG_PREFIX} background started at`, new Date().toISOString());
  void startSettingsBackup().catch((error) => {
    debugWarn(`${LOG_PREFIX} Could not start settings backup:`, formatError(error));
  });
  const workspace = createZenWorkspaceAdapter({
    logDebugInfo: (context, anchorTabId) => logZenDebugInfo(workspace, context, anchorTabId),
  });
  const { queryTabs, getTabInfo, getSpaces, listAllTabs } = createTabQuery(workspace);
  const { switchToTab, switchToSpace } = createTabSwitcher(workspace);
  const timerService = createTimerService({
    setLabel: (label, tabId, silent) => workspace.setLabel(label, tabId, silent),
    listTabs: listAllTabs,
  });

  const todoService = createTodoService();
  const customTodoTimers = createCustomTodoTimers({
    readTodos: async () =>
      parseCustomTodos(
        (await browser.storage.local.get(CUSTOM_TODOS_STORAGE_KEY))[CUSTOM_TODOS_STORAGE_KEY],
      ),
    writeTodos: (todos) => browser.storage.local.set({ [CUSTOM_TODOS_STORAGE_KEY]: todos }),
  });
  const tablessTimers = createTablessTimers({
    readTimers: async () =>
      parseTablessTimers(
        (await browser.storage.local.get(TABLESS_TIMERS_STORAGE_KEY))[TABLESS_TIMERS_STORAGE_KEY],
      ),
    writeTimers: (timers) => browser.storage.local.set({ [TABLESS_TIMERS_STORAGE_KEY]: timers }),
  });
  const statusService = createStatusService();
  const tagService = createTagService();
  const hostOverrideService = createHostOverrideService();
  const updateService = createUpdateService();
  registerUpdateChecks(updateService);
  const targetBranchService = createTargetBranchService({ getPageInfo: getForgePageInfo });
  registerTargetBranchCollection(targetBranchService);
  const forgeLabelService = createForgeLabelService({ getPageInfo: getForgePageInfo });
  registerForgeLabelCollection(forgeLabelService);

  const snapshotCache = createCachedSnapshotReader(
    createSnapshotReader({
      queryTabs,
      getSpaces,
      getTimers: timerService.getActiveTimers,
      getStatuses: statusService.getStatuses,
      getTags: tagService.getTags,
      readLastOpened: readTabLastOpened,
      readTargetBranches: targetBranchService.read,
      readForgeLabels: forgeLabelService.read,
    }),
  );
  const notify = () => {
    snapshotCache.invalidate();
    notifySnapshotChanged();
  };
  const getSnapshot = async (anchorTabId?: number) =>
    v.parse(searchSnapshotSchema, await snapshotCache.getSnapshot(anchorTabId));
  // Todos come in their own request, after the tab list, so a slow session read does not hold it up.
  const getTodos = (tabIds: number[]) => todoService.getTodos(tabIds);

  registerContextMenus({
    timers: timerService,
    todos: todoService,
    hosts: hostOverrideService,
    onChanged: notify,
  });
  registerHostOverrides(hostOverrideService);
  registerPopupWindowTracking();
  const tabReuseDeps = {
    listTabs: (anchorTabId?: number) => workspace.listTabs(anchorTabId),
    activateTab: (tabId?: number, domId?: string, anchorTabId?: number) =>
      workspace.activateTab(tabId, domId, anchorTabId),
    removeTab: (tabId: number) => browser.tabs.remove(tabId),
    recordOpened: recordTabLastOpened,
  };
  registerBrowserExternalTabReuse(tabReuseDeps);
  const pageLinkReuse = registerBrowserPageLinkReuse(tabReuseDeps);
  registerCommands(workspace, {
    warmSnapshot: (anchorTabId) => {
      void snapshotCache.getSnapshot(anchorTabId).catch(() => {
        // The overlay's own request reports the failure.
      });
    },
  });
  registerSnapshotChangeNotifications(150, snapshotCache.invalidate);
  // An open overlay re-reads its tab's zoom, so it keeps its size on screen.
  browser.tabs.onZoomChange.addListener(() => {
    void browser.runtime.sendMessage({ type: TAB_ZOOM_CHANGED_TYPE }).catch(() => {
      // No overlay is listening.
    });
  });
  // Each window gets its overlay built while idle, so Alt+F only has to show it.
  void preloadOmnibar();
  browser.windows.onFocusChanged.addListener((windowId) => {
    if (windowId !== browser.windows.WINDOW_ID_NONE) void preloadOmnibar();
  });
  // A space with no tab selected shows the deck instead of a blank panel.
  const enableHome = () => {
    void enableEmptyTabHome(browser.runtime.getURL("/home.html")).catch((error: unknown) => {
      debugLog(`${LOG_PREFIX} Empty-tab home failed:`, formatError(error));
    });
  };
  enableHome();
  browser.windows.onCreated.addListener(enableHome);
  registerTabLastOpenedTracking();

  if (DEBUG) {
    browser.tabs.onActivated.addListener(() => {
      void warmUpZenTabsApi(workspace);
    });
    void warmUpZenTabsApi(workspace);
  }

  void timerService.restorePersistedTimers().catch((error) => {
    debugWarn(`${LOG_PREFIX} Could not restore persisted timers:`, formatError(error));
  });
  browser.windows.onCreated.addListener(() => {
    void timerService.restorePersistedTimers().catch((error) => {
      debugWarn(`${LOG_PREFIX} Could not restore persisted timers:`, formatError(error));
    });
  });
  setInterval(() => {
    void timerService.tickActiveTimers();
  }, 1000);

  browser.notifications.onClicked.addListener((notificationId) => {
    const hostOverrideTabId = parseHostOverrideNotificationTabId(notificationId);
    if (hostOverrideTabId !== undefined) {
      void switchToTab(hostOverrideTabId, undefined, hostOverrideTabId).catch((error) => {
        debugWarn(`${LOG_PREFIX} Could not open routed tab from notification:`, formatError(error));
      });
      return;
    }
    void timerService
      .resolveNotificationClick(notificationId)
      .then(async (target) => {
        if (target?.kind === "tab") {
          await switchToTab(target.tabId, undefined, target.tabId);
        } else if (target?.kind === "search") {
          await openOmnibarView({ kind: "search", query: target.query });
        }
      })
      .catch((error) => {
        debugWarn(`${LOG_PREFIX} Could not open timed tab from notification:`, formatError(error));
      });
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name.startsWith("tab-timer:")) {
      const tabId = Number(alarm.name.slice("tab-timer:".length));
      if (isUsableTabId(tabId)) {
        void timerService.finishTimer(tabId, true);
      }
    }
    if (customTodoIdFromAlarm(alarm.name) !== null) {
      void customTodoTimers.finish(alarm.name).catch((error) => {
        debugWarn(`${LOG_PREFIX} Could not finish custom todo timer:`, formatError(error));
      });
    }
    if (tablessTimerIdFromAlarm(alarm.name) !== null) {
      void tablessTimers.finish(alarm.name).catch((error) => {
        debugWarn(`${LOG_PREFIX} Could not finish timer:`, formatError(error));
      });
    }
  });
  void customTodoTimers.hydrate().catch((error) => {
    debugWarn(`${LOG_PREFIX} Could not restore custom todo timers:`, formatError(error));
  });
  void tablessTimers.hydrate().catch((error) => {
    debugWarn(`${LOG_PREFIX} Could not restore timers:`, formatError(error));
  });

  browser.tabs.onCreated.addListener((tab) => {
    if (isUsableTabId(tab.id)) {
      void timerService.adoptRestoredTab(tab.id);
      void todoService.hydrate([tab.id]);
      void statusService.hydrate([tab.id]);
      void tagService.hydrate([tab.id]);
      void hostOverrideService.load([tab.id]);
    }
  });
  void browser.tabs
    .query({})
    .then((tabs) => {
      const tabIds = tabs.flatMap((tab) => (isUsableTabId(tab.id) ? [tab.id] : []));
      return Promise.all([
        todoService.hydrate(tabIds),
        statusService.hydrate(tabIds),
        tagService.hydrate(tabIds),
        hostOverrideService.load(tabIds),
      ]);
    })
    .catch((error) => {
      debugWarn(
        `${LOG_PREFIX} Could not hydrate todos, statuses and host overrides:`,
        formatError(error),
      );
    });

  browser.tabs.onRemoved.addListener((tabId, removeInfo) => {
    todoService.forget(tabId);
    statusService.forget(tabId);
    tagService.forget(tabId);
    hostOverrideService.forget(tabId);
    void timerService.handleTabRemoved(tabId, removeInfo.isWindowClosing);
  });

  let bridgeConnected = false;

  registerMessageRouter({
    queryTabs,
    getSpaces,
    getDebugInfo: (anchorTabId) => workspace.getDebugInfo(anchorTabId),
    switchTab: async (tabId, domId, anchorTabId) => {
      await switchToTab(tabId, domId, anchorTabId);
      if (isUsableTabId(tabId)) {
        await recordTabLastOpened(tabId);
      }
    },
    switchSpace: switchToSpace,
    getTab: getTabInfo,
    getSnapshot,
    getTodos,
    getTimers: timerService.getActiveTimers,
    openTimerPopup: (tabId) => openCustomTimerPopup(tabId),
    setTimer: timerService.setTabTimer,
    clearTimer: timerService.clearTabTimer,
    clearAllTimers: timerService.clearAllTimers,
    openSettings: openSettingsPopup,
    setTabLabel: async (tabId, label) => {
      const renamed = await timerService.renameTab(tabId, label);
      if (!renamed) {
        throw new Error("Could not rename this tab.");
      }
      notify();
    },
    setTodo: async (tabId, status) => {
      await todoService.setTodo(tabId, status);
      notify();
    },
    setTabStatus: async (tabId, light) => {
      await statusService.setStatus(tabId, light);
      notify();
    },
    setTabTags: async (tabId, tagIds) => {
      await tagService.setTags(tabId, tagIds);
      notify();
    },
    removeTagFromTabs: async (tagId) => {
      await tagService.removeTag(tagId);
      notify();
    },
    clearTodos: async (tabIds, close) => {
      await Promise.all(
        tabIds.flatMap((tabId) => [
          todoService.setTodo(tabId, "none"),
          statusService.setStatus(tabId, "none"),
        ]),
      );
      if (close && tabIds.length > 0) {
        await workspace.closeTabs(tabIds);
      }
      notify();
    },
    getHostOverrides: hostOverrideService.getOverrides,
    setHostOverrides: async (tabId, groups) => {
      const saved = await hostOverrideService.setOverrides(tabId, groups);
      notify();
      return saved;
    },
    getGlobalHostOverrides: hostOverrideService.getGlobalOverrides,
    setGlobalHostOverrides: async (groups) => {
      const saved = await hostOverrideService.setGlobalOverrides(groups);
      notify();
      return saved;
    },
    getHostProxyStatus: hostOverrideService.getStatus,
    getAllTabHostOverrides: async () => {
      // listAllTabs includes tabs in Zen spaces that have not been opened yet.
      const ids = (await listAllTabs()).flatMap((tab) => (tab.id === undefined ? [] : [tab.id]));
      await hostOverrideService.load(ids);
      return hostOverrideService.listTabOverrides().filter(({ tabId }) => ids.includes(tabId));
    },
    getSeenHosts: hostOverrideService.getSeenHosts,
    openHostOverridesPopup,
    hideOmnibar,
    // `tabs.getZoom` needs no permission beyond what the manifest already asks for.
    getTabZoom: async (tabId) => {
      if (tabId === undefined) return 1;
      try {
        return await browser.tabs.getZoom(tabId);
      } catch {
        return 1;
      }
    },
    getUpdateStatus: updateService.getStatus,
    getBridgeStatus: async () => ({ connected: bridgeConnected }),
    resetExtensionData: wipeExtensionData,
    openUpdate: async (page) => {
      await updateService.open(page);
      await hideOmnibar();
    },
    installUpdate: updateService.install,
    closeTab: async (tabId) => {
      await workspace.closeTab(tabId);
      notify();
    },
    // Zen tabs are real browser tabs, so the browser's own closed list is the stack.
    reopenClosedTab: async () => {
      const [closed] = await browser.sessions.getRecentlyClosed({ maxResults: 1 });
      const sessionId = closed?.tab?.sessionId ?? closed?.window?.sessionId;
      if (sessionId) await browser.sessions.restore(sessionId);
    },
    reloadTabs: async (tabIds) => {
      await workspace.reloadTabs(tabIds);
    },
    openTabs: async (tabIds, anchorTabId) => {
      await workspace.openTabs(tabIds, anchorTabId);
      const last = tabIds.at(-1);
      if (isUsableTabId(last)) {
        await recordTabLastOpened(last);
      }
    },
    sleepTabs: async (tabIds) => {
      await workspace.sleepTabs(tabIds);
      notify();
    },
    groupTabs: async (tabIds, name, anchorTabId) => {
      await workspace.groupTabs(tabIds, name, anchorTabId);
      notify();
    },
    moveTabsToNamedSpace: async (tabIds, name, anchorTabId) => {
      await workspace.moveTabsToNamedSpace(tabIds, name, anchorTabId);
      notify();
    },
    getFolders: async (anchorTabId) => {
      try {
        return await workspace.listFolders(anchorTabId);
      } catch {
        return [];
      }
    },
    moveTabToFolder: async (tabId, folderId) => {
      await workspace.moveTabsToFolder([tabId], folderId);
      notify();
    },
    removeTabFromFolder: async (tabId) => {
      await workspace.removeTabsFromFolder([tabId]);
      notify();
    },
    organizeForgeIssueTabs: async (mode, anchorTabId, tabIds) => {
      const snapshot = await getSnapshot(anchorTabId);
      const result = await organizeForgeIssueTabs({
        workspace,
        tabs: snapshot.tabs,
        mode,
        tabIds,
        anchorTabId,
      });
      notify();
      return result;
    },
    getPinnedUrl: (tabId) => workspace.getPinnedUrl(tabId),
    setPinnedUrl: async (tabId, url) => {
      await workspace.setPinnedUrl(tabId, url);
      notify();
    },
    replacePinnedUrlWithCurrent: async (tabId) => {
      await workspace.replacePinnedUrlWithCurrent(tabId);
      notify();
    },
    openUrl: async (url) => {
      await browser.tabs.create({ url, active: true });
    },
    linkOpensNewTab: async (sourceTabId, url) => {
      pageLinkReuse.claim(sourceTabId, url);
    },
    anchorTabIdForSender: (sender) =>
      sender.tab === undefined && sender.url?.startsWith(browser.runtime.getURL(OMNIBAR_PAGE))
        ? getOmnibarAnchorTabId()
        : undefined,
    isAllowedTimerEnd: (endAt) => isAllowedTimerEnd(endAt),
  });

  const bridge = startBridgeClient({
    onConnectedChange: (connected) => {
      bridgeConnected = connected;
      void browser.runtime
        .sendMessage({ type: BRIDGE_STATUS_CHANGED_TYPE, connected })
        .catch(() => undefined);
    },
    handle: createBridgeCommandHandler(workspace, {
      timers: {
        setTabTimer: timerService.setTabTimer,
        clearTabTimer: timerService.clearTabTimer,
        getActiveTimers: timerService.getActiveTimers,
      },
      todos: {
        setTodo: async (tabId, status) => {
          await todoService.setTodo(tabId, status);
          notify();
        },
        getTodos: todoService.getTodos,
      },
      statuses: {
        setStatus: async (tabId, light) => {
          await statusService.setStatus(tabId, light);
          notify();
        },
        getStatuses: statusService.getStatuses,
      },
      essentialNames: {
        getNames: async () =>
          parseEssentialTabNames(
            (await browser.storage.local.get(ESSENTIAL_TAB_NAMES_KEY))[ESSENTIAL_TAB_NAMES_KEY],
          ),
        setNames: async (names) => {
          await browser.storage.local.set({ [ESSENTIAL_TAB_NAMES_KEY]: names });
          notify();
        },
      },
      hosts: {
        setHostOverrides: async (tabId, groups) => {
          const saved = await hostOverrideService.setOverrides(tabId, groups);
          notify();
          return saved;
        },
      },
      customTodos: {
        list: async () =>
          parseCustomTodos(
            (await browser.storage.local.get(CUSTOM_TODOS_STORAGE_KEY))[CUSTOM_TODOS_STORAGE_KEY],
          ),
        write: async (todos) => {
          await browser.storage.local.set({ [CUSTOM_TODOS_STORAGE_KEY]: todos });
          notify();
        },
      },
      detectForgeLabels: async (tabs, options) => {
        const detections = await detectForgeLabels(workspace, tabs, options);
        if (detections.some((detection) => detection.applied)) {
          notify();
        }
        return detections;
      },
    }),
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && BRIDGE_TOKEN_STORAGE_KEY in changes) {
      bridge.reconnect();
    }
    const tablessChange = changes[TABLESS_TIMERS_STORAGE_KEY];
    if (area === "local" && tablessChange) {
      void tablessTimers
        .sync(
          parseTablessTimers(tablessChange.oldValue),
          parseTablessTimers(tablessChange.newValue),
        )
        .catch((error) => {
          debugWarn(`${LOG_PREFIX} Could not update timers:`, formatError(error));
        });
    }
    const customTodoChange = changes[CUSTOM_TODOS_STORAGE_KEY];
    if (area === "local" && customTodoChange) {
      void customTodoTimers
        .sync(
          parseCustomTodos(customTodoChange.oldValue),
          parseCustomTodos(customTodoChange.newValue),
        )
        .catch((error) => {
          debugWarn(`${LOG_PREFIX} Could not update custom todo timers:`, formatError(error));
        });
    }
  });
});
