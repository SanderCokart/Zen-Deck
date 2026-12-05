import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseForgeUrl, type ForgeIssueEntry } from "@/features/forge/model/forge-label";
import { UpcomingTimersStrip } from "@/features/timers/ui/UpcomingTimersStrip";
import { TOOLTIP_DELAY_MS } from "@/shared/ui/primitives/Tooltip";
import type { TabInfo, TabTimer } from "@/shared/types";

function timer(partial: Pick<TabTimer, "tabId" | "title" | "endAt">): TabTimer {
  return { timerId: String(partial.tabId), originalLabel: "", url: "", ...partial };
}

function tab(id: number, title: string, url: string): TabInfo {
  return { id, title, url, favIconUrl: "", windowId: 1 };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("UpcomingTimersStrip", () => {
  it("opens a timer's tab from the chip, and edit and clear without leaving", () => {
    const onActivate = vi.fn();
    const onEdit = vi.fn();
    const onClear = vi.fn();
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <UpcomingTimersStrip
        timers={[
          timer({ tabId: 1, title: "Soon", endAt: Date.now() + 60_000 }),
          timer({ tabId: 2, title: "Later", endAt: Date.now() + 3_600_000 }),
        ]}
        onActivateTimer={onActivate}
        onEditTimer={onEdit}
        onClearTimer={onClear}
      />,
      root,
    );

    const chips = [...root.querySelectorAll("[data-testid='zen-upcoming-timer']")];
    expect(chips).toHaveLength(2);
    expect(chips[0]?.textContent).toContain("Soon");
    const clear = chips[0]!.querySelector<HTMLButtonElement>("button[aria-label='Clear timer']")!;
    const edit = chips[0]!.querySelector<HTMLButtonElement>("button[aria-label='Edit timer']")!;
    const title = chips[0]!.querySelector<HTMLButtonElement>("button[aria-label^='Soon']")!;
    expect(clear.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(title.compareDocumentPosition(edit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    title.click();
    expect(onActivate).toHaveBeenCalledWith(1);

    edit.click();
    expect(onEdit).toHaveBeenCalledWith(1);
    expect(onActivate).toHaveBeenCalledTimes(1);

    clear.click();
    expect(onClear).toHaveBeenCalledWith(1);
    expect(onActivate).toHaveBeenCalledTimes(1);

    render(null, root);
    root.remove();
  });

  it("shows issue, request and tab identity on the chips", () => {
    const issueTab = tab(2, "Fix search", "https://gitlab.com/acme/p/-/issues/12");
    const prTab = tab(3, "Improve filters", "https://github.com/acme/p/pull/45");
    const plainTab = tab(4, "Architecture guide", "https://docs.example.com/architecture");
    const issueRef = parseForgeUrl(issueTab.url)!;
    const prRef = parseForgeUrl(prTab.url)!;
    const entries: ForgeIssueEntry[] = [
      { ref: issueRef, tab: issueTab, title: "Fix search", projectLabel: "acme" },
      { ref: prRef, tab: prTab, title: "Improve filters", projectLabel: "acme" },
    ];
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(
      <UpcomingTimersStrip
        timers={[
          timer({ tabId: 2, title: "Fix search", endAt: Date.now() + 60_000 }),
          timer({ tabId: 3, title: "Improve filters", endAt: Date.now() + 120_000 }),
          timer({ tabId: 4, title: "Architecture guide", endAt: Date.now() + 180_000 }),
        ]}
        tabs={[issueTab, prTab, plainTab]}
        forgeEntries={entries}
        onActivateTimer={() => undefined}
      />,
      root,
    );

    const text = root.querySelector("[data-testid='zen-upcoming-timers']")?.textContent ?? "";
    expect(text).toContain("ISSUE");
    expect(text).toContain("#12");
    expect(text).toContain("PR");
    expect(text).toContain("#45");
    expect(text).toContain("Architecture guide");

    render(null, root);
    root.remove();
  });

  it("shows a hover card for a truncated timer title", async () => {
    vi.useFakeTimers();
    const root = document.createElement("div");
    root.setAttribute("data-zen-ui", "");
    document.body.appendChild(root);
    render(
      <UpcomingTimersStrip
        timers={[
          timer({
            tabId: 4,
            title: "A very long architecture guide title",
            endAt: Date.now() + 180_000,
          }),
        ]}
        onActivateTimer={() => undefined}
      />,
      root,
    );

    const title = root.querySelector<HTMLElement>(
      "[data-testid='zen-upcoming-timer'] .truncate",
    )!;
    Object.defineProperty(title, "clientWidth", { configurable: true, value: 100 });
    Object.defineProperty(title, "scrollWidth", { configurable: true, value: 240 });
    title.dispatchEvent(new MouseEvent("mouseenter"));
    await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS);

    const card = root.querySelector("[data-testid='zen-hover-card']");
    expect(card?.textContent).toBe("A very long architecture guide title");

    render(null, root);
    root.remove();
  });

  it("renders nothing without timers", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    render(<UpcomingTimersStrip timers={[]} onActivateTimer={() => undefined} />, root);
    expect(root.querySelector("[data-testid='zen-upcoming-timers']")).toBeNull();
    render(null, root);
    root.remove();
  });
});
