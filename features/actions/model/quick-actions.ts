import * as v from "valibot";
import { DEFAULT_ACTION_ICON_ID, isActionIconId } from "@/features/actions/model/icons";
import { isAllowedTimerEnd, parseTimerInput } from "@/features/timers/model/timer";
import { TRAFFIC_LIGHTS, type TrafficLight } from "@/shared/messaging/protocol";

/** storage.local key for row-action toggles and custom keys. Backed up. */
export const QUICK_ACTIONS_STORAGE_KEY = "quickActions";

export const QUICK_ACTION_TITLE_MAX_LENGTH = 40;
export const QUICK_ACTION_TOOLTIP_MAX_LENGTH = 80;
export const QUICK_ACTION_WHEN_MAX_LENGTH = 80;

export const BUILTIN_QUICK_ACTION_IDS = [
  "todo",
  "copyLink",
  "timer",
  "status",
  "tags",
  "reload",
] as const;

export type BuiltinQuickActionId = (typeof BUILTIN_QUICK_ACTION_IDS)[number];

export const BUILTIN_QUICK_ACTIONS: readonly {
  id: BuiltinQuickActionId;
  label: string;
  hint: string;
}[] = [
  { id: "todo", label: "To-do", hint: "Marks the tab as a to-do, or as done." },
  { id: "copyLink", label: "Copy link", hint: "Copies the tab address." },
  { id: "timer", label: "Timer", hint: "Opens the timer form on the row." },
  { id: "status", label: "Status", hint: "Opens the traffic-light menu." },
  { id: "tags", label: "Tags", hint: "Opens the tag menu on issue and request rows." },
  { id: "reload", label: "Reload", hint: "Reloads the tab. Off until you turn it on." },
];

export const QUICK_ACTION_COMMAND_TYPES = [
  "setTimer",
  "openTimer",
  "closeTab",
  "setStatus",
  "toggleTag",
] as const;

export type QuickActionCommandType = (typeof QUICK_ACTION_COMMAND_TYPES)[number];

export const QUICK_ACTION_COMMAND_LABEL: Record<QuickActionCommandType, string> = {
  setTimer: "Set timer",
  openTimer: "Open timer",
  closeTab: "Close tab",
  setStatus: "Set status",
  toggleTag: "Toggle tag",
};

const setTimerCommandSchema = v.object({
  type: v.literal("setTimer"),
  when: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(QUICK_ACTION_WHEN_MAX_LENGTH)),
});

const setStatusCommandSchema = v.object({
  type: v.literal("setStatus"),
  light: v.picklist([...TRAFFIC_LIGHTS, "none"]),
});

const toggleTagCommandSchema = v.object({
  type: v.literal("toggleTag"),
  tagId: v.pipe(v.string(), v.minLength(1)),
});

const quickActionCommandSchema = v.variant("type", [
  setTimerCommandSchema,
  v.object({ type: v.literal("openTimer") }),
  v.object({ type: v.literal("closeTab") }),
  setStatusCommandSchema,
  toggleTagCommandSchema,
]);

export type QuickActionCommand = v.InferOutput<typeof quickActionCommandSchema>;

const customQuickActionSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  title: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(QUICK_ACTION_TITLE_MAX_LENGTH)),
  tooltip: v.fallback(
    v.pipe(v.string(), v.trim(), v.maxLength(QUICK_ACTION_TOOLTIP_MAX_LENGTH)),
    "",
  ),
  iconId: v.pipe(v.string(), v.minLength(1)),
  command: quickActionCommandSchema,
});

export type CustomQuickAction = v.InferOutput<typeof customQuickActionSchema>;

const DEFAULT_BUILTIN_TOGGLES = {
  todo: true,
  copyLink: true,
  timer: true,
  status: true,
  tags: true,
  reload: false,
};

const builtinsSchema = v.object({
  todo: v.fallback(v.boolean(), DEFAULT_BUILTIN_TOGGLES.todo),
  copyLink: v.fallback(v.boolean(), DEFAULT_BUILTIN_TOGGLES.copyLink),
  timer: v.fallback(v.boolean(), DEFAULT_BUILTIN_TOGGLES.timer),
  status: v.fallback(v.boolean(), DEFAULT_BUILTIN_TOGGLES.status),
  tags: v.fallback(v.boolean(), DEFAULT_BUILTIN_TOGGLES.tags),
  reload: v.fallback(v.boolean(), DEFAULT_BUILTIN_TOGGLES.reload),
});

export type BuiltinQuickActionToggles = v.InferOutput<typeof builtinsSchema>;

const quickActionsConfigSchema = v.object({
  builtins: v.fallback(builtinsSchema, DEFAULT_BUILTIN_TOGGLES),
  custom: v.fallback(v.array(v.unknown()), []),
});

export type QuickActionsConfig = {
  builtins: BuiltinQuickActionToggles;
  custom: CustomQuickAction[];
};

export const DEFAULT_QUICK_ACTIONS: QuickActionsConfig = {
  builtins: DEFAULT_BUILTIN_TOGGLES,
  custom: [],
};

export type TabActionCapabilityFlags = {
  todos?: boolean;
  copyLink?: boolean;
  timers?: boolean;
  statusColors?: boolean;
  tags?: boolean;
  reload?: boolean;
};

/** Missing keys stay on, matching TabActions. */
export function parseQuickActions(value: unknown): QuickActionsConfig {
  const parsed = v.safeParse(quickActionsConfigSchema, value);
  if (!parsed.success) return { ...DEFAULT_QUICK_ACTIONS, custom: [] };
  const ids = new Set<string>();
  const custom: CustomQuickAction[] = [];
  for (const entry of parsed.output.custom) {
    const action = v.safeParse(customQuickActionSchema, entry);
    if (!action.success) continue;
    if (ids.has(action.output.id)) continue;
    ids.add(action.output.id);
    custom.push({
      ...action.output,
      iconId: isActionIconId(action.output.iconId) ? action.output.iconId : DEFAULT_ACTION_ICON_ID,
    });
  }
  return { builtins: parsed.output.builtins, custom };
}

export function sameQuickActions(a: QuickActionsConfig, b: QuickActionsConfig): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function setBuiltinEnabled(
  config: QuickActionsConfig,
  id: BuiltinQuickActionId,
  enabled: boolean,
): QuickActionsConfig {
  return { ...config, builtins: { ...config.builtins, [id]: enabled } };
}

export function builtinActionVisible(
  config: QuickActionsConfig,
  id: BuiltinQuickActionId,
  flags: TabActionCapabilityFlags,
): boolean {
  if (!config.builtins[id]) return false;
  switch (id) {
    case "todo":
      return flags.todos !== false;
    case "copyLink":
      return flags.copyLink !== false;
    case "timer":
      return flags.timers !== false;
    case "status":
      return flags.statusColors !== false;
    case "tags":
      return flags.tags !== false;
    case "reload":
      return flags.reload !== false;
  }
}

export function commandCapability(
  command: QuickActionCommand,
): keyof TabActionCapabilityFlags | undefined {
  switch (command.type) {
    case "setTimer":
    case "openTimer":
      return "timers";
    case "setStatus":
      return "statusColors";
    case "toggleTag":
      return "tags";
    case "closeTab":
      return undefined;
  }
}

export function commandAvailable(
  command: QuickActionCommand,
  flags: TabActionCapabilityFlags,
): boolean {
  const key = commandCapability(command);
  return key === undefined || flags[key] !== false;
}

export function visibleCustomActions(
  config: QuickActionsConfig,
  flags: TabActionCapabilityFlags,
  tagIds?: ReadonlySet<string>,
): CustomQuickAction[] {
  return config.custom.filter((action) => {
    if (!commandAvailable(action.command, flags)) return false;
    if (action.command.type === "toggleTag") {
      return tagIds === undefined || tagIds.has(action.command.tagId);
    }
    return true;
  });
}

export type QuickActionEffect =
  | { type: "setTimer"; endAt: number }
  | { type: "invalidTimer" }
  | { type: "openTimer" }
  | { type: "closeTab" }
  | { type: "setStatus"; light: TrafficLight | "none" }
  | { type: "toggleTag"; tagId: string };

/** Turns a stored command into the effect the tab row should run. */
export function resolveQuickAction(
  command: QuickActionCommand,
  now = new Date(),
): QuickActionEffect {
  switch (command.type) {
    case "setTimer": {
      const endAt = parseTimerInput(command.when, now);
      if (endAt === null || !isAllowedTimerEnd(endAt, now.getTime())) {
        return { type: "invalidTimer" };
      }
      return { type: "setTimer", endAt };
    }
    case "setStatus":
      return { type: "setStatus", light: command.light };
    case "toggleTag":
      return { type: "toggleTag", tagId: command.tagId };
    case "openTimer":
    case "closeTab":
      return { type: command.type };
  }
}

function collapseWhitespace(text: string, maxLength: number): string {
  return text.trim().replace(/\s+/g, " ").slice(0, maxLength);
}

export function cleanQuickActionTitle(title: string): string {
  return collapseWhitespace(title, QUICK_ACTION_TITLE_MAX_LENGTH).trim();
}

export function cleanQuickActionTooltip(tooltip: string): string {
  return collapseWhitespace(tooltip, QUICK_ACTION_TOOLTIP_MAX_LENGTH);
}

export function cleanQuickActionWhen(when: string): string {
  return collapseWhitespace(when, QUICK_ACTION_WHEN_MAX_LENGTH);
}

export function createCustomQuickAction(
  makeId: () => string = () => crypto.randomUUID(),
): CustomQuickAction {
  return {
    id: makeId(),
    title: "30 minutes",
    tooltip: "Set a 30 minute timer",
    iconId: DEFAULT_ACTION_ICON_ID,
    command: { type: "setTimer", when: "30 minutes" },
  };
}

export function addCustomQuickAction(config: QuickActionsConfig): QuickActionsConfig {
  return { ...config, custom: [...config.custom, createCustomQuickAction()] };
}

export function updateCustomQuickAction(
  config: QuickActionsConfig,
  id: string,
  patch: Partial<Pick<CustomQuickAction, "title" | "tooltip" | "iconId">> & {
    command?: QuickActionCommand;
  },
): QuickActionsConfig {
  return {
    ...config,
    custom: config.custom.map((action) => {
      if (action.id !== id) return action;
      const title =
        patch.title === undefined
          ? action.title
          : cleanQuickActionTitle(patch.title) || action.title;
      const tooltip =
        patch.tooltip === undefined ? action.tooltip : cleanQuickActionTooltip(patch.tooltip);
      const iconId =
        patch.iconId !== undefined && isActionIconId(patch.iconId) ? patch.iconId : action.iconId;
      const command = patch.command ?? action.command;
      const nextCommand =
        command.type === "setTimer"
          ? {
              type: "setTimer" as const,
              when:
                cleanQuickActionWhen(command.when) ||
                (action.command.type === "setTimer" ? action.command.when : "30 minutes"),
            }
          : command;
      return { ...action, title, tooltip, iconId, command: nextCommand };
    }),
  };
}

export function removeCustomQuickAction(
  config: QuickActionsConfig,
  id: string,
): QuickActionsConfig {
  return { ...config, custom: config.custom.filter((action) => action.id !== id) };
}

/** Moves the custom key at `from` to `to`. Out-of-range indexes leave the list as it is. */
export function reorderCustomQuickActions(
  config: QuickActionsConfig,
  from: number,
  to: number,
): QuickActionsConfig {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= config.custom.length ||
    to >= config.custom.length
  ) {
    return config;
  }
  const custom = [...config.custom];
  const [item] = custom.splice(from, 1);
  if (item === undefined) return config;
  custom.splice(to, 0, item);
  return { ...config, custom };
}

export function defaultCommand(type: QuickActionCommandType, tagId?: string): QuickActionCommand {
  switch (type) {
    case "setTimer":
      return { type: "setTimer", when: "30 minutes" };
    case "setStatus":
      return { type: "setStatus", light: "green" };
    case "toggleTag":
      return { type: "toggleTag", tagId: tagId ?? "" };
    default:
      return { type };
  }
}
