import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NewTodoField } from "@/features/todos/ui/components/NewTodoField";

const roots: HTMLElement[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    render(null, root);
    root.remove();
  }
});

function mount(onAdd = vi.fn()) {
  const root = document.createElement("div");
  document.body.appendChild(root);
  roots.push(root);
  render(<NewTodoField onAdd={onAdd} />, root);
  const input = () => root.querySelector<HTMLInputElement>("input[aria-label='New todo']")!;
  return { root, input, onAdd };
}

function type(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function enter(input: HTMLInputElement) {
  input.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
  );
}

describe("NewTodoField", () => {
  it("creates a todo with a timer from one sentence and clears the field", async () => {
    const { input, onAdd } = mount();
    const before = Date.now();

    type(input(), "Call the bank in 25 minutes");
    enter(input());

    expect(onAdd).toHaveBeenCalledTimes(1);
    const [todo] = onAdd.mock.calls[0]! as [{ title: string; endAt?: number }];
    expect(todo.title).toBe("Call the bank");
    expect(todo.endAt).toBeGreaterThanOrEqual(before + 25 * 60_000);
    expect(todo.endAt).toBeLessThanOrEqual(Date.now() + 25 * 60_000);
    await vi.waitFor(() => expect(input().value).toBe(""));
  });

  it("creates a todo without a timer from plain text", () => {
    const { input, onAdd } = mount();
    type(input(), "buy milk");
    enter(input());
    expect(onAdd).toHaveBeenCalledWith({ title: "buy milk" });
  });

  it("ignores blank text", () => {
    const { input, onAdd } = mount();
    type(input(), "   ");
    enter(input());
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("keeps a bare time in the field and marks it invalid", async () => {
    const { input, onAdd } = mount();
    type(input(), "25m");
    enter(input());
    expect(onAdd).not.toHaveBeenCalled();
    expect(input().value).toBe("25m");
    await vi.waitFor(() => expect(input().getAttribute("aria-invalid")).toBe("true"));
  });

  it("previews the timer it read while typing", async () => {
    const { root, input } = mount();
    const hint = () => root.querySelector("[data-testid='zen-new-todo-timer']");
    expect(hint()).toBeNull();

    type(input(), "tea 10m");
    await vi.waitFor(() => expect(hint()?.textContent).toMatch(/10\s*m/));

    type(input(), "tea");
    await vi.waitFor(() => expect(hint()).toBeNull());
  });

  it("grows with what is typed", async () => {
    const { input } = mount();
    const empty = Number(input().getAttribute("size"));
    const long = "a much longer todo than the placeholder could ever hold";
    type(input(), long);
    await vi.waitFor(() =>
      expect(Number(input().getAttribute("size"))).toBeGreaterThan(
        Math.max(empty, long.length - 1),
      ),
    );
  });
});
