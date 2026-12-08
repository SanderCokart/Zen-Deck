import { useState } from "preact/hooks";
import type { UnroutedSeenHost } from "@/features/hosts/model/seen-hosts";
import {
  dotClass,
  linkButtonClass,
  overviewGridClass,
  overviewRowClass,
} from "@/features/hosts/ui/lib/styles";
import { cn } from "@browser-deck/ui/cn";
import { ChevronDownIcon } from "@browser-deck/ui/primitives/ChevronDownIcon";

export interface SeenHostsSectionProps {
  hosts: readonly UnroutedSeenHost[];
  /** Whether the page's own host is routed, which is when its same-site siblings are worth flagging. */
  pageRouted: boolean;
  /** Opens the editor on that hostname. */
  onRoute: (hostname: string) => void;
}

/**
 * Hosts the tab contacted that nothing routes, collapsed to one line. Hosts on
 * the page's own site are flagged when the page is routed, since a half-routed
 * site is the usual reason a page breaks.
 */
export function SeenHostsSection({ hosts, pageRouted, onRoute }: SeenHostsSectionProps) {
  const [open, setOpen] = useState(false);
  if (hosts.length === 0) {
    return null;
  }
  const flagged = pageRouted ? hosts.filter((entry) => entry.sameSite).length : 0;

  return (
    <section class="flex flex-col gap-[var(--zen-space-1)]">
      <button
        type="button"
        class="text-zen-subtle flex w-full cursor-pointer items-center gap-[var(--zen-space-2)] border-0 bg-transparent p-0 text-left font-[inherit] text-[length:var(--zen-text-sm)] text-inherit"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <ChevronDownIcon class={cn("size-[var(--zen-icon-sm)] shrink-0", !open && "-rotate-90")} />
        <span class="min-w-0 flex-1 truncate">
          {hosts.length} other {hosts.length === 1 ? "host" : "hosts"} seen
        </span>
        {flagged > 0 && <span class="shrink-0 text-amber-500">{flagged} from this site</span>}
      </button>
      {open && (
        <ul class={cn(overviewGridClass, "m-0 list-none gap-y-[var(--zen-space-1)] p-0")}>
          {hosts.map(({ host, sameSite }) => (
            <li key={host.hostname} class={overviewRowClass}>
              <span class={dotClass(sameSite && pageRouted ? "warn" : "off")} aria-hidden="true" />
              <span class="text-zen-subtle col-span-2 min-w-0 truncate font-[family-name:var(--font-mono)] text-[length:var(--zen-text-sm)]">
                {host.hostname}
              </span>
              <button type="button" class={linkButtonClass} onClick={() => onRoute(host.hostname)}>
                Route
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
