/**
 * Ask for a tab name with the page's prompt(), then write the per-tab store
 * and document.title. Cancel (null) leaves the name; an empty OK clears it.
 */
import {
  applyTabLabelInPage,
  tabLabels,
} from "@/features/deck/background/tab-labels";
import { notifySnapshotChanged } from "@/features/deck/background/message-router";

export type RenamePromptDeps = {
  prompt?: (tabId: number, current: string) => Promise<string | null>;
  currentTitle?: (tabId: number) => Promise<string>;
  set?: (tabId: number, label: string) => Promise<string | undefined>;
  apply?: (tabId: number, name: string | undefined) => Promise<void>;
  notify?: () => void;
};

async function defaultPrompt(tabId: number, current: string): Promise<string | null> {
  const [result] = await browser.scripting
    .executeScript({
      target: { tabId },
      func: (value: string) => window.prompt("Tab name", value),
      args: [current],
    })
    .catch(() => []);
  if (result == null || typeof result.result === "undefined") return null;
  if (result.result === null) return null;
  return typeof result.result === "string" ? result.result : String(result.result);
}

async function defaultCurrentTitle(tabId: number): Promise<string> {
  const stored = (await tabLabels.get([tabId]))[0]?.value;
  if (stored) return stored;
  const tab = await browser.tabs.get(tabId).catch(() => undefined);
  return tab?.title || "";
}

export async function promptAndRenameTab(
  tabId: number,
  deps: RenamePromptDeps = {},
): Promise<void> {
  const prompt = deps.prompt ?? defaultPrompt;
  const currentTitle = deps.currentTitle ?? defaultCurrentTitle;
  const set = deps.set ?? ((id, label) => tabLabels.set(id, label));
  const apply = deps.apply ?? applyTabLabelInPage;
  const notify = deps.notify ?? notifySnapshotChanged;

  const answer = await prompt(tabId, await currentTitle(tabId));
  if (answer === null) return;
  const name = await set(tabId, answer);
  await apply(tabId, name);
  notify();
}

export async function renameActiveTab(deps: RenamePromptDeps = {}): Promise<void> {
  const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.id == null) return;
  await promptAndRenameTab(tab.id, deps);
}
