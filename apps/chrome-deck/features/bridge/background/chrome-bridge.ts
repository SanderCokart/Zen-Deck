/**
 * Background lifecycle for the chrome-mcp bridge. Storing a token in
 * settings turns the bridge on: the worker ensures the offscreen
 * document (shared with the overlay whoosh speaker) and tells it to dial
 * the local MCP server. A one-minute alarm recreates the document if
 * Chrome closed it, so the socket reconnects instead of dying silently.
 * Commands arriving from the offscreen document execute here, where the
 * Deck state and per-tab stores live.
 */
import { debugWarn } from "@browser-deck/core/debug";
import { formatError } from "@browser-deck/deck/shared/log";
import {
  CUSTOM_TODOS_STORAGE_KEY,
  parseCustomTodos,
} from "@browser-deck/deck/features/todos/model/custom-todo";
import {
  TAG_DEFINITIONS_STORAGE_KEY,
  type TagDefinition,
} from "@browser-deck/deck/features/tags/model/tags";
import {
  BRIDGE_TOKEN_STORAGE_KEY,
  CHROME_BRIDGE_PORT,
  chromeBridgeCommandSchema,
} from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import type { TrafficLight } from "@browser-deck/deck/shared/types";
import * as v from "valibot";
import { tabLabels } from "@/features/deck/background/tab-labels";
import { tabStatuses } from "@/features/deck/background/tab-statuses";
import { tabTags } from "@/features/deck/background/tab-tags";
import { tabTimers } from "@/features/deck/background/tab-timers";
import { tabTodos } from "@/features/deck/background/tab-todos";
import { searchSnapshot } from "@/features/deck/background/snapshot";
import { deckDispatch, deckRead } from "@/features/deck-state/background/register";
import { handleDeckRequest } from "@/features/deck-state/background/ui-requests";
import type { DeckModel } from "@/features/deck-state/model/schema";
import { getForgePageInfo } from "@/features/forge/background/page-info";
import { applyForgeTabLabel } from "@/features/forge/background/auto-label";
import { isDeckNewTabTab } from "@/features/search/deck-new-tab";
import { ensureOverlayWhooshDocument } from "@/features/search/overlay-whoosh";
import { normalizeBridgeToken } from "../model/token";
import {
  CHROME_BRIDGE_DOWN_TYPE,
  CHROME_BRIDGE_PING_TYPE,
  CHROME_BRIDGE_READY_TYPE,
  CHROME_BRIDGE_START_TYPE,
  CHROME_BRIDGE_STOP_TYPE,
  isChromeBridgeCommandMessage,
  type ChromeBridgeCommandResult,
} from "../model/chrome-bridge-messages";
import {
  executeChromeBridgeCommand,
  type ChromeBridgeDeps,
} from "./chrome-bridge-commands";

const LOG = "[chrome-bridge]";
const KEEPALIVE_ALARM = "chrome-bridge-keepalive";

/** Whether the offscreen socket is currently connected to an MCP server. */
let bridgeConnected = false;

export function isChromeBridgeConnected(): boolean {
  return bridgeConnected;
}

async function readBridgeToken(): Promise<string | undefined> {
  const stored = await browser.storage.local.get(BRIDGE_TOKEN_STORAGE_KEY);
  return normalizeBridgeToken(stored[BRIDGE_TOKEN_STORAGE_KEY]);
}

async function lastFocusedWindowId(model: DeckModel): Promise<number> {
  try {
    const window = await browser.windows.getLastFocused({ windowTypes: ["normal"] });
    if (window?.id != null) {
      return window.id;
    }
  } catch {
    // Fall through to a window Deck knows about.
  }
  const first = Object.keys(model.session.windows)[0];
  return first != null ? Number(first) : -1;
}

/** The executor's dependencies wired to the real stores and Chrome APIs. */
export function createDefaultChromeBridgeDeps(): ChromeBridgeDeps {
  return {
    readModel: deckRead,
    dispatch: deckDispatch,
    deckRequest: (message, windowId) =>
      handleDeckRequest(message, windowId, {
        read: deckRead,
        dispatch: deckDispatch,
        compose: (tabs) => searchSnapshot.compose(tabs),
        newTabIn: async (id) => {
          const [active] = await browser.tabs.query({ active: true, windowId: id });
          return isDeckNewTabTab(active) ? active?.id : undefined;
        },
      }),
    focusedWindowId: lastFocusedWindowId,
    timers: tabTimers,
    todos: {
      get: (deckTabIds) => tabTodos.get([], deckTabIds),
      set: (ref, status) => tabTodos.set(ref, status),
    },
    statuses: {
      get: (deckTabIds) => tabStatuses.get([], deckTabIds),
      set: (ref, light) => tabStatuses.set(ref, light as TrafficLight | "none"),
    },
    tags: {
      get: (deckTabIds) => tabTags.get([], deckTabIds),
      set: (ref, tagIds) => tabTags.set(ref, tagIds),
      definitions: async (): Promise<TagDefinition[]> => {
        const raw = (await browser.storage.local.get(TAG_DEFINITIONS_STORAGE_KEY))[
          TAG_DEFINITIONS_STORAGE_KEY
        ];
        if (!Array.isArray(raw)) {
          return [];
        }
        const colors = new Set([
          "red",
          "orange",
          "green",
          "yellow",
          "teal",
          "blue",
          "purple",
          "pink",
          "gray",
        ]);
        const definitions: TagDefinition[] = [];
        for (const entry of raw) {
          if (typeof entry !== "object" || entry === null) continue;
          const { id, name, color, favorite } = entry as {
            id?: unknown;
            name?: unknown;
            color?: unknown;
            favorite?: unknown;
          };
          if (
            typeof id === "string" &&
            typeof name === "string" &&
            typeof color === "string" &&
            colors.has(color)
          ) {
            definitions.push({
              id,
              name,
              color: color as TagDefinition["color"],
              ...(typeof favorite === "boolean" ? { favorite } : {}),
            });
          }
        }
        return definitions;
      },
    },
    overlayLabels: async () =>
      new Map(
        (await tabLabels.all()).flatMap((row) =>
          row.tabId != null ? [[row.tabId, row.value] as const] : [],
        ),
      ),
    readCustomTodos: async () =>
      parseCustomTodos(
        (await browser.storage.local.get(CUSTOM_TODOS_STORAGE_KEY))[CUSTOM_TODOS_STORAGE_KEY],
      ),
    writeCustomTodos: (todos) =>
      browser.storage.local.set({ [CUSTOM_TODOS_STORAGE_KEY]: todos }),
    createChromeTab: async (url, active) => {
      const win = await browser.windows
        .getLastFocused({ windowTypes: ["normal"] })
        .catch(() => undefined);
      const tab = await browser.tabs.create({
        url,
        active,
        ...(win?.id != null ? { windowId: win.id } : {}),
      });
      return tab.id!;
    },
    getChromeTab: async (tabId) => {
      const tab = await browser.tabs.get(tabId).catch(() => undefined);
      return tab ? { id: tab.id!, url: tab.url, title: tab.title, status: tab.status } : undefined;
    },
    forgePageInfo: (tabId, url) => getForgePageInfo(tabId, url),
    applyForgeLabel: (tab) => applyForgeTabLabel(tab),
    now: () => Date.now(),
    newId: () => crypto.randomUUID(),
  };
}

function waitForBridgeReady(): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timeout);
      browser.runtime.onMessage.removeListener(onMessage);
      resolve();
    };
    const onMessage = (raw: unknown) => {
      if (
        typeof raw === "object" &&
        raw !== null &&
        (raw as { type?: unknown }).type === CHROME_BRIDGE_READY_TYPE
      ) {
        finish();
      }
    };
    const timeout = setTimeout(finish, 2_000);
    browser.runtime.onMessage.addListener(onMessage);
  });
}

async function syncBridgeState(): Promise<void> {
  const token = await readBridgeToken();
  if (!token) {
    await browser.runtime
      .sendMessage({ type: CHROME_BRIDGE_STOP_TYPE })
      .catch(() => undefined);
    return;
  }
  await ensureOverlayWhooshDocument().catch(() => undefined);
  // Handshake first: a START sent before the offscreen listener registers
  // would be lost until the keepalive alarm resends it a minute later.
  await browser.runtime
    .sendMessage({ type: CHROME_BRIDGE_PING_TYPE })
    .catch(() => undefined);
  await waitForBridgeReady();
  await browser.runtime
    .sendMessage({ type: CHROME_BRIDGE_START_TYPE, token, port: CHROME_BRIDGE_PORT })
    .catch(() => undefined);
}

/** Wires the bridge commands, token lifecycle and keepalive alarm. */
export function registerChromeBridge(
  deps: ChromeBridgeDeps = createDefaultChromeBridgeDeps(),
): void {
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (typeof raw !== "object" || raw === null) {
      return;
    }
    const type = (raw as { type?: unknown }).type;
    if (type === CHROME_BRIDGE_READY_TYPE) {
      bridgeConnected = true;
    } else if (type === CHROME_BRIDGE_DOWN_TYPE) {
      bridgeConnected = false;
    }
  });
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (!isChromeBridgeCommandMessage(raw)) {
      return undefined;
    }
    return (async (): Promise<ChromeBridgeCommandResult> => {
      const parsed = v.safeParse(chromeBridgeCommandSchema, raw.command);
      if (!parsed.success) {
        return { ok: false, error: "Invalid bridge command." };
      }
      try {
        const result = await executeChromeBridgeCommand(parsed.output, deps);
        return { ok: true, result };
      } catch (error) {
        debugWarn(`${LOG} Command failed:`, formatError(error));
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    })();
  });

  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && BRIDGE_TOKEN_STORAGE_KEY in changes) {
      void syncBridgeState();
    }
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === KEEPALIVE_ALARM) {
      void syncBridgeState();
    }
  });
  void browser.alarms
    .create(KEEPALIVE_ALARM, { periodInMinutes: 1 })
    .catch(() => undefined);
  void syncBridgeState();
}
