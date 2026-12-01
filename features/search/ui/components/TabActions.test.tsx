import { render } from "preact";
import { describe, expect, it, vi } from "vitest";
import { QuickActionContext } from "@/features/actions/ui/QuickActionContext";
import { DEFAULT_QUICK_ACTIONS } from "@/features/actions/model/quick-actions";
import { TabActions } from "@/features/search/ui/components/TabActions";
import type { TabInfo } from "@/shared/types";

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

    render(null, root);
    root.remove();
  });
});
