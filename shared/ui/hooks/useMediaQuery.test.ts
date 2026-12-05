import { h, render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMediaQuery } from "@/shared/ui/hooks/useMediaQuery";

function stubMatchMedia(matches: boolean) {
  window.matchMedia = ((query: string) =>
    ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    }) as MediaQueryList) as typeof matchMedia;
}

function Harness({ query, onRender }: { query: string; onRender: (matches: boolean) => void }) {
  onRender(useMediaQuery(query));
  return null;
}

describe("useMediaQuery", () => {
  const roots: HTMLElement[] = [];

  afterEach(() => {
    for (const root of roots.splice(0)) {
      render(null, root);
      root.remove();
    }
  });

  it("reads the current match from matchMedia", () => {
    stubMatchMedia(true);
    const root = document.createElement("div");
    document.body.appendChild(root);
    roots.push(root);
    let latest = false;
    render(
      h(Harness, { query: "(max-width: 2560px)", onRender: (matches) => (latest = matches) }),
      root,
    );
    expect(latest).toBe(true);
  });
});
