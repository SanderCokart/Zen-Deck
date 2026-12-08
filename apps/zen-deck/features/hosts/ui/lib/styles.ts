import { cn } from "@browser-deck/ui/cn";
import {
  clearButtonClass,
  primaryButtonClass as basePrimaryButtonClass,
} from "@/features/search/ui/lib/styles";

const controlSize = "h-[calc(var(--zen-font-size)*2*var(--zen-scale))] px-[var(--zen-space-2)]";

export const fieldClass = cn(
  "zs-well border-zen-line-soft placeholder:text-zen-muted w-full rounded-[var(--zs-r-lcd)] border font-[inherit] text-inherit outline-none focus:border-zen-accent",
  controlSize,
);

export const primaryButtonClass = cn(basePrimaryButtonClass, controlSize);

export const secondaryButtonClass = cn(clearButtonClass, controlSize);

/** A quiet text link, such as "Route" or "Paste hosts file". */
export const linkButtonClass =
  "text-zen-subtle hover:text-zen-text focus-visible:text-zen-text cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-[length:var(--zen-text-sm)] hover:underline focus-visible:underline";

/**
 * The overview's columns: dot, name, IP, switch. The list is one grid and every
 * row is a subgrid of it, so the columns line up on every row.
 */
export const overviewGridClass =
  "grid grid-cols-[var(--zen-space-3)_minmax(0,1fr)_auto_auto] items-center gap-x-[var(--zen-space-3)]";

/** A row of the overview that spans all four columns and inherits their widths. */
export const overviewRowClass = "col-span-4 grid grid-cols-subgrid items-center";

/** The small round dot at the start of a heading, seen-host and footer row. */
export function dotClass(tone: "on" | "off" | "warn" | "danger"): string {
  return cn(
    "size-[var(--zen-space-2)] justify-self-center rounded-full",
    tone === "on" && "bg-zen-ok",
    tone === "off" && "bg-zen-muted",
    tone === "warn" && "bg-amber-500",
    tone === "danger" && "bg-zen-danger",
  );
}
