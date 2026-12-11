import { primaryButtonClass } from "../lib/styles";
import type { ComplexityFlags, SettingsCapabilities } from "../../../settings/model/complexity";
import {
  OPEN_TRANSITION_OPTIONS,
  type DisplaySettings,
  type OpenTransition,
} from "../../../settings/model/display-settings";
import { ComplexitySettings } from "../../../settings/ui/ComplexitySettings";
import { cn } from "@browser-deck/ui/cn";
import { Select } from "@browser-deck/ui/primitives/Select";

export function ComplexitySetupCard({
  settings,
  onChange,
  onOpenTransitionChange,
  onContinue,
  capabilities,
  intro,
}: {
  settings: DisplaySettings;
  onChange: (flags: ComplexityFlags) => void;
  onOpenTransitionChange: (openTransition: OpenTransition) => void;
  onContinue: () => void;
  capabilities?: SettingsCapabilities;
  /** What the app already did on install, shown above the presets. */
  intro?: string;
}) {
  return (
    <div class="flex min-h-0 flex-1 flex-col">
      <div class="zen-scroll min-h-0 flex-1 overflow-y-auto pr-[var(--zen-space-3)]">
        {intro && (
          <p
            class="m-0 mb-[var(--zen-space-4)] text-[length:var(--zen-text-sm)] leading-relaxed text-[var(--zs-ink-2)]"
            data-testid="zen-setup-intro"
          >
            {intro}
          </p>
        )}
        <p class="m-0 text-[length:var(--zen-text-base)] leading-relaxed font-semibold text-[var(--zs-ink-1)]">
          Pick a preset, or tick the features you want. You can change this later in Settings.
        </p>
        <div class="mt-[var(--zen-space-5)]">
          <ComplexitySettings
            settings={settings}
            capabilities={capabilities}
            onChange={onChange}
          />
        </div>
      </div>
      <div class="flex shrink-0 items-center justify-between gap-[var(--zen-space-4)] pt-[var(--zen-space-5)]">
        <div class="flex flex-col gap-[var(--zen-space-2)]">
          <span class="zs-label !font-normal !text-[var(--zs-ink-3)]">Transition</span>
          <Select
            label="Transition"
            data-testid="zen-setup-open-transition"
            options={OPEN_TRANSITION_OPTIONS}
            value={settings.openTransition}
            onChange={onOpenTransitionChange}
          />
        </div>
        <button
          type="button"
          class={cn(
            primaryButtonClass,
            "min-h-[var(--zen-control)] px-[var(--zen-space-4)] py-[var(--zen-space-2)]",
            "text-[length:var(--zen-text-md)]",
          )}
          data-testid="zen-complexity-continue"
          onClick={onContinue}
        >
          Continue
        </button>
      </div>
    </div>
  );
}
