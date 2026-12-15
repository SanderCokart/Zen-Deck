import { forgeEntryDisplayTitle } from "../../../search/model/ranking";
import { forgeRowParts, type ForgeIssueEntry } from "../../model/forge-label";
import { formatForgeEntryDate, formatShortAge } from "../../../search/ui/lib/format";
import { entryTextClass } from "../../../search/ui/lib/styles";
import { NowTag } from "../../../search/ui/components/NowTag";
import { TimerCountdown } from "../../../timers/ui/TimerCountdown";
import { formatTabDisplayTitle, type TabInfo, type TabTimer } from "../../../../shared/types";
import { cn } from "@browser-deck/ui/cn";
import { Led } from "@browser-deck/ui/primitives/Led";
import { TipHint, TooltipFor, TruncatedTip, useTooltip } from "@browser-deck/ui/primitives/Tooltip";

/** The outlined ISSUE / MR / PR tag; `TAG_CLASS` adds its colour. */
export const TAG_BASE_CLASS =
  "shrink-0 rounded-[calc(var(--zen-radius)*0.5)] border px-[calc(var(--zen-font-size)*0.43)] py-[calc(var(--zen-font-size)*0.1)] font-mono text-[length:var(--zen-text-xs)] leading-tight font-semibold tracking-[0.1em]";

export const TAG_CLASS = {
  ISSUE: "border-zen-line text-zen-subtle",
  MR: "border-[color-mix(in_srgb,var(--zs-red)_40%,transparent)] text-zen-danger",
  PR: "border-[color-mix(in_srgb,var(--zs-red)_40%,transparent)] text-zen-danger",
  EPIC: "border-zen-text bg-zen-text text-zen-raised",
} as const;

/** Lucide pin with a slash: an issue or request tab that is not pinned yet. */
function PinOffIcon({ class: className }: { class?: string }) {
  return (
    <svg
      class={cn("zen-icon", className)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

/**
 * The title line of an issue, request or todo row: the kind tag and ref for a
 * forge entry, the title, NOW, then the timer and age on the right. The issue
 * navigator and the todo column share it, so an issue looks the same in both.
 * Without `entry` (a todo on an ordinary tab) the line is the title alone.
 */
export function ForgeRowLine({
  tab,
  entry,
  truncate,
  current,
  timer,
  showTimer = true,
  todoDot = false,
  unpinned = false,
  onActivate,
  onFocus,
  onFilterRef,
}: {
  tab: TabInfo;
  entry?: ForgeIssueEntry;
  truncate: boolean;
  current: boolean;
  timer?: TabTimer;
  showTimer?: boolean;
  /** The lamp at the far right that marks a todo; the todo column leaves it out. */
  todoDot?: boolean;
  /** Marks an issue/request tab that is not pinned yet (navigator only). */
  unpinned?: boolean;
  onActivate: (event: MouseEvent) => void;
  onFocus: () => void;
  /** Right-click on the `#12` / `!7`: list only that issue or request and its kin. */
  onFilterRef?: (ref: string) => void;
}) {
  const parts = entry ? forgeRowParts(entry.ref, forgeEntryDisplayTitle(entry)) : undefined;
  const entryDate = entry ? formatForgeEntryDate(entry) : undefined;
  const lastOpenedAt = tab.lastOpenedAt;
  return (
    <div class="zs-row-line flex min-h-[var(--zen-row-height)] min-w-0 items-center pl-[var(--zen-row-pad)]">
      <button
        type="button"
        data-testid="zen-issue-activate"
        class="zs-row-title-button flex h-full min-h-[var(--zen-row-height)] min-w-0 flex-1 cursor-pointer items-center gap-[var(--zen-space-3)] overflow-hidden border-0 bg-transparent p-0 text-left font-[inherit] text-inherit"
        onClick={(event) => {
          event.stopPropagation();
          onActivate(event);
        }}
        onFocus={onFocus}
      >
        {parts && (
          <>
            <span class={cn(TAG_BASE_CLASS, TAG_CLASS[parts.tag])}>{parts.tag}</span>
            <RefLabel refText={parts.ref} onFilter={onFilterRef} />
          </>
        )}
        <TruncatedTip
          class={cn("zs-row-title", entryTextClass(truncate))}
          truncate={truncate}
          text={parts ? parts.title : formatTabDisplayTitle(tab)}
        />
        {current && <NowTag />}
        {unpinned && (
          <span
            class="text-zen-muted inline-flex shrink-0"
            data-testid="zen-unpinned-mark"
            title="Not pinned"
          >
            <PinOffIcon class="size-[var(--zen-icon-sm)]" />
          </span>
        )}
        <span class="zs-meta">
          {timer && showTimer && (
            <span class="zs-meta-timer zs-digits">
              <TimerCountdown endAt={timer.endAt} format="short" repeat={timer.repeat} />
            </span>
          )}
          {entryDate && lastOpenedAt !== undefined && (
            <TipHint
              class="zs-digits"
              label={`${entryDate.label}: ${entryDate.absolute}`}
              text={`${entryDate.label}: ${entryDate.absolute}`}
            >
              {formatShortAge(Date.now() - lastOpenedAt)}
            </TipHint>
          )}
        </span>
        {todoDot && <Led on class="zs-todo-dot" />}
      </button>
    </div>
  );
}

/** The `#12` / `!7` after the kind tag; right-clicking it filters to that number. */
function RefLabel({ refText, onFilter }: { refText: string; onFilter?: (ref: string) => void }) {
  const tooltip = useTooltip();
  const kin = refText.startsWith("!") ? "its issue" : "its requests";
  return (
    <>
      <span
        class="text-zen-muted shrink-0 font-mono text-[length:var(--zen-text-sm)]"
        data-testid="zen-issue-ref"
        onMouseEnter={(event) => {
          if (onFilter) tooltip.showAfterPause(event.currentTarget);
        }}
        onMouseLeave={tooltip.hide}
        onMouseDown={tooltip.hide}
        onContextMenu={(event) => {
          if (!onFilter) return;
          // Replaces the row's tab menu.
          event.preventDefault();
          event.stopPropagation();
          tooltip.hide();
          onFilter(refText);
        }}
      >
        {refText}
      </span>
      <TooltipFor tooltip={tooltip} content={`Right-click to show only ${refText} and ${kin}`} />
    </>
  );
}
