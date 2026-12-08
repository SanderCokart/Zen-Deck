import { useEffect, useRef, useState } from "preact/hooks";
import {
  parseHostOverrideDraft,
  type HostOverrideScope,
} from "@/features/hosts/model/host-override";
import { primaryButtonClass, secondaryButtonClass } from "@/features/hosts/ui/lib/styles";
import type { HostOverrideGroup } from "@/shared/types";
import { cn } from "@browser-deck/ui/cn";
import { Segmented } from "@browser-deck/ui/primitives/Segmented";
import { TextField } from "@browser-deck/ui/primitives/TextField";
import { SCOPE_OPTIONS } from "@/features/hosts/ui/lib/scope-options";

export interface GroupEditorProps {
  group: HostOverrideGroup;
  scope: HostOverrideScope;
  /** Saves; resolves to an error message to show, or nothing when saved. */
  onSave: (group: HostOverrideGroup, scope: HostOverrideScope) => Promise<string | undefined>;
  onDelete: () => void;
  onCancel: () => void;
}

/** Edits a group's label, IP and scope. Changing the scope moves it to the other list. */
export function GroupEditor({ group, scope, onSave, onDelete, onCancel }: GroupEditorProps) {
  const labelRef = useRef<HTMLInputElement>(null);
  const [label, setLabel] = useState(group.description);
  const [ip, setIp] = useState(group.ip);
  const [nextScope, setNextScope] = useState(scope);
  const [error, setError] = useState<string>();

  useEffect(() => {
    labelRef.current?.focus();
  }, []);

  const update = (patch: () => void) => {
    setError(undefined);
    patch();
  };

  const submit = async () => {
    const result = parseHostOverrideDraft({
      id: group.id,
      ip,
      description: label,
      hostnames: group.hostnames.join("\n"),
      enabled: group.enabled,
      scope: nextScope,
    });
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(await onSave(result.group, nextScope));
  };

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
      <div class="flex flex-wrap items-end gap-[var(--zen-space-2)]">
        <TextField
          class="min-w-0 flex-[1.4_1_9em]"
          label="Label"
          ref={labelRef}
          type="text"
          placeholder="Staging"
          value={label}
          onInput={(event) => update(() => setLabel(event.currentTarget.value))}
        />
        <TextField
          class="min-w-0 flex-[1_1_8em]"
          label="IP address"
          type="text"
          spellcheck={false}
          placeholder="10.0.0.12"
          value={ip}
          onInput={(event) => update(() => setIp(event.currentTarget.value))}
        />
      </div>
      <Segmented
        label="Where this group applies"
        options={SCOPE_OPTIONS}
        value={nextScope}
        onChange={(next) => update(() => setNextScope(next))}
      />
      {error && (
        <p class="text-zen-danger m-0 text-[length:var(--zen-text-sm)]" role="alert">
          {error}
        </p>
      )}
      <div class="flex flex-wrap items-center gap-[var(--zen-space-2)]">
        <button
          type="button"
          class={cn(secondaryButtonClass, "text-zen-danger")}
          onClick={onDelete}
        >
          Delete group
        </button>
        <span class="flex-1" />
        <button type="button" class={secondaryButtonClass} onClick={onCancel}>
          Esc
        </button>
        <button type="submit" class={primaryButtonClass}>
          Save
        </button>
      </div>
    </form>
  );
}
