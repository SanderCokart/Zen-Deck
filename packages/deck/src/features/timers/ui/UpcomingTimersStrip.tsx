import { QuickActionIcon } from "../../actions/ui/QuickActionIcon";
import {
  forgeRowParts,
  type ForgeIssueEntry,
  type ForgeRowParts,
} from "../../forge/model/forge-label";
import { forgeEntryDisplayTitle } from "../../search/model/ranking";
import { TooltipButton } from "../../search/ui/components/TooltipButton";
import { listSoonestTimers } from "../model/dock";
import { stripTimerPrefix } from "../model/timer";
import { TimerCountdown } from "./TimerCountdown";
import {
  formatTabDisplayTitle,
  itemKey,
  tabKey,
  type TabInfo,
  type TabKey,
  type TabTimer,
} from "../../../shared/types";
import { cn } from "@browser-deck/ui/cn";
import { Lcd } from "@browser-deck/ui/primitives/Lcd";
import { TruncatedTip } from "@browser-deck/ui/primitives/Tooltip";

export interface UpcomingTimersStripProps {
  timers: Iterable<TabTimer>;
  tabs?: readonly TabInfo[];
  forgeEntries?: readonly ForgeIssueEntry[];
  onActivateTimer: (tabId: TabKey) => void;
  onEditTimer?: (tabId: TabKey) => void;
  onClearTimer?: (tabId: TabKey) => void;
}

interface TimerLook {
  title: string;
  parts?: ForgeRowParts;
}

const lcdKeyClass = cn(
  "zs-well flex size-[var(--zen-mini-key)] shrink-0 cursor-pointer items-center justify-center self-center",
  "rounded-[var(--zen-radius)] border-0 p-0 leading-none text-[var(--zs-lcd-dim)] hover:text-[var(--zs-lcd-ink)]",
);

function timerName(timer: TabTimer): string {
  return timer.title || timer.originalLabel || `Tab ${timer.tabId}`;
}

function lookForTimer(
  timer: TabTimer,
  tabsByKey: Map<TabKey, TabInfo>,
  entriesByKey: Map<TabKey, ForgeIssueEntry>,
): TimerLook {
  const key = itemKey(timer);
  const tab = tabsByKey.get(key);
  const entry = entriesByKey.get(key);
  if (entry) {
    const parts = forgeRowParts(entry.ref, forgeEntryDisplayTitle(entry));
    return { title: parts.title, parts };
  }
  if (tab) {
    return {
      title: formatTabDisplayTitle({
        ...tab,
        customLabel: stripTimerPrefix(tab.customLabel || ""),
      }),
    };
  }
  return { title: timerName(timer) };
}

/**
 * Compact LCD chips for the next timers, in the NOW-row gap when the overlay
 * has no dedicated timers column. Click the readout to open the tab; the clear
 * and edit keys keep the overlay open.
 */
export function UpcomingTimersStrip({
  timers,
  tabs = [],
  forgeEntries = [],
  onActivateTimer,
  onEditTimer,
  onClearTimer,
}: UpcomingTimersStripProps) {
  const upcoming = listSoonestTimers(timers);
  if (upcoming.length === 0) return null;

  const tabsByKey = new Map<TabKey, TabInfo>();
  for (const tab of tabs) {
    const key = tabKey(tab);
    if (key !== undefined) tabsByKey.set(key, tab);
  }
  const entriesByKey = new Map<TabKey, ForgeIssueEntry>();
  for (const entry of forgeEntries) {
    const key = tabKey(entry.tab);
    if (key !== undefined) entriesByKey.set(key, entry);
  }

  return (
    <div
      class="flex w-fit max-w-full min-w-0 items-center justify-end gap-[var(--zen-space-2)]"
      data-testid="zen-upcoming-timers"
    >
      {upcoming.map((timer, index) => {
        const key = itemKey(timer);
        const look = lookForTimer(timer, tabsByKey, entriesByKey);
        const name = look.parts ? `${look.parts.tag} ${look.parts.ref} ${look.title}` : look.title;
        return (
          <Lcd
            key={timer.timerId}
            data-testid="zen-upcoming-timer"
            class="flex h-[var(--zen-row-height)] w-fit max-w-[calc(var(--zen-font-size)*22)] min-w-0 items-center gap-[var(--zen-space-1)] p-[calc((var(--zen-row-height)-var(--zen-mini-key))/2)]"
          >
            {onClearTimer && (
              <LcdKey label="Clear timer" icon="x" onClick={() => onClearTimer(key)} />
            )}
            <button
              type="button"
              class="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-[var(--zen-space-2)] border-0 bg-transparent px-[var(--zen-space-2)] py-0 leading-none text-inherit"
              aria-label={`${name}. Go to this tab`}
              onClick={() => onActivateTimer(key)}
            >
              {look.parts && (
                <span class="shrink-0 font-mono text-[length:var(--zen-text-xs)] leading-none tracking-[0.16em] text-[var(--zs-lcd-dim)] uppercase">
                  {look.parts.tag}
                  <span class="ml-[var(--zen-space-1)] tracking-normal text-[var(--zs-lcd-ink)]">
                    {look.parts.ref}
                  </span>
                </span>
              )}
              <TruncatedTip
                truncate
                text={look.title}
                class="max-w-[calc(var(--zen-font-size)*10)] min-w-0 truncate text-left text-[length:var(--zen-text-xs)] leading-none text-[var(--zs-lcd-dim)]"
              />
              <span
                class={cn(
                  "zs-digits ml-auto flex shrink-0 items-center text-[length:var(--zen-text-sm)] leading-none font-medium tracking-[0.08em] whitespace-nowrap",
                  index === 0 ? "text-[var(--zs-lcd-ink)]" : "text-[var(--zs-lcd-dim)]",
                )}
              >
                <TimerCountdown endAt={timer.endAt} prefix="" format="lcd" repeat={timer.repeat} />
              </span>
            </button>
            {onEditTimer && (
              <LcdKey label="Edit timer" icon="pencil" onClick={() => onEditTimer(key)} />
            )}
          </Lcd>
        );
      })}
    </div>
  );
}

function LcdKey({ label, icon, onClick }: { label: string; icon: string; onClick: () => void }) {
  return (
    <TooltipButton label={label} class={lcdKeyClass} onClick={onClick}>
      <QuickActionIcon id={icon} class="block size-[var(--zen-icon-sm)]" />
    </TooltipButton>
  );
}
