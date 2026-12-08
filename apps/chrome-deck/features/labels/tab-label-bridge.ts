/** Internal; not part of the Deck overlay protocol. */
export const TAB_LABEL_MESSAGE = "chrome-deck:tab-label";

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
