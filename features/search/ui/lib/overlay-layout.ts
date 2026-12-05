/** Overlay at this width and above can keep todos in a third column (WQHD / 1440p). */
export const OVERLAY_TODO_COLUMN_MIN_WIDTH_PX = 2400;

/**
 * Overlay widths at or below this share one pane for issues and todos,
 * regardless of the WQHD todo-column setting.
 */
export const OVERLAY_STACK_TODOS_MAX_WIDTH_PX = OVERLAY_TODO_COLUMN_MIN_WIDTH_PX;

export const OVERLAY_STACK_TODOS_QUERY = `(max-width: ${OVERLAY_STACK_TODOS_MAX_WIDTH_PX}px)`;

/**
 * Whether the overlay should put todos in the issues pane instead of a third
 * column. Narrow overlays always stack. WQHD overlays stack only when the
 * separate-column setting is off.
 */
export function overlayStacksTodos({
  overlay,
  narrow,
  todoColumn,
}: {
  overlay: boolean;
  /** True when {@link OVERLAY_STACK_TODOS_QUERY} matches. */
  narrow: boolean;
  /** Display setting: keep a third column at 2400px and up. */
  todoColumn: boolean;
}): boolean {
  return overlay && (narrow || !todoColumn);
}
