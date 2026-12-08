/**
 * Chrome windows stand in for Zen spaces. Chrome has no workspace API and no
 * window title, so unnamed windows are "Window 1", "Window 2", … and a name
 * from `>space` is remembered in storage.local until that window closes.
 */
import type { SpaceInfo } from "@browser-deck/deck/shared/messaging/protocol";
import { searchSnapshot } from "./snapshot";

export const SPACE_NAMES_KEY = "spaceNames";

export type ChromeWindowBits = {
  id?: number;
  focused?: boolean;
  type?: string;
  tabs?: { id?: number }[];
};

export type SpaceNameStore = Record<string, string>;

export type WindowSpaceDeps = {
  listWindows?: () => Promise<ChromeWindowBits[]>;
  updateWindow?: (windowId: number, info: { focused: boolean }) => Promise<unknown>;
  createWindow?: () => Promise<ChromeWindowBits | undefined>;
  moveTabs?: (tabIds: number[], windowId: number) => Promise<unknown>;
  removeTab?: (tabId: number) => Promise<unknown>;
  loadNames?: () => Promise<SpaceNameStore>;
  saveNames?: (names: SpaceNameStore) => Promise<void>;
};

function defaultListWindows(): Promise<ChromeWindowBits[]> {
  return browser.windows.getAll({ windowTypes: ["normal"] });
}

function defaultLoadNames(): Promise<SpaceNameStore> {
  return browser.storage.local.get(SPACE_NAMES_KEY).then((got) => {
    const raw = got[SPACE_NAMES_KEY];
    return raw != null && typeof raw === "object" ? (raw as SpaceNameStore) : {};
  });
}

function defaultSaveNames(names: SpaceNameStore): Promise<void> {
  return browser.storage.local.set({ [SPACE_NAMES_KEY]: names });
}

export function fallbackSpaceName(index: number): string {
  return `Window ${index + 1}`;
}

export function spacesFromWindows(
  windows: ChromeWindowBits[],
  stored: SpaceNameStore = {},
): SpaceInfo[] {
  return windows.flatMap((win, index) => {
    if (win.id == null) return [];
    const id = String(win.id);
    const storedName = stored[id]?.trim();
    return [
      {
        id,
        name: storedName || fallbackSpaceName(index),
        isActive: Boolean(win.focused),
      },
    ];
  });
}

export async function listWindowSpaces(deps: WindowSpaceDeps = {}): Promise<SpaceInfo[]> {
  const listWindows = deps.listWindows ?? defaultListWindows;
  const loadNames = deps.loadNames ?? defaultLoadNames;
  const [windows, stored] = await Promise.all([listWindows(), loadNames()]);
  return spacesFromWindows(windows, stored);
}

export async function switchSpace(spaceId: string, deps: WindowSpaceDeps = {}): Promise<void> {
  const windowId = Number(spaceId);
  if (!Number.isInteger(windowId) || windowId < 0) {
    throw new Error("Could not switch space.");
  }
  const updateWindow = deps.updateWindow ?? ((id, info) => browser.windows.update(id, info));
  await updateWindow(windowId, { focused: true });
}

export async function forgetWindowName(
  windowId: number,
  deps: Pick<WindowSpaceDeps, "loadNames" | "saveNames"> = {},
): Promise<void> {
  const loadNames = deps.loadNames ?? defaultLoadNames;
  const saveNames = deps.saveNames ?? defaultSaveNames;
  const stored = await loadNames();
  const key = String(windowId);
  if (!(key in stored)) return;
  delete stored[key];
  await saveNames(stored);
}

export async function moveTabsToNamedSpace(
  tabIds: number[],
  name: string,
  deps: WindowSpaceDeps = {},
): Promise<void> {
  const cleaned = name.trim();
  if (cleaned === "" || tabIds.length === 0) return;

  const listWindows = deps.listWindows ?? defaultListWindows;
  const loadNames = deps.loadNames ?? defaultLoadNames;
  const saveNames = deps.saveNames ?? defaultSaveNames;
  const createWindow = deps.createWindow ?? (() => browser.windows.create({ focused: true }));
  const moveTabs =
    deps.moveTabs ?? ((ids, windowId) => browser.tabs.move(ids, { windowId, index: -1 }));
  const removeTab = deps.removeTab ?? ((tabId) => browser.tabs.remove(tabId));

  const spaces = spacesFromWindows(await listWindows(), await loadNames());
  const match = spaces.find((space) => space.name.toLowerCase() === cleaned.toLowerCase());

  let windowId: number;
  let leftoverTabId: number | undefined;
  if (match) {
    windowId = Number(match.id);
  } else {
    const created = await createWindow();
    if (created?.id == null) throw new Error("Could not create a window.");
    windowId = created.id;
    leftoverTabId = created.tabs?.[0]?.id;
    const stored = await loadNames();
    stored[String(windowId)] = cleaned;
    await saveNames(stored);
  }

  await moveTabs(tabIds, windowId);
  if (leftoverTabId != null && !tabIds.includes(leftoverTabId)) {
    await removeTab(leftoverTabId).catch(() => undefined);
  }
}

searchSnapshot.provide({
  getSpaces: () => listWindowSpaces(),
});
