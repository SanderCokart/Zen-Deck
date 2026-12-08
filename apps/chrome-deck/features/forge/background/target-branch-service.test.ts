import { afterEach, describe, expect, it, vi } from "vitest";
import { createTargetBranchService } from "./target-branch-service";
import { FORGE_TARGET_BRANCHES_STORAGE_KEY } from "@browser-deck/deck/features/forge/model/target-branch";
import type { ForgePageInfo } from "@browser-deck/deck/features/forge/model/forge-label";

const PR_URL = "https://github.com/shadcn-ui/ui/pull/13069";
const PR_KEY = "github.com/shadcn-ui/ui/pull_request/13069";

function stubStorage(initial: Record<string, unknown> = {}) {
  const values: Record<string, unknown> = { ...initial };
  const set = vi.fn(async (items: Record<string, unknown>) => {
    Object.assign(values, items);
  });
  Object.assign(globalThis, {
    browser: {
      storage: {
        local: {
          get: vi.fn(async (key: string) => (key in values ? { [key]: values[key] } : {})),
          set,
        },
      },
      runtime: { sendMessage: vi.fn(async () => undefined) },
    },
  });
  return { values, set };
}

function service(pages: ForgePageInfo[]) {
  const getPageInfo = vi.fn(async () => pages.shift() ?? {});
  return {
    getPageInfo,
    service: createTargetBranchService({ getPageInfo, wait: async () => {}, now: () => 50 }),
  };
}

describe("target branch service", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "browser");
  });

  it("asks again until the GitHub PR page shows the base branch, then remembers it", async () => {
    const { values } = stubStorage();
    const { getPageInfo, service: branches } = service([
      { url: PR_URL },
      { url: PR_URL, targetBranch: "main" },
    ]);

    await branches.collect(4, PR_URL);

    expect(getPageInfo).toHaveBeenCalledTimes(2);
    expect(values[FORGE_TARGET_BRANCHES_STORAGE_KEY]).toEqual({
      [PR_KEY]: { branch: "main", savedAt: 50 },
    });
  });

  it("ignores an answer from the page the tab is navigating away from", async () => {
    const { set } = stubStorage();
    const { service: branches } = service([
      { url: "https://github.com/shadcn-ui/ui/pull/1", targetBranch: "develop" },
    ]);

    await branches.collect(4, PR_URL);

    expect(set).not.toHaveBeenCalled();
  });

  it("skips issues", async () => {
    stubStorage();
    const { getPageInfo, service: branches } = service([]);

    await branches.collect(4, "https://github.com/shadcn-ui/ui/issues/3");

    expect(getPageInfo).not.toHaveBeenCalled();
  });
});
