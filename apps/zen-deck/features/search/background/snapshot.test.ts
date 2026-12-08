import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createCachedSnapshotReader,
  createSnapshotReader,
  registerSnapshotChangeNotifications,
} from "@/features/search/background/snapshot";

describe("createSnapshotReader", () => {
  it("loads tabs, spaces, and timers in one payload", async () => {
    const getSnapshot = createSnapshotReader({
      queryTabs: vi.fn(async (anchorTabId) => [
        { id: anchorTabId ?? 1, title: "Tab", url: "https://x.test", favIconUrl: "", windowId: 1 },
      ]),
      getSpaces: vi.fn(async () => [{ id: "space-a", name: "Work", isActive: true }]),
      getTimers: vi.fn(async () => [
        { timerId: "t1", tabId: 1, endAt: 99, originalLabel: "", title: "Tab", url: "" },
      ]),
    });

    await expect(getSnapshot(4)).resolves.toEqual({
      tabs: [{ id: 4, title: "Tab", url: "https://x.test", favIconUrl: "", windowId: 1 }],
      spaces: [{ id: "space-a", name: "Work", isActive: true }],
      timers: [{ timerId: "t1", tabId: 1, endAt: 99, originalLabel: "", title: "Tab", url: "" }],
      statuses: [],
      tags: [],
    });
  });

  it("asks for status colors for the browser IDs of the open tabs", async () => {
    const getStatuses = vi.fn(async () => [{ tabId: 4, light: "red" as const }]);
    const getSnapshot = createSnapshotReader({
      queryTabs: vi.fn(async () => [
        { id: 4, title: "Tab", url: "https://x.test", favIconUrl: "", windowId: 1 },
        { id: null, title: "Essential", url: "https://x.test", favIconUrl: "", windowId: 1 },
      ]),
      getSpaces: vi.fn(async () => []),
      getTimers: vi.fn(async () => []),
      getStatuses,
    });

    const snapshot = await getSnapshot();

    expect(getStatuses).toHaveBeenCalledWith([4]);
    expect(snapshot.statuses).toEqual([{ tabId: 4, light: "red" }]);
  });

  it("merges stored last-opened times onto tabs", async () => {
    const getSnapshot = createSnapshotReader({
      queryTabs: vi.fn(async () => [
        {
          id: 2,
          title: "Issue",
          url: "https://x.test",
          favIconUrl: "",
          windowId: 1,
          lastOpenedAt: 50,
        },
      ]),
      getSpaces: vi.fn(async () => []),
      getTimers: vi.fn(async () => []),
      readLastOpened: vi.fn(async () => ({ "2": 200 })),
    });

    await expect(getSnapshot()).resolves.toMatchObject({
      tabs: [{ id: 2, lastOpenedAt: 200 }],
    });
  });

  it("passes open tab ids to getTimers so it does not query tabs again", async () => {
    const getTimers = vi.fn(async () => []);
    const getSnapshot = createSnapshotReader({
      queryTabs: vi.fn(async () => [
        { id: 4, title: "Tab", url: "https://x.test", favIconUrl: "", windowId: 1 },
      ]),
      getSpaces: vi.fn(async () => []),
      getTimers,
    });

    await getSnapshot();
    expect(getTimers).toHaveBeenCalledWith([4]);
  });
});

describe("createCachedSnapshotReader", () => {
  it("reuses the last payload until it is invalidated", async () => {
    const read = vi.fn(async () => ({
      tabs: [],
      spaces: [],
      timers: [],
      todos: [],
      statuses: [],
      tags: [],
    }));
    const cache = createCachedSnapshotReader(read);

    await cache.getSnapshot(1);
    await cache.getSnapshot(1);
    expect(read).toHaveBeenCalledTimes(1);

    cache.invalidate();
    await cache.getSnapshot(1);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("does not hand out a read that began before an invalidation", async () => {
    const empty = { tabs: [], spaces: [], timers: [], statuses: [], tags: [] };
    const resolvers: Array<(value: typeof empty) => void> = [];
    const read = vi.fn(() => new Promise<typeof empty>((resolve) => resolvers.push(resolve)));
    const cache = createCachedSnapshotReader(read);

    const stale = cache.getSnapshot(1);
    cache.invalidate();
    const fresh = cache.getSnapshot(1);
    expect(read).toHaveBeenCalledTimes(2);
    expect(fresh).not.toBe(stale);

    resolvers[0]?.(empty);
    resolvers[1]?.(empty);
    await Promise.all([stale, fresh]);
  });
});

describe("registerSnapshotChangeNotifications", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function installBrowser() {
    const sendMessage = vi.fn(async () => undefined);
    const listeners: {
      onUpdated?: (tabId: number, changeInfo: Record<string, unknown>) => void;
    } = {};
    const addListener = vi.fn();
    const removeListener = vi.fn();

    Object.assign(globalThis, {
      browser: {
        runtime: { sendMessage },
        storage: { onChanged: { addListener, removeListener } },
        tabs: {
          onCreated: { addListener, removeListener },
          onRemoved: { addListener, removeListener },
          onUpdated: {
            addListener: (
              listener: (tabId: number, changeInfo: Record<string, unknown>) => void,
            ) => {
              listeners.onUpdated = listener;
            },
            removeListener,
          },
          onActivated: { addListener, removeListener },
          onMoved: { addListener, removeListener },
        },
      },
    });

    return { sendMessage, listeners };
  }

  it("notifies on url or title changes, not favicon or load-complete", () => {
    vi.useFakeTimers();
    const { sendMessage, listeners } = installBrowser();
    const stop = registerSnapshotChangeNotifications(150);

    listeners.onUpdated?.(1, { favIconUrl: "https://x.test/icon.png" });
    listeners.onUpdated?.(1, { status: "complete" });
    vi.advanceTimersByTime(150);
    expect(sendMessage).not.toHaveBeenCalled();

    listeners.onUpdated?.(1, { url: "https://x.test/next" });
    vi.advanceTimersByTime(150);
    expect(sendMessage).toHaveBeenCalledTimes(1);

    listeners.onUpdated?.(1, { title: "New title" });
    vi.advanceTimersByTime(150);
    expect(sendMessage).toHaveBeenCalledTimes(2);

    stop();
  });

  // Closing a pinned tab in Zen only unloads it. Zen then selects its hidden
  // empty tab, which fires no onActivated, so the discard is the only event
  // left to drop a snapshot that still marks the pinned tab as current.
  it("notifies when a tab is unloaded or loaded again", () => {
    vi.useFakeTimers();
    const { sendMessage, listeners } = installBrowser();
    const invalidate = vi.fn();
    const stop = registerSnapshotChangeNotifications(150, invalidate);

    listeners.onUpdated?.(118, { discarded: true });
    expect(invalidate).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(150);
    expect(sendMessage).toHaveBeenCalledTimes(1);

    listeners.onUpdated?.(118, { discarded: false });
    expect(invalidate).toHaveBeenCalledTimes(2);

    stop();
  });

  it("invalidates on each event, before the debounced broadcast", () => {
    vi.useFakeTimers();
    const { sendMessage, listeners } = installBrowser();
    const invalidate = vi.fn();
    const stop = registerSnapshotChangeNotifications(150, invalidate);

    listeners.onUpdated?.(1, { url: "https://x.test/next" });
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(sendMessage).not.toHaveBeenCalled();
    vi.advanceTimersByTime(150);
    expect(sendMessage).toHaveBeenCalledTimes(1);

    stop();
  });
});
