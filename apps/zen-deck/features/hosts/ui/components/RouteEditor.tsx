import { useEffect, useRef, useState } from "preact/hooks";
import * as v from "valibot";
import {
  describeHostOverride,
  matchesHostPattern,
  type HostOverrideScope,
} from "@/features/hosts/model/host-override";
import {
  findCoveringPattern,
  type RouteDestination,
  type RouteSource,
} from "@/features/hosts/model/route-edit";
import { HostIcon } from "@/features/hosts/ui/components/HostIcon";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/features/hosts/ui/lib/styles";
import { hostOverrideGroupSchema, hostPatternSchema } from "@/shared/messaging/protocol";
import type { HostOverrideGroup } from "@/shared/types";
import { cn } from "@browser-deck/ui/cn";
import { Select } from "@browser-deck/ui/primitives/Select";
import { Segmented } from "@browser-deck/ui/primitives/Segmented";
import { TextField } from "@browser-deck/ui/primitives/TextField";
import { SCOPE_OPTIONS } from "@/features/hosts/ui/lib/scope-options";

const NEW_IP = "new";

/** `*.acme.dev` for `gitlab.acme.dev`; undefined for a name with fewer than three labels or a wildcard. */
export function wildcardParent(hostname: string): string | undefined {
  const labels = hostname.split(".");
  return labels.length >= 3 && !hostname.startsWith("*.")
    ? `*.${labels.slice(1).join(".")}`
    : undefined;
}

function destinationKey(scope: HostOverrideScope, group: HostOverrideGroup): string {
  return `${scope}:${group.id}`;
}

export interface RouteEditorProps {
  /** The hostname to start with: the tab's, a seen host or the row being edited. */
  initialHostname: string;
  /** The row being edited; undefined when adding a route. */
  source?: RouteSource;
  tabGroups: readonly HostOverrideGroup[];
  globalGroups: readonly HostOverrideGroup[];
  /** Saves; resolves to an error message to show, or nothing when saved. */
  onSave: (
    hostname: string,
    destination: RouteDestination,
    source?: RouteSource,
  ) => Promise<string | undefined>;
  /** Removes the hostname (only offered when editing a row). */
  onDelete?: () => void;
  onCancel: () => void;
  /** False when no tab is being viewed: a new IP can then only apply to all tabs. */
  allowTabScope?: boolean;
}

/**
 * One hostname and where it goes, inline: the name, a destination (an existing
 * group of either list, or a new IP) and an optional wildcard that stands in
 * for the name and every subdomain sibling. Enter saves, Escape cancels.
 */
export function RouteEditor({
  initialHostname,
  source,
  tabGroups,
  globalGroups,
  onSave,
  onDelete,
  onCancel,
  allowTabScope = true,
}: RouteEditorProps) {
  const choices = [
    ...tabGroups.map((group) => ({ scope: "tab" as const, group })),
    ...globalGroups.map((group) => ({ scope: "global" as const, group })),
  ];
  const defaultKey = (() => {
    if (source) {
      return `${source.scope}:${source.groupId}`;
    }
    const routing =
      choices.find(
        ({ group }) =>
          group.enabled &&
          group.hostnames.some((pattern) => matchesHostPattern(pattern, initialHostname)),
      ) ?? choices.find(({ group }) => group.enabled);
    return routing ? destinationKey(routing.scope, routing.group) : NEW_IP;
  })();

  const hostRef = useRef<HTMLInputElement>(null);
  const [hostname, setHostname] = useState(initialHostname);
  const [destination, setDestination] = useState(defaultKey);
  const [newIp, setNewIp] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newScope, setNewScope] = useState<HostOverrideScope>(allowTabScope ? "tab" : "global");
  const [wildcard, setWildcard] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    hostRef.current?.focus();
    hostRef.current?.select();
  }, []);

  const typed = hostname.trim().toLowerCase().replace(/\.$/, "");
  const parent = wildcardParent(typed);
  const effective = wildcard && parent ? parent : typed;
  const chosen = choices.find(({ scope, group }) => destinationKey(scope, group) === destination);
  const covering =
    chosen && !(source && effective === source.hostname)
      ? findCoveringPattern(chosen.group, effective)
      : undefined;

  const update = (patch: () => void) => {
    setError(undefined);
    patch();
  };

  const submit = async () => {
    const name = v.safeParse(hostPatternSchema, effective);
    if (!name.success) {
      setError(name.issues[0]?.message ?? "Enter a hostname.");
      return;
    }
    let target: RouteDestination;
    if (chosen) {
      target = { scope: chosen.scope, ip: chosen.group.ip, label: chosen.group.description };
    } else {
      const ip = v.safeParse(hostOverrideGroupSchema.entries.ip, newIp);
      if (!ip.success) {
        setError(ip.issues[0]?.message ?? "Enter a valid IPv4 or IPv6 address.");
        return;
      }
      const label = v.safeParse(hostOverrideGroupSchema.entries.description, newLabel);
      if (!label.success) {
        setError(label.issues[0]?.message ?? "Keep the description short.");
        return;
      }
      target = { scope: newScope, ip: ip.output, label: label.output };
    }
    setError(await onSave(name.output, target, source));
  };

  const options = [
    ...choices.map(({ scope, group }) => ({
      value: destinationKey(scope, group),
      label: `${describeHostOverride(group)} · ${group.ip}${scope === "global" ? " · all tabs" : ""} · ${group.hostnames.length} ${group.hostnames.length === 1 ? "host" : "hosts"}`,
    })),
    { value: NEW_IP, label: "New IP…" },
  ];

  return (
    <form
      data-host-editor
      class="zs-well flex flex-col gap-[var(--zen-space-2)] rounded-[var(--zs-r-lcd)] p-[var(--zen-space-2)]"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onCancel();
        }
      }}
    >
      <div class="flex flex-wrap items-center gap-[var(--zen-space-2)]">
        <input
          ref={hostRef}
          data-kit="input"
          class={cn(fieldClass, "min-w-0 flex-[2_1_10em] font-[family-name:var(--font-mono)]")}
          type="text"
          spellcheck={false}
          aria-label="Hostname"
          placeholder="api.example.com"
          value={hostname}
          onInput={(event) => update(() => setHostname(event.currentTarget.value))}
        />
        <span class="text-zen-faint" aria-hidden="true">
          →
        </span>
        <div class="flex min-w-0 flex-[3_1_12em] items-center gap-[var(--zen-space-1)]">
          {chosen?.scope === "global" && <HostIcon name="globe" class="text-zen-subtle" />}
          <Select
            class="min-w-0 flex-1 [&_select]:w-full [&_select]:min-w-0"
            label="Destination"
            options={options}
            value={destination}
            onChange={(next) => update(() => setDestination(next))}
          />
        </div>
      </div>

      {!chosen && (
        <div class="flex flex-wrap items-end gap-[var(--zen-space-2)]">
          <TextField
            class="min-w-0 flex-[1_1_8em]"
            label="IP address"
            type="text"
            spellcheck={false}
            placeholder="10.0.0.12"
            value={newIp}
            onInput={(event) => update(() => setNewIp(event.currentTarget.value))}
          />
          <TextField
            class="min-w-0 flex-[1_1_8em]"
            label="Label"
            type="text"
            placeholder="Staging"
            value={newLabel}
            onInput={(event) => update(() => setNewLabel(event.currentTarget.value))}
          />
          {allowTabScope && (
            <Segmented
              class="flex-[1_1_9em]"
              label="Where this route applies"
              options={SCOPE_OPTIONS}
              value={newScope}
              onChange={(next) => update(() => setNewScope(next))}
            />
          )}
        </div>
      )}

      {parent && (
        <label class="text-zen-subtle flex cursor-pointer items-center gap-[var(--zen-space-2)] text-[length:var(--zen-text-sm)]">
          <input
            type="checkbox"
            checked={wildcard}
            onChange={(event) => update(() => setWildcard(event.currentTarget.checked))}
          />
          Use <span class="font-[family-name:var(--font-mono)]">{parent}</span> instead
        </label>
      )}

      {covering && (
        <p class="text-zen-faint m-0 text-[length:var(--zen-text-sm)]">
          Already covered by {covering}
        </p>
      )}
      {error && (
        <p class="text-zen-danger m-0 text-[length:var(--zen-text-sm)]" role="alert">
          {error}
        </p>
      )}

      <div class="flex flex-wrap items-center gap-[var(--zen-space-2)]">
        {onDelete && (
          <button
            type="button"
            class={cn(secondaryButtonClass, "text-zen-danger")}
            onClick={onDelete}
          >
            Delete
          </button>
        )}
        <span class="flex-1" />
        <button type="button" class={secondaryButtonClass} onClick={onCancel}>
          Esc
        </button>
        <button type="submit" class={primaryButtonClass} disabled={covering !== undefined}>
          {source ? "Save" : "Add"}
        </button>
      </div>
    </form>
  );
}
