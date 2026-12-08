import { useState } from "preact/hooks";
import type { ChromeDeckSpace, ForgeOrganizeMode } from "../../../../shared/types";
import { ForgeLayoutDialog } from "../../../forge/ui/components/ForgeLayoutDialog";
import { TooltipButton } from "./TooltipButton";
import { cn } from "@browser-deck/ui/cn";
import { MenuPanel, useDropdown } from "@browser-deck/ui/primitives/Menu";
import { ChevronDownIcon } from "@browser-deck/ui/primitives/ChevronDownIcon";

export function ChromeDeckSpacesMenu({
  spaces,
  onSwitch,
}: {
  spaces: readonly ChromeDeckSpace[];
  onSwitch: (spaceId: string, mode: ForgeOrganizeMode) => void;
}) {
  const dropdown = useDropdown("[data-testid='zen-chrome-spaces-wrap']");
  const [pending, setPending] = useState<ChromeDeckSpace | null>(null);

  return (
    <>
      <span
        class="relative inline-flex shrink-0 items-center"
        data-testid="zen-chrome-spaces-wrap"
      >
        <TooltipButton
          label="Switch Chrome Deck space"
          tooltip="Open a bookmark space and close every other tab in this window"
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
          <span class="text-[length:var(--zen-text-sm)] tracking-[0.04em] uppercase">Spaces</span>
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
                  class="zs-label text-zen-subtle hover:text-zen-text cursor-pointer border-0 bg-transparent px-[var(--zen-space-2)] py-[var(--zen-space-1)] text-left font-[inherit]"
                  onClick={() => {
                    dropdown.close();
                    setPending(space);
                  }}
                >
                  {space.name}
                </button>
              ))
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
    </>
  );
}
