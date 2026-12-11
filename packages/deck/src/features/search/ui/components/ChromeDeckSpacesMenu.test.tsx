import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChromeDeckSpacesMenu } from "./ChromeDeckSpacesMenu";

let root: HTMLDivElement | undefined;

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
});

function mount(onLeave = vi.fn()) {
  root = document.createElement("div");
  document.body.appendChild(root);
  render(
    <ChromeDeckSpacesMenu
      spaces={[
        { id: "1", name: "Sprint", active: true },
        { id: "2", name: "Review" },
      ]}
      onSwitch={vi.fn()}
      onLeave={onLeave}
    />,
    root,
  );
  return root;
}

function click(el: Element | null | undefined) {
  act(() => {
    (el as HTMLElement).click();
  });
}

describe("ChromeDeckSpacesMenu", () => {
  it("names the active space on the button and marks it in the list", () => {
    const el = mount();
    expect(el.querySelector("[data-testid='zen-chrome-spaces']")?.textContent).toContain("Sprint");
    click(el.querySelector("[data-testid='zen-chrome-spaces']"));
    const items = [...el.querySelectorAll("[data-testid='zen-chrome-spaces-item']")];
    expect(items.map((item) => item.getAttribute("aria-current"))).toEqual(["true", null]);
  });

  it("asks before going to no space", () => {
    const onLeave = vi.fn();
    const el = mount(onLeave);
    click(el.querySelector("[data-testid='zen-chrome-spaces']"));
    click(el.querySelector("[data-testid='zen-chrome-spaces-leave']"));
    expect(onLeave).not.toHaveBeenCalled();
    expect(el.querySelector("[data-testid='zen-chrome-spaces-leave-dialog']")).not.toBeNull();
    click(el.querySelector("[data-testid='zen-chrome-spaces-leave-confirm']"));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it("Deck-owned spaces switch at once and offer no 'No space'", () => {
    const onSwitch = vi.fn();
    root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <ChromeDeckSpacesMenu
        spaces={[
          { id: "d", name: "Default", active: true, deck: true },
          { id: "w", name: "Work", deck: true },
        ]}
        onSwitch={onSwitch}
        onLeave={vi.fn()}
      />,
      root,
    );
    expect(root.textContent).toContain("Default");
    click(root.querySelector("[data-testid='zen-chrome-spaces']"));
    expect(root.querySelector("[data-testid='zen-chrome-spaces-leave']")).toBeNull();
    const items = root.querySelectorAll("[data-testid='zen-chrome-spaces-item']");
    click(items[1]);
    expect(onSwitch).toHaveBeenCalledWith("w", "pin");
    expect(document.querySelector("[data-testid='zen-chrome-spaces-dialog']")).toBeNull();
  });
});
