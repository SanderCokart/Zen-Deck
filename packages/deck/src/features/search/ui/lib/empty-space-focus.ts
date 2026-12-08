/**
 * Clicking empty chrome (column leftover, chassis gutter) should put the caret
 * back in search. Rows, keys, fields and the NOW strip keep their own click.
 *
 * Firefox moves focus on `mousedown`, not `pointerdown`. Folder headers already
 * `preventDefault` on mouse down for the same reason.
 */
export const SEARCH_FOCUS_SKIP_SELECTOR = [
  "a",
  "button",
  "input",
  "textarea",
  "select",
  "summary",
  "label",
  "[contenteditable]:not([contenteditable='false'])",
  "[role='button']",
  "[role='option']",
  "[role='menuitem']",
  "[role='menuitemcheckbox']",
  "[role='menuitemradio']",
  "[role='tab']",
  "[role='switch']",
  "[role='checkbox']",
  "[role='radio']",
  "[role='combobox']",
  "[role='slider']",
  "[role='dialog']",
  "[role='menu']",
  ".zs-row",
  "[data-testid='zen-current-tab']",
].join(",");

function elementFromTarget(target: EventTarget | null): Element | null {
  if (target && typeof (target as Element).closest === "function") {
    return target as Element;
  }
  return target && "parentElement" in target ? ((target as Node).parentElement ?? null) : null;
}

const LIST_PICK_KEEP_SELECTOR = [
  "[data-testid='zen-search-item']",
  "[data-testid='zen-issue-entry']",
  "[data-testid='zen-tab-context-menu']",
  "[data-testid='zen-folder-context-menu']",
  "[data-testid='zen-current-tab']",
  "[role='menu']",
  "[role='dialog']",
].join(",");

/** True when this press is off the picked rows (empty chrome, search field). */
export function clickClearsListPick(target: EventTarget | null): boolean {
  const element = elementFromTarget(target);
  if (!element) return true;
  return element.closest(LIST_PICK_KEEP_SELECTOR) === null;
}

/**
 * Focuses `input` when this press landed on empty chrome. Returns whether it
 * did. `preventDefault` on mousedown keeps Firefox from taking the caret away.
 */
export function handleEmptySpaceMouseDown(
  event: MouseEvent,
  input: HTMLInputElement | null,
): boolean {
  if (!input || input.hasAttribute("inert")) return false;
  if (event.button !== 0) return false;
  const target = elementFromTarget(event.target);
  if (!target || target.closest(SEARCH_FOCUS_SKIP_SELECTOR)) return false;
  event.preventDefault();
  input.focus();
  return true;
}
