/**
 * When Deck acts on window focus (story 11). Chrome sends focus in bursts,
 * and on Windows a placeholder Deck opens active in the other window can
 * raise that window for a moment, after Deck already focused the right one.
 * So Deck waits for `FOCUS_QUIET_MS` of quiet, asks which window really has
 * focus, and lets the reducer ignore focus for `MOVE_SETTLE_MS` after its
 * own move. While the focused window still shows a placeholder, focus is
 * asked again every `FOCUS_RECHECK_MS`, so a click inside the settle time is
 * acted on once it has passed instead of being lost.
 */
import type { DeckAdapter } from "./adapter";

export const FOCUS_QUIET_MS = 120;
export const FOCUS_RECHECK_MS = 300;

/** Whether the window Deck believes has focus is showing a placeholder. */
export async function focusedShowsPlaceholder(deck: Pick<DeckAdapter, "read">): Promise<boolean> {
  const { session } = await deck.read();
  if (session.focusedWindowId == null) return false;
  const active = session.windows[String(session.focusedWindowId)]?.activeChromeTabId;
  return active != null && session.placeholders[String(active)] != null;
}
