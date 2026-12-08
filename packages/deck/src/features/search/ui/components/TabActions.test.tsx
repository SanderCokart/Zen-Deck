import { render } from "preact";
import { describe, expect, it, vi } from "vitest";
import { QuickActionContext } from "../../../actions/ui/QuickActionContext";
import { DEFAULT_QUICK_ACTIONS } from "../../../actions/model/quick-actions";
import { TabActions } from "./TabActions";
import { TagContext } from "../../../tags/ui/TagContext";
import type { TagDefinition } from "../../../tags/model/tags";
import type { TabInfo } from "../../../../shared/types";

const tab: TabInfo = {
  id: 1,
  title: "First tab",
  url: "https://example.com",
  favIconUrl: "",
  windowId: 1,
};

const noop = {
  onToggleTodo: vi.fn(),
  onToggleTimer: vi.fn(),
  onOpenTimerPopup: vi.fn(),
  onOpenStatusMenu: vi.fn(),
};

describe("TabActions custom keys", () => {
  it("renders a fixed Open key last when onOpenTab is set", () => {
    const onOpenTab = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabActions
        tab={tab}
        timerOpen={false}
        isTodo={false}
        statusMenuOpen={false}
        always
        onOpenTab={onOpenTab}
        {...noop}
      />,
      root,
    );
    const open = root.querySelector<HTMLButtonElement>("[data-testid='zen-open-tab-button']")!;
    expect(open).toBeTruthy();
    expect(open).toBe(root.querySelector("[data-testid='zen-tab-actions']")!.lastElementChild);
    open.click();
    expect(onOpenTab).toHaveBeenCalledWith(tab);
    render(null, root);
    root.remove();
  });

  it("closes or removes from the Close key", () => {
    const onCloseTab = vi.fn();
    const ghost: TabInfo = { ...tab, id: null, domId: "deck-a" };
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <TabActions
        tab={ghost}
        timerOpen={false}
        isTodo={false}
        statusMenuOpen={false}
        always
        onCloseTab={onCloseTab}
        {...noop}
      />,
      root,
    );
    const close = root.querySelector<HTMLButtonElement>("[data-testid='zen-close-tab-button']")!;
    expect(close.getAttribute("aria-label") ?? close.textContent).toMatch(/Remove/i);
    close.click();
    expect(onCloseTab).toHaveBeenCalledWith(ghost);
    render(null, root);
    root.remove();
  });

  it("runs the stored command when a custom key is clicked", () => {
    const run = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    const action = {
      id: "soon",
      title: "30 minutes",
      tooltip: "Set a 30 minute timer",
      iconId: "clock",
      command: { type: "setTimer" as const, when: "30 minutes" },
    };
    render(
      <QuickActionContext.Provider
        value={{ config: { ...DEFAULT_QUICK_ACTIONS, custom: [action] }, run }}
      >
        <TabActions
          tab={tab}
          timerOpen={false}
          isTodo={false}
          statusMenuOpen={false}
          always
          {...noop}
        />
      </QuickActionContext.Provider>,
      root,
    );

    root.querySelector<HTMLButtonElement>("[data-testid='zen-custom-action-soon']")!.click();
    expect(run).toHaveBeenCalledWith(tab, action);

    render(null, root);
    root.remove();
  });

  it("hides a built-in key when its switch is off", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <QuickActionContext.Provider
        value={{
          config: {
            ...DEFAULT_QUICK_ACTIONS,
            builtins: { ...DEFAULT_QUICK_ACTIONS.builtins, copyLink: false },
          },
          run: vi.fn(),
        }}
      >
        <TabActions
          tab={tab}
          timerOpen={false}
          isTodo={false}
          statusMenuOpen={false}
          always
          {...noop}
        />
      </QuickActionContext.Provider>,
      root,
    );

    expect(root.querySelector("[data-testid='zen-copy-link-button']")).toBeNull();
    expect(root.querySelector("[data-testid='zen-timer-button']")).toBeTruthy();
    expect(root.querySelector("[data-testid='zen-reload-button']")).toBeNull();

    render(null, root);
    root.remove();
  });

  it("shows a tag preset only on issue and request rows", () => {
    const run = vi.fn();
    const bug: TagDefinition = { id: "bug", name: "Bug", color: "red" };
    const action = {
      id: "bug-key",
      title: "Bug",
      tooltip: "",
      iconId: "bug",
      command: { type: "toggleTag" as const, tagId: "bug" },
    };
    const root = document.createElement("div");
    document.body.appendChild(root);
    const tree = (
      <TagContext.Provider
        value={{
          tags: [bug],
          tabTags: new Map(),
          menuTabId: null,
          toggleMenu: vi.fn(),
          removeFromTab: vi.fn(),
        }}
      >
        <QuickActionContext.Provider
          value={{ config: { ...DEFAULT_QUICK_ACTIONS, custom: [action] }, run }}
        >
          <TabActions
            tab={tab}
            timerOpen={false}
            isTodo={false}
            statusMenuOpen={false}
            always
            {...noop}
          />
        </QuickActionContext.Provider>
      </TagContext.Provider>
    );
    render(tree, root);
    expect(root.querySelector("[data-testid='zen-custom-action-bug-key']")).toBeNull();

    render(null, root);
    render(
      <TagContext.Provider
        value={{
          tags: [bug],
          tabTags: new Map(),
          menuTabId: null,
          toggleMenu: vi.fn(),
          removeFromTab: vi.fn(),
        }}
      >
        <QuickActionContext.Provider
          value={{ config: { ...DEFAULT_QUICK_ACTIONS, custom: [action] }, run }}
        >
          <TabActions
            tags
            tab={tab}
            timerOpen={false}
            isTodo={false}
            statusMenuOpen={false}
            always
            {...noop}
          />
        </QuickActionContext.Provider>
      </TagContext.Provider>,
      root,
    );
    expect(root.querySelector("[data-testid='zen-custom-action-bug-key']")).toBeTruthy();

    render(null, root);
    root.remove();
  });

  it("shows reload when that built-in is on", () => {
    const sendMessage = vi.fn(async () => undefined);
    Object.assign(globalThis, {
      browser: { runtime: { sendMessage } },
    });
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <QuickActionContext.Provider
        value={{
          config: {
            ...DEFAULT_QUICK_ACTIONS,
            builtins: { ...DEFAULT_QUICK_ACTIONS.builtins, reload: true },
          },
          run: vi.fn(),
        }}
      >
        <TabActions
          tab={tab}
          timerOpen={false}
          isTodo={false}
          statusMenuOpen={false}
          always
          {...noop}
        />
      </QuickActionContext.Provider>,
      root,
    );

    root.querySelector<HTMLButtonElement>("[data-testid='zen-reload-button']")!.click();
    expect(sendMessage).toHaveBeenCalledWith({ type: "reloadTabs", tabIds: [1] });

    render(null, root);
    root.remove();
  });
});
