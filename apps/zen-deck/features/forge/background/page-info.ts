import { debugLog } from "@browser-deck/core/debug";
import type { ForgePageInfo } from "@browser-deck/deck/features/forge/model/forge-label";
import { sendTabMessage } from "@browser-deck/deck/shared/messaging/client";
import { isUsableTabId } from "@browser-deck/deck/shared/types";
import { formatError, LOG_PREFIX } from "@browser-deck/deck/shared/log";
import { isContentScriptInjectableUrl } from "@/shared/urls";

/** Asks a tab's content script what its forge page shows; empty when it cannot answer. */
export async function getForgePageInfo(tabId?: number, url?: string): Promise<ForgePageInfo> {
  if (!isUsableTabId(tabId) || !isContentScriptInjectableUrl(url)) {
    return {};
  }

  try {
    return await sendTabMessage(tabId, { type: "getForgePageInfo" });
  } catch (error) {
    debugLog(`${LOG_PREFIX} getForgePageInfo unavailable:`, formatError(error));
  }

  return {};
}
