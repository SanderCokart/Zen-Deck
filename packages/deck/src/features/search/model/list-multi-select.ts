/**
 * Range and toggle picking for a linear list. Callers pass stable string ids
 * (Deck tab ids, forge entry keys, …). A plain click is left to the caller
 * to activate; this module only handles modifier clicks and context-menu
 * targeting.
 */
export type ListClickModifiers = {
  toggle: boolean;
  range: boolean;
};

export type ListSelection<Id extends string = string> = {
  ids: ReadonlySet<Id>;
  anchor: Id | null;
};

export function emptyListSelection<Id extends string = string>(): ListSelection<Id> {
  return { ids: new Set(), anchor: null };
}

/** Stable id for a tab row. Prefers the Deck UUID when the snapshot has one. */
export function tabListId(tab: { id: number | null; domId?: string; url?: string }): string {
  if (tab.domId) return tab.domId;
  if (tab.id != null) return `browser:${tab.id}`;
  return `url:${tab.url ?? ""}`;
}

export function forgeListId(entry: { ref: { url: string }; tab: Parameters<typeof tabListId>[0] }): string {
  return `forge:${entry.ref.url}:${tabListId(entry.tab)}`;
}

export function listClickModifiers(event: {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}): ListClickModifiers {
  return {
    toggle: event.ctrlKey || event.metaKey,
    range: event.shiftKey,
  };
}

function rangeIds<Id extends string>(ordered: readonly Id[], from: Id, to: Id): Id[] {
  const start = ordered.indexOf(from);
  const end = ordered.indexOf(to);
  if (start < 0 && end < 0) return [];
  if (start < 0) return end >= 0 ? [to] : [];
  if (end < 0) return [from];
  const lo = Math.min(start, end);
  const hi = Math.max(start, end);
  return ordered.slice(lo, hi + 1);
}

/**
 * Apply a modifier click. `activate` is true only for an unmodified click, so
 * the caller can open the row. Toggle and range never activate.
 */
export function clickListItem<Id extends string>(
  ordered: readonly Id[],
  clicked: Id,
  modifiers: ListClickModifiers,
  current: ListSelection<Id>,
): { selection: ListSelection<Id>; activate: boolean } {
  if (modifiers.range) {
    const from = current.anchor ?? ordered[0] ?? clicked;
    const ranged = rangeIds(ordered, from, clicked);
    if (modifiers.toggle) {
      const ids = new Set(current.ids);
      for (const id of ranged) ids.add(id);
      return { selection: { ids, anchor: current.anchor ?? clicked }, activate: false };
    }
    return { selection: { ids: new Set(ranged), anchor: current.anchor ?? clicked }, activate: false };
  }
  if (modifiers.toggle) {
    const ids = new Set(current.ids);
    if (ids.has(clicked)) ids.delete(clicked);
    else ids.add(clicked);
    return { selection: { ids, anchor: clicked }, activate: false };
  }
  return { selection: emptyListSelection<Id>(), activate: true };
}

/**
 * Right-click: keep the set when the target is already picked, otherwise pick
 * only the target so the menu acts on what is under the pointer.
 */
export function targetListContextMenu<Id extends string>(
  clicked: Id,
  current: ListSelection<Id>,
): ListSelection<Id> {
  if (current.ids.has(clicked) && current.ids.size > 0) return current;
  return { ids: new Set([clicked]), anchor: clicked };
}
