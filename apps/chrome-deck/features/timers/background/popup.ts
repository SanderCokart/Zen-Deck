import { isUsableTabId } from "@browser-deck/deck/shared/types";
import { formatError } from "@browser-deck/deck/shared/log";

let timerPopupWindowId: number | undefined;

const TIMER_POPUP_WIDTH = 920;
const TIMER_POPUP_HEIGHT = 720;

export function forgetTimerPopupWindow(windowId: number): void {
  if (windowId === timerPopupWindowId) {
    timerPopupWindowId = undefined;
  }
}

/**
 * Toolbar-popup fallback. The overlay already swaps in the timer form
 * (`SearchApp` layout overlay) and never sends `openTimerPopup`.
 */
/** `tabId`: a live Chrome tab, or a Deck tab id for one with no live tab. */
export async function openTimerPopup(tabId: number | string): Promise<void> {
  if (isUsableTabId(timerPopupWindowId)) {
    try {
      await browser.windows.remove(timerPopupWindowId);
    } catch {
      // Window was already closed.
    }
    timerPopupWindowId = undefined;
  }

  try {
    const popupWindow = await browser.windows.create({
      url: `${browser.runtime.getURL("/timer-popup.html")}?${
        typeof tabId === "number" ? "tabId" : "deckTabId"
      }=${encodeURIComponent(String(tabId))}`,
      type: "popup",
      width: TIMER_POPUP_WIDTH,
      height: TIMER_POPUP_HEIGHT,
      focused: true,
    });
    if (isUsableTabId(popupWindow?.id)) {
      timerPopupWindowId = popupWindow.id;
    }
  } catch (error) {
    console.error("[chrome-deck] Could not open timer popup:", formatError(error));
  }
}
