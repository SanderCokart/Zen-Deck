import { useState } from "preact/hooks";
import {
  FORGE_LAYOUT_OPTIONS,
  organizeForgePreviewTree,
  type ForgeOrganizeMode,
} from "../../model/forge-tab-organize";
import { clearButtonClass, primaryButtonClass } from "../../../search/ui/lib/styles";
import { cn } from "@browser-deck/ui/cn";
import { Dialog } from "@browser-deck/ui/primitives/Dialog";

export function ForgeLayoutDialog({
  title,
  description,
  confirmLabel,
  testId,
  onChoose,
  onCancel,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  testId: string;
  onChoose: (mode: ForgeOrganizeMode) => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<ForgeOrganizeMode>("tree");

  return (
    <Dialog
      title={title}
      onSubmit={(event) => {
        event.preventDefault();
        onChoose(mode);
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
          <button
            type="submit"
            class={cn(primaryButtonClass, "text-[length:var(--zen-text-md)]")}
            data-testid={`${testId}-confirm`}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div data-testid={testId} class="flex flex-col gap-[var(--zen-space-3)]">
        <p class="text-zen-subtle m-0 text-[length:var(--zen-text-sm)]">{description}</p>
        <fieldset class="relative m-0 flex min-w-0 flex-col gap-[var(--zen-space-2)] border-0 p-0">
          <legend class="absolute m-[-1px] h-px w-px overflow-hidden border-0 p-0">Layout</legend>
          {FORGE_LAYOUT_OPTIONS.map((option) => (
            <label
              key={option.mode}
              class="zs-card flex cursor-pointer items-start gap-[var(--zen-space-2)] px-[var(--zen-space-3)] py-[var(--zen-space-2)]"
              data-testid={`${testId}-${option.mode}`}
              onClick={() => setMode(option.mode)}
            >
              <input
                type="radio"
                name="forge-layout"
                class="mt-[0.2em] accent-[var(--zen-text)]"
                checked={mode === option.mode}
                onChange={() => setMode(option.mode)}
              />
              <span class="flex min-w-0 flex-col gap-[var(--zen-space-1)]">
                <span class="text-[length:var(--zen-text-sm)]">{option.label}</span>
                <span class="text-zen-subtle text-[length:var(--zen-text-xs)]">{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <pre class="zs-lcd m-0 px-[var(--zen-space-3)] py-[var(--zen-space-2)] font-mono text-[length:var(--zen-text-xs)] leading-snug font-normal tracking-normal whitespace-pre normal-case">
          {organizeForgePreviewTree(mode)}
        </pre>
      </div>
    </Dialog>
  );
}
