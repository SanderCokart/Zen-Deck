export type Box = { left: number; right: number; top: number; bottom: number };

/** How far to shift a tooltip so it stays inside `box` with `pad` of air. */
export function clampTooltipNudge(tip: Box, box: Box, pad: number): { x: number; y: number } {
  let x = 0;
  let y = 0;
  if (tip.right > box.right - pad) x -= tip.right - (box.right - pad);
  if (tip.left + x < box.left + pad) x += box.left + pad - (tip.left + x);
  if (tip.bottom > box.bottom - pad) y -= tip.bottom - (box.bottom - pad);
  if (tip.top + y < box.top + pad) y += box.top + pad - (tip.top + y);
  return { x: Math.round(x), y: Math.round(y) };
}

/**
 * Narrowest width that still lays out at `heightAt(maxWidth)`. Used so a
 * hover card can wrap and balance at its cap, then hug the lines.
 */
export function tightestWidthKeepingHeight(
  maxWidth: number,
  heightAt: (width: number) => number,
): number {
  if (!(maxWidth > 0) || !Number.isFinite(maxWidth)) return maxWidth;
  const target = heightAt(maxWidth);
  let lo = 0;
  let hi = maxWidth;
  for (let step = 0; step < 18; step++) {
    const mid = (lo + hi) / 2;
    if (heightAt(mid) > target + 0.5) lo = mid;
    else hi = mid;
  }
  return Math.ceil(hi);
}

/** Shrink `el` to the wrapped lines after it has laid out at its max width. */
export function hugHoverCardWidth(el: HTMLElement): void {
  el.style.width = "";
  const maxWidth = el.getBoundingClientRect().width;
  if (!(maxWidth > 0)) return;
  const width = tightestWidthKeepingHeight(maxWidth, (next) => {
    el.style.width = `${next}px`;
    return el.getBoundingClientRect().height;
  });
  el.style.width = `${width}px`;
}
