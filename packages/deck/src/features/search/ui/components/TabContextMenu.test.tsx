import { render } from "preact";
import { describe, expect, it, vi } from "vitest";
import { TabContextMenu, type TabContextMenuTags } from "./TabContextMenu";
import type { TagDefinition } from "../../../tags/model/tags";
import type { TabInfo } from "../../../../shared/types";

const work: TagDefinition = { id: "a", name: "Work", color: "blue" };
const urgent: TagDefinition = { id: "b", name: "Urgent", color: "red" };

function tagSection(overrides: Partial<TabContextMenuTags> = {}): TabContextMenuTags {
  return {
    tags: [work, urgent],
    assignedIds: ["b"],
    onToggle: vi.fn(),
    onOpenAll: vi.fn(),
    ...overrides,
  };
}

const tab: TabInfo = {
  id: 1,
  title: "First tab",
  url: "https://example.com",
  favIconUrl: "",
  windowId: 1,
};

function mount(
  actions?: {
    todos?: boolean;
    copyLink?: boolean;
    timers?: boolean;
    statusColors?: boolean;
    hosts?: boolean;
    rename?: boolean;
  },
  tags?: TabContextMenuTags,
) {
  Object.assign(globalThis, {
    browser: {
      runtime: {
        sendMessage: vi.fn(async ({ type }: { type: string }) =>
          type === "getFolders" ? [] : undefined,
        ),
      },
    },
  });
  const root = document.createElement("div");
  document.body.appendChild(root);
  render(
    <TabContextMenu
      tab={tab}
      x={0}
      y={0}
      isTodo={false}
      actions={actions}
      onRename={vi.fn()}
      onCopyLink={vi.fn()}
      onOpenTimer={vi.fn()}
      onOpenHostOverrides={vi.fn()}
      onSetTodo={vi.fn()}
      onSetLight={vi.fn()}
      onCloseTab={vi.fn()}
      onEditPinnedUrl={vi.fn()}
      onReplacePinnedUrl={vi.fn()}
      onMoveToFolder={vi.fn()}
      onRemoveFromFolder={vi.fn()}
      tags={tags}
    />,
    root,
  );
  const menu = root.querySelector("[data-testid='zen-tab-context-menu']")!;
  const labels = [...menu.querySelectorAll("[role='menuitem']")].map((node) =>
    node.textContent?.replace(/\s+/g, " ").trim(),
  );
  const unmount = () => {
    render(null, root);
    root.remove();
  };
  return { root, menu, labels, unmount };
}

describe("TabContextMenu", () => {
  it("hides todo, status, timer, host and copy items when those features are off", () => {
    const { menu, labels, unmount } = mount({
      todos: false,
      copyLink: false,
      timers: false,
      statusColors: false,
      hosts: false,
    });

    expect(labels).toEqual(["Close tab", "Rename", "Move to folder"]);
    expect(menu.querySelector("[data-testid='zen-reload-menu']")).toBeNull();
    expect(menu.querySelector("[aria-label='Status']")).toBeNull();
    expect(menu.textContent).not.toContain("Mark as todo");
    expect(menu.textContent).not.toContain("Timer");
    expect(menu.textContent).not.toContain("Host overrides");
    expect(menu.querySelector("[data-testid='zen-copy-link-menu']")).toBeNull();

    unmount();
  });

  it("hides Rename when the host cannot name tabs", () => {
    const { labels, unmount } = mount({
      todos: false,
      copyLink: false,
      timers: false,
      statusColors: false,
      hosts: false,
      rename: false,
    });

    expect(labels).not.toContain("Rename");
    expect(labels).toEqual(["Close tab", "Move to folder"]);

    unmount();
  });

  it("shows those items when the flags stay on", () => {
    const { menu, labels, unmount } = mount();

    expect(labels).toContain("Mark as todo");
    expect(labels).toContain("Copy link");
    expect(labels).toContain("Timer");
    expect(labels).toContain("⇄Host overrides…");
    expect(menu.querySelector("[aria-label='Status']")).toBeTruthy();

    unmount();
  });

  it("shows reload when that action is on", () => {
    const onReloadTab = vi.fn();
    Object.assign(globalThis, {
      browser: {
        runtime: {
          sendMessage: vi.fn(async ({ type }: { type: string }) =>
            type === "getFolders" ? [] : undefined,
          ),
        },
      },
    });
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabContextMenu
        tab={tab}
        x={0}
        y={0}
        isTodo={false}
        actions={{ reload: true }}
        onRename={vi.fn()}
        onCopyLink={vi.fn()}
        onOpenTimer={vi.fn()}
        onOpenHostOverrides={vi.fn()}
        onSetTodo={vi.fn()}
        onSetLight={vi.fn()}
        onCloseTab={vi.fn()}
        onReloadTab={onReloadTab}
        onEditPinnedUrl={vi.fn()}
        onReplacePinnedUrl={vi.fn()}
        onMoveToFolder={vi.fn()}
        onRemoveFromFolder={vi.fn()}
      />,
      root,
    );
    root.querySelector<HTMLButtonElement>("[data-testid='zen-reload-menu']")!.click();
    expect(onReloadTab).toHaveBeenCalledWith(1, tab);
    render(null, root);
    root.remove();
  });

  it("has no tag section unless it is given one", () => {
    const { menu, unmount } = mount();
    expect(menu.querySelector("[data-testid='zen-context-tags']")).toBeNull();
    unmount();
  });

  it("lists the quick tags with the tab's own ticked, and toggles one in place", () => {
    const tags = tagSection();
    const { menu, unmount } = mount(undefined, tags);
    const items = [...menu.querySelectorAll<HTMLElement>("[data-testid='zen-context-tag']")];

    expect(items.map((item) => item.textContent?.trim())).toEqual(["Work", "Urgent"]);
    expect(items.map((item) => item.getAttribute("role"))).toEqual([
      "menuitemcheckbox",
      "menuitemcheckbox",
    ]);
    expect(items.map((item) => item.getAttribute("aria-checked"))).toEqual(["false", "true"]);

    items[0]!.click();
    expect(tags.onToggle).toHaveBeenCalledWith("a");
    // The menu stays open so several tags can go on in a row.
    expect(menu.isConnected).toBe(true);

    unmount();
  });

  it("opens the full tag menu from its last item", () => {
    const tags = tagSection();
    const { menu, unmount } = mount(undefined, tags);
    const all = menu.querySelector<HTMLButtonElement>("[data-testid='zen-context-all-tags']")!;

    expect(all.textContent).toContain("All tags…");
    all.click();
    expect(tags.onOpenAll).toHaveBeenCalledWith(
      expect.objectContaining({ left: expect.any(Number) }),
    );

    unmount();
  });

  it("offers to add tags when there are none yet", () => {
    const { menu, unmount } = mount(undefined, tagSection({ tags: [], assignedIds: [] }));
    expect(menu.querySelectorAll("[data-testid='zen-context-tag']")).toHaveLength(0);
    expect(menu.querySelector("[data-testid='zen-context-all-tags']")?.textContent).toContain(
      "Add tags…",
    );
    unmount();
  });

  describe("tag find-or-create field", () => {
    const backend: TagDefinition = { id: "c", name: "Backend", color: "green" };

    function typeTag(menu: Element, value: string) {
      const input = menu.querySelector<HTMLInputElement>("[data-testid='zen-context-tag-input']")!;
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return input;
    }

    function enter(input: HTMLInputElement) {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
    }

    it("searches every tag, ignoring case, not just the quick ones", async () => {
      const { menu, unmount } = mount(
        undefined,
        tagSection({ tags: [work], allTags: [work, urgent, backend], onCreate: vi.fn() }),
      );
      typeTag(menu, "BACK");
      await vi.waitFor(() => {
        const names = [...menu.querySelectorAll("[data-testid='zen-context-tag']")].map(
          (node) => node.textContent,
        );
        expect(names).toEqual(["Backend"]);
      });
      unmount();
    });

    it("toggles an existing tag on Enter whatever its case, without creating one", () => {
      const tags = tagSection({ allTags: [work, urgent], onCreate: vi.fn() });
      const { menu, unmount } = mount(undefined, tags);
      enter(typeTag(menu, "wOrK"));
      expect(tags.onToggle).toHaveBeenCalledWith("a");
      expect(tags.onCreate).not.toHaveBeenCalled();
      unmount();
    });

    it("creates a tag on Enter when no tag has the name", async () => {
      const tags = tagSection({ allTags: [work, urgent], onCreate: vi.fn() });
      const { menu, unmount } = mount(undefined, tags);
      const input = typeTag(menu, "  Frontend ");
      await vi.waitFor(() =>
        expect(menu.querySelector("[data-testid='zen-context-tag-create']")?.textContent).toContain(
          "Frontend",
        ),
      );
      enter(input);
      expect(tags.onCreate).toHaveBeenCalledWith("Frontend");
      unmount();
    });

    it("offers no create entry for a name that exists in another case", async () => {
      const { menu, unmount } = mount(
        undefined,
        tagSection({ allTags: [work, urgent], onCreate: vi.fn() }),
      );
      typeTag(menu, "URGENT");
      await vi.waitFor(() =>
        expect(menu.querySelectorAll("[data-testid='zen-context-tag']")).toHaveLength(1),
      );
      expect(menu.querySelector("[data-testid='zen-context-tag-create']")).toBeNull();
      unmount();
    });
  });

  it("removes an unattached Deck row", () => {
    Object.assign(globalThis, {
      browser: {
        runtime: {
          sendMessage: vi.fn(async ({ type }: { type: string }) =>
            type === "getFolders" ? [] : undefined,
          ),
        },
      },
    });
    const ghost: TabInfo = { ...tab, id: null, domId: "deck-a" };
    const onCloseTabs = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabContextMenu
        tab={ghost}
        x={0}
        y={0}
        isTodo={false}
        actions={{
          todos: false,
          copyLink: false,
          timers: false,
          statusColors: false,
          hosts: false,
        }}
        onRename={vi.fn()}
        onCopyLink={vi.fn()}
        onOpenTimer={vi.fn()}
        onOpenHostOverrides={vi.fn()}
        onSetTodo={vi.fn()}
        onSetLight={vi.fn()}
        onCloseTab={vi.fn()}
        onCloseTabs={onCloseTabs}
        onEditPinnedUrl={vi.fn()}
        onReplacePinnedUrl={vi.fn()}
        onMoveToFolder={vi.fn()}
        onRemoveFromFolder={vi.fn()}
      />,
      root,
    );
    const menu = root.querySelector("[data-testid='zen-tab-context-menu']")!;
    expect(menu.textContent).toContain("Remove");
    (menu.querySelector("[data-testid='zen-remove-tab-menu']") as HTMLButtonElement).click();
    expect(onCloseTabs).toHaveBeenCalledWith([ghost]);
    render(null, root);
    root.remove();
  });

  it("offers Add to essentials, and Remove from essentials on an essential", () => {
    Object.assign(globalThis, {
      browser: {
        runtime: {
          sendMessage: vi.fn(async ({ type }: { type: string }) =>
            type === "getFolders" ? [] : undefined,
          ),
        },
      },
    });
    const onSetEssential = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    const show = (row: TabInfo) =>
      render(
        <TabContextMenu
          tab={row}
          x={0}
          y={0}
          isTodo={false}
          actions={{
            todos: false,
            copyLink: false,
            timers: false,
            statusColors: false,
            hosts: false,
          }}
          onRename={vi.fn()}
          onCopyLink={vi.fn()}
          onOpenTimer={vi.fn()}
          onOpenHostOverrides={vi.fn()}
          onSetTodo={vi.fn()}
          onSetLight={vi.fn()}
          onCloseTab={vi.fn()}
          onSetEssential={onSetEssential}
          onEditPinnedUrl={vi.fn()}
          onReplacePinnedUrl={vi.fn()}
          onMoveToFolder={vi.fn()}
          onRemoveFromFolder={vi.fn()}
        />,
        root,
      );
    const normal: TabInfo = { ...tab, id: null, domId: "deck-n" };
    show(normal);
    const add = root.querySelector<HTMLButtonElement>("[data-testid='zen-essential-menu']")!;
    expect(add.textContent).toContain("Add to essentials");
    add.click();
    expect(onSetEssential).toHaveBeenCalledWith([normal], true);
    const essential: TabInfo = { ...normal, essential: true };
    show(essential);
    const remove = root.querySelector<HTMLButtonElement>("[data-testid='zen-essential-menu']")!;
    expect(remove.textContent).toContain("Remove from essentials");
    remove.click();
    expect(onSetEssential).toHaveBeenLastCalledWith([essential], false);
    // A full grid: no Add, but an essential can still be removed.
    const full = (row: TabInfo) =>
      render(
        <TabContextMenu
          tab={row}
          x={0}
          y={0}
          isTodo={false}
          actions={{
            todos: false,
            copyLink: false,
            timers: false,
            statusColors: false,
            hosts: false,
          }}
          onRename={vi.fn()}
          onCopyLink={vi.fn()}
          onOpenTimer={vi.fn()}
          onOpenHostOverrides={vi.fn()}
          onSetTodo={vi.fn()}
          onSetLight={vi.fn()}
          onCloseTab={vi.fn()}
          onSetEssential={onSetEssential}
          canAddEssential={false}
          onEditPinnedUrl={vi.fn()}
          onReplacePinnedUrl={vi.fn()}
          onMoveToFolder={vi.fn()}
          onRemoveFromFolder={vi.fn()}
        />,
        root,
      );
    full(normal);
    expect(root.querySelector("[data-testid='zen-essential-menu']")).toBeNull();
    full(essential);
    expect(root.querySelector("[data-testid='zen-essential-menu']")?.textContent).toContain(
      "Remove from essentials",
    );
    render(null, root);
    root.remove();
  });

  it("offers Close tab for an unloaded Deck pin, and it removes the pin", () => {
    Object.assign(globalThis, {
      browser: {
        runtime: {
          sendMessage: vi.fn(async ({ type }: { type: string }) =>
            type === "getFolders" ? [] : undefined,
          ),
        },
      },
    });
    const pin: TabInfo = { ...tab, id: null, domId: "deck-p", pinned: true };
    const onRemoveTabs = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabContextMenu
        tab={pin}
        x={0}
        y={0}
        isTodo={false}
        actions={{
          todos: false,
          copyLink: false,
          timers: false,
          statusColors: false,
          hosts: false,
        }}
        onRename={vi.fn()}
        onCopyLink={vi.fn()}
        onOpenTimer={vi.fn()}
        onOpenHostOverrides={vi.fn()}
        onSetTodo={vi.fn()}
        onSetLight={vi.fn()}
        onCloseTab={vi.fn()}
        onCloseTabs={vi.fn()}
        onRemoveTabs={onRemoveTabs}
        onEditPinnedUrl={vi.fn()}
        onReplacePinnedUrl={vi.fn()}
        onMoveToFolder={vi.fn()}
        onRemoveFromFolder={vi.fn()}
      />,
      root,
    );
    const menu = root.querySelector("[data-testid='zen-tab-context-menu']")!;
    expect(menu.querySelector("[data-testid='zen-remove-tab-menu']")).toBeNull();
    const close = menu.querySelector<HTMLButtonElement>("[data-testid='zen-remove-pin-menu']")!;
    expect(close.textContent).toContain("Close tab");
    expect(menu.textContent).not.toContain("Remove");
    close.click();
    expect(onRemoveTabs).toHaveBeenCalledWith([pin]);
    render(null, root);
    root.remove();
  });

  it("shows bulk close and pin when several tabs are picked", () => {
    Object.assign(globalThis, {
      browser: {
        runtime: {
          sendMessage: vi.fn(async ({ type }: { type: string }) =>
            type === "getFolders" ? [] : undefined,
          ),
        },
      },
    });
    const other: TabInfo = { ...tab, id: 2, title: "Second" };
    const onCloseTabs = vi.fn();
    const onPinTabs = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabContextMenu
        tab={tab}
        x={0}
        y={0}
        isTodo={false}
        actions={{
          todos: false,
          copyLink: false,
          timers: false,
          statusColors: false,
          hosts: false,
        }}
        pickedTabs={[tab, other]}
        onRename={vi.fn()}
        onCopyLink={vi.fn()}
        onOpenTimer={vi.fn()}
        onOpenHostOverrides={vi.fn()}
        onSetTodo={vi.fn()}
        onSetLight={vi.fn()}
        onCloseTab={vi.fn()}
        onCloseTabs={onCloseTabs}
        onPinTabs={onPinTabs}
        onEditPinnedUrl={vi.fn()}
        onReplacePinnedUrl={vi.fn()}
        onMoveToFolder={vi.fn()}
        onRemoveFromFolder={vi.fn()}
      />,
      root,
    );
    const menu = root.querySelector("[data-testid='zen-tab-context-menu']")!;
    const labels = [...menu.querySelectorAll("[role='menuitem']")].map((node) =>
      node.textContent?.replace(/\s+/g, " ").trim(),
    );
    expect(labels).toEqual(["Close 2 tabs", "Pin 2 tabs"]);
    (menu.querySelector("[data-testid='zen-pin-tabs-menu']") as HTMLButtonElement).click();
    expect(onPinTabs).toHaveBeenCalledWith([tab, other], true);
    render(null, root);
    root.remove();
  });

  it("bulk menu offers reload, bookmark, move to folder and new folder for the pick", async () => {
    Object.assign(globalThis, {
      browser: {
        runtime: {
          sendMessage: vi.fn(async ({ type }: { type: string }) =>
            type === "getFolders"
              ? [{ id: "f1", name: "Work", spaceId: "s1", spaceName: "Default", collapsed: false }]
              : undefined,
          ),
        },
      },
    });
    const deckTab: TabInfo = { ...tab, domId: "deck-1" };
    const other: TabInfo = { ...tab, id: 2, title: "Second", domId: "deck-2" };
    const onReloadTabs = vi.fn();
    const onBookmarkTabs = vi.fn();
    const onMoveTabsToFolder = vi.fn();
    const onCreateFolderForTabs = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabContextMenu
        tab={deckTab}
        x={0}
        y={0}
        isTodo={false}
        actions={{
          todos: false,
          copyLink: false,
          timers: false,
          statusColors: false,
          hosts: false,
        }}
        pickedTabs={[deckTab, other]}
        onRename={vi.fn()}
        onCopyLink={vi.fn()}
        onOpenTimer={vi.fn()}
        onOpenHostOverrides={vi.fn()}
        onSetTodo={vi.fn()}
        onSetLight={vi.fn()}
        onCloseTab={vi.fn()}
        onCloseTabs={vi.fn()}
        onPinTabs={vi.fn()}
        onReloadTabs={onReloadTabs}
        onBookmarkTabs={onBookmarkTabs}
        onMoveTabsToFolder={onMoveTabsToFolder}
        onCreateFolderForTabs={onCreateFolderForTabs}
        onEditPinnedUrl={vi.fn()}
        onReplacePinnedUrl={vi.fn()}
        onMoveToFolder={vi.fn()}
        onRemoveFromFolder={vi.fn()}
      />,
      root,
    );
    const menu = root.querySelector("[data-testid='zen-tab-context-menu']")!;
    (menu.querySelector("[data-testid='zen-reload-tabs-menu']") as HTMLButtonElement).click();
    expect(onReloadTabs).toHaveBeenCalledWith([deckTab, other]);
    (menu.querySelector("[data-testid='zen-bookmark-tabs-menu']") as HTMLButtonElement).click();
    expect(onBookmarkTabs).toHaveBeenCalledWith([deckTab, other]);
    [...menu.querySelectorAll("[role='menuitem']")]
      .find((node) => node.textContent?.includes("Move to folder"))
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() =>
      expect(menu.querySelector("[data-testid='zen-tab-folder-menu']")).toBeTruthy(),
    );
    [...menu.querySelectorAll("[data-testid='zen-tab-folder-menu'] [role='menuitem']")]
      .find((node) => node.textContent?.includes("Work"))
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onMoveTabsToFolder).toHaveBeenCalledWith([deckTab, other], "f1");
    (menu.querySelector("[data-testid='zen-new-folder-menu']") as HTMLButtonElement).click();
    expect(onCreateFolderForTabs).toHaveBeenCalledWith([deckTab, other]);
    render(null, root);
    root.remove();
  });

  it("offers New folder for a Deck ghost when folders are managed", async () => {
    Object.assign(globalThis, {
      browser: {
        runtime: {
          sendMessage: vi.fn(async ({ type }: { type: string }) =>
            type === "getFolders" ? [] : undefined,
          ),
        },
      },
    });
    const ghost: TabInfo = { ...tab, id: null, domId: "deck-a" };
    const onCreateFolder = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabContextMenu
        tab={ghost}
        x={0}
        y={0}
        isTodo={false}
        actions={{
          todos: false,
          copyLink: false,
          timers: false,
          statusColors: false,
          hosts: false,
          deckFolders: true,
        }}
        onRename={vi.fn()}
        onCopyLink={vi.fn()}
        onOpenTimer={vi.fn()}
        onOpenHostOverrides={vi.fn()}
        onSetTodo={vi.fn()}
        onSetLight={vi.fn()}
        onCloseTab={vi.fn()}
        onEditPinnedUrl={vi.fn()}
        onReplacePinnedUrl={vi.fn()}
        onMoveToFolder={vi.fn()}
        onRemoveFromFolder={vi.fn()}
        onCreateFolder={onCreateFolder}
      />,
      root,
    );
    const menu = root.querySelector("[data-testid='zen-tab-context-menu']")!;
    expect(menu.textContent).toContain("Move to folder");
    [...menu.querySelectorAll("[role='menuitem']")]
      .find((node) => node.textContent?.includes("Move to folder"))
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() =>
      expect(menu.querySelector("[data-testid='zen-new-folder-menu']")).toBeTruthy(),
    );
    (menu.querySelector("[data-testid='zen-new-folder-menu']") as HTMLButtonElement).click();
    expect(onCreateFolder).toHaveBeenCalled();
    render(null, root);
    root.remove();
  });

  it("a single essential tab can move to a Deck folder", async () => {
    Object.assign(globalThis, {
      browser: {
        runtime: {
          sendMessage: vi.fn(async ({ type }: { type: string }) =>
            type === "getFolders"
              ? [{ id: "f1", name: "Work", spaceId: "s1", spaceName: "Default", collapsed: false }]
              : undefined,
          ),
        },
      },
    });
    const essential: TabInfo = {
      ...tab,
      id: 5,
      domId: "deck-e",
      essential: true,
      deckOwned: true,
    };
    const onMoveToFolder = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabContextMenu
        tab={essential}
        x={0}
        y={0}
        isTodo={false}
        actions={{
          todos: false,
          copyLink: false,
          timers: false,
          statusColors: false,
          hosts: false,
          deckFolders: true,
        }}
        onRename={vi.fn()}
        onCopyLink={vi.fn()}
        onOpenTimer={vi.fn()}
        onOpenHostOverrides={vi.fn()}
        onSetTodo={vi.fn()}
        onSetLight={vi.fn()}
        onCloseTab={vi.fn()}
        onRemoveTabs={vi.fn()}
        onSetEssential={vi.fn()}
        onEditPinnedUrl={vi.fn()}
        onReplacePinnedUrl={vi.fn()}
        onMoveToFolder={onMoveToFolder}
        onRemoveFromFolder={vi.fn()}
        onCreateFolder={vi.fn()}
      />,
      root,
    );
    const menu = root.querySelector("[data-testid='zen-tab-context-menu']")!;
    expect(menu.textContent).toContain("Move to folder");
    [...menu.querySelectorAll("[role='menuitem']")]
      .find((node) => node.textContent?.includes("Move to folder"))
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() =>
      expect(menu.querySelector("[data-testid='zen-tab-folder-menu']")).toBeTruthy(),
    );
    const folderItem = [
      ...menu.querySelectorAll<HTMLButtonElement>(
        "[data-testid='zen-tab-folder-menu'] [role='menuitem']",
      ),
    ].find((node) => node.textContent?.includes("Work"))!;
    folderItem.click();
    expect(onMoveToFolder).toHaveBeenCalledWith(5, "f1");
    render(null, root);
    root.remove();
  });

  it("counts only unpinned tabs for Pin and only pinned for Unpin", () => {
    Object.assign(globalThis, {
      browser: {
        runtime: {
          sendMessage: vi.fn(async ({ type }: { type: string }) =>
            type === "getFolders" ? [] : undefined,
          ),
        },
      },
    });
    const pinned: TabInfo = { ...tab, id: 2, title: "Pinned", pinned: true };
    const extra: TabInfo = { ...tab, id: 3, title: "Third" };
    const onPinTabs = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabContextMenu
        tab={tab}
        x={0}
        y={0}
        isTodo={false}
        actions={{
          todos: false,
          copyLink: false,
          timers: false,
          statusColors: false,
          hosts: false,
        }}
        pickedTabs={[tab, pinned, extra]}
        onRename={vi.fn()}
        onCopyLink={vi.fn()}
        onOpenTimer={vi.fn()}
        onOpenHostOverrides={vi.fn()}
        onSetTodo={vi.fn()}
        onSetLight={vi.fn()}
        onCloseTab={vi.fn()}
        onCloseTabs={vi.fn()}
        onPinTabs={onPinTabs}
        onEditPinnedUrl={vi.fn()}
        onReplacePinnedUrl={vi.fn()}
        onMoveToFolder={vi.fn()}
        onRemoveFromFolder={vi.fn()}
      />,
      root,
    );
    const menu = root.querySelector("[data-testid='zen-tab-context-menu']")!;
    const labels = [...menu.querySelectorAll("[role='menuitem']")].map((node) =>
      node.textContent?.replace(/\s+/g, " ").trim(),
    );
    expect(labels).toEqual(["Close 2 tabs", "Pin 2 tabs", "Unpin 1 tab"]);
    (menu.querySelector("[data-testid='zen-unpin-tabs-menu']") as HTMLButtonElement).click();
    expect(onPinTabs).toHaveBeenCalledWith([pinned], false);
    render(null, root);
    root.remove();
  });
});

describe("Deck-owned tabs", () => {
  function mountDeck(item: TabInfo, onUnloadTab = vi.fn(), onEditPinnedUrl = vi.fn()) {
    Object.assign(globalThis, {
      browser: { runtime: { sendMessage: vi.fn(async () => []) } },
    });
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabContextMenu
        tab={item}
        x={0}
        y={0}
        isTodo={false}
        onRename={vi.fn()}
        onCopyLink={vi.fn()}
        onOpenTimer={vi.fn()}
        onOpenHostOverrides={vi.fn()}
        onSetTodo={vi.fn()}
        onSetLight={vi.fn()}
        onCloseTab={vi.fn()}
        onUnloadTab={onUnloadTab}
        onEditPinnedUrl={onEditPinnedUrl}
        onReplacePinnedUrl={vi.fn()}
        onMoveToFolder={vi.fn()}
        onRemoveFromFolder={vi.fn()}
      />,
      root,
    );
    return root;
  }

  it("offers Unload for a loaded Deck tab", () => {
    const onUnload = vi.fn();
    const item: TabInfo = { ...tab, domId: "d1" };
    const root = mountDeck(item, onUnload);
    root.querySelector<HTMLButtonElement>('[data-testid="zen-unload-menu"]')!.click();
    expect(onUnload).toHaveBeenCalledWith(1, item);
  });

  it("Close tab removes a loaded Deck pin outright; Unload is separate", () => {
    Object.assign(globalThis, {
      browser: { runtime: { sendMessage: vi.fn(async () => []) } },
    });
    const pin: TabInfo = { ...tab, domId: "d1", pinned: true };
    const onRemoveTabs = vi.fn();
    const onCloseTab = vi.fn();
    const onUnload = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabContextMenu
        tab={pin}
        x={0}
        y={0}
        isTodo={false}
        onRename={vi.fn()}
        onCopyLink={vi.fn()}
        onOpenTimer={vi.fn()}
        onOpenHostOverrides={vi.fn()}
        onSetTodo={vi.fn()}
        onSetLight={vi.fn()}
        onCloseTab={onCloseTab}
        onRemoveTabs={onRemoveTabs}
        onUnloadTab={onUnload}
        onEditPinnedUrl={vi.fn()}
        onReplacePinnedUrl={vi.fn()}
        onMoveToFolder={vi.fn()}
        onRemoveFromFolder={vi.fn()}
      />,
      root,
    );
    const menu = root.querySelector("[data-testid='zen-tab-context-menu']")!;
    const close = menu.querySelector<HTMLButtonElement>("[data-testid='zen-remove-pin-menu']")!;
    expect(close.textContent).toContain("Close tab");
    expect(menu.querySelectorAll("[data-testid='zen-remove-pin-menu']")).toHaveLength(1);
    close.click();
    expect(onRemoveTabs).toHaveBeenCalledWith([pin]);
    expect(onCloseTab).not.toHaveBeenCalled();
    menu.querySelector<HTMLButtonElement>('[data-testid="zen-unload-menu"]')!.click();
    expect(onUnload).toHaveBeenCalledWith(1, pin);
    render(null, root);
    root.remove();
  });

  it("bulk Close removes picked pins and closes picked normal tabs", () => {
    Object.assign(globalThis, {
      browser: { runtime: { sendMessage: vi.fn(async () => []) } },
    });
    const normal: TabInfo = { ...tab, id: 2, domId: "deck-n", title: "Normal" };
    const pin: TabInfo = { ...tab, id: 3, domId: "deck-p", title: "Pin", pinned: true };
    const onCloseTabs = vi.fn();
    const onRemoveTabs = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabContextMenu
        tab={normal}
        x={0}
        y={0}
        isTodo={false}
        pickedTabs={[normal, pin]}
        onRename={vi.fn()}
        onCopyLink={vi.fn()}
        onOpenTimer={vi.fn()}
        onOpenHostOverrides={vi.fn()}
        onSetTodo={vi.fn()}
        onSetLight={vi.fn()}
        onCloseTab={vi.fn()}
        onCloseTabs={onCloseTabs}
        onRemoveTabs={onRemoveTabs}
        onEditPinnedUrl={vi.fn()}
        onReplacePinnedUrl={vi.fn()}
        onMoveToFolder={vi.fn()}
        onRemoveFromFolder={vi.fn()}
      />,
      root,
    );
    const menu = root.querySelector("[data-testid='zen-tab-context-menu']")!;
    const close = menu.querySelector<HTMLButtonElement>("[data-testid='zen-close-tabs-menu']")!;
    expect(close.textContent).toContain("Close 2 tabs");
    close.click();
    expect(onCloseTabs).toHaveBeenCalledWith([normal]);
    expect(onRemoveTabs).toHaveBeenCalledWith([pin]);
    render(null, root);
    root.remove();
  });

  it("has no Unload for a row that is not loaded here", () => {
    const root = mountDeck({ ...tab, id: null, domId: "d1", loaded: false });
    expect(root.querySelector('[data-testid="zen-unload-menu"]')).toBeNull();
  });

  it("an essential not live here offers Reload by Deck id, and Unload while loaded somewhere", () => {
    Object.assign(globalThis, {
      browser: { runtime: { sendMessage: vi.fn(async () => []) } },
    });
    const onReloadTab = vi.fn();
    const onUnloadTab = vi.fn();
    const show = (item: TabInfo) => {
      const root = document.createElement("div");
      document.body.appendChild(root);
      render(
        <TabContextMenu
          tab={item}
          x={0}
          y={0}
          isTodo={false}
          actions={{ reload: true, todos: false, timers: false, statusColors: false, hosts: false }}
          onRename={vi.fn()}
          onCopyLink={vi.fn()}
          onOpenTimer={vi.fn()}
          onOpenHostOverrides={vi.fn()}
          onSetTodo={vi.fn()}
          onSetLight={vi.fn()}
          onCloseTab={vi.fn()}
          onReloadTab={onReloadTab}
          onUnloadTab={onUnloadTab}
          onRemoveTabs={vi.fn()}
          onSetEssential={vi.fn()}
          onEditPinnedUrl={vi.fn()}
          onReplacePinnedUrl={vi.fn()}
          onMoveToFolder={vi.fn()}
          onRemoveFromFolder={vi.fn()}
        />,
        root,
      );
      return root;
    };

    // Live in another window: no Chrome id here, but loaded — both items, by Deck id.
    const elsewhere: TabInfo = {
      ...tab,
      id: null,
      domId: "deck-e",
      essential: true,
      deckOwned: true,
      loaded: true,
    };
    const root = show(elsewhere);
    const menu = root.querySelector("[data-testid='zen-tab-context-menu']")!;
    menu.querySelector<HTMLButtonElement>('[data-testid="zen-reload-menu"]')!.click();
    expect(onReloadTab).toHaveBeenCalledWith(undefined, elsewhere);
    menu.querySelector<HTMLButtonElement>('[data-testid="zen-unload-menu"]')!.click();
    expect(onUnloadTab).toHaveBeenCalledWith(undefined, elsewhere);
    render(null, root);
    root.remove();

    // Unloaded: Reload (which loads it) stays, Unload goes.
    const unloaded: TabInfo = { ...elsewhere, loaded: false };
    const root2 = show(unloaded);
    expect(root2.querySelector('[data-testid="zen-reload-menu"]')).not.toBeNull();
    expect(root2.querySelector('[data-testid="zen-unload-menu"]')).toBeNull();
    render(null, root2);
    root2.remove();
  });

  it("an unloaded pin still offers its pinned URL", () => {
    const onEdit = vi.fn();
    const root = mountDeck(
      { ...tab, id: null, domId: "d1", pinned: true, loaded: false },
      vi.fn(),
      onEdit,
    );
    const edit = [...root.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Edit pinned URL"),
    );
    edit!.click();
    expect(onEdit).toHaveBeenCalledWith(undefined);
  });
});
