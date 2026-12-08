import { summarizeProxyHealth } from "@/features/hosts/model/proxy-status";
import { dotClass, linkButtonClass } from "@/features/hosts/ui/lib/styles";
import type { HostProxyReport } from "@/shared/types";
import { cn } from "@browser-deck/ui/cn";
import { TooltipLegend, tooltipTriggerProps, useTooltip } from "@browser-deck/ui/primitives/Tooltip";

const LABELS = {
  running: "Proxy running",
  stopped: "Proxy stopped",
  error: "Proxy error",
} as const;

export interface ProxyFooterProps {
  report: HostProxyReport;
  onPasteHostsFile: () => void;
}

/** The proxy's state in one phrase, its full stats in a tooltip, and the hosts file import link. */
export function ProxyFooter({ report, onPasteHostsFile }: ProxyFooterProps) {
  const { state, detail } = summarizeProxyHealth(report);
  const tooltip = useTooltip();
  return (
    <footer class="flex items-center justify-between gap-[var(--zen-space-3)] text-[length:var(--zen-text-sm)]">
      <span
        class={cn(
          "flex items-center gap-[var(--zen-space-2)]",
          state === "error" ? "text-zen-danger" : "text-zen-faint",
        )}
        tabIndex={0}
        {...tooltipTriggerProps(tooltip)}
      >
        <span class={dotClass(state === "running" ? "on" : state === "error" ? "danger" : "off")} />
        {LABELS[state]}
      </span>
      {tooltip.anchor && (
        <TooltipLegend
          card
          anchor={tooltip.anchor}
          content={<span class="break-all whitespace-pre-line">{detail}</span>}
        />
      )}
      <button type="button" class={linkButtonClass} onClick={onPasteHostsFile}>
        Paste hosts file
      </button>
    </footer>
  );
}
