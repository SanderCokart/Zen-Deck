import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TipHint, TruncatedTip } from "@/shared/ui/primitives/Tooltip";

function mount(truncate: boolean, overflow: boolean) {
  const root = document.createElement("div");
  root.setAttribute("data-zen-ui", "");
  document.body.append(root);
  render(<TruncatedTip text="A very long tab title" truncate={truncate} />, root);
  const span = root.querySelector("span")!;
  // jsdom has no layout; stand in for a title that does or does not overflow.
  Object.defineProperty(span, "clientWidth", { configurable: true, value: 100 });
  Object.defineProperty(span, "scrollWidth", { configurable: true, value: overflow ? 240 : 100 });
  return { root, span };
}

describe("TruncatedTip", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("shows the full title after a pause while it is cut off", async () => {
    vi.useFakeTimers();
    const { root, span } = mount(true, true);

    span.dispatchEvent(new MouseEvent("mouseenter"));
    await vi.runAllTimersAsync();

    const card = root.querySelector("[role='tooltip']");
    expect(card?.textContent).toBe("A very long tab title");
    // A hover card: the whole text at once, not printed in character by character.
    expect(card?.getAttribute("data-testid")).toBe("zen-hover-card");
    expect(card?.querySelector(".zs-tip-ch")).toBeNull();
  });

  it("shows nothing when the title fits", async () => {
    vi.useFakeTimers();
    const { root, span } = mount(true, false);

    span.dispatchEvent(new MouseEvent("mouseenter"));
    await vi.runAllTimersAsync();

    expect(root.querySelector("[role='tooltip']")).toBeNull();
  });

  it("shows nothing with truncation off, since the title wraps", async () => {
    vi.useFakeTimers();
    const { root, span } = mount(false, true);

    span.dispatchEvent(new MouseEvent("mouseenter"));
    await vi.runAllTimersAsync();

    expect(root.querySelector("[role='tooltip']")).toBeNull();
  });
});

describe("TipHint", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("shows a hover card for long copy, without printing characters", async () => {
    vi.useFakeTimers();
    const root = document.createElement("div");
    root.setAttribute("data-zen-ui", "");
    document.body.append(root);
    render(
      <TipHint card text="Takes issue tabs out of the overlay tab list.">
        Auto-detect
      </TipHint>,
      root,
    );

    root.querySelector("[tabindex='0']")!.dispatchEvent(new MouseEvent("mouseenter"));
    await vi.runAllTimersAsync();

    const card = root.querySelector("[data-testid='zen-hover-card']");
    expect(card?.textContent).toBe("Takes issue tabs out of the overlay tab list.");
    expect(card?.querySelector(".zs-tip-ch")).toBeNull();
  });
});
