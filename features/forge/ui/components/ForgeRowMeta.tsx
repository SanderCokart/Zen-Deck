import type { ComponentChildren } from "preact";
import { TagChips } from "@/features/tags/ui/TagButton";
import type { TabInfo } from "@/shared/types";

/**
 * The second line of an issue, request or todo row. Icon actions sit on the
 * left; a todo also shows its request target before those actions. Tags follow.
 * Issue folders already name the target, so those rows leave it off.
 */
export function ForgeRowMeta({
  tab,
  targetBranch,
  targetTestId = "zen-todo-target",
  children,
}: {
  tab: TabInfo;
  targetBranch?: string;
  targetTestId?: string;
  children: ComponentChildren;
}) {
  return (
    <div class="zs-row-meta">
      {targetBranch ? (
        <span class="zs-tree-chip" data-testid={targetTestId}>
          → {targetBranch}
        </span>
      ) : undefined}
      {children}
      <TagChips tab={tab} class="min-w-0 flex-1" />
    </div>
  );
}
