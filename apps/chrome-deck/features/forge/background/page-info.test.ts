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
