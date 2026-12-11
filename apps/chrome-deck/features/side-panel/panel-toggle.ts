/**
 * Which windows show the side panel, as the toggle command sees it.
 *
 * Chrome tells the worker nothing about the panel; the panel page reports
 * itself by message, and those messages lag behind fast key presses. So a
 * press decides from the last press's intent while Chrome is still busy
 * with it, and Chrome's own list of panel pages (`runtime.getContexts`) has
 * the last word once presses stop (`reconcile`). Stale messages from a panel
 * page that is already gone are ignored by page id.
 */
export type PanelPhase = "open" | "opening" | "closed" | "closing";

type WindowPanel = { phase: PanelPhase; pageId?: string; press: number };

export class PanelToggle {
  private windows = new Map<number, WindowPanel>();
  private presses = 0;

  phase(windowId: number): PanelPhase {
    return this.windows.get(windowId)?.phase ?? "closed";
  }

  /** A toggle press: what to do now. Returns the press number for `settled`. */
  press(windowId: number): { action: "open" | "close"; press: number } {
    const current = this.phase(windowId);
    const action = current === "open" || current === "opening" ? "close" : "open";
    const press = ++this.presses;
    const entry = this.windows.get(windowId);
    this.windows.set(windowId, {
      phase: action === "open" ? "opening" : "closing",
      press,
      ...(entry?.pageId ? { pageId: entry.pageId } : {}),
    });
    return { action, press };
  }

  /** Chrome finished (or refused) a press. A newer press for the window wins. */
  settled(windowId: number, press: number, ok: boolean): void {
    const entry = this.windows.get(windowId);
    if (!entry || entry.press !== press) return;
    if (entry.phase === "closing") entry.phase = "closed";
    else if (entry.phase === "opening" && !ok) entry.phase = "closed";
  }

  /** The panel page loaded. */
  pageOpened(windowId: number, pageId: string): void {
    const entry = this.windows.get(windowId);
    // A page loading after a close press is on its way out; its pagehide follows.
    if (entry?.phase === "closing") {
      entry.pageId = pageId;
      return;
    }
    this.windows.set(windowId, { phase: "open", pageId, press: entry?.press ?? 0 });
  }

  /** The panel page went away. Only the window's current page counts. */
  pageClosed(windowId: number, pageId: string): void {
    const entry = this.windows.get(windowId);
    if (!entry) return;
    if (entry.pageId != null && entry.pageId !== pageId) return;
    if (entry.phase === "opening") return;
    this.windows.set(windowId, { phase: "closed", press: entry.press });
  }

  windowRemoved(windowId: number): void {
    this.windows.delete(windowId);
  }

  /**
   * Chrome's truth, read once presses have settled: the windows with a panel
   * page. Windows still waiting on a press are left alone; the press that
   * read it is passed so a newer press is never overwritten.
   */
  reconcile(openWindowIds: ReadonlySet<number>, lastPress: number): void {
    if (lastPress !== this.presses) return;
    for (const [windowId, entry] of this.windows) {
      if (openWindowIds.has(windowId)) entry.phase = "open";
      else entry.phase = "closed";
    }
    for (const windowId of openWindowIds) {
      if (!this.windows.has(windowId)) this.windows.set(windowId, { phase: "open", press: 0 });
    }
  }

  /** The windows this toggle has heard of, to ask about in `reconcile`. */
  knownWindows(): number[] {
    return [...this.windows.keys()];
  }

  /** The press counter, to hand to `reconcile` later. */
  get lastPress(): number {
    return this.presses;
  }
}
