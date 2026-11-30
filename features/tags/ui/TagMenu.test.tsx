import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TagDefinition } from "@/features/tags/model/tags";
import { TagMenu } from "@/features/tags/ui/TagMenu";

const work: TagDefinition = { id: "a", name: "Work", color: "blue" };
const urgent: TagDefinition = { id: "b", name: "Urgent", color: "red", favorite: true };

const roots: HTMLElement[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    render(null, root);
    root.remove();
  }
});

function mount() {
  const root = document.createElement("div");
  document.body.appendChild(root);
  roots.push(root);
  const props = {
    onToggle: vi.fn(),
    onCreate: vi.fn(),
    onSetColor: vi.fn(),
    onDelete: vi.fn(),
    onToggleFavorite: vi.fn(),
  };
  render(<TagMenu x={0} y={0} tags={[work, urgent]} assignedIds={[]} {...props} />, root);
  const star = (id: string) =>
    root.querySelector<HTMLButtonElement>(
      `[data-tag-id='${id}'] [data-testid='zen-tag-favorite']`,
    )!;
  return { root, star, ...props };
}

describe("TagMenu favourites", () => {
  it("shows which tags are favourites", () => {
    const { star } = mount();
    expect(star("a").getAttribute("aria-pressed")).toBe("false");
    expect(star("a").getAttribute("aria-label")).toBe("Favourite Work");
    expect(star("b").getAttribute("aria-pressed")).toBe("true");
    expect(star("b").getAttribute("aria-label")).toBe("Unfavourite Urgent");
  });

  it("toggles a favourite from its star without toggling the tag on the tab", () => {
    const { star, onToggleFavorite, onToggle } = mount();
    star("a").click();
    expect(onToggleFavorite).toHaveBeenCalledWith("a");
    expect(onToggle).not.toHaveBeenCalled();
  });
});
