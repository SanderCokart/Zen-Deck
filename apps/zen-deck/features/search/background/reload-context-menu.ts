import { formatError, LOG_PREFIX } from "@browser-deck/deck/shared/log";
import { TAB_CONTEXT } from "@/shared/context-menus";
import { isUsableTabId } from "@browser-deck/deck/shared/types";

const RELOAD_MENU_ID = "tab-reload";

/** Adds Reload to the browser tab context menu. */
export function createReloadContextMenuItems(): void {
  browser.contextMenus.create({
    id: RELOAD_MENU_ID,
    title: "Reload",
    contexts: [TAB_CONTEXT],
  });
}

export function handleReloadContextMenuClick(
  menuItemId: string | number,
  tabId: number,
  reload: (tabId: number) => Promise<void>,
): boolean {
  if (menuItemId !== RELOAD_MENU_ID || !isUsableTabId(tabId)) {
    return false;
  }
  void reload(tabId).catch((error) => {
    console.error(`${LOG_PREFIX} Could not reload from the context menu:`, formatError(error));
  });
  return true;
}
