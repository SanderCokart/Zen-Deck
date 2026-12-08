/** A tab as the omnibar sees it. */
export type SearchTab = {
  id: number;
  windowId: number;
  title: string;
  url: string;
  favIconUrl?: string;
  pinned: boolean;
  active: boolean;
  lastAccessed?: number;
};

/**
 * Scores one field against one query term: a prefix beats a word-start hit,
 * which beats a mid-word hit, which beats an in-order subsequence. 0 = no match.
 */
export function scoreField(field: string, term: string): number {
  const text = field.toLowerCase();
  const index = text.indexOf(term);
  if (index === 0) return 100;
  if (index > 0) return /[\s/._\-:]/.test(text[index - 1] ?? "") ? 80 : 60;
  let pos = 0;
  let gaps = 0;
  for (const ch of term) {
    const next = text.indexOf(ch, pos);
    if (next < 0) return 0;
    gaps += next - pos;
    pos = next + 1;
  }
  return Math.max(1, 30 - gaps);
}

/** Every space-separated term must match the title or URL. */
export function scoreTab(tab: SearchTab, query: string): number {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  let total = 0;
  for (const term of terms) {
    const best = Math.max(scoreField(tab.title, term) * 1.2, scoreField(tab.url, term));
    if (best === 0) return 0;
    total += best;
  }
  return total;
}

/** Empty query: most recently used first. Otherwise best score, recency breaks ties. */
export function rankTabs(tabs: SearchTab[], query: string): SearchTab[] {
  const recency = (t: SearchTab) => t.lastAccessed ?? 0;
  if (!query.trim()) return [...tabs].sort((a, b) => recency(b) - recency(a));
  return tabs
    .map((tab) => ({ tab, score: scoreTab(tab, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || recency(b.tab) - recency(a.tab))
    .map((r) => r.tab);
}

/** Text that is a URL (or looks like a host) opens directly instead of searching. */
export function asUrl(text: string): string | undefined {
  const value = text.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return value;
  if (/^[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(value) || /^localhost(:\d+)?(\/\S*)?$/i.test(value)) {
    return `https://${value}`;
  }
  return undefined;
}
