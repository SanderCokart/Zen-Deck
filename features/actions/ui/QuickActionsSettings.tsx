import "@/shared/ui/hardware/field.css";
import {
  addCustomQuickAction,
  reorderCustomQuickActions,
  BUILTIN_QUICK_ACTIONS,
  defaultCommand,
  QUICK_ACTION_COMMAND_LABEL,
  QUICK_ACTION_COMMAND_TYPES,
  removeCustomQuickAction,
  setBuiltinEnabled,
  updateCustomQuickAction,
  type CustomQuickAction,
  type QuickActionCommand,
  type QuickActionCommandType,
  type QuickActionsConfig,
} from "@/features/actions/model/quick-actions";
import { IconPicker } from "@/features/actions/ui/IconPicker";
import { useQuickActions } from "@/features/actions/ui/useQuickActions";
import {
  parseTagDefinitions,
  sameTagDefinitions,
  TAG_DEFINITIONS_STORAGE_KEY,
  type TagDefinition,
} from "@/features/tags/model/tags";
import { settingsKeyClass } from "@/shared/ui/button-styles";
import { FieldText, Module } from "@/shared/ui/primitives/Module";
import { TipHint } from "@/shared/ui/primitives/Tooltip";
import { Select } from "@/shared/ui/primitives/Select";
import { Switch } from "@/shared/ui/primitives/Switch";
import { TextField } from "@/shared/ui/primitives/TextField";
import { useStoredValue } from "@/shared/ui/hooks/useStoredValue";
import { TRAFFIC_LIGHTS } from "@/shared/messaging/protocol";

const COMMAND_OPTIONS = QUICK_ACTION_COMMAND_TYPES.map((value) => ({
  value,
  label: QUICK_ACTION_COMMAND_LABEL[value],
}));

const STATUS_OPTIONS = [
  ...TRAFFIC_LIGHTS.map((value) => ({
    value,
    label: value.charAt(0).toUpperCase() + value.slice(1),
  })),
  { value: "none" as const, label: "Clear" },
];

export function QuickActionsSettings() {
  const stored = useQuickActions();
  const tags = useStoredValue(TAG_DEFINITIONS_STORAGE_KEY, parseTagDefinitions, undefined, {
    label: "tags",
    isEqual: sameTagDefinitions,
  });
  const config = stored.value;

  const write = (next: QuickActionsConfig) => stored.set(next);

  return (
    <Module title="Quick actions" wide>
      <p class="m-0 text-[length:var(--zen-text-sm)] leading-snug text-[var(--zs-ink-3)]">
        Keys on the selected tab. Complexity still has to have the matching feature on, or the key
        stays hidden.
      </p>
      <TipHint card text="The row keys that already exist.">
        <FieldText label="Built-in" />
      </TipHint>
      <div class="zs-mod-two">
        {BUILTIN_QUICK_ACTIONS.map((item) => (
          <Switch
            key={item.id}
            data-testid={`zen-quick-action-${item.id}`}
            checked={config.builtins[item.id]}
            onChange={(enabled) => write(setBuiltinEnabled(config, item.id, enabled))}
          >
            <span class="block font-[family-name:var(--font-title)] leading-tight font-medium">
              {item.label}
            </span>
          </Switch>
        ))}
      </div>
      <TipHint
        card
        text='A key that runs a command. Timer phrases are the same as the timer field: "30 minutes", "tomorrow at 7 am". Tag presets only show on issue and request rows.'
      >
        <FieldText label="Custom" />
      </TipHint>
      <ul class="m-0 flex list-none flex-col gap-[var(--zen-space-4)] p-0">
        {config.custom.map((action, index) => (
          <li key={action.id}>
            <CustomActionFields
              action={action}
              tags={tags.value}
              index={index}
              count={config.custom.length}
              onMove={(to) => write(reorderCustomQuickActions(config, index, to))}
              onChange={(patch) => write(updateCustomQuickAction(config, action.id, patch))}
              onRemove={() => write(removeCustomQuickAction(config, action.id))}
            />
          </li>
        ))}
      </ul>
      <button
        type="button"
        class={settingsKeyClass}
        data-testid="zen-quick-action-add"
        onClick={() => write(addCustomQuickAction(config))}
      >
        Add action
      </button>
    </Module>
  );
}

function CustomActionFields({
  action,
  tags,
  index,
  count,
  onMove,
  onChange,
  onRemove,
}: {
  action: CustomQuickAction;
  tags: readonly TagDefinition[];
  index: number;
  count: number;
  onMove: (to: number) => void;
  onChange: (
    patch: Partial<Pick<CustomQuickAction, "title" | "tooltip" | "iconId">> & {
      command?: QuickActionCommand;
    },
  ) => void;
  onRemove: () => void;
}) {
  const commandType = action.command.type;
  const commandOptions = COMMAND_OPTIONS.map((option) =>
    option.value === "toggleTag" && tags.length === 0 ? { ...option, disabled: true } : option,
  );
  const tagOptions = tags.map((tag) => ({ value: tag.id, label: tag.name }));
  const firstTagId = tags[0]?.id;
  let selectedTagId = firstTagId ?? "";
  if (action.command.type === "toggleTag") {
    const tagId = action.command.tagId;
    if (tagOptions.some((option) => option.value === tagId)) selectedTagId = tagId;
  }
  return (
    <div
      class="zs-tray flex flex-col gap-[var(--zen-space-3)] p-[var(--zen-space-3)]"
      data-testid={`zen-quick-action-custom-${action.id}`}
    >
      <div class="flex flex-wrap items-end gap-[var(--zen-space-3)]">
        <IconPicker value={action.iconId} onChange={(iconId) => onChange({ iconId })} />
        <TextField
          label="Title"
          class="min-w-[calc(var(--zen-font-size)*12)] flex-1"
          value={action.title}
          onInput={(event) => onChange({ title: event.currentTarget.value })}
        />
        <TextField
          label="Tooltip"
          class="min-w-[calc(var(--zen-font-size)*12)] flex-1"
          value={action.tooltip}
          onInput={(event) => onChange({ tooltip: event.currentTarget.value })}
        />
      </div>
      <div class="flex flex-wrap items-end gap-[var(--zen-space-3)]">
        <Select
          label="Command"
          options={commandOptions}
          value={commandType}
          onChange={(next) => {
            if (next === "toggleTag" && firstTagId === undefined) return;
            onChange({
              command: retargetCommand(action.command, next, firstTagId),
            });
          }}
        />
        {action.command.type === "setTimer" && (
          <TextField
            label="When"
            class="min-w-[calc(var(--zen-font-size)*16)] flex-1"
            value={action.command.when}
            placeholder="30 minutes"
            onInput={(event) =>
              onChange({
                command: { type: "setTimer", when: event.currentTarget.value },
              })
            }
          />
        )}
        {action.command.type === "setStatus" && (
          <Select
            label="Status"
            options={STATUS_OPTIONS}
            value={action.command.light}
            onChange={(light) => onChange({ command: { type: "setStatus", light } })}
          />
        )}
        {action.command.type === "toggleTag" && tagOptions.length > 0 && (
          <Select
            label="Tag"
            options={tagOptions}
            value={selectedTagId}
            onChange={(tagId) => onChange({ command: { type: "toggleTag", tagId } })}
          />
        )}
        {action.command.type === "toggleTag" && tagOptions.length === 0 && (
          <p class="m-0 text-[length:var(--zen-text-sm)] leading-snug text-[var(--zs-ink-3)]">
            Create a tag first, then pick it here.
          </p>
        )}
        <button
          type="button"
          class={settingsKeyClass}
          aria-label="Move up"
          data-testid={`zen-quick-action-up-${action.id}`}
          disabled={index === 0}
          onClick={() => onMove(index - 1)}
        >
          Up
        </button>
        <button
          type="button"
          class={settingsKeyClass}
          aria-label="Move down"
          data-testid={`zen-quick-action-down-${action.id}`}
          disabled={index === count - 1}
          onClick={() => onMove(index + 1)}
        >
          Down
        </button>
        <button type="button" class={settingsKeyClass} onClick={onRemove}>
          Remove
        </button>
      </div>
    </div>
  );
}

function retargetCommand(
  current: QuickActionCommand,
  next: QuickActionCommandType,
  tagId?: string,
): QuickActionCommand {
  if (current.type === next) return current;
  return defaultCommand(next, tagId);
}
