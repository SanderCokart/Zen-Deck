import { beforeEach, describe, expect, it, vi } from "vitest";
import { createForgeLabelService } from "./forge-label-service";
import { FORGE_LABELS_STORAGE_KEY } from "@browser-deck/deck/features/forge/model/forge-labels";

const URL = "https://github.com/o/r/issues/3";
let storage: Record<string, unknown>;

beforeEach(() => {
  storage = {};
  vi.stubGlobal("browser", {
    storage: {
      local: {
        get: vi.fn(async (key: string) => ({ [key]: storage[key] })),
        set: vi.fn(async (items: Record<string, unknown>) => Object.assign(storage, items)),
      },
    },
    runtime: { sendMessage: vi.fn(async () => undefined) },
  });
});

function service(pages: object[], enabled = true) {
  const getPageInfo = vi.fn(async () => pages.shift() ?? {});
  return {
    getPageInfo,
    svc: createForgeLabelService({
      getPageInfo,
      isEnabled: async () => enabled,
      wait: async () => undefined,
      now: () => 5,
    }),
  };
}

describe("forge label service", () => {
  it("waits for the label list, then remembers it", async () => {
    const { svc } = service([{ url: URL }, { url: URL, labels: [{ name: "bug" }] }]);
    await svc.collect(1, URL);
    expect(Object.values(await svc.read())[0]?.labels).toEqual([{ name: "bug" }]);
  });

  it("ignores another page answering mid-navigation", async () => {
    const { svc } = service([{ url: "https://github.com/o/r/issues/4", labels: [{ name: "x" }] }]);
    await svc.collect(1, URL);
    expect(storage[FORGE_LABELS_STORAGE_KEY]).toBeUndefined();
  });

  it("does nothing while the setting is off", async () => {
    const { svc, getPageInfo } = service([], false);
    await svc.collect(1, URL);
    expect(getPageInfo).not.toHaveBeenCalled();
  });
});
