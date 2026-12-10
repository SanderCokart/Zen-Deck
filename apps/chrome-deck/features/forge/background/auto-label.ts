/**
 * Overlay names for GitHub/GitLab issue and request tabs. Chrome cannot
 * rename the tab strip, so this writes the per-tab store the snapshot paints.
 * Ticket pages get ISSUE/MR/PR names. Leaving that URL (a restored pin, a
 * /pulls list) clears an auto name so Chrome's title shows. A name the user
 * typed (context-menu rename) is kept everywhere.
 */
import { debugWarn } from "@browser-deck/core/debug";
import { formatError } from "@browser-deck/deck/shared/log";
import {
  buildForgeLabel,
  parseForgeUrl,
  stripForgeLabelPrefixes,
} from "@browser-deck/deck/features/forge/model/forge-label";
import { isUsableTabId } from "@browser-deck/deck/shared/types";
import { notifySnapshotChanged } from "@/features/deck/background/message-router";
import { tabLabels } from "@/features/deck/background/tab-labels";
import { getForgePageInfo } from "./page-info";

const LOG = "[chrome-deck]";

export type ForgeLabelTab = {
  id?: number;
  url?: string;
  pendingUrl?: string;
  title?: string;
  status?: string;
};

export type ForgeAutoLabelDeps = {
  getPageInfo?: typeof getForgePageInfo;
  currentLabel?: (tabId: number) => Promise<string | undefined>;
  setLabel?: (tabId: number, label: string) => Promise<string | undefined>;
  notify?: () => void;
};

/** True when the name is one we (or Zen) generated from an issue/MR/PR. */
export function isForgeAutoLabel(label: string): boolean {
  const trimmed = label.replace(/\s+/g, " ").trim();
  return trimmed !== "" && stripForgeLabelPrefixes(trimmed) !== trimmed;
}

function tabUrl(tab: ForgeLabelTab): string {
  return tab.url || tab.pendingUrl || "";
}

export async function applyForgeTabLabel(
  tab: ForgeLabelTab,
  deps: ForgeAutoLabelDeps = {},
): Promise<string | undefined> {
  if (tab.status === "loading") return undefined;
  const tabId = tab.id;
  const url = tabUrl(tab);
  if (!isUsableTabId(tabId)) return undefined;

  const currentLabel = deps.currentLabel ?? (async (id) => (await tabLabels.get([id]))[0]?.value);
  const existing = await currentLabel(tabId);
  const setLabel = deps.setLabel ?? ((id, value) => tabLabels.set(id, value));
  const notify = deps.notify ?? notifySnapshotChanged;

  // List pages (/pulls, /issues) and restored pins are not a ticket URL.
  // Drop the overlay name so Deck shows Chrome's title again.
  // A name the user typed stays.
  if (!parseForgeUrl(url)) {
    if (!existing || !isForgeAutoLabel(existing)) return existing;
    await setLabel(tabId, "");
    notify();
    return undefined;
  }

  if (existing && !isForgeAutoLabel(existing)) return undefined;

  const getPageInfo = deps.getPageInfo ?? getForgePageInfo;
  const pageInfo = await getPageInfo(tabId, url);
  const label = buildForgeLabel(url, tab.title || "", pageInfo);
  if (!label || label === existing) return existing;

  const written = await setLabel(tabId, label);
  notify();
  return written;
}

/** GitHub paints the PR title after `status: complete`; ask again a few times. */
const RETRY_DELAYS_MS = [0, 1_500, 4_000];

export function registerForgeAutoLabels(): void {
  const apply = (tab: ForgeLabelTab) => {
    void (async () => {
      for (const delay of RETRY_DELAYS_MS) {
        if (delay) await new Promise<void>((resolve) => setTimeout(resolve, delay));
        const tabId = tab.id;
        if (!isUsableTabId(tabId)) return;
        const live = await browser.tabs.get(tabId).catch(() => undefined);
        if (!live) return;
        await applyForgeTabLabel({ ...live, id: tabId });
      }
    })().catch((error) => {
      debugWarn(`${LOG} Could not auto-label forge tab:`, formatError(error));
    });
  };

  browser.tabs.onUpdated.addListener((tabId, change, tab) => {
    if (change.status !== "complete" && change.title == null && change.url == null) return;
    apply({ ...tab, id: tabId });
  });
  void browser.tabs
    .query({})
    .then((tabs) => tabs.forEach((tab) => apply(tab)))
    .catch((error) => {
      debugWarn(`${LOG} Could not list tabs for forge names:`, formatError(error));
    });
}
