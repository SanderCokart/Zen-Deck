import { describe, expect, it, vi } from "vitest";
import {
  createExternalTabReuse,
  isChromeExternalOpen,
  reuseTabForUrl,
  type ChromeExternalTabReuseDeps,
} from "./external-tab";

const ISSUE = "https://gitlab.example.com/group/app/-/issues/42";

function deps(partial: Partial<ChromeExternalTabReuseDeps> = {}): ChromeExternalTabReuseDeps {
  return {
    listTabs: vi.fn(async () => [{ id: 4, url: ISSUE, lastOpenedAt: 20 }]),
    activateTab: vi.fn(async () => undefined),
    removeTab: vi.fn(async () => undefined),
    isEnabled: vi.fn(async () => true),
    ...partial,
  };
}

describe("isChromeExternalOpen", () => {
  it("watches http(s) and still-blank tabs with no opener", () => {
    expect(isChromeExternalOpen({ id: 9, url: ISSUE })).toBe(true);
    expect(isChromeExternalOpen({ id: 9, url: "about:blank" })).toBe(true);
    expect(isChromeExternalOpen({ id: 9, url: "" })).toBe(true);
  });

  it("ignores in-page opens and the New Tab page", () => {
    expect(isChromeExternalOpen({ id: 9, openerTabId: 4, url: ISSUE })).toBe(false);
    expect(isChromeExternalOpen({ id: 9, url: "chrome://newtab/" })).toBe(false);
  });
});

describe("reuseTabForUrl", () => {
  it("focuses the existing tab and closes the duplicate", async () => {
    const harness = deps();
    await reuseTabForUrl(9, `${ISSUE}?utm_source=email`, harness, 1);
    expect(harness.activateTab).toHaveBeenCalledWith(4);
    expect(harness.removeTab).toHaveBeenCalledWith(9);
  });

  it("leaves the new tab when reuse is off or the URL is new", async () => {
    const off = deps({ isEnabled: vi.fn(async () => false) });
    await reuseTabForUrl(9, ISSUE, off, 1);
    expect(off.removeTab).not.toHaveBeenCalled();

    const fresh = deps({
      listTabs: vi.fn(async () => [{ id: 4, url: "https://example.com/other", lastOpenedAt: 1 }]),
    });
    await reuseTabForUrl(9, ISSUE, fresh, 1);
    expect(fresh.removeTab).not.toHaveBeenCalled();
  });

  it("does not close the new tab when focusing the existing one fails", async () => {
    const harness = deps({
      activateTab: vi.fn(async () => {
        throw new Error("window focus failed");
      }),
    });
    await reuseTabForUrl(9, ISSUE, harness, 1);
    expect(harness.removeTab).not.toHaveBeenCalled();
  });
});

describe("reuse is per window", () => {
  it("only lists the tabs of the window the new tab opened in", async () => {
    const harness = deps();
    await reuseTabForUrl(9, ISSUE, harness, 7);
    expect(harness.listTabs).toHaveBeenCalledWith(7);
  });
});

describe("createExternalTabReuse", () => {
  it("reuses once the created tab's URL is known", async () => {
    const harness = deps();
    const reuse = createExternalTabReuse(harness);

    reuse.onCreated({ id: 9, windowId: 1, url: "about:blank" });
    expect(harness.removeTab).not.toHaveBeenCalled();

    reuse.onUpdated(9, { url: ISSUE }, { id: 9, url: ISSUE });
    await vi.waitFor(() => {
      expect(harness.removeTab).toHaveBeenCalledWith(9);
    });
    expect(harness.activateTab).toHaveBeenCalledWith(4);
  });

  it("does not treat another just-opened tab as the original", async () => {
    const harness = deps({
      listTabs: vi.fn(async () => [
        { id: 8, url: ISSUE, lastOpenedAt: 1 },
        { id: 9, url: ISSUE, lastOpenedAt: 2 },
      ]),
    });
    const reuse = createExternalTabReuse(harness);
    reuse.onCreated({ id: 8, windowId: 1, url: ISSUE });
    reuse.onCreated({ id: 9, windowId: 1, url: ISSUE });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(harness.removeTab).not.toHaveBeenCalled();
  });
});
