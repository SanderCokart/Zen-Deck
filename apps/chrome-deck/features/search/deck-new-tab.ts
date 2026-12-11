/**
 * Chrome's New Tab override is this extension's `newtab.html`. What `tabs`
 * reports for it is not stable: `url` is usually `chrome://newtab/` (the
 * address the user sees), while `pendingUrl` or older builds may give
 * `chrome-extension://<id>/newtab.html`. Incognito keeps the stock NTP at the
 * same `chrome://newtab/`, because the override is off there.
 */
export function isDeckNewTabUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "chrome-extension:") return false;
    return parsed.pathname === "/newtab.html" || parsed.pathname.endsWith("/newtab.html");
  } catch {
    return false;
  }
}

function isChromeNewTabUrl(url: string | undefined | null): boolean {
  return url != null && url.startsWith("chrome://newtab");
}

export type NewTabProbe = {
  url?: string;
  pendingUrl?: string;
  incognito?: boolean;
};

/**
 * Whether the tab shows Deck's New Tab, from the tab fields alone. A
 * `chrome://newtab/` tab outside incognito is the override: Chrome serves
 * the extension's page there for every normal-profile tab.
 */
export function isDeckNewTabTab(tab: NewTabProbe | undefined | null): boolean {
  if (!tab) return false;
  if (isDeckNewTabUrl(tab.url) || isDeckNewTabUrl(tab.pendingUrl)) return true;
  return tab.incognito !== true && (isChromeNewTabUrl(tab.url) || isChromeNewTabUrl(tab.pendingUrl));
}

/** Alt+F must do nothing on Deck's New Tab: the search is already there. */
export function skipOmnibarToolbarPopup(tab: NewTabProbe | undefined | null): boolean {
  return isDeckNewTabTab(tab);
}
