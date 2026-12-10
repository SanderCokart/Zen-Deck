import { debugWarn } from "@browser-deck/core/debug";
import { formatError } from "@browser-deck/deck/shared/log";
import { isUsableTabId } from "@browser-deck/deck/shared/types";
import type { ForgePageInfo } from "@browser-deck/deck/features/forge/model/forge-label";
import {
  DISPLAY_SETTINGS_STORAGE_KEY,
  readDisplaySettings,
} from "@browser-deck/deck/features/settings/model/display-settings";
import {
  FORGE_LABELS_STORAGE_KEY,
  forgeEntryKeyForUrl,
  parseStoredForgeLabels,
  rememberForgeLabels,
  type ForgeLabel,
  type StoredForgeLabels,
} from "@browser-deck/deck/features/forge/model/forge-labels";
import { notifySnapshotChanged } from "@/features/deck/background/message-router";
import { searchSnapshot } from "@/features/deck/background/snapshot";
import { getForgePageInfo } from "./page-info";

const LOG_PREFIX = "[chrome-deck]";

/**
 * GitLab and GitHub fill their label sidebars after the page loads, so a page
 * without a label list yet is asked again a few times.
 */
const RETRY_DELAYS_MS = [0, 1_500, 4_000, 10_000];

export function createForgeLabelService(deps: {
  getPageInfo(tabId: number, url: string): Promise<ForgePageInfo>;
  isEnabled?(): Promise<boolean>;
  wait?(ms: number): Promise<void>;
  now?(): number;
}) {
  const wait =
    deps.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = deps.now ?? Date.now;
  const isEnabled =
    deps.isEnabled ?? (async () => (await readDisplaySettings()).forgeLabels);
  /** The URL each tab is being read for; a navigation replaces it and ends the old read. */
  const collecting = new Map<number, string>();

  const read = async (): Promise<StoredForgeLabels> => {
    const stored = await browser.storage.local.get(FORGE_LABELS_STORAGE_KEY);
    return parseStoredForgeLabels(stored[FORGE_LABELS_STORAGE_KEY]);
  };

  const remember = async (key: string, labels: ForgeLabel[]): Promise<void> => {
    const next = rememberForgeLabels(await read(), key, labels, now());
    if (next) {
      await browser.storage.local.set({ [FORGE_LABELS_STORAGE_KEY]: next });
      notifySnapshotChanged();
    }
  };

  /** Reads an issue/MR/PR tab's labels off its page and remembers them. */
  const collect = async (tabId: number, url: string): Promise<void> => {
    const key = forgeEntryKeyForUrl(url);
    if (key === undefined || collecting.get(tabId) === url || !(await isEnabled())) {
      return;
    }

    collecting.set(tabId, url);
    try {
      let latest: ForgeLabel[] | undefined;
      for (const delay of RETRY_DELAYS_MS) {
        await wait(delay);
        if (collecting.get(tabId) !== url) {
          return;
        }
        const info = await deps.getPageInfo(tabId, url);
        // Mid-navigation the previous page can still answer; its labels are not this entry's.
        if (!info.labels || forgeEntryKeyForUrl(info.url) !== key) {
          continue;
        }
        latest = info.labels;
        if (latest.length) {
          break;
        }
      }
      // A label list that stayed empty means the labels were removed.
      if (latest) {
        await remember(key, latest);
      }
    } finally {
      if (collecting.get(tabId) === url) {
        collecting.delete(tabId);
      }
    }
  };

  return {
    read,
    collect,
    forget: (tabId: number) => {
      collecting.delete(tabId);
    },
  };
}

export type ForgeLabelService = ReturnType<typeof createForgeLabelService>;

export const forgeLabels = createForgeLabelService({ getPageInfo: getForgePageInfo });

searchSnapshot.provide({
  getForgeLabels: () => forgeLabels.read(),
});

/**
 * Reads the labels of every loaded issue/MR/PR tab, and of each one loaded
 * later, while the GitHub and GitLab labels setting is on.
 */
export function registerForgeLabelCollection(service: ForgeLabelService = forgeLabels): void {
  const collect = (tabId: number | undefined, url: string | undefined) => {
    if (isUsableTabId(tabId) && url) {
      void service.collect(tabId, url).catch((error) => {
        debugWarn(`${LOG_PREFIX} Could not read forge labels:`, formatError(error));
      });
    }
  };
  const collectLoaded = () => {
    void browser.tabs
      .query({ discarded: false })
      .then((tabs) => tabs.forEach((tab) => collect(tab.id, tab.url)))
      .catch((error) => {
        debugWarn(`${LOG_PREFIX} Could not list tabs for forge labels:`, formatError(error));
      });
  };

  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    // GitHub navigates between pages without a load, so a URL change counts too.
    if (changeInfo.status === "complete" || changeInfo.url) {
      collect(tabId, tab.url ?? changeInfo.url);
    }
  });
  browser.tabs.onRemoved.addListener((tabId) => service.forget(tabId));
  // Turning the setting on reads the tabs already open.
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && DISPLAY_SETTINGS_STORAGE_KEY in changes) {
      collectLoaded();
    }
  });
  collectLoaded();
}
