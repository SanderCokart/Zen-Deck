import { debugWarn } from "@browser-deck/core/debug";
import { formatError } from "@browser-deck/deck/shared/log";
import { isUsableTabId } from "@browser-deck/deck/shared/types";
import type { ForgePageInfo } from "@browser-deck/deck/features/forge/model/forge-label";
import {
  FORGE_TARGET_BRANCHES_STORAGE_KEY,
  forgeRequestKeyForUrl,
  parseStoredTargetBranches,
  rememberTargetBranch,
  type StoredTargetBranches,
} from "@browser-deck/deck/features/forge/model/target-branch";
import { notifySnapshotChanged } from "@/features/deck/background/message-router";
import { searchSnapshot } from "@/features/deck/background/snapshot";
import { getForgePageInfo } from "./page-info";

const LOG = "[chrome-deck]";

/**
 * GitLab and GitHub render the MR/PR header after the page loads, so a page
 * that does not show the branch yet is asked again a few times.
 */
const RETRY_DELAYS_MS = [0, 1_500, 4_000, 10_000];

export function createTargetBranchService(deps: {
  getPageInfo(tabId: number, url: string): Promise<ForgePageInfo>;
  wait?(ms: number): Promise<void>;
  now?(): number;
}) {
  const wait =
    deps.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = deps.now ?? Date.now;
  const collecting = new Map<number, string>();

  const read = async (): Promise<StoredTargetBranches> => {
    const stored = await browser.storage.local.get(FORGE_TARGET_BRANCHES_STORAGE_KEY);
    return parseStoredTargetBranches(stored[FORGE_TARGET_BRANCHES_STORAGE_KEY]);
  };

  const remember = async (key: string, branch: string): Promise<void> => {
    const next = rememberTargetBranch(await read(), key, branch, now());
    if (next) {
      await browser.storage.local.set({ [FORGE_TARGET_BRANCHES_STORAGE_KEY]: next });
      notifySnapshotChanged();
    }
  };

  const collect = async (tabId: number, url: string): Promise<void> => {
    const key = forgeRequestKeyForUrl(url);
    if (key === undefined || collecting.get(tabId) === url) {
      return;
    }

    collecting.set(tabId, url);
    try {
      for (const delay of RETRY_DELAYS_MS) {
        await wait(delay);
        if (collecting.get(tabId) !== url) {
          return;
        }
        const info = await deps.getPageInfo(tabId, url);
        if (info.targetBranch && forgeRequestKeyForUrl(info.url) === key) {
          await remember(key, info.targetBranch);
          return;
        }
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

export type TargetBranchService = ReturnType<typeof createTargetBranchService>;

export const forgeTargetBranches = createTargetBranchService({
  getPageInfo: getForgePageInfo,
});

searchSnapshot.provide({
  getTargetBranches: () => forgeTargetBranches.read(),
});

export function registerTargetBranchCollection(
  service: TargetBranchService = forgeTargetBranches,
): void {
  const collect = (tabId: number | undefined, url: string | undefined) => {
    if (isUsableTabId(tabId) && url) {
      void service.collect(tabId, url).catch((error) => {
        debugWarn(`${LOG} Could not read the MR/PR target branch:`, formatError(error));
      });
    }
  };

  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === "complete" || changeInfo.url) {
      collect(tabId, tab.url ?? changeInfo.url);
    }
  });
  browser.tabs.onRemoved.addListener((tabId) => service.forget(tabId));
  void browser.tabs
    .query({})
    .then((tabs) => tabs.forEach((tab) => collect(tab.id, tab.url)))
    .catch((error) => {
      debugWarn(`${LOG} Could not list tabs for MR/PR target branches:`, formatError(error));
    });
}
