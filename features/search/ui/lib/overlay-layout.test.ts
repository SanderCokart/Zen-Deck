import { describe, expect, it } from "vitest";
import { overlayStacksTodos } from "@/features/search/ui/lib/overlay-layout";

describe("overlayStacksTodos", () => {
  it("always stacks on a narrow overlay", () => {
    expect(overlayStacksTodos({ overlay: true, narrow: true, todoColumn: true })).toBe(true);
    expect(overlayStacksTodos({ overlay: true, narrow: true, todoColumn: false })).toBe(true);
  });

  it("keeps a third column on ultrawide when the setting is on", () => {
    expect(overlayStacksTodos({ overlay: true, narrow: false, todoColumn: true })).toBe(false);
  });

  it("merges todos into issues on ultrawide when the setting is off", () => {
    expect(overlayStacksTodos({ overlay: true, narrow: false, todoColumn: false })).toBe(true);
  });

  it("never stacks outside the overlay", () => {
    expect(overlayStacksTodos({ overlay: false, narrow: true, todoColumn: false })).toBe(false);
  });
});
