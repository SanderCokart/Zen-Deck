import { useSound } from "@/shared/ui/sound/SoundContext";

/**
 * Collapses every group in a column, or expands them when they are all folded.
 * The todo column has no groups, so it does not get one.
 */
export function CollapseAllButton({
  collapsed,
  onToggle,
  testId,
  disabled = false,
}: {
  /** True when every group in the column is already collapsed. */
  collapsed: boolean;
  onToggle: () => void;
  testId: string;
  disabled?: boolean;
}) {
  const { play } = useSound();
  const label = collapsed ? "Expand all" : "Collapse all";

  return (
    <button
      class="text-zen-subtle hover:text-zen-text disabled:hover:text-zen-subtle shrink-0 cursor-pointer border-0 bg-transparent p-0 font-[inherit] tracking-[inherit] whitespace-nowrap uppercase disabled:cursor-not-allowed"
      data-testid={testId}
      aria-label={label}
      aria-pressed={collapsed}
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        play("tick");
        onToggle();
      }}
    >
      {label}
    </button>
  );
}
