import { describe, expect, it } from "vitest";
import { clickClearsListPick, handleEmptySpaceMouseDown } from "./empty-space-focus";

function fire(
  target: Element,
  input: HTMLInputElement | null,
  button = 0,
): { handled: boolean; defaultPrevented: boolean } {
  let handled = false;
  let defaultPrevented = false;
  target.addEventListener(
    "mousedown",
    (event) => {
      handled = handleEmptySpaceMouseDown(event as MouseEvent, input);
      defaultPrevented = event.defaultPrevented;
    },
    { once: true },
  );
  target.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button, cancelable: true }));
  return { handled, defaultPrevented };
}

describe("handleEmptySpaceMouseDown", () => {
  it("focuses search from empty column leftover", () => {
    const input = document.createElement("input");
    const leftover = document.createElement("div");
    leftover.className = "zen-scroll";
    leftover.setAttribute("data-testid", "zen-todo-list");
    const other = document.createElement("input");
    document.body.append(input, leftover, other);
    other.focus();

    const result = fire(leftover, input);

    expect(result.handled).toBe(true);
    expect(result.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(input);
    input.remove();
    leftover.remove();
    other.remove();
  });

  it("leaves a result row's click alone", () => {
    const input = document.createElement("input");
    const row = document.createElement("li");
    row.className = "zs-row";
    row.setAttribute("role", "option");
    const other = document.createElement("input");
    document.body.append(input, row, other);
    other.focus();

    const result = fire(row, input);

    expect(result.handled).toBe(false);
    expect(result.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(other);
    input.remove();
    row.remove();
    other.remove();
  });

  it("leaves the NOW strip's click alone", () => {
    const input = document.createElement("input");
    const strip = document.createElement("div");
    strip.setAttribute("data-testid", "zen-current-tab");
    const other = document.createElement("input");
    document.body.append(input, strip, other);
    other.focus();

    expect(fire(strip, input).handled).toBe(false);
    expect(document.activeElement).toBe(other);
    input.remove();
    strip.remove();
    other.remove();
  });

  it("leaves a field or key's click alone", () => {
    const input = document.createElement("input");
    const field = document.createElement("input");
    const key = document.createElement("button");
    document.body.append(input, field, key);
    field.focus();

    expect(fire(field, input).handled).toBe(false);
    expect(document.activeElement).toBe(field);
    expect(fire(key, input).handled).toBe(false);
    input.remove();
    field.remove();
    key.remove();
  });

  it("clears a list pick off rows, not on them or their menu", () => {
    const leftover = document.createElement("div");
    leftover.className = "zen-scroll";
    const row = document.createElement("li");
    row.setAttribute("data-testid", "zen-search-item");
    const title = document.createElement("span");
    row.append(title);
    const menu = document.createElement("div");
    menu.setAttribute("data-testid", "zen-tab-context-menu");
    const folderMenu = document.createElement("div");
    folderMenu.setAttribute("data-testid", "zen-folder-context-menu");
    const field = document.createElement("input");
    document.body.append(leftover, row, menu, folderMenu, field);

    expect(clickClearsListPick(leftover)).toBe(true);
    expect(clickClearsListPick(field)).toBe(true);
    expect(clickClearsListPick(row)).toBe(false);
    expect(clickClearsListPick(title)).toBe(false);
    expect(clickClearsListPick(menu)).toBe(false);
    expect(clickClearsListPick(folderMenu)).toBe(false);

    leftover.remove();
    row.remove();
    menu.remove();
    folderMenu.remove();
    field.remove();
  });

  it("does nothing when search is missing, inert, or the press is not primary", () => {
    const input = document.createElement("input");
    const list = document.createElement("div");
    document.body.append(input, list);
    input.setAttribute("inert", "");

    expect(fire(list, null).handled).toBe(false);
    expect(fire(list, input).handled).toBe(false);
    input.removeAttribute("inert");
    expect(fire(list, input, 2).handled).toBe(false);
    input.remove();
    list.remove();
  });
});
