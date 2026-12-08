import { useMemo, useState } from "preact/hooks";
import type { HostOverrideScope } from "@/features/hosts/model/host-override";
import {
  countImportable,
  parseHostsFile,
  planHostsImport,
  type HostsImportItem,
} from "@/features/hosts/model/hosts-file";
import { HostIcon, type HostIconName } from "@/features/hosts/ui/components/HostIcon";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/features/hosts/ui/lib/styles";
import type { HostOverrideGroup } from "@/shared/types";
import { cn } from "@browser-deck/ui/cn";
import { Segmented } from "@browser-deck/ui/primitives/Segmented";
import { SCOPE_OPTIONS } from "@/features/hosts/ui/lib/scope-options";

/** The icon and wording one preview row shows for its status. */
function describeImportItem(item: HostsImportItem): {
  icon: HostIconName;
  text: string;
  bad: boolean;
} {
  switch (item.status) {
    case "add":
      return { icon: "plus", text: `add to ${item.groupName}`, bad: false };
    case "new-group":
      return {
        icon: "plus",
        text: `new group ${item.label ? `"${item.label}" · ` : ""}${item.ip}`,
        bad: false,
      };
    case "already":
      return { icon: "check", text: "already routed", bad: false };
    case "conflict":
      return { icon: "triangle-alert", text: item.message ?? "conflicts", bad: true };
    case "skipped":
      return { icon: "minus", text: "skipped", bad: false };
    case "invalid":
      return {
        icon: "circle-x",
        text: `${item.message ?? "invalid"} (line ${item.line})`,
        bad: true,
      };
  }
}

export interface HostsImportPanelProps {
  tabGroups: readonly HostOverrideGroup[];
  globalGroups: readonly HostOverrideGroup[];
  /** Saves the pasted routes into one list; resolves to an error message, or nothing when saved. */
  onImport: (scope: HostOverrideScope, plan: HostsImportItem[]) => Promise<string | undefined>;
  onCancel: () => void;
}

/** Pastes hosts file text and previews, per hostname, what importing it would do. */
export function HostsImportPanel({
  tabGroups,
  globalGroups,
  onImport,
  onCancel,
}: HostsImportPanelProps) {
  const [text, setText] = useState("");
  const [scope, setScope] = useState<HostOverrideScope>("tab");
  const [error, setError] = useState<string>();
  const parsed = useMemo(() => parseHostsFile(text), [text]);
  const plan = useMemo(
    () => planHostsImport(scope === "global" ? globalGroups : tabGroups, parsed),
    [parsed, scope, tabGroups, globalGroups],
  );
  const importable = countImportable(plan);

  const submit = async () => {
    if (importable === 0) {
      setError("Nothing to add yet. Paste lines like “10.0.0.12 app.example.com”.");
      return;
    }
    setError(await onImport(scope, plan));
  };

  return (
    <form
      data-host-editor
      class="flex flex-col gap-[var(--zen-space-2)]"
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
      <textarea
        data-kit="input"
        class={cn(
          fieldClass,
          "h-auto min-h-[calc(var(--zen-font-size)*8)] py-[var(--zen-space-1)] font-[family-name:var(--font-mono)] text-[length:var(--zen-text-sm)]",
        )}
        spellcheck={false}
        aria-label="Hosts file text"
        placeholder={"# Staging\n10.0.0.12 app.example.com api.example.com"}
        value={text}
        ref={(element) => element?.focus()}
        onInput={(event) => {
          setError(undefined);
          setText(event.currentTarget.value);
        }}
      />
      {plan.length > 0 && (
        <ul class="m-0 flex list-none flex-col gap-[var(--zen-space-1)] p-0 text-[length:var(--zen-text-sm)]">
          {plan.map((item) => {
            const { icon, text: status, bad } = describeImportItem(item);
            return (
              <li
                key={`${item.line}:${item.hostname}`}
                class="flex min-w-0 items-center gap-[var(--zen-space-2)]"
              >
                <HostIcon name={icon} class={bad ? "text-amber-500" : "text-zen-subtle"} />
                <span class="text-zen-subtle min-w-0 truncate font-[family-name:var(--font-mono)]">
                  {item.hostname}
                </span>
                <span class={cn("ml-auto shrink-0", bad ? "text-amber-500" : "text-zen-faint")}>
                  {status}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Segmented
        label="Where these routes apply"
        options={SCOPE_OPTIONS}
        value={scope}
        onChange={(next) => {
          setError(undefined);
          setScope(next);
        }}
      />
      {error && (
        <p class="text-zen-danger m-0 text-[length:var(--zen-text-sm)]" role="alert">
          {error}
        </p>
      )}
      <div class="flex flex-wrap justify-end gap-[var(--zen-space-2)]">
        <button type="button" class={secondaryButtonClass} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" class={primaryButtonClass}>
          Add {importable} {importable === 1 ? "route" : "routes"}
        </button>
      </div>
    </form>
  );
}
