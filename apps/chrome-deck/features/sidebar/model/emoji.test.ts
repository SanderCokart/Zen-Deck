import { describe, expect, it } from "vitest";
import { loadEmoji, searchEmoji, typedEmoji, type EmojiEntry } from "./emoji";

const entries: EmojiEntry[] = [
  { emoji: "😀", name: "grinning face", group: "Smileys & Emotion" },
  { emoji: "🚀", name: "rocket", group: "Travel & Places" },
  { emoji: "🐶", name: "dog face", group: "Animals & Nature" },
  { emoji: "🐕", name: "dog", group: "Animals & Nature" },
  { emoji: "🏠", name: "house", group: "Travel & Places" },
];

describe("searchEmoji", () => {
  it("lists everything in order for an empty query", () => {
    expect(searchEmoji(entries, "  ", 3)).toEqual(["😀", "🚀", "🐶"]);
  });

  it("matches word starts, exact names first", () => {
    expect(searchEmoji(entries, "dog")).toEqual(["🐕", "🐶"]);
    expect(searchEmoji(entries, "fa")).toEqual(["😀", "🐶"]);
    expect(searchEmoji(entries, "og")).toEqual([]);
  });

  it("falls back to the group, after name matches", () => {
    expect(searchEmoji(entries, "travel")).toEqual(["🚀", "🏠"]);
  });

  it("offers a typed or pasted emoji as-is", () => {
    expect(typedEmoji(" 🦊 ")).toBe("🦊");
    expect(typedEmoji("fox")).toBeUndefined();
    expect(searchEmoji(entries, "🦊")).toEqual(["🦊"]);
  });

  it("finds real emoji in Unicode's list", async () => {
    const all = await loadEmoji();
    expect(all.length).toBeGreaterThan(1000);
    expect(searchEmoji(all, "rocket")[0]).toBe("🚀");
  });
});
