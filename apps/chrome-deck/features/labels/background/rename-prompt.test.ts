import { describe, expect, it, vi } from "vitest";
import { promptAndRenameTab } from "./rename-prompt";

describe("promptAndRenameTab", () => {
  it("stores the typed name and applies it to the page", async () => {
    const set = vi.fn(async () => "Handbook");
    const apply = vi.fn(async () => undefined);
    const notify = vi.fn();
    await promptAndRenameTab(4, {
      prompt: async () => "  Handbook  ",
      currentTitle: async () => "Docs",
      set,
      apply,
      notify,
    });
    expect(set).toHaveBeenCalledWith(4, "  Handbook  ");
    expect(apply).toHaveBeenCalledWith(4, "Handbook");
    expect(notify).toHaveBeenCalled();
  });

  it("clears the name when the prompt is submitted empty", async () => {
    const set = vi.fn(async () => undefined);
    const apply = vi.fn(async () => undefined);
    await promptAndRenameTab(4, {
      prompt: async () => "",
      currentTitle: async () => "Handbook",
      set,
      apply,
      notify: () => undefined,
    });
    expect(set).toHaveBeenCalledWith(4, "");
    expect(apply).toHaveBeenCalledWith(4, undefined);
  });

  it("leaves the name when the prompt is cancelled", async () => {
    const set = vi.fn();
    await promptAndRenameTab(4, {
      prompt: async () => null,
      currentTitle: async () => "Docs",
      set,
      apply: async () => undefined,
      notify: () => undefined,
    });
    expect(set).not.toHaveBeenCalled();
  });
});
