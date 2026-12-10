import { describe, expect, it } from "vitest";
import {
  collectForgePageInfoFromDocument,
  fetchForgeTargetBranch,
  getForgePageInfo,
  isForgeInjectableUrl,
} from "./page-info";

describe("isForgeInjectableUrl", () => {
  it("allows http(s) and refuses chrome pages", () => {
    expect(isForgeInjectableUrl("https://github.com/org/repo/issues/1")).toBe(true);
    expect(isForgeInjectableUrl("chrome://newtab")).toBe(false);
    expect(isForgeInjectableUrl(undefined)).toBe(false);
  });
});

describe("collectForgePageInfoFromDocument", () => {
  it("reads GitLab scoped and GitHub sidebar labels with their colours", () => {
    const gitlab = document.implementation.createHTMLDocument();
    gitlab.body.innerHTML = `<div class="issuable-show-labels">
      <span class="gl-label" data-qa-label-name="Priority::High" style="--label-background-color: #d9534f">
        <a href="/labels/1"><span class="gl-label-text">Priority</span></a></span></div>`;
    expect(collectForgePageInfoFromDocument(gitlab, "https://gitlab.example/a/b/-/issues/4").labels).toEqual([
      { name: "Priority::High", color: "#d9534f" },
    ]);

    const github = document.implementation.createHTMLDocument();
    github.body.innerHTML = `<div class="sidebar-labels">
      <a class="IssueLabel" data-name="bug" style="--label-r:215;--label-g:58;--label-b:74">bug</a></div>`;
    expect(collectForgePageInfoFromDocument(github, "https://github.com/o/r/issues/1").labels).toEqual([
      { name: "bug", color: "rgb(215, 58, 74)" },
    ]);
  });

  it("leaves labels out when the page has no label list yet", () => {
    const doc = document.implementation.createHTMLDocument();
    expect(collectForgePageInfoFromDocument(doc, "https://github.com/o/r/issues/1").labels).toBeUndefined();
  });

  it("reads the issue title and description", () => {
    const doc = document.implementation.createHTMLDocument();
    const title = doc.createElement("h1");
    title.setAttribute("data-testid", "issue-title");
    title.textContent = "  Fix  the  overlay  ";
    const body = doc.createElement("div");
    body.className = "description";
    Object.defineProperty(body, "innerText", { value: "Closes #12" });
    doc.body.append(title, body);

    expect(collectForgePageInfoFromDocument(doc, "https://gitlab.example/a/b/-/issues/4")).toEqual({
      title: "Fix the overlay",
      bodyText: "Closes #12",
      url: "https://gitlab.example/a/b/-/issues/4",
    });
  });

  it("reads a GitHub pull request title and base branch, not a stray h1", () => {
    const doc = document.implementation.createHTMLDocument();
    const skip = doc.createElement("h1");
    skip.textContent = "Navigation menu";
    const title = doc.createElement("bdi");
    title.className = "js-issue-title";
    title.textContent = "feat(registry): add @motionmart to the registry directory";
    const meta = doc.createElement("div");
    meta.className = "gh-header-meta";
    Object.defineProperty(meta, "innerText", {
      value: "HubbaishRana wants to merge 1 commit into main from HubbaishRana:feat/add-motionmart",
    });
    const base = doc.createElement("span");
    base.className = "commit-ref base-ref";
    base.textContent = "shadcn-ui:main";
    doc.body.append(skip, title, meta, base);

    expect(
      collectForgePageInfoFromDocument(doc, "https://github.com/shadcn-ui/ui/pull/13069"),
    ).toEqual({
      title: "feat(registry): add @motionmart to the registry directory",
      bodyText: "",
      url: "https://github.com/shadcn-ui/ui/pull/13069",
      targetBranch: "main",
    });
  });

  it("reads GitHub's React PR header branch chips and skips an empty nav h1", () => {
    const doc = document.implementation.createHTMLDocument();
    const nav = doc.createElement("h1");
    nav.textContent = "   ";
    const heading = doc.createElement("h1");
    const title = doc.createElement("bdi");
    title.textContent = "Update @preskok registry URL";
    heading.append(title);
    const base = doc.createElement("span");
    base.className = "PullRequestBranchName-module__name__x";
    base.textContent = "shadcn-ui:main";
    const head = doc.createElement("span");
    head.className = "PullRequestBranchName-module__name__x";
    head.textContent = "GregorGabric:preskok";
    doc.body.append(nav, heading, base, head);

    expect(
      collectForgePageInfoFromDocument(doc, "https://github.com/shadcn-ui/ui/pull/13070"),
    ).toEqual({
      title: "Update @preskok registry URL",
      bodyText: "",
      url: "https://github.com/shadcn-ui/ui/pull/13070",
      targetBranch: "main",
    });
  });

  it("reads baseRefName from GitHub's embedded React payload", () => {
    const doc = document.implementation.createHTMLDocument();
    const script = doc.createElement("script");
    script.type = "application/json";
    script.setAttribute("data-target", "react-app.embeddedData");
    script.textContent = JSON.stringify({
      payload: { pullRequestsLayoutRoute: { pullRequest: { baseRefName: "main" } } },
    });
    doc.body.append(script);

    expect(
      collectForgePageInfoFromDocument(doc, "https://github.com/shadcn-ui/ui/pull/13070").targetBranch,
    ).toBe("main");
  });

  it("serializes without closing over the module, so executeScript can run it", () => {
    const doc = document.implementation.createHTMLDocument();
    const title = doc.createElement("bdi");
    title.className = "js-issue-title";
    title.textContent = "Fix scrape";
    const base = doc.createElement("span");
    base.className = "commit-ref base-ref";
    base.textContent = "main";
    doc.body.append(title, base);
    const url = "https://github.com/acme/app/pull/1";
    const collect = new Function(
      "doc",
      "href",
      `"use strict"; return (${collectForgePageInfoFromDocument.toString()})(doc, href);`,
    ) as typeof collectForgePageInfoFromDocument;

    expect(collect(doc, url)).toEqual(collectForgePageInfoFromDocument(doc, url));
  });
});

describe("fetchForgeTargetBranch", () => {
  it("reads GitHub base.ref from the pulls API", async () => {
    await expect(
      fetchForgeTargetBranch("https://github.com/shadcn-ui/ui/pull/13076", async (href) => {
        expect(href).toBe("https://api.github.com/repos/shadcn-ui/ui/pulls/13076");
        return { base: { ref: "main" } };
      }),
    ).resolves.toBe("main");
  });
});

describe("getForgePageInfo", () => {
  it("runs the collector on an http(s) tab", async () => {
    await expect(
      getForgePageInfo(4, "https://github.com/org/repo/pull/9", {
        execute: async () => [{ result: { title: "PR", url: "https://github.com/org/repo/pull/9" } }],
        fetchTargetBranch: async () => undefined,
      }),
    ).resolves.toEqual({ title: "PR", url: "https://github.com/org/repo/pull/9" });
  });

  it("fills the target branch from the GitHub API when the page has none", async () => {
    await expect(
      getForgePageInfo(4, "https://github.com/shadcn-ui/ui/pull/13076", {
        execute: async () => [
          { result: { title: "fix overflow", url: "https://github.com/shadcn-ui/ui/pull/13076" } },
        ],
        fetchTargetBranch: async () => "main",
      }),
    ).resolves.toEqual({
      title: "fix overflow",
      url: "https://github.com/shadcn-ui/ui/pull/13076",
      targetBranch: "main",
    });
  });

  it("returns empty when the tab cannot be scripted", async () => {
    await expect(
      getForgePageInfo(4, "chrome://extensions", { fetchTargetBranch: async () => undefined }),
    ).resolves.toEqual({});
    await expect(
      getForgePageInfo(-1, "https://github.com/org/repo", {
        fetchTargetBranch: async () => undefined,
      }),
    ).resolves.toEqual({});
  });
});
