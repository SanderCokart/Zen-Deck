/**
 * When another app opens a URL Chrome already has, focus that tab and close
 * the duplicate. Chrome has no consumeExternalTab; a tab with no opener and
 * an http(s) (or still-blank) URL is treated as external. In-page links have
 * openerTabId and wait for item 1.7.
 */
import { debugWarn } from "@browser-deck/core/debug";
import {
  findReusableTab,
  normalizeComparableUrl,
  type ReusableTab,
} from "@browser-deck/core/search/reuse-url";
import { readDisplaySettings } from "@browser-deck/deck/features/settings/model/display-settings";
import { formatError } from "@browser-deck/deck/shared/log";
import { isUsableTabId } from "@browser-deck/deck/shared/types";
import { isDeckStateOn } from "@/features/deck-state/background/register";

const LOG = "[chrome-deck]";

export type ChromeCreatedTab = {
  id?: number;
  windowId?: number;
  openerTabId?: number;
  url?: string;
  pendingUrl?: string;
};

export type ChromeExternalTabReuseDeps = {
  isEnabled(): Promise<boolean>;
  /** Tabs of one window only; each window keeps its own state. */
  listTabs(windowId: number): Promise<ReusableTab[]>;
  activateTab(tabId: number): Promise<void>;
  removeTab(tabId: number): Promise<void>;
};

/** True when this create looks like Slack/VS Code/mail, not a page link or NTP. */
export function isChromeExternalOpen(tab: ChromeCreatedTab): boolean {
  if (!isUsableTabId(tab.id) || tab.openerTabId != null) return false;
  const url = tab.pendingUrl || tab.url || "";
  if (!url || url === "about:blank") return true;
  return normalizeComparableUrl(url) != null;
}

export async function reuseTabForUrl(
  openedTabId: number,
  url: string,
  deps: ChromeExternalTabReuseDeps,
  windowId: number,
): Promise<void> {
  let enabled = false;
  try {
    enabled = await deps.isEnabled();
  } catch (error) {
    debugWarn(`${LOG} Could not read external tab reuse setting:`, formatError(error));
  }
  if (!enabled) return;

  try {
    const tabs = await deps.listTabs(windowId);
    const match = findReusableTab(tabs, openedTabId, url);
    const tabId = isUsableTabId(match?.id) ? match.id : undefined;
    if (tabId === undefined) return;

    await deps.activateTab(tabId);
    await deps.removeTab(openedTabId);
  } catch (error) {
    debugWarn(`${LOG} Could not reuse an existing tab:`, formatError(error));
  }
}

export function createExternalTabReuse(deps: ChromeExternalTabReuseDeps) {
  /** Tab IDs waiting for a URL, each with the window it was opened in. */
  const pending = new Map<number, number>();

  const consider = (tabId: number, url: string | undefined) => {
    const windowId = pending.get(tabId);
    if (windowId === undefined || !url) return;
    if (normalizeComparableUrl(url) == null) {
      if (url && url !== "about:blank") pending.delete(tabId);
      return;
    }
    void (async () => {
      const settled = (await deps.listTabs(windowId)).filter(
        (tab) => !isUsableTabId(tab.id) || !pending.has(tab.id),
      );
      await reuseTabForUrl(tabId, url, { ...deps, listTabs: async () => settled }, windowId);
      pending.delete(tabId);
    })();
  };

  return {
    pending,
    onCreated(tab: ChromeCreatedTab) {
      if (!isChromeExternalOpen(tab) || !isUsableTabId(tab.id) || tab.windowId == null) return;
      pending.set(tab.id, tab.windowId);
      consider(tab.id, tab.pendingUrl || tab.url);
    },
    onUpdated(tabId: number, change: { url?: string }, tab: ChromeCreatedTab) {
      consider(tabId, change.url ?? tab.pendingUrl ?? tab.url);
    },
    onRemoved(tabId: number) {
      pending.delete(tabId);
    },
  };
}

function liveUrl(tab: { url?: string; pendingUrl?: string }): string {
  return tab.pendingUrl || tab.url || "";
}

export function registerChromeExternalTabReuse(): void {
  const reuse = createExternalTabReuse({
    // Deck-owned tabs adopt external tabs themselves (deck-state plan story 6).
    isEnabled: async () =>
      !(await isDeckStateOn()) && (await readDisplaySettings()).reuseExternalTabs,
    async listTabs(windowId) {
      const tabs = await browser.tabs.query({ windowId });
      return tabs.flatMap((tab) => {
        if (!isUsableTabId(tab.id)) return [];
        const url = liveUrl(tab);
        if (!url) return [];
        return [{ id: tab.id, url, lastOpenedAt: tab.lastAccessed }];
      });
    },
    async activateTab(tabId) {
      const tab = await browser.tabs.update(tabId, { active: true });
      if (tab?.windowId != null) await browser.windows.update(tab.windowId, { focused: true });
    },
    removeTab: (tabId) => browser.tabs.remove(tabId).then(() => undefined),
  });

  browser.tabs.onCreated.addListener((tab) => reuse.onCreated(tab));
  browser.tabs.onUpdated.addListener((tabId, change, tab) => reuse.onUpdated(tabId, change, tab));
  browser.tabs.onRemoved.addListener((tabId) => reuse.onRemoved(tabId));
}
