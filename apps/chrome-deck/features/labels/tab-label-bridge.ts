/** Internal; not part of the Deck overlay protocol. */
export const TAB_LABEL_MESSAGE = "chrome-deck:tab-label";

/** window.postMessage from the isolated script to the MAIN-world title watch. */
export const PAGE_TITLE_WATCH_SOURCE = "chrome-deck-page-title";

export type TabLabelMessage = {
  type: typeof TAB_LABEL_MESSAGE;
  name?: string | null;
};

export function isTabLabelMessage(raw: unknown): raw is TabLabelMessage {
  return (
    raw != null &&
    typeof raw === "object" &&
    (raw as { type?: unknown }).type === TAB_LABEL_MESSAGE
  );
}
