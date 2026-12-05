import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TreeNode } from "@/shared/ui/primitives/TreeNode";

const roots: HTMLElement[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    render(null, root);
    root.remove();
  }
});

describe("TreeNode", () => {
  it("opens the project from the name, and toggles from the platform prefix", () => {
    const onOpen = vi.fn();
    const onToggle = vi.fn();
    const root = document.createElement("div");
    document.body.append(root);
    roots.push(root);
    render(
      <TreeNode
        prefix="GitLab · "
        label="acme/project"
        open
        onToggle={onToggle}
        onOpen={onOpen}
        openLabel="Open acme/project"
        count={2}
      >
        <p>kids</p>
      </TreeNode>,
      root,
    );

    const open = root.querySelector<HTMLButtonElement>("[data-testid='zen-forge-open-project']")!;
    expect(open.textContent).toBe("acme/project");
    expect(open.textContent).not.toContain("GitLab");
    open.click();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onToggle).not.toHaveBeenCalled();

    const prefix = [...root.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("GitLab"),
    )!;
    prefix.click();
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
