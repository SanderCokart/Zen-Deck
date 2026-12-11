import { describe, expect, it } from "vitest";
import { missingShortcuts, type RequiredShortcut } from "./missing-shortcuts";

const omnibar: RequiredShortcut = { name: "show-omnibar", key: "Alt+F", purpose: "search" };
const close: RequiredShortcut = { name: "close-or-unload", key: "Ctrl+W", purpose: "close" };

describe("missingShortcuts", () => {
  it("lists required commands that have no shortcut", () => {
    expect(
      missingShortcuts(
        [omnibar, close],
        [
          { name: "show-omnibar", shortcut: "" },
          { name: "close-or-unload" },
          { name: "open-side-panel", shortcut: "Alt+S" },
        ],
      ),
    ).toEqual([omnibar, close]);
  });

  it("drops commands the user bound", () => {
    expect(
      missingShortcuts(
        [omnibar, close],
        [
          { name: "show-omnibar", shortcut: "Alt+F" },
          { name: "close-or-unload", shortcut: "Ctrl+W" },
        ],
      ),
    ).toEqual([]);
  });

  it("treats a command Chrome did not report as unbound", () => {
    expect(missingShortcuts([close], [])).toEqual([close]);
  });

  it("ignores a shortcut that is only whitespace", () => {
    expect(missingShortcuts([omnibar], [{ name: "show-omnibar", shortcut: " " }])).toEqual([
      omnibar,
    ]);
  });
});
