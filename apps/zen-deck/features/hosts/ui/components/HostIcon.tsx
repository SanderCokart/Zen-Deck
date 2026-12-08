import { QuickActionIcon } from "@/features/actions/ui/QuickActionIcon";
import { cn } from "@browser-deck/ui/cn";
import { tooltipTriggerProps, TooltipFor, useTooltip } from "@browser-deck/ui/primitives/Tooltip";

/** The icons the overview needs, by their ids in the shared icon set. */
export type HostIconName =
  | "workflow"
  | "globe"
  | "plus"
  | "trash"
  | "check"
  | "minus"
  | "circle-x"
  | "triangle-alert"
  | "link";

/** One of the shared stroke icons, sized to the text. */
export function HostIcon({ name, class: className }: { name: HostIconName; class?: string }) {
  return <QuickActionIcon id={name} class={cn("size-[var(--zen-icon-sm)] shrink-0", className)} />;
}

/**
 * What a group heading carries after its name to say where it applies: the
 * tab's own icon for "only this tab", a globe for every tab.
 */
export function ScopeMark({ scope, favIconUrl }: { scope: "tab" | "global"; favIconUrl?: string }) {
  const tooltip = useTooltip();
  const label = scope === "global" ? "All tabs" : "Only this tab";
  return (
    <>
      <span
        class="text-zen-subtle inline-flex shrink-0 items-center"
        role="img"
        aria-label={label}
        {...tooltipTriggerProps(tooltip)}
      >
        {scope === "global" ? (
          <HostIcon name="globe" />
        ) : favIconUrl ? (
          <img src={favIconUrl} alt="" class="size-[var(--zen-icon-sm)] rounded-sm" />
        ) : (
          <HostIcon name="link" />
        )}
      </span>
      <TooltipFor tooltip={tooltip} content={label} />
    </>
  );
}
