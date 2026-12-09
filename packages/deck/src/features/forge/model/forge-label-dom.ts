import type { ForgeLabel } from "./forge-labels";

/** Where a page lists an issue's or request's labels, first match wins. */
const LABEL_LIST_SELECTORS = [
  // GitLab: the sidebar labels widget (MRs, classic issues, work items)
  ".issuable-show-labels",
  "[data-testid='sidebar-labels']",
  "[data-testid='work-item-labels']",
  ".labels-select-wrapper",
  // GitHub: the classic sidebar, then the React issue and PR views
  ".sidebar-labels",
  ".js-issue-labels",
  "[data-testid='sidebar-labels-section']",
  "[data-testid='issue-labels']",
];

/**
 * Chip selectors per forge, tried in order so a GitLab chip's inner link is
 * never read as a second label. GitLab names its chips in
 * `data-qa-label-name` ("Scope::Value"); GitHub in `data-name`.
 */
const CHIP_SELECTORS = [
  "[data-qa-label-name], .gl-label",
  ".IssueLabel, [data-name]",
  "a[href*='label']",
];

function chipName(chip: Element): string {
  const named = chip.getAttribute("data-qa-label-name") || chip.getAttribute("data-name");
  if (named) return named;
  const scope = chip.querySelector(".gl-label-text")?.textContent?.trim();
  const value = chip.querySelector(".gl-label-text-scoped")?.textContent?.trim();
  if (scope && value) return `${scope}::${value}`;
  return chip.textContent ?? "";
}

function chipColor(chip: HTMLElement): string | undefined {
  // GitLab sets the label colour as a custom property on the chip.
  const custom = chip.style?.getPropertyValue("--label-background-color").trim();
  if (custom) return custom;
  // GitHub sets it as three channels, --label-r, --label-g and --label-b.
  const channels = ["r", "g", "b"].map((channel) =>
    chip.style?.getPropertyValue(`--label-${channel}`).trim(),
  );
  if (channels.every((value) => value && /^\d{1,3}$/.test(value))) {
    return `rgb(${channels.join(", ")})`;
  }
  // Older GitHub chips carry it as an inline background colour.
  const inline = chip.style?.backgroundColor;
  return inline && inline !== "transparent" ? inline : undefined;
}

/**
 * The labels in a forge page's sidebar, or undefined when the page has no
 * label list (yet), so a page still loading is not read as "no labels".
 */
export function readForgeLabelsFromPage(root: ParentNode): ForgeLabel[] | undefined {
  const list = LABEL_LIST_SELECTORS.map((selector) => root.querySelector(selector)).find(
    (element): element is Element => element !== null,
  );
  if (!list) return undefined;

  for (const selector of CHIP_SELECTORS) {
    const chips = [...list.querySelectorAll<HTMLElement>(selector)].filter(
      // A chip inside another matched chip is part of it (GitLab nests its link).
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
}
