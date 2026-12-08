import { render } from "preact";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_QUICK_ACTIONS,
  QUICK_ACTIONS_STORAGE_KEY,
  type QuickActionsConfig,
} from "@browser-deck/deck/features/actions/model/quick-actions";
import { QuickActionsSettings } from "@/features/actions/ui/QuickActionsSettings";

function mockStorage(stored: Record<string, unknown> = {}) {
  const set = vi.fn(async (_payload: Record<string, unknown>) => undefined);
  Object.assign(globalThis, {
    browser: {
      storage: {
        local: {
          get: vi.fn(async () => stored),
          set,
        },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    },
  });
  return set;
}

async function mount(stored: Record<string, unknown> = {}) {
  const set = mockStorage(stored);
  const root = document.createElement("div");
  document.body.appendChild(root);
  render(<QuickActionsSettings />, root);
  const todo = await vi.waitFor(() => {
    const input = root.querySelector<HTMLInputElement>("[data-testid='zen-quick-action-todo']");
    expect(input).toBeTruthy();
    expect(vi.mocked(browser.storage.local.get).mock.calls.length).toBeGreaterThan(0);
    return input!;
  });
  await vi.mocked(browser.storage.local.get).mock.results.at(-1)?.value;
  return {
    root,
    set,
    todo,
    unmount: () => {
      render(null, root);
      root.remove();
    },
  };
}

describe("QuickActionsSettings", () => {
  it("toggles a built-in row key", async () => {
    const { todo, set, unmount } = await mount();
    expect(todo.checked).toBe(true);
    todo.click();
    expect(set).toHaveBeenCalledWith({
      [QUICK_ACTIONS_STORAGE_KEY]: {
        ...DEFAULT_QUICK_ACTIONS,
        builtins: { ...DEFAULT_QUICK_ACTIONS.builtins, todo: false },
      },
    });
    unmount();
  });

  it("adds a custom timer action and searches the icon library", async () => {
    const uuid = vi
      .spyOn(crypto, "randomUUID")
      .mockReturnValue("new-action" as ReturnType<typeof crypto.randomUUID>);
    const { root, set, unmount } = await mount();
    root.querySelector<HTMLButtonElement>("[data-testid='zen-quick-action-add']")!.click();
    expect(set).toHaveBeenCalled();
    const written = set.mock.calls[0]?.[0]?.[QUICK_ACTIONS_STORAGE_KEY] as
      QuickActionsConfig | undefined;
    expect(written?.custom).toHaveLength(1);
    expect(written?.custom[0]).toMatchObject({
      id: "new-action",
      command: { type: "setTimer", when: "30 minutes" },
    });
    if (written === undefined) throw new Error("expected quick actions to be saved");
    unmount();
    uuid.mockRestore();

    const shown = await mount({ [QUICK_ACTIONS_STORAGE_KEY]: written });
    await vi.waitFor(() => {
      expect(shown.root.querySelector("[data-testid='zen-icon-picker-toggle']")).toBeTruthy();
    });
    const toggle = shown.root.querySelector<HTMLButtonElement>(
      "[data-testid='zen-icon-picker-toggle']",
    )!;
    toggle.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const search = await vi.waitFor(() => {
      const input = shown.root.querySelector<HTMLInputElement>(
        "[data-testid='zen-icon-picker-search']",
      );
      expect(input).toBeTruthy();
      return input!;
    });
    search.value = "sunrise";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await vi.waitFor(() => {
      expect(shown.root.querySelector("[data-testid='zen-icon-sunrise']")).toBeTruthy();
      expect(shown.root.querySelector("[data-testid='zen-icon-clock']")).toBeNull();
    });
    shown.unmount();
  });

  it("moves a custom key up the list", async () => {
    const first = {
      id: "a",
      title: "A",
      tooltip: "",
      iconId: "clock",
      command: { type: "closeTab" as const },
    };
    const second = {
      id: "b",
      title: "B",
      tooltip: "",
      iconId: "clock",
      command: { type: "closeTab" as const },
    };
    const { root, set, unmount } = await mount({
      [QUICK_ACTIONS_STORAGE_KEY]: { ...DEFAULT_QUICK_ACTIONS, custom: [first, second] },
    });
    root.querySelector<HTMLButtonElement>("[data-testid='zen-quick-action-up-b']")!.click();
    const written = set.mock.calls.at(-1)?.[0]?.[QUICK_ACTIONS_STORAGE_KEY] as
      QuickActionsConfig | undefined;
    expect(written?.custom.map((action) => action.id)).toEqual(["b", "a"]);
    unmount();
  });
});
