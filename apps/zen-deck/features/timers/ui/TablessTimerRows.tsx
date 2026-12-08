import { RepeatTimerIcon } from "@/features/timers/ui/RepeatTimerIcon";
import { TimerCountdown } from "@/features/timers/ui/TimerCountdown";
import type { TablessTimer } from "@/features/timers/model/tabless-timer";
import { clearButtonClass } from "@browser-deck/ui/button-styles";
import { cn } from "@browser-deck/ui/cn";

/**
 * Timers that are not attached to a tab: the title, a short countdown and a
 * Clear key. There is no tab to go to, so a row only counts down and clears.
 */
export function TablessTimerRows({
  timers,
  onClear,
}: {
  timers: readonly TablessTimer[];
  onClear: (id: string) => void;
}) {
  if (timers.length === 0) return null;
  return (
    <ul class="flex min-w-0 flex-col gap-[var(--zen-space-1)]" data-testid="zen-tabless-timers">
      {timers.map((timer) => (
        <li
          key={timer.id}
          class="flex min-w-0 items-center gap-[var(--zen-space-3)]"
          data-testid="zen-tabless-timer"
        >
          <span class="zs-row-title min-w-0 flex-1 truncate">
            <RepeatTimerIcon repeat={timer.repeat} class="mr-[var(--zen-space-1)]" />
            {timer.title}
          </span>
          <span class="zs-digits shrink-0 font-mono text-[length:var(--zen-text-xs)]">
            <TimerCountdown endAt={timer.endAt} prefix="" format="short" />
          </span>
          <button
            type="button"
            aria-label={`Clear ${timer.title}`}
            class={cn(
              clearButtonClass,
              "h-[var(--zen-mini-key)] shrink-0 px-[var(--zen-space-2)] font-mono text-[length:var(--zen-text-xs)] tracking-[0.1em] uppercase",
            )}
            onClick={() => onClear(timer.id)}
          >
            Clear
          </button>
        </li>
      ))}
    </ul>
  );
}
