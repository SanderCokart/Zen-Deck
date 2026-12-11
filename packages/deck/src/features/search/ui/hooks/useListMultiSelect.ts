import { useCallback, useState } from "preact/hooks";
import {
  clickListItem,
  emptyListSelection,
  listClickModifiers,
  targetListContextMenu,
  type ListSelection,
} from "../../model/list-multi-select";

/** One pick set per list (tabs, issues, …). Kept per list: the sidebar and
 * the search list never share a pick. */
export function useListMultiSelect<Id extends string = string>() {
  const [selection, setSelection] = useState<ListSelection<Id>>(emptyListSelection<Id>);

  /**
   * Apply a click. `activeId` is the row on screen (the active tab), which
   * the pick model keeps picked. The result's `activateId` names a tab to
   * open without the plain-click flow (a shift-clicked tab, or the topmost
   * remaining pick); `activate` is the plain-click case.
   */
  const click = useCallback(
    (ordered: readonly Id[], clicked: Id, event: MouseEvent, activeId?: Id) => {
      const next = clickListItem(ordered, clicked, listClickModifiers(event), selection, activeId);
      setSelection(next.selection);
      return next;
    },
    [selection],
  );

  const contextMenu = useCallback(
    (clicked: Id): ListSelection<Id> => {
      const next = targetListContextMenu(clicked, selection);
      setSelection(next);
      return next;
    },
    [selection],
  );

  const clear = useCallback(() => setSelection(emptyListSelection<Id>()), []);

  /** Pick exactly `ids` (Select all / Select all in folder), anchored on the first. */
  const selectAll = useCallback((ids: readonly Id[]) => {
    setSelection({ ids: new Set(ids), anchor: ids[0] ?? null });
  }, []);

  return {
    selection,
    has: (id: Id) => selection.ids.has(id),
    size: selection.ids.size,
    click,
    contextMenu,
    clear,
    selectAll,
  };
}
