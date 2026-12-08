import { useCallback, useState } from "preact/hooks";
import {
  clickListItem,
  emptyListSelection,
  listClickModifiers,
  targetListContextMenu,
  type ListSelection,
} from "../../model/list-multi-select";

/** One pick set per list (tabs, issues, …). */
export function useListMultiSelect<Id extends string = string>() {
  const [selection, setSelection] = useState<ListSelection<Id>>(emptyListSelection<Id>);

  const click = useCallback((ordered: readonly Id[], clicked: Id, event: MouseEvent): boolean => {
    const next = clickListItem(ordered, clicked, listClickModifiers(event), selection);
    setSelection(next.selection);
    return next.activate;
  }, [selection]);

  const contextMenu = useCallback((clicked: Id): ListSelection<Id> => {
    const next = targetListContextMenu(clicked, selection);
    setSelection(next);
    return next;
  }, [selection]);

  const clear = useCallback(() => setSelection(emptyListSelection<Id>()), []);

  return {
    selection,
    has: (id: Id) => selection.ids.has(id),
    size: selection.ids.size,
    click,
    contextMenu,
    clear,
  };
}
