/**
 * Chrome's New Tab override is this extension page. `tabs.query` reports
 * `chrome-extension://<id>/newtab.html`, not `chrome://newtab/`. Incognito
 * keeps the stock NTP (`chrome://newtab/`) because the override is off there.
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

/** Alt+F must not fall back to the 800×600 toolbar popup on Deck's NTP. */
export function skipOmnibarToolbarPopup(
  tab: { url?: string; pendingUrl?: string } | undefined | null,
): boolean {
  return isDeckNewTabUrl(tab?.url) || isDeckNewTabUrl(tab?.pendingUrl);
}
