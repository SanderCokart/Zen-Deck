import { useRef } from "preact/hooks";
import { useDragControls } from "motion/react";
import { pointerMovedPastDragThreshold } from "@/features/todos/model/todo-pointer";

/** Buttons, menus and links keep their own clicks; the title is part of the row. */
export function isTodoRowAction(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest("button:not(.zs-row-title, .zs-row-title-button), select, a, input") !== null
  );
}

/**
 * Drag-to-reorder for a todo row in a Motion `Reorder.Item`. The drag only
 * starts once the pointer has moved past a threshold, so a plain click still
 * reaches the row; `consumeClick` says whether a click is the tail of a drag.
 */
export function useRowDrag(onDraggingChange: (dragging: boolean) => void) {
  const skipClick = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const dragControls = useDragControls();

  const end = () => {
    origin.current = null;
    onDraggingChange(false);
  };

  return {
    /** True once, for the click that ends a drag; the caller then ignores it. */
    consumeClick: (): boolean => {
      if (!skipClick.current) return false;
      skipClick.current = false;
      return true;
    },
    itemProps: {
      dragListener: false,
      dragControls,
      whileDrag: { opacity: 0.7, userSelect: "none", cursor: "grabbing" } as const,
      onPointerDown: (event: PointerEvent) => {
        if (event.button !== 0 || isTodoRowAction(event.target)) return;
        origin.current = { x: event.clientX, y: event.clientY };
        skipClick.current = false;
        window.getSelection()?.removeAllRanges();
        const row = event.currentTarget;
        if (row instanceof HTMLElement && typeof row.setPointerCapture === "function") {
          row.setPointerCapture(event.pointerId);
        }
      },
      onPointerMove: (event: PointerEvent) => {
        if (origin.current === null || skipClick.current) return;
        if (
          !pointerMovedPastDragThreshold(origin.current, { x: event.clientX, y: event.clientY })
        ) {
          return;
        }
        skipClick.current = true;
        origin.current = null;
        window.getSelection()?.removeAllRanges();
        onDraggingChange(true);
        dragControls.start(event);
      },
      onPointerUp: end,
      onPointerCancel: end,
      onDragStart: () => {
        skipClick.current = true;
        window.getSelection()?.removeAllRanges();
        onDraggingChange(true);
      },
      onDragEnd: () => onDraggingChange(false),
    },
  };
}
