import * as v from "valibot";

const tabIdSchema = v.pipe(v.number(), v.integer(), v.minValue(0));
const optionalTabIdSchema = v.optional(tabIdSchema);
const optionalDomIdSchema = v.optional(v.pipe(v.string(), v.minLength(1)));

export const folderInfoSchema = v.object({
  id: v.string(),
  name: v.string(),
});

/** A GitHub/GitLab label as its page shows it; `color` is a CSS colour when known. */
export const forgeLabelSchema = v.object({
  name: v.pipe(v.string(), v.minLength(1)),
  color: v.optional(v.string()),
});

export const tabInfoSchema = v.object({
  id: v.union([v.number(), v.null()]),
  domId: v.optional(v.string()),
  title: v.fallback(v.string(), "Untitled"),
  customLabel: v.optional(v.string()),
  url: v.fallback(v.string(), ""),
  favIconUrl: v.fallback(v.string(), ""),
  windowId: v.fallback(v.number(), -1),
  workspaceId: v.optional(v.string()),
  workspaceName: v.optional(v.string()),
  folderId: v.optional(v.string()),
  folderName: v.optional(v.string()),
  folderPath: v.optional(v.array(folderInfoSchema)),
  essential: v.optional(v.boolean()),
  pinned: v.optional(v.boolean()),
  lastOpenedAt: v.optional(v.number()),
  score: v.optional(v.number()),
  active: v.optional(v.boolean()),
  /**
   * False for a tab the browser has not loaded (Chrome Deck: no Chrome tab
   * behind the Deck tab). The row is drawn dimmed. Absent means loaded.
   */
  loaded: v.optional(v.boolean()),
  /** Chrome Deck pins: the page closing goes back to. */
  pinnedUrl: v.optional(v.string()),
  /**
   * Chrome Deck: the row is a Deck tab (`domId` is its Deck id), so its name
   * lives in Deck state (`renameDeckTab`), loaded or not.
   */
  deckOwned: v.optional(v.boolean()),
  /** The branch an MR/PR tab merges into, once its page has been read. */
  forgeTargetBranch: v.optional(v.string()),
  /** The GitHub/GitLab labels an issue/MR/PR tab's page showed, once read. */
  forgeLabels: v.optional(v.array(forgeLabelSchema)),
});

export const spaceInfoSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  name: v.fallback(v.string(), ""),
  icon: v.optional(v.string()),
  isActive: v.fallback(v.boolean(), false),
  score: v.optional(v.number()),
});

export const timerRepeatSchema = v.variant("kind", [
  v.object({
    kind: v.literal("interval"),
    ms: v.pipe(v.number(), v.minValue(60_000)),
  }),
  v.object({
    kind: v.literal("weekly"),
    days: v.pipe(
      v.array(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(6))),
      v.minLength(1),
    ),
    minuteOfDay: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(1439)),
  }),
]);

export const tabTimerSchema = v.object({
  /** Identifies the timer across browser sessions, which give tabs new IDs. */
  timerId: v.string(),
  tabId: tabIdSchema,
  /** Chrome Deck: the Deck tab, when it has no live tab here (`tabId` is then 0). */
  domId: optionalDomIdSchema,
  endAt: v.number(),
  originalLabel: v.fallback(v.string(), ""),
  title: v.fallback(v.string(), ""),
  /** The tab's URL, which helps find the tab again after a restart. */
  url: v.fallback(v.string(), ""),
  repeat: v.optional(timerRepeatSchema),
});

/** Timers saved before timer IDs existed have none; the timer service assigns one. */
export const storedTabTimerSchema = v.object({
  ...tabTimerSchema.entries,
  timerId: v.optional(v.string()),
});

export const TODO_STATUSES = ["todo"] as const;

/** A tab the user marked as a todo. Marking it done removes the entry. */
export const tabTodoSchema = v.object({
  tabId: tabIdSchema,
  domId: optionalDomIdSchema,
  status: v.picklist(TODO_STATUSES),
});

/** The traffic-light colors a tab's status can be set to. */
export const TRAFFIC_LIGHTS = ["red", "orange", "green"] as const;

/** A status color the user gave a tab. Any tab can have one, whether or not it is a todo. */
export const tabStatusSchema = v.object({
  tabId: tabIdSchema,
  domId: optionalDomIdSchema,
  light: v.picklist(TRAFFIC_LIGHTS),
});

/** The tags a tab has, as tag IDs. Names and colours live in storage.local under `tagDefinitions`. */
export const tabTagsSchema = v.object({
  tabId: tabIdSchema,
  domId: optionalDomIdSchema,
  tagIds: v.array(v.pipe(v.string(), v.minLength(1))),
});

export const forgePageInfoSchema = v.object({
  /** Labels in the page's sidebar; absent when the page has no label list yet. */
  labels: v.optional(v.array(forgeLabelSchema)),
  title: v.optional(v.string()),
  bodyText: v.optional(v.string()),
  /** The MR/PR's target branch, when the page shows it. */
  targetBranch: v.optional(v.string()),
  /** The page the info was read from, which can lag the tab's URL mid-navigation. */
  url: v.optional(v.string()),
});

/** A hostname a host override matches: exact, or `*.example.com` for every subdomain. */
const HOST_PATTERN =
  /^(\*\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export const hostPatternSchema = v.pipe(
  v.string(),
  v.trim(),
  v.toLowerCase(),
  v.transform((value) => value.replace(/\.$/, "")),
  v.regex(HOST_PATTERN, "Hostnames look like example.com or *.example.com."),
);

/**
 * One IP and every hostname a tab sends to it instead of what DNS says, like a
 * block of lines in a hosts file. The description names the target ("Staging")
 * in notifications and tooltips.
 */
export const hostOverrideGroupSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  ip: v.pipe(
    v.string(),
    v.trim(),
    // Accept "[::1]" as typed in a URL.
    v.transform((value) => value.replace(/^\[(.*)\]$/, "$1")),
    v.ip("Enter a valid IPv4 or IPv6 address."),
  ),
  description: v.pipe(v.string(), v.trim(), v.maxLength(120, "Keep the description short.")),
  hostnames: v.pipe(
    v.array(hostPatternSchema),
    v.minLength(1, "Add at least one hostname."),
    v.maxLength(100, "Use at most 100 hostnames per IP."),
  ),
  enabled: v.boolean(),
});

export const hostOverrideListSchema = v.pipe(
  v.array(hostOverrideGroupSchema),
  v.maxLength(50, "Use at most 50 IPs per tab."),
);

/**
 * How a host override IP's loopback proxy is doing, for the editor's status line.
 * `routed` counts requests the background sent to it; the rest come from the proxy.
 */
export const hostProxyStatusSchema = v.object({
  ip: v.string(),
  port: v.optional(v.number()),
  routed: v.number(),
  connected: v.number(),
  open: v.number(),
  lastError: v.fallback(v.string(), ""),
});

/** Every host override proxy's status, plus the file the proxies log failures to. */
export const hostProxyReportSchema = v.object({
  logPath: v.fallback(v.string(), ""),
  proxies: v.array(hostProxyStatusSchema),
});

/** One tab's own host override groups, for the view of every tab's routes. */
export const tabHostOverridesSchema = v.object({
  tabId: tabIdSchema,
  groups: hostOverrideListSchema,
});

/** A hostname a tab's requests went to recently, for suggesting routes. */
export const seenHostSchema = v.object({
  hostname: v.string(),
  count: v.number(),
  lastSeen: v.number(),
});

/** The newest published release: its version, its Firefox zip and its release page. */
export const latestReleaseSchema = v.object({
  version: v.string(),
  zipUrl: v.string(),
  releaseUrl: v.string(),
});

/**
 * The installed version and the newest release the last check found, if any.
 * `canInstall` says whether the in-place install is available in this browser.
 * `demo` marks a debug build offering a release that is not newer, to replace itself.
 * `checkedAt` is when GitHub last answered, or null when it never has; a forced
 * check that leaves it unchanged failed.
 */
export const updateStatusSchema = v.object({
  currentVersion: v.string(),
  latest: v.nullable(latestReleaseSchema),
  updateAvailable: v.boolean(),
  demo: v.boolean(),
  canInstall: v.boolean(),
  checkedAt: v.nullable(v.number()),
});

/** A Zen folder as the overlay's Move to folder menu lists it. */
export const overlayFolderInfoSchema = v.object({
  id: v.string(),
  name: v.string(),
  spaceId: v.string(),
  spaceName: v.string(),
  parentId: v.optional(v.string()),
  collapsed: v.fallback(v.boolean(), false),
  /** Chrome Deck: false when the folder sits among the normal tabs. */
  pinned: v.optional(v.boolean()),
});

export const forgeOrganizeModeSchema = v.picklist(["tree", "byIssue", "pin"]);

export const organizeForgeIssueTabsResultSchema = v.object({
  foldersCreated: v.pipe(v.number(), v.integer(), v.minValue(0)),
  tabsMoved: v.pipe(v.number(), v.integer(), v.minValue(0)),
  skipped: v.pipe(v.number(), v.integer(), v.minValue(0)),
});

export const stashForgeTabsInBookmarksResultSchema = v.object({
  foldersCreated: v.pipe(v.number(), v.integer(), v.minValue(0)),
  bookmarksCreated: v.pipe(v.number(), v.integer(), v.minValue(0)),
  skipped: v.pipe(v.number(), v.integer(), v.minValue(0)),
});

export const chromeDeckSpaceSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  name: v.fallback(v.string(), ""),
  /** The space this window last switched to; its bookmarks follow closed pins. */
  active: v.optional(v.boolean()),
  /**
   * A Deck-owned space (Chrome Deck's own tab state), not a bookmark folder.
   * There is always one active, so the menu has no "No space" and switching
   * closes nothing.
   */
  deck: v.optional(v.boolean()),
});

export const switchChromeDeckSpaceResultSchema = v.object({
  tabsOpened: v.pipe(v.number(), v.integer(), v.minValue(0)),
  foldersCreated: v.pipe(v.number(), v.integer(), v.minValue(0)),
  tabsMoved: v.pipe(v.number(), v.integer(), v.minValue(0)),
});

export const errorResponseSchema = v.object({
  error: v.string(),
});

const httpUrlSchema = v.pipe(
  v.string(),
  v.check((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "URL must be http(s)."),
);

export const extensionRequestSchema = v.variant("type", [
  v.object({
    type: v.literal("getTabs"),
    anchorTabId: optionalTabIdSchema,
  }),
  v.object({
    type: v.literal("getSpaces"),
    anchorTabId: optionalTabIdSchema,
  }),
  v.object({
    type: v.literal("getDebugInfo"),
    anchorTabId: optionalTabIdSchema,
  }),
  v.object({
    type: v.literal("switchTab"),
    tabId: optionalTabIdSchema,
    domId: optionalDomIdSchema,
    anchorTabId: optionalTabIdSchema,
  }),
  v.object({
    type: v.literal("switchSpace"),
    spaceId: v.pipe(v.string(), v.minLength(1)),
    anchorTabId: optionalTabIdSchema,
  }),
  v.object({
    type: v.literal("getTab"),
    tabId: optionalTabIdSchema,
    deckTabId: optionalDomIdSchema,
  }),
  v.object({
    type: v.literal("getSnapshot"),
    anchorTabId: optionalTabIdSchema,
  }),
  v.object({
    type: v.literal("getTodos"),
    tabIds: v.array(tabIdSchema),
    deckTabIds: v.optional(v.array(v.pipe(v.string(), v.minLength(1)))),
  }),
  v.object({
    type: v.literal("getTimers"),
  }),
  v.object({
    type: v.literal("openTimerPopup"),
    /** Chrome Deck sends `deckTabId` instead for a Deck tab with no live tab. */
    tabId: optionalTabIdSchema,
    deckTabId: optionalDomIdSchema,
  }),
  v.object({
    type: v.literal("setTimer"),
    /** Chrome Deck sends `deckTabId` instead for a Deck tab with no live tab. */
    tabId: optionalTabIdSchema,
    deckTabId: optionalDomIdSchema,
    endAt: v.optional(v.number()),
    durationMinutes: v.optional(v.number()),
    repeat: v.optional(timerRepeatSchema),
  }),
  v.object({
    type: v.literal("clearTimer"),
    /** Chrome Deck sends `deckTabId` instead for a Deck tab with no live tab. */
    tabId: optionalTabIdSchema,
    deckTabId: optionalDomIdSchema,
  }),
  v.object({
    type: v.literal("clearAllTimers"),
  }),
  v.object({
    type: v.literal("openSettings"),
  }),
  v.object({
    type: v.literal("setTabLabel"),
    tabId: tabIdSchema,
    label: v.string(),
  }),
  v.object({
    type: v.literal("setTodo"),
    /** Chrome Deck sends `deckTabId` instead for a Deck tab with no live tab. */
    tabId: optionalTabIdSchema,
    deckTabId: optionalDomIdSchema,
    /** "none" removes the tab from the todo list, which is what marking it done means. */
    status: v.picklist([...TODO_STATUSES, "none"]),
  }),
  v.object({
    type: v.literal("setTabStatus"),
    /** Chrome Deck sends `deckTabId` instead for a Deck tab with no live tab. */
    tabId: optionalTabIdSchema,
    deckTabId: optionalDomIdSchema,
    /** "none" clears the tab's status color. */
    light: v.picklist([...TRAFFIC_LIGHTS, "none"]),
  }),
  v.object({
    type: v.literal("setTabTags"),
    /** Chrome Deck sends `deckTabId` instead for a Deck tab with no live tab. */
    tabId: optionalTabIdSchema,
    deckTabId: optionalDomIdSchema,
    /** The tab's whole tag list; empty clears it. */
    tagIds: v.array(v.pipe(v.string(), v.minLength(1))),
  }),
  v.object({
    type: v.literal("removeTagFromTabs"),
    /** A deleted tag, taken off every tab that has it. */
    tagId: v.pipe(v.string(), v.minLength(1)),
  }),
  v.object({
    type: v.literal("clearTodos"),
    /** The todo tabs to mark done, as the todo column chose them. */
    tabIds: v.array(tabIdSchema),
    deckTabIds: v.optional(v.array(v.pipe(v.string(), v.minLength(1)))),
    /** When true, close those tabs after marking them done. */
    close: v.optional(v.boolean()),
  }),
  v.object({
    type: v.literal("getHostOverrides"),
    tabId: tabIdSchema,
  }),
  v.object({
    type: v.literal("setHostOverrides"),
    tabId: tabIdSchema,
    groups: hostOverrideListSchema,
  }),
  v.object({
    type: v.literal("getGlobalHostOverrides"),
  }),
  v.object({
    type: v.literal("setGlobalHostOverrides"),
    groups: hostOverrideListSchema,
  }),
  v.object({
    type: v.literal("getHostProxyStatus"),
  }),
  v.object({
    type: v.literal("getAllTabHostOverrides"),
  }),
  v.object({
    type: v.literal("getSeenHosts"),
    tabId: tabIdSchema,
  }),
  v.object({
    type: v.literal("openHostOverridesPopup"),
    /** Left out to see every tab's routes when no tab is focused. */
    tabId: v.optional(tabIdSchema),
  }),
  v.object({
    type: v.literal("getTabZoom"),
  }),
  v.object({
    type: v.literal("hideOmnibar"),
  }),
  v.object({
    type: v.literal("getUpdateStatus"),
    /** Asks GitHub now instead of using a check from the last few hours. */
    force: v.optional(v.boolean()),
  }),
  v.object({
    type: v.literal("getBridgeStatus"),
  }),
  v.object({
    type: v.literal("resetExtensionData"),
  }),
  v.object({
    type: v.literal("openUpdate"),
    /** The release zip, which Firefox downloads, or the release page with its notes. */
    page: v.picklist(["download", "releaseNotes"]),
  }),
  v.object({
    type: v.literal("installUpdate"),
  }),
  v.object({
    type: v.literal("closeTab"),
    tabId: tabIdSchema,
  }),
  // Chrome ids for tabs live here; Deck ids for Deck tabs that are live in
  // another window or unloaded (the background resolves them).
  v.pipe(
    v.object({
      type: v.literal("reloadTabs"),
      tabIds: v.optional(v.array(tabIdSchema), []),
      deckTabIds: v.optional(v.array(v.pipe(v.string(), v.minLength(1)))),
    }),
    v.check(
      (message) => message.tabIds.length > 0 || (message.deckTabIds?.length ?? 0) > 0,
      "No tabs to reload.",
    ),
  ),
  v.object({
    type: v.literal("openTabs"),
    tabIds: v.pipe(v.array(tabIdSchema), v.minLength(1)),
  }),
  v.pipe(
    v.object({
      type: v.literal("sleepTabs"),
      tabIds: v.optional(v.array(tabIdSchema), []),
      deckTabIds: v.optional(v.array(v.pipe(v.string(), v.minLength(1)))),
    }),
    v.check(
      (message) => message.tabIds.length > 0 || (message.deckTabIds?.length ?? 0) > 0,
      "No tabs to unload.",
    ),
  ),
  v.object({
    type: v.literal("groupTabs"),
    tabIds: v.pipe(v.array(tabIdSchema), v.minLength(1)),
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(120)),
  }),
  v.object({
    type: v.literal("moveTabsToNamedSpace"),
    tabIds: v.pipe(v.array(tabIdSchema), v.minLength(1)),
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(120)),
  }),
  v.object({
    type: v.literal("getFolders"),
    anchorTabId: optionalTabIdSchema,
  }),
  v.object({
    type: v.literal("moveTabToFolder"),
    tabId: tabIdSchema,
    folderId: v.pipe(v.string(), v.minLength(1)),
  }),
  v.object({
    /** Names a Deck pin; blank clears the name. */
    type: v.literal("renameDeckTab"),
    deckTabId: v.pipe(v.string(), v.minLength(1)),
    name: v.pipe(v.string(), v.maxLength(120)),
  }),
  v.object({
    /** Drags a Deck folder to the pinned or normal section, before another folder or last. */
    type: v.literal("placeDeckFolder"),
    folderId: v.pipe(v.string(), v.minLength(1)),
    pinned: v.boolean(),
    beforeFolderId: v.optional(v.pipe(v.string(), v.minLength(1))),
  }),
  v.object({
    /** Opens or shuts a Deck folder; every window follows. */
    type: v.literal("toggleDeckFolder"),
    folderId: v.pipe(v.string(), v.minLength(1)),
  }),
  v.object({
    /** The loose pins (above the divider) and normal tabs (below), in order. */
    type: v.literal("arrangeDeckTabs"),
    pinned: v.array(v.pipe(v.string(), v.minLength(1))),
    normal: v.array(v.pipe(v.string(), v.minLength(1))),
  }),
  v.object({
    type: v.literal("reorderDeckTabs"),
    ids: v.pipe(v.array(v.pipe(v.string(), v.minLength(1))), v.minLength(1)),
  }),
  v.object({
    type: v.literal("moveDeckTabsToFolder"),
    ids: v.pipe(v.array(v.pipe(v.string(), v.minLength(1))), v.minLength(1)),
    folderId: v.optional(v.pipe(v.string(), v.minLength(1))),
  }),
  v.object({
    type: v.literal("setDeckTabsPinned"),
    ids: v.pipe(v.array(v.pipe(v.string(), v.minLength(1))), v.minLength(1)),
    pinned: v.boolean(),
  }),
  v.object({
    type: v.literal("closeDeckTabs"),
    ids: v.pipe(v.array(v.pipe(v.string(), v.minLength(1))), v.minLength(1)),
  }),
  /** Bring back the most recently closed Deck tab (the background's own stack). */
  v.object({
    type: v.literal("reopenClosedDeckTab"),
  }),
  v.object({
    type: v.literal("createDeckSpace"),
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80)),
  }),
  v.object({
    type: v.literal("renameDeckSpace"),
    id: v.pipe(v.string(), v.minLength(1)),
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80)),
  }),
  v.object({ type: v.literal("deleteDeckSpace"), id: v.pipe(v.string(), v.minLength(1)) }),
  /** An emoji as the space's icon; empty clears it. */
  v.object({
    type: v.literal("setDeckSpaceIcon"),
    id: v.pipe(v.string(), v.minLength(1)),
    icon: v.pipe(v.string(), v.maxLength(16)),
  }),
  /** Makes a tab an essential (or moves one), before `beforeId` or last. */
  v.object({
    type: v.literal("placeDeckEssential"),
    id: v.pipe(v.string(), v.minLength(1)),
    beforeId: v.optional(v.pipe(v.string(), v.minLength(1))),
  }),
  /** Moves tabs to another space, keeping pins pinned (a tab dropped on a space icon). */
  v.object({
    type: v.literal("moveDeckTabsToSpace"),
    ids: v.pipe(v.array(v.pipe(v.string(), v.minLength(1))), v.minLength(1)),
    spaceId: v.pipe(v.string(), v.minLength(1)),
  }),
  /** Moves a folder and its tabs to another space, same section. */
  v.object({
    type: v.literal("moveDeckFolderToSpace"),
    id: v.pipe(v.string(), v.minLength(1)),
    spaceId: v.pipe(v.string(), v.minLength(1)),
  }),
  /** Add to essentials (last), or back out as a pin of the window's space. */
  v.object({
    type: v.literal("setDeckTabsEssential"),
    ids: v.pipe(v.array(v.pipe(v.string(), v.minLength(1))), v.minLength(1)),
    essential: v.boolean(),
  }),
  /** Deletes Deck tabs of any kind (a pin too), instead of unloading. */
  v.object({
    type: v.literal("removeDeckTabs"),
    ids: v.pipe(v.array(v.pipe(v.string(), v.minLength(1))), v.minLength(1)),
  }),
  v.object({
    type: v.literal("createDeckFolder"),
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80)),
    /** Which section the folder sits in (above or below the divider); default pinned. */
    pinned: v.optional(v.boolean()),
  }),
  v.object({
    type: v.literal("renameDeckFolder"),
    id: v.pipe(v.string(), v.minLength(1)),
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80)),
  }),
  v.object({
    type: v.literal("deleteDeckFolder"),
    id: v.pipe(v.string(), v.minLength(1)),
  }),
  v.object({
    type: v.literal("removeTabFromFolder"),
    tabId: tabIdSchema,
  }),
  v.object({
    type: v.literal("organizeForgeIssueTabs"),
    mode: forgeOrganizeModeSchema,
    tabIds: v.optional(v.array(tabIdSchema)),
    /** Chrome Deck: Deck ids of the listed entries, loaded or not. */
    deckTabIds: v.optional(v.array(v.pipe(v.string(), v.minLength(1)))),
    anchorTabId: optionalTabIdSchema,
  }),
  v.object({
    type: v.literal("stashForgeTabsInBookmarks"),
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80)),
    tabIds: v.optional(v.array(tabIdSchema)),
  }),
  v.object({
    type: v.literal("listChromeDeckSpaces"),
  }),
  v.object({
    type: v.literal("switchChromeDeckSpace"),
    spaceId: v.pipe(v.string(), v.minLength(1)),
    mode: forgeOrganizeModeSchema,
  }),
  v.object({
    type: v.literal("leaveChromeDeckSpace"),
  }),
  v.object({
    type: v.literal("getPinnedUrl"),
    /** Unset for a Deck tab that is not loaded here: `deckTabId` names it. */
    tabId: v.optional(tabIdSchema),
    deckTabId: v.optional(v.pipe(v.string(), v.minLength(1))),
  }),
  v.object({
    type: v.literal("setPinnedUrl"),
    /** Unset for a Deck tab that is not loaded here: `deckTabId` names it. */
    tabId: v.optional(tabIdSchema),
    deckTabId: v.optional(v.pipe(v.string(), v.minLength(1))),
    url: v.pipe(v.string(), v.minLength(1)),
  }),
  v.object({
    type: v.literal("replacePinnedUrlWithCurrent"),
    /** Unset for a Deck tab that is not loaded here: `deckTabId` names it. */
    tabId: v.optional(tabIdSchema),
    deckTabId: v.optional(v.pipe(v.string(), v.minLength(1))),
  }),
  v.object({
    type: v.literal("openUrl"),
    url: httpUrlSchema,
  }),
  // A content script saw a plain click on a link that opens a new tab.
  v.object({
    type: v.literal("linkOpensNewTab"),
    url: httpUrlSchema,
  }),
]);

export const contentCommandSchema = v.variant("type", [
  v.object({
    type: v.literal("getForgePageInfo"),
  }),
  v.object({
    type: v.literal("toggleOmnibar"),
    anchorTabId: optionalTabIdSchema,
  }),
  v.object({
    type: v.literal("showOmnibar"),
  }),
]);

export const SNAPSHOT_CHANGED_TYPE = "snapshotChanged" as const;

export const snapshotChangedSchema = v.object({
  type: v.literal(SNAPSHOT_CHANGED_TYPE),
});

/** Broadcast when the MCP WebSocket connects or drops. */
export const BRIDGE_STATUS_CHANGED_TYPE = "bridgeStatusChanged" as const;

export const bridgeStatusSchema = v.object({
  connected: v.boolean(),
});

export const bridgeStatusChangedSchema = v.object({
  type: v.literal(BRIDGE_STATUS_CHANGED_TYPE),
  connected: v.boolean(),
});

export const TAB_ZOOM_CHANGED_TYPE = "tabZoomChanged" as const;

export const tabZoomChangedSchema = v.object({
  type: v.literal(TAB_ZOOM_CHANGED_TYPE),
});

/** Broadcast when the window-hosted omnibar is shown, so its page remounts fresh. */
export const OMNIBAR_SHOWN_TYPE = "omnibarShown" as const;

/** A panel the omnibar shows in place of its tab, issue and todo columns. */
export const omnibarViewSchema = v.variant("kind", [
  v.object({ kind: v.literal("timers") }),
  /** `tabId` is a Deck id for a Chrome Deck tab with no live tab. */
  v.object({
    kind: v.literal("timer"),
    tabId: v.union([tabIdSchema, v.pipe(v.string(), v.minLength(1))]),
  }),
  /** Without a tab it lists the global routes and every tab's own routes. */
  v.object({ kind: v.literal("hosts"), tabId: v.optional(tabIdSchema) }),
  /** The search itself, opened with a query already typed. */
  v.object({ kind: v.literal("search"), query: v.string() }),
]);

export const omnibarShownSchema = v.object({
  type: v.literal(OMNIBAR_SHOWN_TYPE),
  overlayId: v.string(),
  view: v.optional(omnibarViewSchema),
});

/** Broadcast when Alt+F toggles an animated overlay off, so it can exit before hiding. */
export const OMNIBAR_HIDE_TYPE = "omnibarHide" as const;

export const omnibarHideSchema = v.object({
  type: v.literal(OMNIBAR_HIDE_TYPE),
  overlayId: v.string(),
});

export const searchSnapshotSchema = v.object({
  tabs: v.array(tabInfoSchema),
  spaces: v.array(spaceInfoSchema),
  timers: v.array(tabTimerSchema),
  statuses: v.fallback(v.array(tabStatusSchema), []),
  tags: v.fallback(v.array(tabTagsSchema), []),
});

export const EXTENSION_REQUEST_TYPES = [
  "getTabs",
  "getSpaces",
  "getDebugInfo",
  "switchTab",
  "switchSpace",
  "getTab",
  "getSnapshot",
  "getTodos",
  "getTimers",
  "openTimerPopup",
  "setTimer",
  "clearTimer",
  "clearAllTimers",
  "openSettings",
  "setTabLabel",
  "setTodo",
  "setTabStatus",
  "setTabTags",
  "removeTagFromTabs",
  "clearTodos",
  "getHostOverrides",
  "setHostOverrides",
  "getGlobalHostOverrides",
  "setGlobalHostOverrides",
  "getHostProxyStatus",
  "getAllTabHostOverrides",
  "getSeenHosts",
  "openHostOverridesPopup",
  "hideOmnibar",
  "getTabZoom",
  "getUpdateStatus",
  "getBridgeStatus",
  "resetExtensionData",
  "openUpdate",
  "installUpdate",
  "closeTab",
  "reloadTabs",
  "openTabs",
  "sleepTabs",
  "groupTabs",
  "moveTabsToNamedSpace",
  "getFolders",
  "moveTabToFolder",
  "reorderDeckTabs",
  "arrangeDeckTabs",
  "toggleDeckFolder",
  "placeDeckFolder",
  "renameDeckTab",
  "moveDeckTabsToFolder",
  "setDeckTabsPinned",
  "closeDeckTabs",
  "reopenClosedDeckTab",
  "removeDeckTabs",
  "moveDeckFolderToSpace",
  "moveDeckTabsToSpace",
  "setDeckTabsEssential",
  "createDeckSpace",
  "renameDeckSpace",
  "deleteDeckSpace",
  "setDeckSpaceIcon",
  "placeDeckEssential",
  "createDeckFolder",
  "renameDeckFolder",
  "deleteDeckFolder",
  "removeTabFromFolder",
  "organizeForgeIssueTabs",
  "stashForgeTabsInBookmarks",
  "listChromeDeckSpaces",
  "switchChromeDeckSpace",
  "leaveChromeDeckSpace",
  "getPinnedUrl",
  "setPinnedUrl",
  "replacePinnedUrlWithCurrent",
  "openUrl",
  "linkOpensNewTab",
] as const;

/**
 * Domain types inferred from the schemas above. These are the single source of
 * truth for the wire format and the in-memory shape alike; `@/lib/types`
 * re-exports them so feature code does not have to reach into the protocol.
 */
export type FolderInfo = v.InferOutput<typeof folderInfoSchema>;
export type OverlayFolderInfo = v.InferOutput<typeof overlayFolderInfoSchema>;
export type ForgePageInfo = v.InferOutput<typeof forgePageInfoSchema>;
export type TabInfo = v.InferOutput<typeof tabInfoSchema>;
export type TabTimer = v.InferOutput<typeof tabTimerSchema>;
export type TimerRepeat = v.InferOutput<typeof timerRepeatSchema>;
export type StoredTabTimer = v.InferOutput<typeof storedTabTimerSchema>;
export type SpaceInfo = v.InferOutput<typeof spaceInfoSchema>;
export type TabTodo = v.InferOutput<typeof tabTodoSchema>;
export type TodoStatus = (typeof TODO_STATUSES)[number];
export type TabStatus = v.InferOutput<typeof tabStatusSchema>;
export type TabTags = v.InferOutput<typeof tabTagsSchema>;
export type TrafficLight = (typeof TRAFFIC_LIGHTS)[number];
export type HostOverrideGroup = v.InferOutput<typeof hostOverrideGroupSchema>;
export type HostProxyStatus = v.InferOutput<typeof hostProxyStatusSchema>;
export type HostProxyReport = v.InferOutput<typeof hostProxyReportSchema>;
export type TabHostOverrides = v.InferOutput<typeof tabHostOverridesSchema>;
export type SeenHost = v.InferOutput<typeof seenHostSchema>;
export type LatestRelease = v.InferOutput<typeof latestReleaseSchema>;
export type UpdateStatus = v.InferOutput<typeof updateStatusSchema>;
export type BridgeStatus = v.InferOutput<typeof bridgeStatusSchema>;
export type ForgeOrganizeMode = v.InferOutput<typeof forgeOrganizeModeSchema>;
export type OrganizeForgeIssueTabsResult = v.InferOutput<typeof organizeForgeIssueTabsResultSchema>;
export type StashForgeTabsInBookmarksResult = v.InferOutput<
  typeof stashForgeTabsInBookmarksResultSchema
>;
export type ChromeDeckSpace = v.InferOutput<typeof chromeDeckSpaceSchema>;
export type SwitchChromeDeckSpaceResult = v.InferOutput<typeof switchChromeDeckSpaceResultSchema>;

export type ExtensionRequestType = (typeof EXTENSION_REQUEST_TYPES)[number];
export type ExtensionRequest = v.InferOutput<typeof extensionRequestSchema>;
export type ContentCommand = v.InferOutput<typeof contentCommandSchema>;
export type ErrorResponse = v.InferOutput<typeof errorResponseSchema>;
export type OmnibarView = v.InferOutput<typeof omnibarViewSchema>;
export type OmnibarShown = v.InferOutput<typeof omnibarShownSchema>;
export type OmnibarHide = v.InferOutput<typeof omnibarHideSchema>;

export type ClearTimerResponse = { success: true; cleared: boolean };
export type ClearAllTimersResponse = { success: true; cleared: number };
export type SearchSnapshot = v.InferOutput<typeof searchSnapshotSchema>;

export type ExtensionSuccessMap = {
  getTabs: TabInfo[];
  getSpaces: SpaceInfo[];
  getDebugInfo: unknown;
  switchTab: void;
  switchSpace: void;
  getTab: TabInfo;
  getSnapshot: SearchSnapshot;
  getTodos: TabTodo[];
  getTimers: TabTimer[];
  openTimerPopup: void;
  setTimer: TabTimer;
  clearTimer: ClearTimerResponse;
  clearAllTimers: ClearAllTimersResponse;
  openSettings: void;
  setTabLabel: void;
  setTodo: void;
  setTabStatus: void;
  setTabTags: void;
  removeTagFromTabs: void;
  clearTodos: void;
  getHostOverrides: HostOverrideGroup[];
  setHostOverrides: HostOverrideGroup[];
  getGlobalHostOverrides: HostOverrideGroup[];
  setGlobalHostOverrides: HostOverrideGroup[];
  getHostProxyStatus: HostProxyReport;
  getAllTabHostOverrides: TabHostOverrides[];
  getSeenHosts: SeenHost[];
  openHostOverridesPopup: void;
  hideOmnibar: void;
  /** The zoom factor of the sender tab (1 is 100%); 1 for a sender that is not a tab. */
  getTabZoom: number;
  getUpdateStatus: UpdateStatus;
  getBridgeStatus: BridgeStatus;
  resetExtensionData: void;
  openUpdate: void;
  installUpdate: void;
  closeTab: void;
  reloadTabs: void;
  openTabs: void;
  sleepTabs: void;
  groupTabs: void;
  moveTabsToNamedSpace: void;
  getFolders: OverlayFolderInfo[];
  moveTabToFolder: void;
  reorderDeckTabs: void;
  arrangeDeckTabs: void;
  toggleDeckFolder: void;
  placeDeckFolder: void;
  renameDeckTab: void;
  moveDeckTabsToFolder: void;
  setDeckTabsPinned: void;
  closeDeckTabs: void;
  reopenClosedDeckTab: void;
  removeDeckTabs: void;
  moveDeckFolderToSpace: void;
  moveDeckTabsToSpace: void;
  setDeckTabsEssential: void;
  createDeckSpace: void;
  renameDeckSpace: void;
  deleteDeckSpace: void;
  setDeckSpaceIcon: void;
  placeDeckEssential: void;
  createDeckFolder: { id: string };
  renameDeckFolder: void;
  deleteDeckFolder: void;
  removeTabFromFolder: void;
  organizeForgeIssueTabs: OrganizeForgeIssueTabsResult;
  stashForgeTabsInBookmarks: StashForgeTabsInBookmarksResult;
  listChromeDeckSpaces: ChromeDeckSpace[];
  switchChromeDeckSpace: SwitchChromeDeckSpaceResult;
  leaveChromeDeckSpace: void;
  getPinnedUrl: string;
  setPinnedUrl: void;
  replacePinnedUrlWithCurrent: void;
  openUrl: void;
  linkOpensNewTab: void;
};

const clearTimerResponseSchema = v.object({
  success: v.literal(true),
  cleared: v.boolean(),
});

const clearAllTimersResponseSchema = v.object({
  success: v.literal(true),
  cleared: v.number(),
});

export function isExtensionRequestType(value: unknown): value is ExtensionRequestType {
  return (
    typeof value === "string" && (EXTENSION_REQUEST_TYPES as readonly string[]).includes(value)
  );
}

export function isErrorResponse(value: unknown): value is ErrorResponse {
  return v.is(errorResponseSchema, value);
}

export function parseExtensionRequest(value: unknown): ExtensionRequest {
  return v.parse(extensionRequestSchema, value);
}

export function parseContentCommand(value: unknown): ContentCommand | undefined {
  const parsed = v.safeParse(contentCommandSchema, value);
  return parsed.success ? parsed.output : undefined;
}

export function isSnapshotChangedMessage(value: unknown): boolean {
  return v.is(snapshotChangedSchema, value);
}

export function isTabZoomChangedMessage(value: unknown): boolean {
  return v.is(tabZoomChangedSchema, value);
}

export function parseBridgeStatusChangedMessage(value: unknown): boolean | undefined {
  const parsed = v.safeParse(bridgeStatusChangedSchema, value);
  return parsed.success ? parsed.output.connected : undefined;
}

export function parseOmnibarShownMessage(value: unknown): OmnibarShown | undefined {
  const parsed = v.safeParse(omnibarShownSchema, value);
  return parsed.success ? parsed.output : undefined;
}

export function parseOmnibarHideMessage(value: unknown): OmnibarHide | undefined {
  const parsed = v.safeParse(omnibarHideSchema, value);
  return parsed.success ? parsed.output : undefined;
}

export function parseOmnibarView(value: unknown): OmnibarView | undefined {
  const parsed = v.safeParse(omnibarViewSchema, value);
  return parsed.success ? parsed.output : undefined;
}

export function parseStoredTimer(value: unknown): StoredTabTimer | undefined {
  const parsed = v.safeParse(storedTabTimerSchema, value);
  return parsed.success ? parsed.output : undefined;
}

export function parseStoredTimers(value: unknown): Record<string, StoredTabTimer> {
  if (!value || typeof value !== "object") {
    return {};
  }

  const timers: Record<string, StoredTabTimer> = {};
  for (const entry of Object.values(value as Record<string, unknown>)) {
    const parsed = parseStoredTimer(entry);
    if (!parsed) {
      continue;
    }
    timers[String(parsed.tabId)] = parsed;
  }
  return timers;
}

export function parseExtensionSuccess<T extends ExtensionRequestType>(
  type: T,
  value: unknown,
): ExtensionSuccessMap[T] {
  switch (type) {
    case "getTabs":
      return v.parse(v.array(tabInfoSchema), value) as ExtensionSuccessMap[T];
    case "getSpaces":
      return v.parse(v.array(spaceInfoSchema), value) as ExtensionSuccessMap[T];
    case "getDebugInfo":
      return value as ExtensionSuccessMap[T];
    case "switchTab":
    case "switchSpace":
      return undefined as ExtensionSuccessMap[T];
    case "getTab":
      return v.parse(tabInfoSchema, value) as ExtensionSuccessMap[T];
    case "getSnapshot":
      return v.parse(searchSnapshotSchema, value) as ExtensionSuccessMap[T];
    case "getTodos":
      return v.parse(v.array(tabTodoSchema), value) as ExtensionSuccessMap[T];
    case "getTimers":
      return v.parse(v.array(tabTimerSchema), value) as ExtensionSuccessMap[T];
    case "openTimerPopup":
      return undefined as ExtensionSuccessMap[T];
    case "setTimer":
      return v.parse(tabTimerSchema, value) as ExtensionSuccessMap[T];
    case "clearTimer":
      return v.parse(clearTimerResponseSchema, value) as ExtensionSuccessMap[T];
    case "clearAllTimers":
      return v.parse(clearAllTimersResponseSchema, value) as ExtensionSuccessMap[T];
    case "openSettings":
    case "setTabLabel":
    case "setTodo":
    case "setTabStatus":
    case "setTabTags":
    case "removeTagFromTabs":
    case "clearTodos":
      return undefined as ExtensionSuccessMap[T];
    case "getHostOverrides":
    case "setHostOverrides":
    case "getGlobalHostOverrides":
    case "setGlobalHostOverrides":
      return v.parse(hostOverrideListSchema, value) as ExtensionSuccessMap[T];
    case "getHostProxyStatus":
      return v.parse(hostProxyReportSchema, value) as ExtensionSuccessMap[T];
    case "getAllTabHostOverrides":
      return v.parse(v.array(tabHostOverridesSchema), value) as ExtensionSuccessMap[T];
    case "getSeenHosts":
      return v.parse(v.array(seenHostSchema), value) as ExtensionSuccessMap[T];
    case "openHostOverridesPopup":
    case "hideOmnibar":
      return undefined as ExtensionSuccessMap[T];
    case "getTabZoom":
      return v.parse(v.pipe(v.number(), v.finite()), value) as ExtensionSuccessMap[T];
    case "getUpdateStatus":
      return v.parse(updateStatusSchema, value) as ExtensionSuccessMap[T];
    case "getBridgeStatus":
      return v.parse(bridgeStatusSchema, value) as ExtensionSuccessMap[T];
    case "resetExtensionData":
      return undefined as ExtensionSuccessMap[T];
    case "openUpdate":
    case "installUpdate":
    case "closeTab":
    case "leaveChromeDeckSpace":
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
      return undefined as ExtensionSuccessMap[T];
    case "createDeckFolder":
      return v.parse(
        v.object({ id: v.pipe(v.string(), v.minLength(1)) }),
        value,
      ) as ExtensionSuccessMap[T];
    case "getFolders":
      return v.parse(v.array(overlayFolderInfoSchema), value) as ExtensionSuccessMap[T];
    case "organizeForgeIssueTabs":
      return v.parse(organizeForgeIssueTabsResultSchema, value) as ExtensionSuccessMap[T];
    case "stashForgeTabsInBookmarks":
      return v.parse(stashForgeTabsInBookmarksResultSchema, value) as ExtensionSuccessMap[T];
    case "listChromeDeckSpaces":
      return v.parse(v.array(chromeDeckSpaceSchema), value) as ExtensionSuccessMap[T];
    case "switchChromeDeckSpace":
      return v.parse(switchChromeDeckSpaceResultSchema, value) as ExtensionSuccessMap[T];
    case "getPinnedUrl":
      return v.parse(v.string(), value) as ExtensionSuccessMap[T];
    default: {
      const exhaustive: never = type;
      throw new Error(`Unhandled message type: ${String(exhaustive)}`);
    }
  }
}

export function invalidRequestMessage(type: ExtensionRequestType): string {
  switch (type) {
    case "switchSpace":
    case "switchChromeDeckSpace":
      return "Invalid space ID.";
    case "getTab":
      return "No tab selected for the timer.";
    case "setTimer":
      return "Timer duration must be between 1 minute and 31 days.";
    case "clearTimer":
    case "switchTab":
    case "setTabLabel":
      return "Invalid tab ID.";
    case "setHostOverrides":
    case "setGlobalHostOverrides":
      return "Invalid host override.";
    case "openUrl":
      return "Invalid URL.";
    default:
      return "Invalid message.";
  }
}
