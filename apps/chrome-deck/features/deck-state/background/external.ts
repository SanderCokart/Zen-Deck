import { isDeckNewTabTab } from "@/features/search/deck-new-tab";

/**
 * A Chrome tab another app opened (Slack, mail, a terminal): no opener, not
 * a New Tab page, and a web address or still blank (plan story 6). Chrome
 * has no flag for it. A bookmark opened in a new tab looks the same; Deck
 * treats it as external too, which is harmless.
 */
export function isExternalOpen(tab: {
  openerTabId?: number;
  url?: string;
  pendingUrl?: string;
  incognito?: boolean;
}): boolean {
  if (tab.openerTabId != null || tab.incognito) return false;
  if (isDeckNewTabTab(tab)) return false;
  const url = tab.pendingUrl || tab.url || "";
  return url === "" || url === "about:blank" || /^https?:/i.test(url);
}
