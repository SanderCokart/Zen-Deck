/**
 * Overlay display names. Chrome has no workspace.setLabel, so names live in
 * the per-tab store and the snapshot paints them as customLabel. A content
 * script copies the name onto document.title so the tab strip matches.
 */
import * as v from "valibot";
import { isTabLabelMessage, TAB_LABEL_MESSAGE } from "@/features/labels/tab-label-bridge";
import { searchSnapshot } from "./snapshot";
import { tabValueHub, type TabValues } from "./tab-values";

export function normalizeTabLabel(label: string): string {
  return label.replace(/\s+/g, " ").trim();
}

export function createTabLabelStore(values: TabValues<string>) {
  return {
    get: (tabIds: number[]) => values.get(tabIds),
    async set(tabId: number, label: string): Promise<string | undefined> {
      const name = normalizeTabLabel(label);
      await values.set(tabId, name || undefined);
      return name || undefined;
    },
  };
}

export const tabLabels = createTabLabelStore(tabValueHub.of("labels", v.string()));

searchSnapshot.provide({
  getLabels: (tabIds) => tabLabels.get(tabIds),
});

export async function titleIsCustomLabel(tabId: number, title: string): Promise<boolean> {
  const rows = await tabLabels.get([tabId]);
  return rows[0]?.value === title;
}

/** True when Chrome reports the page title after we had already set the custom name. */
export function pageOverwroteTabLabel(stored: string | undefined, reported: string | undefined): boolean {
  return Boolean(stored && reported != null && reported !== stored);
}

export async function reapplyStoredTabLabel(tabId: number): Promise<void> {
  const rows = await tabLabels.get([tabId]);
  const name = rows[0]?.value;
  if (name) await applyTabLabelInPage(tabId, name);
}

export async function applyTabLabelInPage(
  tabId: number,
  name: string | undefined,
  deps: {
    sendToTab?: (tabId: number, message: unknown) => Promise<unknown>;
    setDocumentTitle?: (tabId: number, title: string) => Promise<void>;
  } = {},
): Promise<void> {
  const sendToTab = deps.sendToTab ?? ((id, message) => browser.tabs.sendMessage(id, message));
  const setDocumentTitle =
    deps.setDocumentTitle ??
    (async (id, title) => {
      await browser.scripting.executeScript({
        target: { tabId: id },
        world: "MAIN",
        func: (next: string) => {
          window.postMessage({ source: "chrome-deck-page-title", name: next }, "*");
          document.title = next;
        },
        args: [title],
      });
    });

  try {
    await sendToTab(tabId, { type: TAB_LABEL_MESSAGE, name: name ?? null });
  } catch {
    if (!name) return;
    await setDocumentTitle(tabId, name).catch(() => undefined);
  }
}

export function registerTabLabelBridge(): void {
  browser.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
    if (!isTabLabelMessage(raw)) return false;
    const tabId = sender.tab?.id;
    if (tabId == null) {
      sendResponse(null);
      return false;
    }
    void tabLabels.get([tabId]).then((rows) => sendResponse(rows[0]?.value ?? null));
    return true;
  });
}
