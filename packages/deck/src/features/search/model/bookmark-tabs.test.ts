import { describe, expect, it, vi } from "vitest";
import { bookmarkTabs } from "./bookmark-tabs";
import type { TabInfo } from "../../../shared/types";

const tab = (extra: Partial<TabInfo>): TabInfo =>
  ({
    id: null,
    title: "Title",
    url: "https://x.test/",
    favIconUrl: "",
    windowId: 1,
    ...extra,
  }) as TabInfo;

function fakeApi(barChildren: unknown[] = []) {
  const created: Record<string, unknown>[] = [];
  const api = {
    getTree: async () => [
      { children: [{ id: "1", title: "Bookmarks bar", children: barChildren }] },
    ],
    create: vi.fn(async (node: Record<string, unknown>) => {
      created.push(node);
      if (typeof node.url === "string" && node.url.startsWith("chrome://")) {
        throw new Error("unsupported scheme");
      }
      return { id: node.parentId === "1" ? "folder-1" : `bm-${created.length}` };
    }),
  };
  return { api, created };
}

describe("bookmarkTabs", () => {
  it("creates the named folder in the bookmarks bar and bookmarks every URL", async () => {
    const { api, created } = fakeApi();
    const added = await bookmarkTabs(api, "Trips", [
      tab({ title: "One", url: "https://one.test/" }),
      tab({ title: "Two", url: "http://two.test/", customLabel: "My two" }),
      tab({ title: "Internal", url: "chrome://extensions/" }),
      tab({ title: "Empty", url: "" }),
    ]);
    expect(created[0]).toEqual({ parentId: "1", title: "Trips" });
    expect(created.slice(1)).toEqual([
      { parentId: "folder-1", title: "One", url: "https://one.test/" },
      { parentId: "folder-1", title: "My two", url: "http://two.test/" },
      { parentId: "folder-1", title: "Internal", url: "chrome://extensions/" },
    ]);
    expect(added).toBe(2);
  });

  it("reuses a same-named folder in the bar instead of creating another", async () => {
    const { api, created } = fakeApi([{ id: "existing", title: "Trips", children: [] }]);
    await bookmarkTabs(api, "Trips", [tab({ title: "One" })]);
    expect(created).toEqual([
      { parentId: "existing", title: "One", url: "https://x.test/" },
    ]);
  });
});
