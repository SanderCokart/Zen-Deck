import { describe, expect, it, vi } from "vitest";
import { promptAndRenameTab } from "./rename-prompt";

describe("promptAndRenameTab", () => {
  it("stores the typed name", async () => {
    const set = vi.fn(async () => "Handbook");
    const notify = vi.fn();
    await promptAndRenameTab(4, {
      prompt: async () => "  Handbook  ",
      currentTitle: async () => "Docs",
      set,
      notify,
    });
    expect(set).toHaveBeenCalledWith(4, "  Handbook  ");
    expect(notify).toHaveBeenCalled();
  });

  it("clears the name when the prompt is submitted empty", async () => {
    const set = vi.fn(async () => undefined);
    await promptAndRenameTab(4, {
      prompt: async () => "",
      currentTitle: async () => "Handbook",
      set,
      notify: () => undefined,
    });
    expect(set).toHaveBeenCalledWith(4, "");
  });

  it("leaves the name when the prompt is cancelled", async () => {
    const set = vi.fn();
    await promptAndRenameTab(4, {
      prompt: async () => null,
      currentTitle: async () => "Docs",
      set,
      notify: () => undefined,
    });
    expect(set).not.toHaveBeenCalled();
  });
});
