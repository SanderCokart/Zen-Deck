/** Which surface the search UI is rendered on. */
export type SearchLayout = "popup" | "overlay" | "sidepanel" | "newtab";

/** Overlay, New Tab, and Chrome side panel host the issue / todo columns. */
export function layoutHasIssueColumns(layout: SearchLayout): boolean {
  return layout === "overlay" || layout === "sidepanel" || layout === "newtab";
}

/** Stays mounted: switching tabs must not dismiss it. */
export function layoutStaysOpen(layout: SearchLayout): boolean {
  return layout === "sidepanel" || layout === "newtab";
}
