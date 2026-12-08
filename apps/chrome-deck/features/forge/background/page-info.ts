/**
 * Reads GitHub/GitLab issue and request pages. Chrome has no content script
 * on every tab; scripting.executeScript runs this on demand.
 */
import type { ForgePageInfo } from "@browser-deck/deck/features/forge/model/forge-label";
import { isUsableTabId } from "@browser-deck/deck/shared/types";

export function isForgeInjectableUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** Title and body text as the issue tree and related-issue scan need them. */
export function collectForgePageInfoFromDocument(
  doc: Document,
  href: string,
): ForgePageInfo {
  const titleEl = doc.querySelector(
    "h1, [data-testid='issue-title'], [data-testid='work-item-title'], .js-issue-title, bdi.js-issue-title",
  );
  const bodyParts = [
    doc.querySelector("[data-testid='gfm-root']"),
    doc.querySelector(".description"),
    doc.querySelector("[data-testid='widget-related-issues']"),
    doc.querySelector("[data-testid='related-issues-block']"),
    doc.querySelector("[data-testid='closing-issues']"),
    doc.querySelector(".js-issue-body"),
    doc.querySelector(".js-comment-body"),
    doc.querySelector(".comment-body"),
    doc.querySelector("[data-testid='comment-body']"),
  ]
    .filter((element): element is Element => !!element)
    .map((element) =>
      "innerText" in element ? String((element as HTMLElement).innerText) : "",
    );

  return {
    title: titleEl?.textContent?.replace(/\s+/g, " ").trim() || "",
    bodyText: bodyParts.join("\n"),
    url: href,
  };
}

function collectForgePageInfoInPage(): ForgePageInfo {
  return collectForgePageInfoFromDocument(document, location.href);
}

export type ForgePageInfoDeps = {
  execute?: (
    tabId: number,
  ) => Promise<{ result?: ForgePageInfo }[]>;
};

async function defaultExecute(tabId: number): Promise<{ result?: ForgePageInfo }[]> {
  return browser.scripting.executeScript({
    target: { tabId },
    func: collectForgePageInfoInPage,
  }) as Promise<{ result?: ForgePageInfo }[]>;
}

export async function getForgePageInfo(
  tabId?: number,
  url?: string,
  deps: ForgePageInfoDeps = {},
): Promise<ForgePageInfo> {
  if (!isUsableTabId(tabId) || !isForgeInjectableUrl(url)) {
    return {};
  }
  const execute = deps.execute ?? defaultExecute;
  try {
    const [result] = await execute(tabId);
    return result?.result ?? {};
  } catch {
    return {};
  }
}
