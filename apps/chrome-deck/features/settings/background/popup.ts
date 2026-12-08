import { isUsableTabId } from "@browser-deck/deck/shared/types";
import { formatError } from "@browser-deck/deck/shared/log";

let settingsPopupWindowId: number | undefined;

/**
 * Wide enough for the page at its full width, with both module columns: the
 * content caps at 60 × the page's fixed 14px (`max-w` in DisplaySettingsApp),
 * plus its padding, a scrollbar and the window frame.
 */
const SETTINGS_POPUP_WIDTH = 940;
const SETTINGS_POPUP_HEIGHT = 820;

export function forgetSettingsPopupWindow(windowId: number): void {
  if (windowId === settingsPopupWindowId) {
    settingsPopupWindowId = undefined;
  }
}

export async function openSettingsPopup(): Promise<void> {
  if (isUsableTabId(settingsPopupWindowId)) {
    try {
      await browser.windows.update(settingsPopupWindowId, {
        focused: true,
        width: SETTINGS_POPUP_WIDTH,
        height: SETTINGS_POPUP_HEIGHT,
      });
      return;
    } catch {
      settingsPopupWindowId = undefined;
    }
  }

  try {
    // settings.html, not options.html: Chrome's options_ui would otherwise
    // open a tiny embedded dialog instead of this sized popup window.
    const popupWindow = await browser.windows.create({
      url: browser.runtime.getURL("/settings.html"),
      type: "popup",
      focused: true,
      width: SETTINGS_POPUP_WIDTH,
      height: SETTINGS_POPUP_HEIGHT,
    });
    if (isUsableTabId(popupWindow?.id)) {
      settingsPopupWindowId = popupWindow.id;
    }
  } catch (error) {
    console.error("[chrome-deck] Could not open settings popup:", formatError(error));
  }
}
