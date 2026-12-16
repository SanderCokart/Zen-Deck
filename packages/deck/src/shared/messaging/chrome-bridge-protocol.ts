import * as v from "valibot";
import { folderInfoSchema, TRAFFIC_LIGHTS, timerRepeatSchema } from "./protocol";
import { BRIDGE_TOKEN_STORAGE_KEY } from "./bridge-protocol";

/**
 * Wire protocol between the Chrome Deck extension and its local MCP server
 * (`apps/chrome-mcp`). The extension dials out to a WebSocket that the MCP
 * server listens on, bound to loopback, and authenticates with the token
 * from settings before it may send commands.
 *
 * Chrome Deck tabs are addressed by Deck id (`deckTabId`), never by Chrome
 * tab id: a Deck tab exists unloaded, in another window, or with no live
 * Chrome tab at all, and Chrome tab ids change across sessions. Zen's
 * bridge (`bridge-protocol.ts`) addresses Zen tabs by browser id instead;
 * the two servers listen on different ports (47652 Zen Deck, 47653
 * Chrome Deck) so both browsers can be driven at once.
 */

export { BRIDGE_TOKEN_STORAGE_KEY };

/** Loopback port the chrome-mcp server listens on (Zen Deck's uses 47652). */
export const CHROME_BRIDGE_PORT = 47653;
export const CHROME_BRIDGE_URL = `ws://127.0.0.1:${CHROME_BRIDGE_PORT}`;

/** Bump when a command is added or changed, so mismatched builds say so. */
export const CHROME_BRIDGE_PROTOCOL_VERSION = 1;

const deckIdSchema = v.pipe(v.string(), v.minLength(1));
const deckIdsSchema = v.pipe(v.array(deckIdSchema), v.minLength(1), v.maxLength(200));
const idSchema = deckIdSchema;
const idsSchema = deckIdsSchema;
const folderNameSchema = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(120));
const spaceNameSchema = folderNameSchema;
// Agents may only open ordinary web pages: no javascript:, file:, about: or extension URLs.
const webUrlSchema = v.pipe(
  v.string(),
  v.trim(),
  v.maxLength(2048),
  v.url(),
  v.check((url) => /^https?:\/\//i.test(url), "Only http and https URLs can be opened."),
);

/**
 * A Deck tab as it crosses the bridge. `deckId` is the address agents use;
 * `chromeTabId` is informational (null while unloaded).
 */
export const chromeTabSummarySchema = v.object({
  deckId: deckIdSchema,
  chromeTabId: v.nullable(v.number()),
  title: v.string(),
  /** The user's own Deck name, when set. */
  name: v.optional(v.string()),
  url: v.string(),
  /** A pin's remembered page, when it differs from the current page. */
  pinnedUrl: v.optional(v.string()),
  /** True while a Chrome tab exists for this Deck tab (in any window). */
  loaded: v.boolean(),
  essential: v.optional(v.boolean()),
  pinned: v.optional(v.boolean()),
  active: v.optional(v.boolean()),
  windowId: v.optional(v.number()),
  spaceId: v.optional(v.nullable(v.string())),
  spaceName: v.optional(v.nullable(v.string())),
  folderId: v.optional(v.nullable(v.string())),
  folderName: v.optional(v.string()),
  folderPath: v.optional(v.array(folderInfoSchema)),
  /** Traffic-light color the user (or an agent) set on the tab. */
  color: v.optional(v.picklist(TRAFFIC_LIGHTS)),
  hasTimer: v.optional(v.boolean()),
  timerEndAt: v.optional(v.number()),
  isTodo: v.optional(v.boolean()),
});

/** One tabless todo as it crosses the bridge. */
export const chromeCustomTodoSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  title: v.pipe(v.string(), v.minLength(1)),
  createdAt: v.number(),
  endAt: v.optional(v.number()),
  status: v.optional(v.picklist(["red", "orange", "green"])),
  repeat: v.optional(timerRepeatSchema),
});

export const chromeTimerSummarySchema = v.object({
  deckId: deckIdSchema,
  chromeTabId: v.nullable(v.number()),
  title: v.string(),
  url: v.string(),
  endAt: v.number(),
  repeat: v.optional(timerRepeatSchema),
});

export const chromeTodoSummarySchema = v.object({
  deckId: deckIdSchema,
  chromeTabId: v.nullable(v.number()),
  title: v.string(),
  url: v.string(),
  status: v.string(),
  spaceName: v.optional(v.nullable(v.string())),
});

export const chromeForgeDetectionSchema = v.object({
  deckId: deckIdSchema,
  chromeTabId: v.number(),
  url: v.string(),
  /** The GitHub or GitLab label the tab gets (or would get). */
  label: v.string(),
  platform: v.picklist(["github", "gitlab"]),
  applied: v.boolean(),
});

export const chromeBridgeCommandSchema = v.variant("type", [
  v.object({ type: v.literal("listSpaces") }),
  v.object({
    type: v.literal("listTabs"),
    spaceId: v.optional(idSchema),
    folderId: v.optional(idSchema),
  }),
  v.object({ type: v.literal("listFolders") }),
  v.object({ type: v.literal("activateTab"), deckTabId: deckIdSchema }),
  v.object({ type: v.literal("closeTabs"), deckTabIds: deckIdsSchema }),
  v.object({ type: v.literal("unloadTabs"), deckTabIds: deckIdsSchema }),
  v.object({ type: v.literal("switchSpace"), spaceId: idSchema }),
  v.object({ type: v.literal("createSpace"), name: spaceNameSchema }),
  v.object({ type: v.literal("renameSpace"), spaceId: idSchema, name: spaceNameSchema }),
  v.object({ type: v.literal("deleteSpace"), spaceIds: idsSchema }),
  v.object({
    type: v.literal("createFolder"),
    name: folderNameSchema,
    spaceId: v.optional(idSchema),
    pinned: v.optional(v.boolean()),
    deckTabIds: v.optional(deckIdsSchema),
  }),
  v.object({ type: v.literal("renameFolder"), folderId: idSchema, name: folderNameSchema }),
  v.object({ type: v.literal("deleteFolder"), folderIds: idsSchema }),
  v.object({ type: v.literal("moveFolder"), folderId: idSchema, spaceId: idSchema }),
  v.object({
    type: v.literal("moveTabsToFolder"),
    deckTabIds: deckIdsSchema,
    folderId: idSchema,
  }),
  v.object({ type: v.literal("removeTabsFromFolder"), deckTabIds: deckIdsSchema }),
  v.object({
    type: v.literal("moveTabsToSpace"),
    deckTabIds: deckIdsSchema,
    spaceId: idSchema,
  }),
  v.object({
    type: v.literal("setEssential"),
    deckTabIds: deckIdsSchema,
    essential: v.boolean(),
  }),
  v.object({ type: v.literal("setPinned"), deckTabIds: deckIdsSchema, pinned: v.boolean() }),
  v.object({
    type: v.literal("renameTab"),
    deckTabId: deckIdSchema,
    // Empty clears the custom name and falls back to the page title.
    label: v.pipe(v.string(), v.maxLength(200)),
  }),
  v.object({
    type: v.literal("moveTabAfter"),
    deckTabId: deckIdSchema,
    targetDeckTabId: deckIdSchema,
  }),
  v.object({
    type: v.literal("openTab"),
    url: webUrlSchema,
    spaceId: v.optional(idSchema),
    folderId: v.optional(idSchema),
    active: v.optional(v.boolean(), false),
    pinned: v.optional(v.boolean(), false),
  }),
  v.object({ type: v.literal("listTimers") }),
  v.object({
    type: v.literal("setTimer"),
    deckTabIds: deckIdsSchema,
    // Same text the timer popup accepts: "30m", "1h 30m", "tomorrow at 9am", or a preset label.
    when: v.optional(v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(100))),
  }),
  v.object({ type: v.literal("clearTimer"), deckTabIds: deckIdsSchema }),
  v.object({ type: v.literal("listTodos") }),
  v.object({
    type: v.literal("setTodo"),
    deckTabIds: deckIdsSchema,
    status: v.picklist(["todo", "done"]),
  }),
  v.object({
    type: v.literal("setStatus"),
    deckTabIds: deckIdsSchema,
    light: v.picklist([...TRAFFIC_LIGHTS, "none"]),
  }),
  v.object({ type: v.literal("listTags") }),
  v.object({ type: v.literal("setTabTags"), deckTabIds: deckIdsSchema, tagIds: v.array(v.string()) }),
  v.object({ type: v.literal("getPinnedUrl"), deckTabId: deckIdSchema }),
  v.object({ type: v.literal("setPinnedUrl"), deckTabId: deckIdSchema, url: webUrlSchema }),
  v.object({ type: v.literal("replacePinnedUrlWithCurrent"), deckTabId: deckIdSchema }),
  v.object({
    type: v.literal("detectForgeTabs"),
    // Empty or missing means every loaded forge tab.
    deckTabIds: v.optional(v.array(deckIdSchema)),
    // Report what would be labelled without renaming anything.
    dryRun: v.optional(v.boolean(), false),
  }),
  v.object({ type: v.literal("listCustomTodos") }),
  v.object({
    type: v.literal("addCustomTodo"),
    title: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(200)),
    when: v.optional(v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(100))),
  }),
  v.object({ type: v.literal("deleteCustomTodo"), ids: idsSchema }),
]);

export const chromeBridgeRequestSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  command: chromeBridgeCommandSchema,
});

export const chromeBridgeHelloSchema = v.object({
  type: v.literal("hello"),
  token: v.string(),
  protocolVersion: v.literal(CHROME_BRIDGE_PROTOCOL_VERSION),
});

export type ChromeBridgeCommand = v.InferOutput<typeof chromeBridgeCommandSchema>;
export type ChromeBridgeCommandType = ChromeBridgeCommand["type"];
export type ChromeBridgeRequest = v.InferOutput<typeof chromeBridgeRequestSchema>;
export type ChromeTabSummary = v.InferOutput<typeof chromeTabSummarySchema>;

export type ChromeBridgeResponse =
  | { id: string; ok: true; result: unknown }
  | { id: string; ok: false; error: string };

export function parseChromeBridgeRequest(value: unknown): ChromeBridgeRequest | undefined {
  const parsed = v.safeParse(chromeBridgeRequestSchema, value);
  return parsed.success ? parsed.output : undefined;
}

export function parseChromeBridgeHello(value: unknown): { token: string } | undefined {
  const parsed = v.safeParse(chromeBridgeHelloSchema, value);
  return parsed.success ? parsed.output : undefined;
}
