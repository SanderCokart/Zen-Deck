import * as v from "valibot";
import type {
  ChromeBridgeCommand,
  ChromeTabSummary,
} from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import type { SpaceInfo } from "@browser-deck/deck/shared/messaging/protocol";

/**
 * Tree patching for Chrome Deck, adapted from Zen Deck's `zen_apply_patch`:
 * nested children inherit space/folder, `id` patches, missing `id` creates,
 * and nothing is deleted. Chrome Deck differences: tabs are addressed by Deck
 * id, folders are flat (a folder nested under a folder lands as a sibling
 * in the same space), and host overrides do not exist (a node asking for
 * them fails explicitly).
 */

export type TabPatchNode = {
  type: "tab";
  /** Deck id from chrome_list_tabs. Omit to create. */
  id?: string;
  name?: string;
  url?: string;
  spaceId?: string;
  folderId?: string;
  essential?: boolean;
  pinned?: boolean;
  /** Zen Deck-only; a node carrying this fails instead of being ignored. */
  hostOverrides?: unknown[];
};

export type FolderPatchNode = {
  type: "folder";
  id?: string;
  name?: string;
  spaceId?: string;
  /** Parent folder. Chrome Deck folders are flat, so this is ignored for placement. */
  folderId?: string;
  /** Section for a new folder: pins by default. */
  pinned?: boolean;
  children?: Array<TabPatchNode | FolderPatchNode>;
};

export type SpacePatchNode = {
  type: "space";
  id?: string;
  name?: string;
  children?: Array<TabPatchNode | FolderPatchNode>;
};

export type PatchTreeNode = SpacePatchNode | TabPatchNode | FolderPatchNode;

export type PatchNodeStatus = "created" | "patched" | "moved" | "failed";

export type PatchNodeResult = {
  path: string;
  type: "space" | "folder" | "tab";
  status: PatchNodeStatus;
  id?: string;
  name?: string;
  error?: string;
};

export type PatchSnapshot = {
  spaces: Pick<SpaceInfo, "id" | "name">[];
  folders: Array<{
    id: string;
    name: string;
    spaceId: string;
    pinned: boolean;
  }>;
  tabs: Array<
    Pick<ChromeTabSummary, "deckId" | "title" | "spaceId" | "folderId" | "essential" | "pinned">
  >;
};

export type PatchRequest = (command: ChromeBridgeCommand) => Promise<unknown>;

type WorkNode = {
  path: string;
  type: "space" | "folder" | "tab";
  inputId?: string;
  name?: string;
  url?: string;
  essential?: boolean;
  pinned?: boolean;
  hasHostOverrides?: boolean;
  folderPinned?: boolean;
  /** Desired space; set from nesting or an explicit detached location. */
  spaceId?: string;
  /** Desired folder. `null` is the space root; omitted means "do not move". */
  folderId?: string | null;
  parent?: WorkNode;
  children: WorkNode[];
  resolvedId?: string;
  status?: PatchNodeStatus;
  error?: string;
};

function isWebUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function inheritedParentFolder(
  inherited: { parent?: WorkNode },
  explicitFolderId?: string,
  spaceId?: string,
): string | null | undefined {
  if (explicitFolderId !== undefined) {
    return explicitFolderId;
  }
  if (inherited.parent?.type === "space") {
    return null;
  }
  if (inherited.parent?.type === "folder") {
    return inherited.parent.inputId;
  }
  if (spaceId) {
    return null;
  }
  return undefined;
}

function walk(
  nodes: PatchTreeNode[],
  inherited: { spaceId?: string; parent?: WorkNode },
  prefix: string,
): WorkNode[] {
  return nodes.map((node, index) => {
    const path = prefix === "" ? String(index) : `${prefix}.${index}`;
    if (node.type === "space") {
      const current: WorkNode = {
        path,
        type: "space",
        inputId: node.id,
        name: node.name,
        spaceId: node.id,
        children: [],
      };
      current.children = walk(node.children ?? [], { spaceId: node.id, parent: current }, path);
      return current;
    }
    if (node.type === "folder") {
      const spaceId = node.spaceId ?? inherited.spaceId;
      const current: WorkNode = {
        path,
        type: "folder",
        inputId: node.id,
        name: node.name,
        spaceId,
        folderId: inheritedParentFolder(inherited, node.folderId, spaceId),
        folderPinned: node.pinned,
        parent: inherited.parent,
        children: [],
      };
      current.children = walk(node.children ?? [], { spaceId, parent: current }, path);
      return current;
    }
    const spaceId = node.spaceId ?? inherited.spaceId;
    return {
      path,
      type: "tab",
      inputId: node.id,
      name: node.name,
      url: node.url,
      essential: node.essential,
      pinned: node.pinned,
      hasHostOverrides: node.hostOverrides !== undefined,
      spaceId,
      folderId: inheritedParentFolder(inherited, node.folderId, spaceId),
      parent: inherited.parent,
      children: [],
    };
  });
}

function flatten(nodes: WorkNode[]): WorkNode[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children)]);
}

function resolveSpaceId(node: WorkNode): string | undefined {
  if (node.type === "space") {
    return node.resolvedId ?? node.spaceId;
  }
  if (node.spaceId) {
    return node.spaceId;
  }
  for (let current = node.parent; current; current = current.parent) {
    if (current.type === "space") {
      return current.resolvedId ?? current.spaceId;
    }
    if (current.spaceId) {
      return current.spaceId;
    }
  }
  return undefined;
}

function resolveFolderId(node: WorkNode): string | null | undefined {
  if (node.type === "space") {
    return undefined;
  }
  if (node.folderId !== undefined) {
    return node.folderId;
  }
  for (let current = node.parent; current; current = current.parent) {
    if (current.type === "folder") {
      return current.resolvedId ?? current.inputId;
    }
    if (current.type === "space") {
      return null;
    }
  }
  return undefined;
}

/** The space of the existing folder a node sits in, for trees that name no space. */
function folderSpaceId(node: WorkNode, snapshot: PatchSnapshot): string | undefined {
  const folderId = resolveFolderId(node);
  return folderId ? snapshot.folders.find((folder) => folder.id === folderId)?.spaceId : undefined;
}

function ancestorIsNew(node: WorkNode): boolean {
  for (let current = node.parent; current; current = current.parent) {
    if (current.inputId === undefined) {
      return true;
    }
  }
  return false;
}

function fail(node: WorkNode, error: string): void {
  node.status = "failed";
  node.error = error;
  for (const child of flatten(node.children)) {
    if (!child.status) {
      child.status = "failed";
      child.error = `Parent at ${node.path} failed.`;
    }
  }
}

function resultOf(node: WorkNode): PatchNodeResult {
  return {
    path: node.path,
    type: node.type,
    status: node.status ?? "patched",
    ...(node.resolvedId !== undefined ? { id: node.resolvedId } : {}),
    ...(node.name !== undefined ? { name: node.name } : {}),
    ...(node.error ? { error: node.error } : {}),
  };
}

function willMoveTab(
  node: WorkNode,
  current: PatchSnapshot["tabs"][number] | undefined,
): boolean {
  if (node.type !== "tab" || node.inputId === undefined) {
    return false;
  }
  if (ancestorIsNew(node)) {
    return true;
  }
  if (!current) {
    return false;
  }
  const spaceId = resolveSpaceId(node);
  const folderId = resolveFolderId(node);
  if (spaceId && current.spaceId !== spaceId) {
    return true;
  }
  if (folderId !== undefined && (current.folderId ?? null) !== folderId) {
    return true;
  }
  return false;
}

/** Whether the tab ends up inside a folder once the patch has run. */
function endsInFolder(node: WorkNode, current: PatchSnapshot["tabs"][number] | undefined): boolean {
  if (typeof node.folderId === "string") {
    return true;
  }
  if (node.folderId === null) {
    return false;
  }
  if (node.parent?.type === "folder") {
    return true;
  }
  if (node.parent?.type === "space") {
    return false;
  }
  return Boolean(current?.folderId);
}

/** The section of the folder the tab ends in: true pinned, false normal, undefined outside a folder. */
function endingFolderPinned(
  node: WorkNode,
  snapshot: PatchSnapshot,
  current?: PatchSnapshot["tabs"][number],
): boolean | undefined {
  const folderId = resolveFolderId(node) ?? current?.folderId;
  if (!folderId) {
    return undefined;
  }
  const existing = snapshot.folders.find((folder) => folder.id === folderId);
  if (existing) {
    return existing.pinned;
  }
  for (let current = node.parent?.type === "folder" ? node.parent : undefined; current; current = current.parent?.type === "folder" ? current.parent : undefined) {
    if (current.inputId === folderId) {
      return current.folderPinned !== false;
    }
  }
  return true;
}

async function moveTabToLocation(node: WorkNode, request: PatchRequest): Promise<void> {
  const deckTabId = node.resolvedId;
  if (!deckTabId) {
    return;
  }
  const folderId = resolveFolderId(node);
  const spaceId = resolveSpaceId(node);
  if (folderId) {
    await request({ type: "moveTabsToFolder", deckTabIds: [deckTabId], folderId });
    return;
  }
  if (folderId === null) {
    await request({ type: "removeTabsFromFolder", deckTabIds: [deckTabId] });
  }
  if (spaceId) {
    await request({ type: "moveTabsToSpace", deckTabIds: [deckTabId], spaceId });
  }
}

/**
 * Walk a PATCH-style tree: nested children inherit space/folder, `id` patches,
 * missing `id` creates. Does not delete. `dryRun` returns the same per-node
 * results without calling the bridge.
 */
export async function applyPatchTree(
  nodes: PatchTreeNode[],
  options: { dryRun?: boolean; snapshot: PatchSnapshot; request: PatchRequest },
): Promise<{ dryRun: boolean; results: PatchNodeResult[] }> {
  const dryRun = options.dryRun === true;
  const { snapshot, request } = options;
  const tree = walk(nodes, {}, "");
  const all = flatten(tree);

  for (const node of all) {
    if (node.status === "failed") {
      continue;
    }
    if (node.hasHostOverrides) {
      fail(node, "Host overrides are Zen Deck-only; Chrome Deck has no per-tab hosts routing.");
      continue;
    }
    if (node.inputId === undefined) {
      if (!node.name?.trim()) {
        fail(
          node,
          node.type === "tab"
            ? "Creating a tab requires a name."
            : `Creating a ${node.type} requires a name.`,
        );
        continue;
      }
      if (node.type === "tab" && (!node.url || !isWebUrl(node.url))) {
        fail(node, "New tabs need a url (http or https).");
        continue;
      }
      if (node.type !== "space" && !resolveSpaceId(node) && !node.parent) {
        fail(node, `Creating a ${node.type} at the root requires spaceId.`);
        continue;
      }
      continue;
    }
    if (node.type === "space") {
      if (!snapshot.spaces.some((space) => space.id === node.inputId)) {
        fail(node, `Space not found: ${String(node.inputId)}.`);
      }
    } else if (node.type === "folder") {
      if (!snapshot.folders.some((folder) => folder.id === node.inputId)) {
        fail(node, `Folder not found: ${String(node.inputId)}.`);
      }
    } else if (!snapshot.tabs.some((tab) => tab.deckId === node.inputId)) {
      fail(node, `Tab not found: ${String(node.inputId)}.`);
    }
  }

  const live = () => all.filter((node) => node.status !== "failed");

  // A tab filed into a pinned folder is a pin; asking to unpin it there cannot be honoured.
  for (const node of live()) {
    if (node.type !== "tab" || node.pinned !== false || node.essential === true) {
      continue;
    }
    const current = snapshot.tabs.find((tab) => tab.deckId === node.inputId);
    if (endsInFolder(node, current) && endingFolderPinned(node, snapshot, current) === true) {
      fail(node, "Tabs in a pinned folder are pins. Place the tab at a space root to unpin it.");
    }
  }

  // 1. Clear essential on tabs that will move, or that the patch unmarks.
  for (const node of live()) {
    if (node.type !== "tab" || typeof node.inputId !== "string") {
      continue;
    }
    const current = snapshot.tabs.find((tab) => tab.deckId === node.inputId);
    const moving = willMoveTab(node, current);
    if (current?.essential && (moving || node.essential === false) && !dryRun) {
      await request({ type: "setEssential", deckTabIds: [node.inputId], essential: false });
    }
  }

  // 2. Create / rename spaces.
  for (const node of live()) {
    if (node.type !== "space") {
      continue;
    }
    try {
      if (node.inputId === undefined) {
        node.status = "created";
        if (dryRun) {
          continue;
        }
        const created = v.parse(
          v.object({ spaceId: v.string() }),
          await request({ type: "createSpace", name: node.name! }),
        );
        node.resolvedId = created.spaceId;
        node.spaceId = created.spaceId;
      } else {
        node.resolvedId = node.inputId;
        node.status = "patched";
        if (node.name && !dryRun) {
          await request({
            type: "renameSpace",
            spaceId: node.inputId,
            name: node.name,
          });
        }
      }
    } catch (error) {
      fail(node, error instanceof Error ? error.message : String(error));
    }
  }

  // 3. Create / rename / move folders, parents before children (pre-order). Folders are flat:
  // a folder nested under a folder lands as a sibling in the same space.
  for (const node of live()) {
    if (node.type !== "folder") {
      continue;
    }
    try {
      const spaceId = resolveSpaceId(node) ?? folderSpaceId(node, snapshot);
      if (node.inputId === undefined) {
        node.status = "created";
        if (dryRun) {
          continue;
        }
        if (!spaceId) {
          fail(node, "Creating a folder requires a space.");
          continue;
        }
        const created = v.parse(
          v.object({ folderId: v.string() }),
          await request({
            type: "createFolder",
            name: node.name!,
            spaceId,
            ...(node.folderPinned !== undefined ? { pinned: node.folderPinned } : {}),
          }),
        );
        node.resolvedId = created.folderId;
      } else {
        const current = snapshot.folders.find((folder) => folder.id === node.inputId);
        const moving = spaceId !== undefined && current !== undefined && current.spaceId !== spaceId;
        node.resolvedId = node.inputId;
        node.status = moving ? "moved" : "patched";
        if (dryRun) {
          continue;
        }
        if (node.name) {
          await request({
            type: "renameFolder",
            folderId: node.inputId,
            name: node.name,
          });
        }
        if (moving && spaceId) {
          await request({ type: "moveFolder", folderId: node.inputId, spaceId });
        }
      }
    } catch (error) {
      fail(node, error instanceof Error ? error.message : String(error));
    }
  }

  // 4. Open / move / rename tabs.
  for (const node of live()) {
    if (node.type !== "tab") {
      continue;
    }
    try {
      const folderId = resolveFolderId(node);
      const spaceId = resolveSpaceId(node) ?? folderSpaceId(node, snapshot);
      if (node.inputId === undefined) {
        node.status = "created";
        if (dryRun) {
          continue;
        }
        if (!spaceId) {
          fail(node, "Creating a tab requires a space.");
          continue;
        }
        const opened = v.parse(
          v.object({ deckTabId: v.string(), chromeTabId: v.nullable(v.number()) }),
          await request({
            type: "openTab",
            url: node.url!,
            spaceId,
            ...(folderId ? { folderId } : {}),
            active: false,
            // Folders pin their tabs themselves; essential tabs are pinned by setEssential.
            pinned: node.pinned === true && !folderId && node.essential !== true,
          }),
        );
        node.resolvedId = opened.deckTabId;
        if (node.name) {
          await request({ type: "renameTab", deckTabId: opened.deckTabId, label: node.name });
        }
      } else {
        const current = snapshot.tabs.find((tab) => tab.deckId === node.inputId);
        const moving = willMoveTab(node, current);
        node.resolvedId = node.inputId;
        node.status = moving ? "moved" : "patched";
        if (dryRun) {
          continue;
        }
        if (node.name !== undefined) {
          await request({ type: "renameTab", deckTabId: node.inputId, label: node.name });
        }
        if (moving) {
          await moveTabToLocation(node, request);
        }
        // Inside a folder the folder's section decides pin or normal.
        const wantsPinChange =
          node.pinned !== undefined &&
          node.essential !== true &&
          !endsInFolder(node, current) &&
          (moving || current?.essential === true || node.pinned !== (current?.pinned === true));
        if (wantsPinChange) {
          await request({
            type: "setPinned",
            deckTabIds: [node.inputId],
            pinned: node.pinned!,
          });
        }
      }
    } catch (error) {
      fail(node, error instanceof Error ? error.message : String(error));
    }
  }

  // 5. Set essential last, after every move.
  for (const node of live()) {
    if (node.type !== "tab" || node.essential !== true || !node.resolvedId) {
      continue;
    }
    if (dryRun) {
      continue;
    }
    try {
      await request({ type: "setEssential", deckTabIds: [node.resolvedId], essential: true });
    } catch (error) {
      fail(node, error instanceof Error ? error.message : String(error));
    }
  }

  // 6. Sibling tab order is the desired order of `children` (best-effort).
  if (!dryRun) {
    const groups = [tree, ...all.map((node) => node.children)];
    for (const siblings of groups) {
      const placed = siblings.filter(
        (node) => node.status !== "failed" && node.resolvedId !== undefined,
      );
      for (let index = 1; index < placed.length; index++) {
        const previous = placed[index - 1]!;
        const current = placed[index]!;
        if (current.type !== "tab" || previous.type !== "tab") {
          continue;
        }
        const currentId = current.resolvedId;
        const previousId = previous.resolvedId;
        if (!currentId || !previousId) {
          continue;
        }
        try {
          await request({
            type: "moveTabAfter",
            deckTabId: currentId,
            targetDeckTabId: previousId,
          });
        } catch {
          // Ordering is best-effort; the node already exists at the right place.
        }
      }
    }
  }

  return { dryRun, results: all.map(resultOf) };
}
