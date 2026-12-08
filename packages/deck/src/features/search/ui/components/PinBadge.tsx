/** Overlay mark for a Deck-pinned tab (independent of Chrome's pin). */
export function PinBadge() {
  return (
    <svg
      class="zen-icon text-zen-muted shrink-0"
      viewBox="0 0 24 24"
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
