/** Overlay mark for a pinned tab. Sized explicitly: a viewBox-only SVG
 *  otherwise fills the row (Chrome-pinned tabs after the Deck store drop). */
export function PinBadge() {
  return (
    <svg
      class="zen-icon text-zen-muted size-[var(--zen-icon-sm)] shrink-0"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-label="Pinned"
      data-testid="zen-pin-badge"
    >
      <path d="M12 17v5M9 10V4h6v6l2 3H7l2-3z" />
    </svg>
  );
}
