import { CUSTOM_TODOS_STORAGE_KEY } from "@browser-deck/deck/features/todos/model/custom-todo";
import { TABLESS_TIMERS_STORAGE_KEY } from "@browser-deck/deck/features/timers/model/tabless-timer";
import { TAG_DEFINITIONS_STORAGE_KEY } from "@browser-deck/deck/features/tags/model/tags";
import { COMPLEXITY_SETUP_DONE_KEY } from "@browser-deck/deck/features/settings/model/complexity";
import {
  DISPLAY_SETTINGS_STORAGE_KEY,
  DEFAULT_DISPLAY_SETTINGS,
  type DisplaySettings,
} from "@browser-deck/deck/features/settings/model/display-settings";
import type {
  OverlayFolderInfo,
  SearchSnapshot,
  TabTodo,
} from "@browser-deck/deck/shared/messaging/protocol";
import type { SpaceInfo, TabInfo } from "@browser-deck/deck/shared/types";

const MINUTE = 60_000;
/** Fixed countdown lengths so screenshots do not depend on wall-clock time. */
const TIMER_LEAD_MS = 27 * MINUTE + 40_000;

function icon(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="${color}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const WORK = "deck-space-work";
const PERSONAL = "deck-space-personal";
const RESEARCH = "deck-space-research";

export const DEMO_SPACES: SpaceInfo[] = [
  { id: WORK, name: "Work", icon: "💼", isActive: true },
  { id: PERSONAL, name: "Personal", icon: "🏠", isActive: false },
  { id: RESEARCH, name: "Research", icon: "📚", isActive: false },
];

/**
 * Chrome Deck folders are flat (no nesting) and each belongs to a section:
 * `pinned` folders sit above the sidebar divider, the rest below it.
 */
export const DEMO_FOLDERS: OverlayFolderInfo[] = [
  {
    id: "folder-product",
    name: "Product",
    spaceId: WORK,
    spaceName: "Work",
    collapsed: false,
    pinned: true,
  },
  {
    id: "folder-infra",
    name: "Infra",
    spaceId: WORK,
    spaceName: "Work",
    collapsed: false,
    pinned: true,
  },
  {
    id: "folder-reading",
    name: "Reading",
    spaceId: WORK,
    spaceName: "Work",
    collapsed: false,
    pinned: false,
  },
];

/**
 * One Deck-owned snapshot for every surface, shaped like
 * `deckTabInfos` paints it: `domId` is the Deck id, `id` is a Chrome tab id
 * only while the tab is loaded here (unloaded pins and essentials carry
 * `id: null` and `loaded: false`). The current tab is the Architecture guide.
 */
export const DEMO_TABS: TabInfo[] = [
  {
    id: 101,
    domId: "deck-tab-mail",
    title: "Mail",
    customLabel: "Inbox",
    url: "https://mail.example.com/inbox",
    favIconUrl: icon("#ef4444"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    essential: true,
    deckOwned: true,
    loaded: true,
  },
  {
    id: null,
    domId: "deck-tab-calendar",
    title: "Calendar",
    url: "https://calendar.example.com/week",
    favIconUrl: icon("#eab308"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    essential: true,
    deckOwned: true,
    loaded: false,
  },
  {
    id: 1,
    domId: "deck-tab-pr45",
    title: "Improve tab search",
    customLabel: "PR: #45 - Improve tab search",
    url: "https://github.com/example/zen-deck/pull/45",
    pinnedUrl: "https://github.com/example/zen-deck/pull/45",
    forgeTargetBranch: "main",
    forgeLabels: [
      { name: "area: roadmap", color: "rgb(247, 237, 146)" },
      { name: "bug", color: "rgb(215, 58, 74)" },
    ],
    favIconUrl: icon("#3b82f6"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-product",
    folderName: "Product",
    folderPath: [{ id: "folder-product", name: "Product" }],
    pinned: true,
    deckOwned: true,
    loaded: true,
    lastOpenedAt: 1_700_000_400_000,
  },
  {
    id: 2,
    domId: "deck-tab-issue123",
    title: "Fix the search results",
    customLabel: "ISSUE: #123 - Fix the search results",
    url: "https://gitlab.com/example/zen-deck/-/issues/123",
    pinnedUrl: "https://gitlab.com/example/zen-deck/-/issues/123",
    forgeLabels: [{ name: "Team::Development", color: "#428BCA" }],
    favIconUrl: icon("#fc6d26"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-product",
    folderName: "Product",
    folderPath: [{ id: "folder-product", name: "Product" }],
    pinned: true,
    deckOwned: true,
    loaded: true,
    lastOpenedAt: 1_700_000_300_000,
  },
  {
    id: 3,
    domId: "deck-tab-mr88",
    title: "Host override proxy",
    customLabel: "MR: #123 - !88 - Host override proxy",
    url: "https://gitlab.com/example/zen-deck/-/merge_requests/88",
    pinnedUrl: "https://gitlab.com/example/zen-deck/-/merge_requests/88",
    forgeTargetBranch: "develop",
    forgeLabels: [
      { name: "SQL::Not Needed", color: "#5cb85c" },
      { name: "Scope::Maintenance", color: "#e6e6fa" },
    ],
    favIconUrl: icon("#fc6d26"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-infra",
    folderName: "Infra",
    folderPath: [{ id: "folder-infra", name: "Infra" }],
    // Not pinned: the navigator marks it and counts it for Pin unpinned.
    deckOwned: true,
    loaded: true,
    lastOpenedAt: 1_700_000_200_000,
  },
  {
    id: 9,
    domId: "deck-tab-staging",
    title: "Staging dashboard",
    url: "https://app.staging.example.com/overview",
    pinnedUrl: "https://app.staging.example.com/overview",
    favIconUrl: icon("#14b8a6"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-infra",
    folderName: "Infra",
    folderPath: [{ id: "folder-infra", name: "Infra" }],
    pinned: true,
    deckOwned: true,
    loaded: true,
    lastOpenedAt: 1_700_000_020_000,
  },
  {
    id: 4,
    domId: "deck-tab-architecture",
    title: "Architecture guide",
    url: "https://docs.example.com/zen-deck/architecture",
    pinnedUrl: "https://docs.example.com/zen-deck/architecture",
    favIconUrl: icon("#22c55e"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    pinned: true,
    deckOwned: true,
    loaded: true,
    active: true,
    lastOpenedAt: 1_700_000_500_000,
  },
  {
    id: null,
    domId: "deck-tab-release",
    title: "Release checklist",
    url: "https://docs.example.com/release",
    pinnedUrl: "https://docs.example.com/release",
    favIconUrl: icon("#f97316"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    pinned: true,
    deckOwned: true,
    loaded: false,
    lastOpenedAt: 1_700_000_030_000,
  },
  {
    id: 8,
    domId: "deck-tab-research",
    title: "Research paper",
    url: "https://arxiv.org/abs/2401.00001",
    favIconUrl: icon("#64748b"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-reading",
    folderName: "Reading",
    folderPath: [{ id: "folder-reading", name: "Reading" }],
    deckOwned: true,
    loaded: true,
    lastOpenedAt: 1_700_000_010_000,
  },
  {
    id: 5,
    domId: "deck-tab-design-note",
    title:
      "A very long design note title that wraps when truncation is off and otherwise sits on one line",
    url: "https://notes.example.com/inbox/very-long-title",
    favIconUrl: icon("#a855f7"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-reading",
    folderName: "Reading",
    folderPath: [{ id: "folder-reading", name: "Reading" }],
    deckOwned: true,
    loaded: true,
    lastOpenedAt: 1_700_000_050_000,
  },
  {
    id: 10,
    domId: "deck-tab-roadmap",
    title: "Product roadmap — Q1 planning",
    url: "https://docs.example.com/roadmap-q1",
    favIconUrl: icon("#0ea5e9"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    deckOwned: true,
    loaded: true,
    lastOpenedAt: 1_700_000_040_000,
  },
  {
    id: 11,
    domId: "deck-tab-weekly",
    title: "Weekly sync notes — Dec 8",
    url: "https://docs.example.com/weekly/dec-8",
    favIconUrl: icon("#84cc16"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    deckOwned: true,
    loaded: true,
    lastOpenedAt: 1_700_000_015_000,
  },
];

export function demoSnapshot(now = Date.now()): SearchSnapshot {
  return {
    tabs: DEMO_TABS,
    spaces: DEMO_SPACES,
    timers: [
      {
        timerId: "demo-1",
        tabId: 1,
        endAt: now + TIMER_LEAD_MS,
        originalLabel: "PR: #45 - Improve tab search",
        title: "Improve tab search",
        url: "",
      },
      {
        timerId: "demo-2",
        tabId: 4,
        endAt: now + 8 * 60 * MINUTE,
        originalLabel: "",
        title: "Architecture guide",
        url: "",
      },
      {
        // An unloaded pin keeps its timer: `tabId` 0 and the Deck id name it.
        timerId: "demo-3",
        tabId: 0,
        domId: "deck-tab-release",
        endAt: now + 2 * 60 * MINUTE + 15 * MINUTE,
        originalLabel: "",
        title: "Release checklist",
        url: "",
      },
    ],
    statuses: [
      { tabId: 1, light: "green" },
      { tabId: 2, light: "orange" },
      { tabId: 0, domId: "deck-tab-release", light: "red" },
    ],
    tags: [
      { tabId: 1, tagIds: ["demo-review"] },
      { tabId: 2, tagIds: ["demo-review", "demo-bug"] },
    ],
  };
}

/** The demo tag list, stored under `tagDefinitions`. */
export const DEMO_TAGS = [
  { id: "demo-review", name: "Review", color: "blue" },
  { id: "demo-bug", name: "Bug", color: "red" },
  { id: "demo-later", name: "Later", color: "gray" },
] as const;

/** The demo todo marks, by Chrome id where loaded here, by Deck id where not. */
export function demoTodos(): TabTodo[] {
  return [
    // The #123 issue is deliberately not a todo: with Leave Issues on, a
    // todo issue leaves the navigator, hiding its by-issue group in shots.
    { tabId: 0, domId: "deck-tab-release", status: "todo" },
    { tabId: 8, status: "todo" },
  ];
}

export function demoStorage(displaySettings: DisplaySettings = DEFAULT_DISPLAY_SETTINGS) {
  const now = Date.now();
  return {
    [DISPLAY_SETTINGS_STORAGE_KEY]: displaySettings,
    [COMPLEXITY_SETUP_DONE_KEY]: true,
    [TAG_DEFINITIONS_STORAGE_KEY]: DEMO_TAGS,
    [CUSTOM_TODOS_STORAGE_KEY]: [
      {
        id: "demo-custom-1",
        title: "Call Sam",
        createdAt: now,
        endAt: now + TIMER_LEAD_MS,
      },
      { id: "demo-custom-2", title: "Ship the notes", createdAt: now },
    ],
    [TABLESS_TIMERS_STORAGE_KEY]: [
      {
        id: "demo-alarm-1",
        title: "Stretch",
        createdAt: now,
        endAt: now + 30 * MINUTE,
      },
    ],
  };
}
