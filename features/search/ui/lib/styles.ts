/** Shared Tailwind class recipes for the search surfaces. */

/** A full-size hardware keycap; callers add the padding or size. */
export const primaryButtonClass = "zs-key font-[inherit]";

/** The secondary key: the same hardware with quieter text. */
export { clearButtonClass } from "@/shared/ui/button-styles";

/** A small icon key, as on a tab row. */
export const miniKeyClass =
  "zs-key zs-key-mini relative inline-flex items-center justify-center p-0 font-[inherit]";

/** A quiet icon on the second line of an issue, request or todo row. */
export const iconButtonClass =
  "text-zen-subtle hover:text-zen-text inline-flex shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-[calc(var(--zen-space-1)*0.5)]";

/**
 * Whether a result's own text is cut to one line or allowed to wrap.
 *
 * Only the entry text itself takes this — section headers and group labels stay
 * truncated either way, so turning wrapping on cannot make the chrome reflow.
 */
export function entryTextClass(truncate: boolean): string {
  return truncate ? "truncate" : "break-words";
}
