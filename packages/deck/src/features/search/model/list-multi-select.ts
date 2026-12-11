/**
 * Range and toggle picking for a linear list, Zen-style. Callers pass stable
 * string ids (Deck tab ids, forge entry keys, …) and the active tab's id;
 * this module decides the pick and which tab (if any) the click opens.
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
 * Apply a click, Zen-style. `activeId` is the tab currently on screen: it is
 * always part of the pick.
 *
 * - Plain click picks only the clicked tab, anchors on it and asks the
 *   caller to open it (`activate`).
 * - Ctrl/Cmd-click toggles the clicked tab without opening it and anchors
 *   on it. Toggling a tab on also picks the active tab. Toggling the active
 *   tab off (with others picked) hands "active" to the topmost remaining
 *   picked tab — highest in the list — which the caller opens without
 *   clearing the pick (`activateId`). The only picked tab, when it is the
 *   active one, cannot be toggled off.
 * - Shift-click picks the range from the anchor (or, with no live anchor,
 *   from the active tab — never from the top of the list) and opens the
 *   clicked tab (`activateId`), keeping the range picked. Ctrl+Shift-click
 *   unions that range with the pick instead and opens nothing.
 */
export function clickListItem<Id extends string>(
  ordered: readonly Id[],
  clicked: Id,
  modifiers: ListClickModifiers,
  current: ListSelection<Id>,
  activeId?: Id,
): { selection: ListSelection<Id>; activate: boolean; activateId?: Id } {
  const liveActive = activeId != null && ordered.includes(activeId) ? activeId : undefined;
  if (modifiers.range) {
    const anchorLive =
      current.anchor != null && ordered.includes(current.anchor) ? current.anchor : undefined;
    const from = anchorLive ?? liveActive;
    if (modifiers.toggle) {
      const ids = new Set(current.ids);
      if (from != null) for (const id of rangeIds(ordered, from, clicked)) ids.add(id);
      else ids.add(clicked);
      if (liveActive != null) ids.add(liveActive);
      return { selection: { ids, anchor: from ?? clicked }, activate: false };
    }
    if (from == null) {
      return {
        selection: { ids: new Set([clicked]), anchor: clicked },
        activate: false,
        activateId: clicked,
      };
    }
    return {
      selection: { ids: new Set(rangeIds(ordered, from, clicked)), anchor: from },
      activate: false,
      activateId: clicked,
    };
  }
  if (modifiers.toggle) {
    const ids = new Set(current.ids);
    if (ids.has(clicked)) {
      if (liveActive === clicked && ids.size > 1) {
        ids.delete(clicked);
        const topmost = ordered.find((id) => ids.has(id));
        return {
          selection: { ids, anchor: topmost ?? clicked },
          activate: false,
          ...(topmost != null ? { activateId: topmost } : {}),
        };
      }
      if (liveActive === clicked) {
        return { selection: { ids, anchor: current.anchor ?? clicked }, activate: false };
      }
      ids.delete(clicked);
      return { selection: { ids, anchor: clicked }, activate: false };
    }
    ids.add(clicked);
    if (liveActive != null) ids.add(liveActive);
    return { selection: { ids, anchor: clicked }, activate: false };
  }
  return {
    selection: { ids: new Set([clicked]), anchor: clicked },
    activate: true,
    activateId: clicked,
  };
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
