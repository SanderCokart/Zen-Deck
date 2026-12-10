import { describe, expect, it, vi } from "vitest";
import { applyForgeTabLabel, isForgeAutoLabel } from "./auto-label";

describe("isForgeAutoLabel", () => {
  it("recognises ISSUE, MR and PR prefixes", () => {
    expect(isForgeAutoLabel("ISSUE: #12 - Example")).toBe(true);
    expect(isForgeAutoLabel("MR: #9 - !8 - Change")).toBe(true);
    expect(isForgeAutoLabel("PR: !4 - Pull")).toBe(true);
    expect(isForgeAutoLabel("Handbook")).toBe(false);
    expect(isForgeAutoLabel("")).toBe(false);
  });
});

describe("applyForgeTabLabel", () => {
  const issue = {
    id: 4,
    url: "https://github.com/acme/app/issues/12",
    title: "Example issue (#12)",
    status: "complete",
  };

  it("stores ISSUE/MR/PR names from the page title and body", async () => {
    const setLabel = vi.fn(async (_id: number, label: string) => label);
    const notify = vi.fn();

    await expect(
      applyForgeTabLabel(
        {
          id: 5,
          url: "https://gitlab.com/acme/app/-/merge_requests/8",
          title: "Example change",
          status: "complete",
        },
        {
          getPageInfo: async () => ({ title: "Example change", bodyText: "Closes #41" }),
          currentLabel: async () => undefined,
          setLabel,
          notify,
        },
      ),
    ).resolves.toBe("MR: #41 - !8 - Example change");
    expect(setLabel).toHaveBeenCalledWith(5, "MR: #41 - !8 - Example change");
    expect(notify).toHaveBeenCalled();
  });

  it("labels a GitHub issue from the tab title when the page has no extra info", async () => {
    const setLabel = vi.fn(async (_id: number, label: string) => label);
    await applyForgeTabLabel(issue, {
      getPageInfo: async () => ({}),
      currentLabel: async () => undefined,
      setLabel,
      notify: () => undefined,
    });
    expect(setLabel).toHaveBeenCalledWith(4, "ISSUE: #12 - Example issue");
  });

  it("leaves a name the user typed", async () => {
    const setLabel = vi.fn();
    await expect(
      applyForgeTabLabel(issue, {
        getPageInfo: async () => ({ title: "Example issue" }),
        currentLabel: async () => "My bug",
        setLabel,
        notify: () => undefined,
      }),
    ).resolves.toBeUndefined();
    expect(setLabel).not.toHaveBeenCalled();
  });

  it("refreshes a previous auto label when the related issue appears", async () => {
    const setLabel = vi.fn(async (_id: number, label: string) => label);
    await applyForgeTabLabel(
      {
        id: 5,
        url: "https://gitlab.com/acme/app/-/merge_requests/8",
        title: "Example change",
        status: "complete",
      },
      {
        getPageInfo: async () => ({ title: "Example change", bodyText: "Fixes #41" }),
        currentLabel: async () => "MR: !8 - Example change",
        setLabel,
        notify: () => undefined,
      },
    );
    expect(setLabel).toHaveBeenCalledWith(5, "MR: #41 - !8 - Example change");
  });

  it("does nothing while the tab is still loading or is not a forge page", async () => {
    const setLabel = vi.fn();
    await applyForgeTabLabel(
      { ...issue, status: "loading" },
      { currentLabel: async () => undefined, setLabel, notify: () => undefined },
    );
    await applyForgeTabLabel(
      { id: 4, url: "https://example.com/docs", title: "Docs", status: "complete" },
      { currentLabel: async () => undefined, setLabel, notify: () => undefined },
    );
    expect(setLabel).not.toHaveBeenCalled();
  });

  it("clears an overlay name when a pin returns to a list URL", async () => {
    const setLabel = vi.fn(async () => undefined);
    const notify = vi.fn();
    await expect(
      applyForgeTabLabel(
        {
          id: 4,
          url: "https://github.com/acme/app/pulls",
          title: "Pull requests · acme/app",
          status: "complete",
        },
        {
          currentLabel: async () => "PR: !12 - Wandered",
          setLabel,
          notify,
        },
      ),
    ).resolves.toBeUndefined();
    expect(setLabel).toHaveBeenCalledWith(4, "");
    expect(notify).toHaveBeenCalled();
  });

  it("keeps a name the user typed on a page that is not a ticket", async () => {
    const setLabel = vi.fn(async () => undefined);
    await expect(
      applyForgeTabLabel(
        { id: 4, url: "https://example.com/docs", title: "Docs", status: "complete" },
        { currentLabel: async () => "My docs", setLabel, notify: () => undefined },
      ),
    ).resolves.toBe("My docs");
    expect(setLabel).not.toHaveBeenCalled();
  });
});
