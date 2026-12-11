import { useState } from "preact/hooks";
import type { ChromeDeckSpace, ForgeOrganizeMode } from "../../../../shared/types";
import { ForgeLayoutDialog } from "../../../forge/ui/components/ForgeLayoutDialog";
import { clearButtonClass, primaryButtonClass } from "../lib/styles";
import { Dialog } from "@browser-deck/ui/primitives/Dialog";
import { TooltipButton } from "./TooltipButton";
import { cn } from "@browser-deck/ui/cn";
import { MenuPanel, useDropdown } from "@browser-deck/ui/primitives/Menu";
import { ChevronDownIcon } from "@browser-deck/ui/primitives/ChevronDownIcon";

export function ChromeDeckSpacesMenu({
  spaces,
  onSwitch,
  onLeave,
}: {
  spaces: readonly ChromeDeckSpace[];
  onSwitch: (spaceId: string, mode: ForgeOrganizeMode) => void;
  /** Go to no space: a clean window. The bookmarks stay. */
  onLeave: () => void;
}) {
  const dropdown = useDropdown("[data-testid='zen-chrome-spaces-wrap']");
  const [pending, setPending] = useState<ChromeDeckSpace | null>(null);
  const [leaving, setLeaving] = useState(false);
  const active = spaces.find((space) => space.active);
  // Deck-owned spaces: always one active, switching closes nothing, so no
  // confirm dialog and no "No space".
  const deckOwned = spaces.some((space) => space.deck);
  const itemClass =
    "zs-label text-zen-subtle hover:text-zen-text cursor-pointer border-0 bg-transparent px-[var(--zen-space-2)] py-[var(--zen-space-1)] text-left font-[inherit]";

  return (
    <>
      <span class="relative inline-flex shrink-0 items-center" data-testid="zen-chrome-spaces-wrap">
        <TooltipButton
          label="Switch Chrome Deck space"
          tooltip={
            deckOwned
              ? "Switch this window's space. Tabs stay loaded."
              : "Open a bookmark space and close every other tab in this window. Closing one of its tabs from Deck removes the bookmark too."
          }
          data-testid="zen-chrome-spaces"
          class={cn(
            "zs-key relative inline-flex shrink-0 items-center gap-[var(--zen-space-2)] font-[inherit]",
            "h-[calc(var(--zen-font-size)*2.286+var(--zen-space-1)*2)]",
            "rounded-[var(--zs-r-seg)] px-[var(--zen-space-3)]",
          )}
          aria-haspopup="menu"
          aria-expanded={dropdown.open}
          onClick={dropdown.toggle}
        >
          <span class="text-[length:var(--zen-text-sm)] tracking-[0.04em] uppercase">
            {active?.name || "Spaces"}
          </span>
          <ChevronDownIcon class="h-[var(--zen-icon-sm)] w-[var(--zen-icon-sm)]" />
        </TooltipButton>
        {dropdown.open && (
          <MenuPanel
            align="right"
            class="min-w-[calc(var(--zen-font-size)*14)]"
            data-testid="zen-chrome-spaces-menu"
            onPointerDown={(event) => event.stopPropagation()}
          >
            {spaces.length === 0 ? (
              <p class="text-zen-subtle m-0 px-[var(--zen-space-2)] py-[var(--zen-space-1)] text-[length:var(--zen-text-sm)]">
                No spaces yet. Organize in bookmarks to add one.
              </p>
            ) : (
              spaces.map((space) => (
                <button
                  key={space.id}
                  type="button"
                  role="menuitem"
                  data-testid="zen-chrome-spaces-item"
                  aria-current={space.active ? "true" : undefined}
                  class={cn(itemClass, space.active && "text-zen-text")}
                  onClick={() => {
                    dropdown.close();
                    if (space.deck) {
                      if (!space.active) onSwitch(space.id, "pin");
                    } else setPending(space);
                  }}
                >
                  {space.active ? `● ${space.name}` : space.name}
                </button>
              ))
            )}
            {!deckOwned && (
              <button
                type="button"
                role="menuitem"
                data-testid="zen-chrome-spaces-leave"
                class={cn(itemClass, "border-zen-border mt-[var(--zen-space-1)] border-t")}
                onClick={() => {
                  dropdown.close();
                  setLeaving(true);
                }}
              >
                No space
              </button>
            )}
          </MenuPanel>
        )}
      </span>
      {pending && (
        <ForgeLayoutDialog
          title={`Open ${pending.name}`}
          description="This closes every other tab in this window, then opens this space as tab groups or pins."
          confirmLabel="Switch space"
          testId="zen-chrome-spaces-dialog"
          onCancel={() => setPending(null)}
          onChoose={(mode) => {
            onSwitch(pending.id, mode);
            setPending(null);
          }}
        />
      )}
      {leaving && (
        <Dialog
          title="No space"
          onSubmit={(event) => {
            event.preventDefault();
            setLeaving(false);
            onLeave();
          }}
          actions={
            <>
              <button
                type="button"
                class={cn(clearButtonClass, "text-[length:var(--zen-text-md)]")}
                onClick={() => setLeaving(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                class={cn(primaryButtonClass, "text-[length:var(--zen-text-md)]")}
                data-testid="zen-chrome-spaces-leave-confirm"
              >
                Clear window
              </button>
            </>
          }
        >
          <p
            class="text-zen-subtle m-0 text-[length:var(--zen-text-sm)]"
            data-testid="zen-chrome-spaces-leave-dialog"
          >
            Closes every tab in this window, pins too, and leaves a New Tab. Your space bookmarks
            stay as they are.
          </p>
        </Dialog>
      )}
    </>
  );
}
