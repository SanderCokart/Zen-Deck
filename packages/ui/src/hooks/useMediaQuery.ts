import { useEffect, useState } from "preact/hooks";

function matchesQuery(query: string, fallback: boolean): boolean {
  return typeof matchMedia === "function" ? matchMedia(query).matches : fallback;
}

/**
 * Whether `query` matches, live as the viewport changes. With no `matchMedia`
 * (tests without a stub) this stays on `fallback`.
 */
export function useMediaQuery(query: string, fallback = false): boolean {
  const [matches, setMatches] = useState(() => matchesQuery(query, fallback));

  useEffect(() => {
    if (typeof matchMedia !== "function") {
      return;
    }
    const media = matchMedia(query);
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}
