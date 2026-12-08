import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { clearButtonClass, primaryButtonClass } from "../lib/styles";
import { cn } from "@browser-deck/ui/cn";
import { Dialog } from "@browser-deck/ui/primitives/Dialog";
import { useTypingSound } from "@browser-deck/ui/sound/useTypingSound";

export interface TextPromptDialogProps {
  title: string;
  /** The label above the field. */
  fieldLabel: string;
  /** Extra copy under the title, before the field. */
  description?: ComponentChildren;
  value: string;
  error: string | null;
  onChange: (value: string) => void;
  /** Gets the field's value as typed; tidy it (trim, collapse spaces) here. */
  onSubmit: (value: string) => void;
  onCancel: () => void;
}

/** A modal with one text field, focused and selected on open, and Cancel / Save. */
export function TextPromptDialog({
  title,
  fieldLabel,
  description,
  value,
  error,
  onChange,
  onSubmit,
  onCancel,
}: TextPromptDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const typing = useTypingSound();

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  return (
    <Dialog
      title={title}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(inputRef.current?.value ?? value);
      }}
      actions={
        <>
          <button
            type="button"
            class={cn(clearButtonClass, "text-[length:var(--zen-text-md)]")}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button type="submit" class={cn(primaryButtonClass, "text-[length:var(--zen-text-md)]")}>
            Save
          </button>
        </>
      }
    >
      {description !== undefined && (
        <p class="text-zen-subtle m-0 mb-[var(--zen-space-3)] text-[length:var(--zen-text-sm)]">
          {description}
        </p>
      )}
      <label class="flex flex-col gap-[var(--zen-space-2)] text-[length:var(--zen-text-md)]">
        {fieldLabel}
        <input
          ref={inputRef}
          class="zs-dialog-field"
          value={value}
          onInput={(event) => onChange(event.currentTarget.value)}
          onKeyDown={typing.onKeyDown}
          onKeyUp={typing.onKeyUp}
        />
      </label>
      {error && (
        <p class="text-zen-danger mt-[var(--zen-space-2)] mb-0 text-[length:var(--zen-text-xs)]">
          {error}
        </p>
      )}
    </Dialog>
  );
}
