import type { RequiredShortcut } from "@browser-deck/deck/features/shortcuts/model/missing-shortcuts";

/**
 * Commands Chrome will not bind for us: it refuses Alt+F (Chrome's menu on
 * Windows) as a suggested key and Ctrl+W cannot be suggested at all. The
 * search shows a bar until both are set at chrome://extensions/shortcuts.
 */
export const CHROME_REQUIRED_SHORTCUTS: readonly RequiredShortcut[] = [
  { name: "show-omnibar", key: "Alt+F", purpose: "opens the search" },
  { name: "close-or-unload", key: "Ctrl+W", purpose: "closes tabs the Deck way" },
  { name: "next-space", key: "Alt+Shift+→", purpose: "switches to the next space" },
  { name: "previous-space", key: "Alt+Shift+←", purpose: "switches to the previous space" },
  { name: "set-tab-timer", key: "Alt+T", purpose: "sets a timer on the tab" },
  { name: "rename-tab", key: "Alt+R", purpose: "renames the tab" },
];
