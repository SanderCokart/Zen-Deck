import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import {
  sendExtensionMessage,
  subscribeToSnapshotChanged,
} from "@browser-deck/deck/shared/messaging/client";
import type {
  ChromeDeckSpace,
  OverlayFolderInfo,
  TabInfo,
} from "@browser-deck/deck/shared/messaging/protocol";
import { EditPinnedUrlDialog } from "@browser-deck/deck/features/search/ui/components/EditPinnedUrlDialog";
import { TextPromptDialog } from "@browser-deck/deck/features/search/ui/components/TextPromptDialog";
import { useResolvedTheme } from "@browser-deck/ui/theme";
import { rowTitle, sidebarSections, type SidebarSections } from "../model/sections";
import { dropPlan, type DropTarget } from "../model/drop";

const warn = (what: string) => (error: unknown) => console.warn(`[chrome-deck] ${what}`, error);

type Menu =
  | { kind: "tab"; tab: TabInfo; x: number; y: number }
  | { kind: "folder"; folder: OverlayFolderInfo; x: number; y: number };

type Prompt =
  | { kind: "pinnedUrl"; tab: TabInfo; value: string }
  | { kind: "newFolder"; tab?: TabInfo; value: string }
  | { kind: "renameFolder"; folder: OverlayFolderInfo; value: string };

/**
 * The side panel: Deck's tab list for this window, as Zen's sidebar shows it.
 * Essentials, then the space's pins and folders, a divider, then normal
 * tabs. Unloaded tabs stay listed, dimmed. Nothing else: no search, issues
 * or timers (those are Alt+F's).
 */
export function TabSidebar() {
  const theme = useResolvedTheme("system");
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [folders, setFolders] = useState<OverlayFolderInfo[]>([]);
  const [spaces, setSpaces] = useState<ChromeDeckSpace[]>([]);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<DropTarget | null>(null);

  const refresh = useCallback(async () => {
    const [nextTabs, nextFolders, nextSpaces] = await Promise.all([
      sendExtensionMessage({ type: "getTabs" }),
      sendExtensionMessage({ type: "getFolders" }),
      sendExtensionMessage({ type: "listChromeDeckSpaces" }).catch(() => [] as ChromeDeckSpace[]),
    ]);
    setTabs(nextTabs);
    setFolders(nextFolders);
    setSpaces(nextSpaces);
  }, []);

  useEffect(() => {
    void refresh().catch(warn("could not read the tab list"));
    return subscribeToSnapshotChanged(() => void refresh().catch(warn("could not read the tab list")));
  }, [refresh]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("pointerdown", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);

  const sections = sidebarSections(tabs, folders);
  const activeSpace = spaces.find((space) => space.active);

  const open = (tab: TabInfo) => {
    void sendExtensionMessage({
      type: "switchTab",
      ...(tab.domId ? { domId: tab.domId } : {}),
      ...(tab.id != null ? { tabId: tab.id } : {}),
    }).catch(warn("could not open the tab"));
  };
  const close = (tab: TabInfo) => {
    if (tab.domId) {
      void sendExtensionMessage({ type: "closeDeckTabs", ids: [tab.domId] }).catch(warn("could not close"));
    } else if (tab.id != null) {
      void sendExtensionMessage({ type: "closeTab", tabId: tab.id }).catch(warn("could not close"));
    }
  };
  const newTab = () => {
    void browser.windows
      .getCurrent()
      .then((window) => browser.tabs.create({ windowId: window.id, active: true }))
      .catch(warn("could not open a New Tab"));
  };

  const drop = (target: DropTarget) => {
    const id = dragging;
    setDragging(null);
    setOver(null);
    if (id) place(id, target);
  };

  const place = (id: string, target: DropTarget) => {
    const plan = dropPlan(sections, id, target);
    if (!plan) return;
    if (plan.kind === "folder") {
      void sendExtensionMessage({ type: "moveDeckTabsToFolder", ids: [id], folderId: plan.folderId }).catch(
        warn("could not move to the folder"),
      );
    } else {
      void sendExtensionMessage({ type: "arrangeDeckTabs", pinned: plan.pinned, normal: plan.normal }).catch(
        warn("could not move the tab"),
      );
    }
  };

  const dragProps = (target: DropTarget) => ({
    onDragOver: (event: DragEvent) => {
      if (!dragging) return;
      event.preventDefault();
      // The innermost target wins; lists behind a row must not take it too.
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      if (!sameTarget(over, target)) setOver(target);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      drop(target);
    },
  });

  const row = (tab: TabInfo, place: "pinned" | "normal" | "folder") => {
    const id = tab.domId ?? `chrome:${tab.id}`;
    const target: DropTarget = { kind: "before", id };
    const loaded = tab.loaded !== false;
    // A pin's × unloads it (or goes back to its pinned URL); only loaded pins have one.
    const canClose = place === "normal" || loaded;
    return (
      <li
        key={id}
        class="cd-row"
        data-active={tab.active || undefined}
        data-unloaded={!loaded || undefined}
        data-drop={sameTarget(over, target) || undefined}
        data-dragging={dragging === tab.domId || undefined}
        draggable={Boolean(tab.domId)}
        title={tab.url}
        onClick={() => open(tab)}
        onAuxClick={(event) => {
          if (event.button === 1) close(tab);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          setMenu({ kind: "tab", tab, x: event.clientX, y: event.clientY });
        }}
        onDragStart={(event) => {
          if (!tab.domId) return;
          event.dataTransfer?.setData("text/plain", tab.url);
          setDragging(tab.domId);
        }}
        onDragEnd={() => {
          setDragging(null);
          setOver(null);
        }}
        {...dragProps(target)}
      >
        <Favicon tab={tab} />
        <span class="cd-title">{rowTitle(tab)}</span>
        {canClose && (
          <button
            type="button"
            class="cd-close"
            aria-label={place === "normal" ? "Close tab" : "Unload tab"}
            onClick={(event) => {
              event.stopPropagation();
              close(tab);
            }}
          >
            <CloseIcon />
          </button>
        )}
      </li>
    );
  };

  return (
    <div class="cd-sidebar" data-zen-ui="" data-theme={theme}>
      <div class="cd-scroll">
        {sections.essentials.length > 0 && (
          <ul class="cd-essentials">
            {sections.essentials.map((tab) => (
              <li
                key={tab.domId ?? tab.id}
                class="cd-essential"
                data-active={tab.active || undefined}
                data-unloaded={tab.loaded === false || undefined}
                title={rowTitle(tab)}
                onClick={() => open(tab)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setMenu({ kind: "tab", tab, x: event.clientX, y: event.clientY });
                }}
              >
                <Favicon tab={tab} />
              </li>
            ))}
          </ul>
        )}

        {activeSpace && <div class="cd-space-name">{activeSpace.name || "Space"}</div>}

        <ul class="cd-list" {...dragProps({ kind: "pinnedEnd" })}>
          {sections.pinned.map((tab) => row(tab, "pinned"))}
          {sections.folders.map(({ folder, tabs: inFolder }) => {
            const shown = folder.collapsed ? inFolder.filter((tab) => tab.active) : inFolder;
            const target: DropTarget = { kind: "folder", folderId: folder.id };
            return (
              <li key={folder.id} class="cd-folder" data-open={!folder.collapsed || undefined}>
                <div
                  class="cd-folder-head"
                  data-drop={sameTarget(over, target) || undefined}
                  onClick={() =>
                    void sendExtensionMessage({ type: "toggleDeckFolder", folderId: folder.id }).catch(
                      warn("could not toggle the folder"),
                    )
                  }
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setMenu({ kind: "folder", folder, x: event.clientX, y: event.clientY });
                  }}
                  {...dragProps(target)}
                >
                  <FolderIcon open={!folder.collapsed} />
                  <span class="cd-title">{folder.name}</span>
                  {folder.collapsed && inFolder.length > 0 && <span class="cd-count">{inFolder.length}</span>}
                </div>
                {shown.length > 0 && <ul class="cd-list cd-folder-kids">{shown.map((tab) => row(tab, "folder"))}</ul>}
              </li>
            );
          })}
        </ul>

        <div
          class="cd-divider"
          data-drop={sameTarget(over, { kind: "normalStart" }) || undefined}
          role="separator"
          {...dragProps({ kind: "normalStart" })}
        />

        <button type="button" class="cd-row cd-new-tab" onClick={newTab}>
          <PlusIcon />
          <span class="cd-title">New Tab</span>
        </button>

        <ul class="cd-list cd-normal" {...dragProps({ kind: "normalEnd" })}>
          {sections.normal.map((tab) => row(tab, "normal"))}
        </ul>
        {/* The empty space below the list takes drops too. */}
        <div class="cd-tail" {...dragProps({ kind: "normalEnd" })} />
      </div>

      {spaces.length > 1 && (
        <nav class="cd-spaces" aria-label="Spaces">
          {spaces.map((space) => (
            <button
              key={space.id}
              type="button"
              class="cd-space"
              data-active={space.active || undefined}
              title={space.name}
              onClick={() =>
                void sendExtensionMessage({ type: "switchChromeDeckSpace", spaceId: space.id, mode: "pin" }).catch(
                  warn("could not switch space"),
                )
              }
            >
              {(space.name || "?").slice(0, 1).toUpperCase()}
            </button>
          ))}
        </nav>
      )}

      {menu?.kind === "tab" && (
        <TabMenu
          menu={menu}
          folders={folders}
          onDone={() => setMenu(null)}
          onClose={close}
          onEditPinnedUrl={(tab) => {
            setPrompt({ kind: "pinnedUrl", tab, value: tab.url });
            void sendExtensionMessage({
              type: "getPinnedUrl",
              ...(tab.id != null ? { tabId: tab.id } : {}),
              ...(tab.domId ? { deckTabId: tab.domId } : {}),
            })
              .then((url) =>
                setPrompt((current) =>
                  current?.kind === "pinnedUrl" && current.tab === tab && url ? { ...current, value: url } : current,
                ),
              )
              .catch(warn("could not read the pinned URL"));
          }}
          onNewFolder={(tab) => setPrompt({ kind: "newFolder", tab, value: "" })}
          onArrange={place}
        />
      )}
      {menu?.kind === "folder" && (
        <FolderMenu
          menu={menu}
          onDone={() => setMenu(null)}
          onRename={(folder) => setPrompt({ kind: "renameFolder", folder, value: folder.name })}
        />
      )}

      {prompt?.kind === "pinnedUrl" && (
        <EditPinnedUrlDialog
          value={prompt.value}
          error={null}
          onChange={(value) => setPrompt({ ...prompt, value })}
          onCancel={() => setPrompt(null)}
          onSubmit={(url) => {
            const tab = prompt.tab;
            setPrompt(null);
            if (!url) return;
            void sendExtensionMessage({
              type: "setPinnedUrl",
              url,
              ...(tab.id != null ? { tabId: tab.id } : {}),
              ...(tab.domId ? { deckTabId: tab.domId } : {}),
            }).catch(warn("could not set the pinned URL"));
          }}
        />
      )}
      {(prompt?.kind === "newFolder" || prompt?.kind === "renameFolder") && (
        <TextPromptDialog
          title={prompt.kind === "newFolder" ? "New folder" : "Rename folder"}
          fieldLabel="Name"
          value={prompt.value}
          error={null}
          onChange={(value) => setPrompt({ ...prompt, value })}
          onCancel={() => setPrompt(null)}
          onSubmit={(raw) => {
            const name = raw.trim().replace(/\s+/g, " ");
            const current = prompt;
            setPrompt(null);
            if (!name) return;
            if (current.kind === "renameFolder") {
              void sendExtensionMessage({ type: "renameDeckFolder", id: current.folder.id, name }).catch(
                warn("could not rename the folder"),
              );
              return;
            }
            void sendExtensionMessage({ type: "createDeckFolder", name })
              .then((created) => {
                const domId = current.tab?.domId;
                if (created?.id && domId) {
                  return sendExtensionMessage({
                    type: "moveDeckTabsToFolder",
                    ids: [domId],
                    folderId: created.id,
                  });
                }
              })
              .catch(warn("could not create the folder"));
          }}
        />
      )}
    </div>
  );
}

function sameTarget(a: DropTarget | null, b: DropTarget): boolean {
  return a != null && JSON.stringify(a) === JSON.stringify(b);
}

function TabMenu({
  menu,
  folders,
  onDone,
  onClose,
  onEditPinnedUrl,
  onNewFolder,
  onArrange,
}: {
  menu: Extract<Menu, { kind: "tab" }>;
  folders: OverlayFolderInfo[];
  onDone: () => void;
  onClose: (tab: TabInfo) => void;
  onEditPinnedUrl: (tab: TabInfo) => void;
  onNewFolder: (tab: TabInfo) => void;
  onArrange: (domId: string, target: DropTarget) => void;
}) {
  const { tab } = menu;
  const domId = tab.domId;
  const loaded = tab.loaded !== false && tab.id != null;
  const act = (run: () => unknown) => () => {
    onDone();
    void Promise.resolve(run()).catch(warn("menu action failed"));
  };
  const ids = domId ? [domId] : [];
  return (
    <MenuBox x={menu.x} y={menu.y}>
      {domId && !tab.essential && (
        <Item
          onClick={act(() => sendExtensionMessage({ type: "setDeckTabsPinned", ids, pinned: !tab.pinned }))}
        >
          {tab.pinned ? "Unpin" : "Pin"}
        </Item>
      )}
      {domId && loaded && (
        <Item onClick={act(() => sendExtensionMessage({ type: "sleepTabs", tabIds: [tab.id!] }))}>Unload</Item>
      )}
      {domId && (tab.pinned || tab.essential) && (
        <>
          <Separator />
          <Item onClick={act(() => onEditPinnedUrl(tab))}>Edit pinned URL</Item>
          <Item
            onClick={act(() =>
              sendExtensionMessage({
                type: "replacePinnedUrlWithCurrent",
                deckTabId: domId,
                ...(tab.id != null ? { tabId: tab.id } : {}),
              }),
            )}
          >
            Replace pinned URL with current
          </Item>
        </>
      )}
      {domId && !tab.essential && (
        <>
          <Separator />
          {folders
            .filter((folder) => folder.id !== tab.folderId)
            .map((folder) => (
              <Item
                key={folder.id}
                onClick={act(() =>
                  sendExtensionMessage({ type: "moveDeckTabsToFolder", ids, folderId: folder.id }),
                )}
              >
                Move to {folder.name}
              </Item>
            ))}
          {tab.folderId && (
            <Item onClick={act(() => onArrange(domId, { kind: "pinnedEnd" }))}>
              Remove from folder
            </Item>
          )}
          <Item onClick={act(() => onNewFolder(tab))}>New folder…</Item>
        </>
      )}
      <Separator />
      <Item onClick={act(() => navigator.clipboard.writeText(tab.url))}>Copy link</Item>
      <Item onClick={act(() => onClose(tab))}>
        {tab.pinned || tab.essential ? (loaded ? "Unload" : "Reset") : "Close tab"}
      </Item>
    </MenuBox>
  );
}

function FolderMenu({
  menu,
  onDone,
  onRename,
}: {
  menu: Extract<Menu, { kind: "folder" }>;
  onDone: () => void;
  onRename: (folder: OverlayFolderInfo) => void;
}) {
  const act = (run: () => unknown) => () => {
    onDone();
    void Promise.resolve(run()).catch(warn("menu action failed"));
  };
  return (
    <MenuBox x={menu.x} y={menu.y}>
      <Item onClick={act(() => onRename(menu.folder))}>Rename…</Item>
      <Item
        onClick={act(() => sendExtensionMessage({ type: "deleteDeckFolder", id: menu.folder.id }))}
      >
        Delete folder (keeps its tabs)
      </Item>
    </MenuBox>
  );
}

function MenuBox({ x, y, children }: { x: number; y: number; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: x, top: y });
  useEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    setPlace({
      left: Math.max(4, Math.min(x, window.innerWidth - box.width - 4)),
      top: Math.max(4, Math.min(y, window.innerHeight - box.height - 4)),
    });
  }, [x, y]);
  return (
    <div
      ref={ref}
      class="zs-menu zs-hardware-menu cd-menu"
      style={{ left: `${place.left}px`, top: `${place.top}px` }}
      role="menu"
      onPointerDown={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}

function Item({ onClick, children }: { onClick: () => void; children: ComponentChildren }) {
  return (
    <button type="button" class="zs-hardware-menu-item w-full" role="menuitem" onClick={onClick}>
      {children}
    </button>
  );
}

function Separator() {
  return <div class="zs-hardware-menu-separator" role="separator" />;
}

function Favicon({ tab }: { tab: TabInfo }) {
  const [broken, setBroken] = useState(false);
  const src = tab.favIconUrl && !broken ? tab.favIconUrl : undefined;
  return src ? (
    <img class="cd-favicon" src={src} alt="" onError={() => setBroken(true)} />
  ) : (
    <span class="cd-favicon cd-favicon-blank" aria-hidden="true">
      {(rowTitle(tab).replace(/^https?:\/\/(www\.)?/, "") || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg class="cd-favicon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function FolderIcon({ open }: { open: boolean }) {
  return (
    <svg class="cd-favicon" viewBox="0 0 24 24" aria-hidden="true">
      {open ? (
        <path d="M3 7h6l2 2h10v9H3zM3 11h18" />
      ) : (
        <path d="M3 6h6l2 2h10v10H3z" />
      )}
    </svg>
  );
}

export type { SidebarSections };
