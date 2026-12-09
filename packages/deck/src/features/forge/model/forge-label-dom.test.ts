import { describe, expect, it } from "vitest";
import { readForgeLabelsFromPage } from "./forge-label-dom";

/** A GitLab MR sidebar as GitLab renders it, trimmed to one scoped label each. */
const GITLAB = `
<div data-testid="value-wrapper" class="value issuable-show-labels js-value has-labels">
  <div title="SQL::Not Needed, Scope::Maintenance" class="sidebar-collapsed-icon"><span>2</span></div>
  <span data-testid="selected-label-content" data-qa-label-name="SQL::Not Needed"
    class="gl-label gl-label-scoped" style="--label-background-color: #5cb85c;">
    <a href="/g/p/-/merge_requests?label_name[]=SQL%3A%3ANot%20Needed" class="gl-label-link">
      <span class="gl-label-text"> SQL </span> <span class="gl-label-text-scoped"> Not Needed </span>
    </a>
    <button aria-label="Remove label - SQL::Not Needed" class="gl-label-close"></button>
  </span>
  <span data-testid="selected-label-content" data-qa-label-name="Scope::Maintenance"
    class="gl-label gl-label-scoped" style="--label-background-color: #e6e6fa;">
    <a href="/g/p/-/merge_requests?label_name[]=Scope%3A%3AMaintenance" class="gl-label-link">
      <span class="gl-label-text"> Scope </span> <span class="gl-label-text-scoped"> Maintenance </span>
    </a>
  </span>
</div>`;

function page(html: string): Document {
  document.body.innerHTML = html;
  return document;
}

describe("readForgeLabelsFromPage", () => {
  it("reads GitLab's scoped labels once each, with their colour", () => {
    expect(readForgeLabelsFromPage(page(GITLAB))).toEqual([
      { name: "SQL::Not Needed", color: "#5cb85c" },
      { name: "Scope::Maintenance", color: "#e6e6fa" },
    ]);
  });

  it("joins a scoped label's halves when the attribute is missing", () => {
    const html = GITLAB.replace(/ data-qa-label-name="[^"]*"/g, "");
    expect(readForgeLabelsFromPage(page(html))?.map((label) => label.name)).toEqual([
      "SQL::Not Needed",
      "Scope::Maintenance",
    ]);
  });

  it("reads GitHub's sidebar labels with their colour channels", () => {
    // GitHub's PR sidebar, trimmed; tooltips sit between the chips.
    const html = `<div class="discussion-sidebar-item">
      <h3 class="discussion-sidebar-heading">Labels</h3>
      <div class="js-issue-labels d-flex flex-wrap">
        <a id="label-1" href="/o/r/issues?q=label%3A%22area%3A%20roadmap%22" data-name="area: roadmap"
          style="--label-r:247;--label-g:237;--label-b:146;" class="IssueLabel hx_IssueLabel">
          <span class="css-truncate">area: roadmap</span></a>
        <tool-tip for="label-1" role="tooltip">This looks great.</tool-tip>
        <a id="label-2" href="/o/r/issues?q=label%3A%22%F0%9F%9A%80%20autorelease%22" data-name="🚀 autorelease"
          style="--label-r:50;--label-g:230;--label-b:13;" class="IssueLabel hx_IssueLabel">
          <span class="css-truncate">🚀 autorelease</span></a>
      </div>
    </div>`;
    expect(readForgeLabelsFromPage(page(html))).toEqual([
      { name: "area: roadmap", color: "rgb(247, 237, 146)" },
      { name: "🚀 autorelease", color: "rgb(50, 230, 13)" },
    ]);
  });

  it("reads GitHub's older inline-coloured labels", () => {
    const html = `<div class="sidebar-labels">
      <a class="IssueLabel" data-name="bug" style="background-color: #d73a4a" href="/o/r/labels/bug">bug</a>
    </div>`;
    const [label] = readForgeLabelsFromPage(page(html)) ?? [];
    // Browsers normalise the inline colour to rgb(); happy-dom keeps the hex.
    expect(label?.name).toBe("bug");
    expect(label?.color).toMatch(/^(#d73a4a|rgb\(215, 58, 74\))$/);
  });

  it("tells an empty label list from a page without one", () => {
    expect(readForgeLabelsFromPage(page(`<div class="issuable-show-labels"></div>`))).toEqual([]);
    expect(readForgeLabelsFromPage(page(`<main></main>`))).toBeUndefined();
  });
});
