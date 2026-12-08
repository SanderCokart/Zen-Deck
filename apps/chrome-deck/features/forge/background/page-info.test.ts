import { describe, expect, it } from "vitest";
import {
  collectForgePageInfoFromDocument,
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
});

describe("getForgePageInfo", () => {
  it("runs the collector on an http(s) tab", async () => {
    await expect(
      getForgePageInfo(4, "https://github.com/org/repo/pull/9", {
        execute: async () => [{ result: { title: "PR", url: "https://github.com/org/repo/pull/9" } }],
      }),
    ).resolves.toEqual({ title: "PR", url: "https://github.com/org/repo/pull/9" });
  });

  it("returns empty when the tab cannot be scripted", async () => {
    await expect(getForgePageInfo(4, "chrome://extensions")).resolves.toEqual({});
    await expect(getForgePageInfo(-1, "https://github.com/org/repo")).resolves.toEqual({});
  });
});
