/** One emoji with the words to find it by (Unicode's CLDR name and group). */
export type EmojiEntry = { emoji: string; name: string; group: string };

/** Text that is (or starts with) an emoji: offered as-is, for one typed or pasted. */
export function typedEmoji(query: string): string | undefined {
  const trimmed = query.trim();
  if (!trimmed || trimmed.length > 16) return undefined;
  return /^\p{Extended_Pictographic}/u.test(trimmed) || /^\p{Regional_Indicator}/u.test(trimmed)
    ? trimmed
    : undefined;
}

/**
 * Emoji for the space icon picker. An empty query lists them in Unicode
 * order. Otherwise every word of the query must start a word of the name
 * (or of the group); names that start with the query come first.
 */
export function searchEmoji(entries: readonly EmojiEntry[], query: string, limit = 80): string[] {
  const typed = typedEmoji(query);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (typed) return [typed];
  if (words.length === 0) return entries.slice(0, limit).map((entry) => entry.emoji);
  const scored: { emoji: string; score: number; index: number }[] = [];
  entries.forEach((entry, index) => {
    const name = entry.name.toLowerCase();
    const nameWords = name.split(/[\s:_-]+/);
    const groupWords = entry.group.toLowerCase().split(/[\s&]+/).filter(Boolean);
    const inName = words.every((word) => nameWords.some((part) => part.startsWith(word)));
    const inGroup =
      !inName && words.every((word) => groupWords.some((part) => part.startsWith(word)));
    if (!inName && !inGroup) return;
    const score = inGroup ? 3 : name === words.join(" ") ? 0 : name.startsWith(words.join(" ")) ? 1 : 2;
    scored.push({ emoji: entry.emoji, score, index });
  });
  scored.sort((a, b) => a.score - b.score || a.index - b.index);
  return scored.slice(0, limit).map((entry) => entry.emoji);
}

/** Unicode's emoji list, loaded the first time the picker opens. */
export async function loadEmoji(): Promise<EmojiEntry[]> {
  const data = (await import("unicode-emoji-json/data-by-emoji.json")).default as Record<
    string,
    { name: string; group: string }
  >;
  return Object.entries(data).map(([emoji, info]) => ({ emoji, name: info.name, group: info.group }));
}
