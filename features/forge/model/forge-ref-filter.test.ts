import { describe, expect, it } from "vitest";
import { forgeRefTabs, parseForgeRefFilter } from "@/features/forge/model/forge-ref-filter";
import { parseQueryOperators, refFilterQuery } from "@/features/search/model/query-operators";
import type { TabInfo } from "@/shared/types";

function tab(id: number, url: string, title: string): TabInfo {
  return { id, url, title, favIconUrl: "", windowId: 1 };
}

const gitlab = "https://gitlab.com/acme/shop/-";
const issue = tab(1, `${gitlab}/issues/12288`, "ISSUE: #12288 - Remove resizes");
const otherIssue = tab(2, `${gitlab}/issues/122880`, "ISSUE: #122880 - Something else");
const linkedMr = tab(3, `${gitlab}/merge_requests/20149`, "MR: #12288 - !20149 - Draft: fix");
const mentionMr = tab(4, `${gitlab}/merge_requests/20150`, "MR: !20150 - Follow-up of #12288");
const unrelatedMr = tab(5, `${gitlab}/merge_requests/20151`, "MR: !20151 - Other #122880");
const plain = tab(6, "https://example.com/", "Example");
const all = [issue, otherIssue, linkedMr, mentionMr, unrelatedMr, plain];

describe("parseForgeRefFilter", () => {
  it("reads #, ! and a bare number", () => {
    expect(parseForgeRefFilter("#12")).toEqual({ sigil: "#", id: "12" });
    expect(parseForgeRefFilter("!7")).toEqual({ sigil: "!", id: "7" });
    expect(parseForgeRefFilter("12")).toEqual({ sigil: "#", id: "12" });
    expect(parseForgeRefFilter("abc")).toBeUndefined();
  });
});

describe("forgeRefTabs", () => {
  it("keeps an issue and the requests that belong to it, strictly by number", () => {
    expect([...forgeRefTabs(all, { sigil: "#", id: "12288" })]).toEqual([
      issue,
      linkedMr,
      mentionMr,
    ]);
  });

  it("keeps a merge request and its issue", () => {
    expect([...forgeRefTabs(all, { sigil: "!", id: "20149" })]).toEqual([linkedMr, issue]);
  });
});

describe("ref: query operator", () => {
  it("is taken out of the query and narrows tabs", () => {
    const { rest, operators } = parseQueryOperators("ref:!20149 draft");
    expect(rest).toBe("draft");
    expect(operators.ref).toEqual({ sigil: "!", id: "20149" });
  });

  it("is what a right-click on a number writes", () => {
    expect(refFilterQuery("#12288")).toBe("ref:#12288");
    expect(refFilterQuery("!7")).toBe("ref:!7");
  });
});
