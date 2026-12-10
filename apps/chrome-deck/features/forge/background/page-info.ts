/**
 * Reads GitHub/GitLab issue and request pages. Chrome has no content script
 * on every tab; scripting.executeScript runs this on demand.
 *
 * collectForgePageInfoFromDocument is injected as executeScript `func`.
 * Chrome serializes only that function, so every helper it uses must be
 * nested inside it — module imports are not in the tab.
 */
import type { ForgePageInfo } from "@browser-deck/deck/features/forge/model/forge-label";
import { debugWarn } from "@browser-deck/core/debug";
import { formatError } from "@browser-deck/deck/shared/log";
import { isUsableTabId } from "@browser-deck/deck/shared/types";
import {
  githubPullsApiUrl,
  gitlabMergeRequestApiUrl,
  targetBranchFromGithubPullJson,
  targetBranchFromGitlabMrJson,
} from "@browser-deck/deck/features/forge/model/target-branch";

const LOG = "[chrome-deck]";

export function isForgeInjectableUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Title, body, target branch and labels as the issue tree and related-issue scan need them.
 * Defaults read the page this runs in, so executeScript can call it with no args.
 */
export function collectForgePageInfoFromDocument(
  doc: Document = document,
  href: string = typeof location !== "undefined" ? location.href : "",
): ForgePageInfo {
  const titleSelectors = [
    "[data-testid='issue-title']",
    "[data-testid='work-item-title']",
    "bdi.js-issue-title",
    ".js-issue-title",
    ".gh-header-title",
    "h1 bdi",
    "h1",
  ];

  const normalizeBranchName = (raw: string): string | undefined => {
    const branch = (raw.split(":").pop() ?? "").trim().replace(/^["'`]+|["'`.,;)]+$/g, "");
    return branch && branch.length <= 255 && !/[\s~^?*[\\]/.test(branch) ? branch : undefined;
  };

  const parseTargetBranchText = (text: string): string | undefined => {
    const patterns = [
      /requested to merge\s+\S+\s+into\s+(\S+)/i,
      /\b(?:wants to merge|merged)\s+\d+\s+commits?\s+into\s+(\S+)\s+from\s+\S+/i,
      /\binto\s+(\S+)\s+from\s+\S+/i,
    ];
    for (const pattern of patterns) {
      const raw = text.match(pattern)?.[1];
      const branch = raw ? normalizeBranchName(raw) : undefined;
      if (branch) return branch;
    }
    return undefined;
  };

  const branchFromEmbeddedJson = (root: Document): string | undefined => {
    for (const script of root.querySelectorAll("script")) {
      const text = script.textContent ?? "";
      if (!text.includes("baseRefName")) continue;
      try {
        const data = JSON.parse(text) as {
          payload?: {
            pullRequestsLayoutRoute?: { pullRequest?: { baseRefName?: string } };
          };
        };
        const nested = data.payload?.pullRequestsLayoutRoute?.pullRequest?.baseRefName;
        if (nested) {
          const branch = normalizeBranchName(nested);
          if (branch) return branch;
        }
      } catch {
        /* not a single JSON blob */
      }
      const match = text.match(/"baseRefName"\s*:\s*"([^"]+)"/);
      const branch = match?.[1] ? normalizeBranchName(match[1]) : undefined;
      if (branch) return branch;
    }
    return undefined;
  };

  const findForgeTargetBranch = (root: Document): string | undefined => {
    const reactBranches = root.querySelectorAll(
      '[class^="PullRequestBranchName"], [class*=" PullRequestBranchName"]',
    );
    if (reactBranches.length > 0) {
      const branch = normalizeBranchName(reactBranches[0]?.textContent ?? "");
      if (branch) return branch;
    }
    for (const selector of [".js-target-branch", ".commit-ref.base-ref", ".base-ref"]) {
      const text = root.querySelector(selector)?.textContent;
      const branch = text ? normalizeBranchName(text) : undefined;
      if (branch) return branch;
    }
    const fromJson = branchFromEmbeddedJson(root);
    if (fromJson) return fromJson;
    for (const selector of [
      ".detail-page-description",
      ".merge-request-details",
      ".detail-page-header",
      ".gh-header-meta",
      "#partial-discussion-header",
      '[class*="PullRequestHeader"]',
      "main",
    ]) {
      const element = root.querySelector<HTMLElement>(selector);
      const branch = element
        ? parseTargetBranchText(element.innerText.slice(0, 4_000))
        : undefined;
      if (branch) return branch;
    }
    return undefined;
  };

  // Mirrors @browser-deck/deck forge-label-dom (readForgeLabelsFromPage); keep them in step.
  const readLabels = (root: ParentNode): { name: string; color?: string }[] | undefined => {
    const listSelectors = [
      ".issuable-show-labels",
      "[data-testid='sidebar-labels']",
      "[data-testid='work-item-labels']",
      ".labels-select-wrapper",
      ".sidebar-labels",
      ".js-issue-labels",
      "[data-testid='sidebar-labels-section']",
      "[data-testid='issue-labels']",
    ];
    const chipSelectors = ["[data-qa-label-name], .gl-label", ".IssueLabel, [data-name]", "a[href*='label']"];
    const list = listSelectors
      .map((selector) => root.querySelector(selector))
      .find((element): element is Element => element !== null);
    if (!list) return undefined;
    const chipName = (chip: Element): string => {
      const named = chip.getAttribute("data-qa-label-name") || chip.getAttribute("data-name");
      if (named) return named;
      const scope = chip.querySelector(".gl-label-text")?.textContent?.trim();
      const value = chip.querySelector(".gl-label-text-scoped")?.textContent?.trim();
      if (scope && value) return `${scope}::${value}`;
      return chip.textContent ?? "";
    };
    const chipColor = (chip: HTMLElement): string | undefined => {
      const custom = chip.style?.getPropertyValue("--label-background-color").trim();
      if (custom) return custom;
      const channels = ["r", "g", "b"].map((channel) =>
        chip.style?.getPropertyValue(`--label-${channel}`).trim(),
      );
      if (channels.every((value) => value && /^\d{1,3}$/.test(value))) {
        return `rgb(${channels.join(", ")})`;
      }
      const inline = chip.style?.backgroundColor;
      return inline && inline !== "transparent" ? inline : undefined;
    };
    for (const selector of chipSelectors) {
      const chips = [...list.querySelectorAll<HTMLElement>(selector)].filter(
        (chip) => !chip.parentElement?.closest(selector),
      );
      if (chips.length) {
        return chips.map((chip) => {
          const color = chipColor(chip);
          const name = chipName(chip).replace(/\s+/g, " ").trim();
          return color ? { name, color } : { name };
        });
      }
    }
    return [];
  };

  const titleEl = titleSelectors.map((selector) => doc.querySelector(selector)).find((element) => {
    const text = element?.textContent?.replace(/\s+/g, " ").trim();
    return element != null && !!text;
  });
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

  const targetBranch = findForgeTargetBranch(doc);
  const labels = readLabels(doc);
  return {
    title: titleEl?.textContent?.replace(/\s+/g, " ").trim() || "",
    bodyText: bodyParts.join("\n"),
    url: href,
    ...(targetBranch ? { targetBranch } : {}),
    ...(labels ? { labels } : {}),
  };
}

export type ForgePageInfoDeps = {
  execute?: (tabId: number) => Promise<{ result?: ForgePageInfo }[]>;
  fetchTargetBranch?: (url: string) => Promise<string | undefined>;
};

export async function fetchForgeTargetBranch(
  url: string,
  getJson: (href: string) => Promise<unknown> = defaultGetJson,
): Promise<string | undefined> {
  const github = githubPullsApiUrl(url);
  if (github) {
    try {
      return targetBranchFromGithubPullJson(await getJson(github));
    } catch {
      return undefined;
    }
  }
  const gitlab = gitlabMergeRequestApiUrl(url);
  if (!gitlab) return undefined;
  try {
    return targetBranchFromGitlabMrJson(await getJson(gitlab));
  } catch {
    return undefined;
  }
}

async function defaultGetJson(href: string): Promise<unknown> {
  const response = await fetch(href);
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

async function defaultExecute(tabId: number): Promise<{ result?: ForgePageInfo }[]> {
  return browser.scripting.executeScript({
    target: { tabId },
    func: collectForgePageInfoFromDocument,
  }) as Promise<{ result?: ForgePageInfo }[]>;
}

export async function getForgePageInfo(
  tabId?: number,
  url?: string,
  deps: ForgePageInfoDeps = {},
): Promise<ForgePageInfo> {
  const fetchTarget = deps.fetchTargetBranch ?? fetchForgeTargetBranch;
  let info: ForgePageInfo = {};
  if (isUsableTabId(tabId) && isForgeInjectableUrl(url)) {
    const execute = deps.execute ?? defaultExecute;
    try {
      const [result] = await execute(tabId);
      info = result?.result ?? {};
    } catch (error) {
      debugWarn(`${LOG} Could not read forge page info:`, formatError(error));
    }
  }
  if (!info.targetBranch && url) {
    const targetBranch = await fetchTarget(url);
    if (targetBranch) info = { ...info, url: info.url ?? url, targetBranch };
  }
  return info;
}
