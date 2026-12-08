import type { ComponentChildren } from "preact";
import { describeHostOverride, type HostOverrideScope } from "@/features/hosts/model/host-override";
import type { RouteSource } from "@/features/hosts/model/route-edit";
import { HostIcon, ScopeMark } from "@/features/hosts/ui/components/HostIcon";
import { dotClass, overviewGridClass, overviewRowClass } from "@/features/hosts/ui/lib/styles";
import { TooltipButton } from "@/features/search/ui/components/TooltipButton";
import type { HostOverrideGroup } from "@/shared/types";
import { cn } from "@browser-deck/ui/cn";
import { Switch } from "@browser-deck/ui/primitives/Switch";

export interface HostOverviewProps {
  tabGroups: readonly HostOverrideGroup[];
  globalGroups: readonly HostOverrideGroup[];
  /** The tab's icon, which marks the groups that apply only to it. */
  tabFavIconUrl?: string;
  /**
   * Only the switch works: no editing, no delete, no scope mark and no empty
   * message. Used for another tab's routes, which are edited after switching to it.
   */
  readOnly?: boolean;
  /** Renders the editor in place of a hostname row, or nothing when that row is not being edited. */
  renderRowEditor?: (source: RouteSource) => ComponentChildren;
  /** Renders the group editor in place of a heading, or nothing. */
  renderGroupEditor?: (scope: HostOverrideScope, group: HostOverrideGroup) => ComponentChildren;
  onToggle: (scope: HostOverrideScope, group: HostOverrideGroup, enabled: boolean) => void;
  onEditGroup?: (scope: HostOverrideScope, group: HostOverrideGroup) => void;
  onEditHostname?: (source: RouteSource) => void;
  onDeleteHostname?: (source: RouteSource) => void;
}

/**
 * The groups as one column-aligned list: a heading per group (dot, name, IP,
 * switch) with its hostnames indented underneath. This tab's groups come first.
 */
export function HostOverview({
  tabGroups,
  globalGroups,
  tabFavIconUrl,
  readOnly = false,
  renderRowEditor,
  renderGroupEditor,
  onToggle,
  onEditGroup,
  onEditHostname,
  onDeleteHostname,
}: HostOverviewProps) {
  const entries = [
    ...tabGroups.map((group) => ({ group, scope: "tab" as const })),
    ...globalGroups.map((group) => ({ group, scope: "global" as const })),
  ];

  return (
    <ul class={cn(overviewGridClass, "m-0 list-none gap-y-[var(--zen-space-1)] p-0")}>
      {entries.length === 0 && !readOnly && (
        <li class="text-zen-faint col-span-4 text-[length:var(--zen-text-sm)]">No routes yet.</li>
      )}
      {entries.map(({ group, scope }) => (
        <GroupRows
          key={`${scope}:${group.id}`}
          group={group}
          scope={scope}
          tabFavIconUrl={tabFavIconUrl}
          readOnly={readOnly}
          renderRowEditor={renderRowEditor}
          renderGroupEditor={renderGroupEditor}
          onToggle={onToggle}
          onEditGroup={onEditGroup}
          onEditHostname={onEditHostname}
          onDeleteHostname={onDeleteHostname}
        />
      ))}
    </ul>
  );
}

const hostnameTextClass =
  "col-span-2 min-w-0 truncate font-[family-name:var(--font-mono)] text-[length:var(--zen-text-sm)]";

function GroupRows({
  group,
  scope,
  tabFavIconUrl,
  readOnly = false,
  renderRowEditor,
  renderGroupEditor,
  onToggle,
  onEditGroup,
  onEditHostname,
  onDeleteHostname,
}: { group: HostOverrideGroup; scope: HostOverrideScope } & Omit<
  HostOverviewProps,
  "tabGroups" | "globalGroups"
>) {
  const groupEditor = renderGroupEditor?.(scope, group);
  return (
    <>
      {groupEditor ? (
        <li class="col-span-4">{groupEditor}</li>
      ) : (
        <li class={cn(overviewRowClass, "mt-[var(--zen-space-2)]")}>
          <span class={dotClass(group.enabled ? "on" : "off")} aria-hidden="true" />
          <div class="flex min-w-0 items-center gap-[var(--zen-space-2)]">
            {readOnly ? (
              <span class="min-w-0 truncate font-semibold">{describeHostOverride(group)}</span>
            ) : (
              <>
                <button
                  type="button"
                  class="min-w-0 cursor-pointer truncate border-0 bg-transparent p-0 text-left font-[inherit] font-semibold text-inherit"
                  onClick={() => onEditGroup?.(scope, group)}
                >
                  {describeHostOverride(group)}
                </button>
                <ScopeMark scope={scope} favIconUrl={tabFavIconUrl} />
              </>
            )}
          </div>
          {readOnly ? (
            <span class="text-zen-subtle font-[family-name:var(--font-mono)] text-[length:var(--zen-text-sm)]">
              {group.ip}
            </span>
          ) : (
            <button
              type="button"
              class="text-zen-subtle cursor-pointer border-0 bg-transparent p-0 text-left font-[family-name:var(--font-mono)] text-[length:var(--zen-text-sm)] text-inherit"
              tabIndex={-1}
              aria-label={`Edit ${describeHostOverride(group)}`}
              onClick={() => onEditGroup?.(scope, group)}
            >
              {group.ip}
            </button>
          )}
          <Switch
            checked={group.enabled}
            label={`${describeHostOverride(group)} on or off`}
            onChange={(enabled) => onToggle(scope, group, enabled)}
          />
        </li>
      )}
      {group.hostnames.map((hostname) => {
        const source: RouteSource = { scope, groupId: group.id, hostname };
        const editor = renderRowEditor?.(source);
        if (editor) {
          return (
            <li key={hostname} class="col-span-4">
              {editor}
            </li>
          );
        }
        const tone = group.enabled ? "text-zen-subtle" : "text-zen-faint opacity-60";
        return (
          <li key={hostname} class={cn(overviewRowClass, "group")}>
            <span aria-hidden="true" />
            {readOnly ? (
              <span class={cn(hostnameTextClass, tone)}>{hostname}</span>
            ) : (
              <>
                <button
                  type="button"
                  class={cn(
                    hostnameTextClass,
                    "cursor-pointer border-0 bg-transparent p-0 text-left text-inherit",
                    tone,
                  )}
                  onClick={() => onEditHostname?.(source)}
                >
                  {hostname}
                </button>
                <TooltipButton
                  label={`Remove ${hostname}`}
                  class="text-zen-faint hover:text-zen-danger focus-visible:text-zen-danger inline-flex cursor-pointer items-center justify-center border-0 bg-transparent p-0 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
                  onClick={() => onDeleteHostname?.(source)}
                >
                  <HostIcon name="trash" />
                </TooltipButton>
              </>
            )}
          </li>
        );
      })}
    </>
  );
}
