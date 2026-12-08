import { useMemo } from "preact/hooks";
import { formatTimerRepeat, type TimerRepeat } from "@/features/timers/model/repeat";
import { cn } from "@browser-deck/ui/cn";

/**
 * A clock inside a circling arrow, in the accent colour: this timer starts
 * again when it ends. Nothing is drawn for a one-shot timer.
 */
export function RepeatTimerIcon({
  repeat,
  class: className,
}: {
  repeat: TimerRepeat | undefined;
  class?: string;
}) {
  const label = useMemo(
    () => (repeat === undefined ? "" : `Repeats ${formatTimerRepeat(repeat)}`),
    [repeat],
  );
  if (repeat === undefined) return null;
  return (
    <svg
      class={cn(
        "zen-icon inline-block size-[1.1em] shrink-0 align-[-0.15em] text-[var(--zs-red)]",
        className,
      )}
      viewBox="0 0 24 24"
      role="img"
      aria-label={label}
      data-testid="zen-repeat-timer-icon"
    >
      <title>{label}</title>
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <path d="M20 4v4h-4" />
      <path d="M12 8v4l2.5 1.5" />
    </svg>
  );
}
