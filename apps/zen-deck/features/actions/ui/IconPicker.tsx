import { useEffect, useState } from "preact/hooks";
import { searchActionIcons } from "@browser-deck/deck/features/actions/model/icons";
import { QuickActionIcon } from "@browser-deck/deck/features/actions/ui/QuickActionIcon";
import { useCloseOnOutsideClick } from "@browser-deck/ui/hooks/useCloseOnOutsideClick";
import { TextField } from "@browser-deck/ui/primitives/TextField";
import { miniKeyClass } from "@browser-deck/deck/features/search/ui/lib/styles";
import { cn } from "@browser-deck/ui/cn";

const PANEL_SELECTOR = "[data-icon-picker]";

export function IconPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (iconId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const matches = searchActionIcons(query);

  useCloseOnOutsideClick(open, PANEL_SELECTOR, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div class="relative" data-icon-picker="">
      <button
        type="button"
        class={cn(miniKeyClass, "size-[calc(var(--zen-font-size)*2.286)]")}
        aria-label="Icon"
        aria-expanded={open}
        data-testid="zen-icon-picker-toggle"
        onClick={() => setOpen((current) => !current)}
      >
        <QuickActionIcon id={value} class="size-[var(--zen-icon-md)]" />
      </button>
      {open && (
        <div
          class="zs-card absolute z-20 mt-[var(--zen-space-1)] flex w-[calc(var(--zen-font-size)*22)] flex-col gap-[var(--zen-space-2)] p-[var(--zen-space-3)]"
          data-testid="zen-icon-picker"
        >
          <TextField
            label="Search icons"
            data-testid="zen-icon-picker-search"
            value={query}
            placeholder="clock, sun, close…"
            onInput={(event) => setQuery(event.currentTarget.value)}
          />
          <div class="grid max-h-[calc(var(--zen-font-size)*16)] grid-cols-6 gap-[var(--zen-space-1)] overflow-auto">
            {matches.map((icon) => (
              <button
                type="button"
                key={icon.id}
                title={icon.name}
                aria-label={icon.name}
                aria-pressed={icon.id === value}
                data-testid={`zen-icon-${icon.id}`}
                class={cn(
                  miniKeyClass,
                  "size-[calc(var(--zen-font-size)*2.1)]",
                  icon.id === value && "text-zen-timer",
                )}
                onClick={() => {
                  onChange(icon.id);
                  setOpen(false);
                  setQuery("");
                }}
              >
                <QuickActionIcon id={icon.id} class="size-[var(--zen-icon-sm)]" />
              </button>
            ))}
          </div>
          {matches.length === 0 && (
            <p class="m-0 text-[length:var(--zen-text-sm)] text-[var(--zs-ink-3)]">
              No icons match.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
