import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Locator, type Page } from "@playwright/test";
import {
  captureScenes,
  type Capture as HarnessCapture,
} from "@browser-deck/screenshot-harness/capture";

const screenshotsRoot = path.join(
  fileURLToPath(new URL("..", import.meta.url)),
  "docs",
  "screenshots",
);

type Capture = HarnessCapture<"omnibar" | "popup" | "card">;

async function waitForSearch(page: Page, overlay: boolean) {
  await page.locator("[data-testid='zen-search-input']").waitFor();
  if (overlay) {
    await page.locator("[data-omnibar-stage='open']").waitFor();
  }
  await expect(page.locator("[data-testid='zen-search-item']").first()).toBeAttached();
}

async function waitForSidebar(page: Page) {
  await page.locator(".cd-sidebar").waitFor();
  await expect(page.locator(".cd-row").first()).toBeAttached();
  await expect(page.locator(".cd-new-tab")).toBeVisible();
}

async function tabRow(page: Page) {
  const row = page.getByRole("option", { name: /Architecture guide/ });
  await row.scrollIntoViewIfNeeded();
  return row;
}

/** Outlines a control so a screenshot shows where to find it. */
async function highlight(target: Locator) {
  await target.evaluate((element) => {
    if (element instanceof HTMLElement) {
      element.style.outline = "3px solid #f97316";
      element.style.outlineOffset = "-3px";
    }
  });
}

const captures: Capture[] = [
  {
    // The hero: the Alt+F overlay over a page, tab strip and toolbar and all.
    scene: "search-omnibar",
    file: "chrome-search.png",
    ready: (page) => waitForSearch(page, true),
  },
  {
    scene: "search-omnibar",
    file: "search-omnibar.png",
    ready: (page) => waitForSearch(page, true),
    clip: "omnibar",
  },
  {
    scene: "concept-simple",
    file: "concept-simple.png",
    ready: async (page) => {
      await waitForSearch(page, true);
      await expect(page.locator("[data-testid='zen-space-section']")).toHaveCount(0);
      await expect(page.locator("[data-testid='zen-essential-section']")).toHaveCount(0);
    },
    clip: "omnibar",
  },
  {
    scene: "search-omnibar",
    file: "search-query.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page.locator("[data-testid='zen-search-input']").fill("gitlab");
      await expect(page.getByText("Fix the search results").first()).toBeVisible();
    },
    clip: "omnibar",
  },
  {
    scene: "search-omnibar",
    file: "command-menu.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page.locator("[data-testid='zen-search-input']").fill(">");
      await expect(page.getByTestId("zen-tag-suggestions")).toBeVisible();
      await expect(page.getByTestId("zen-tag-suggestion").first()).toContainText(">close");
      await expect(page.getByTestId("zen-tag-suggestion").first()).toContainText("Unload the tab");
    },
    around: ".zs-search-lcd, [data-testid='zen-tag-suggestions']",
  },
  {
    scene: "search-omnibar",
    file: "command-close-all.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page.locator("[data-testid='zen-search-input']").fill(">close * search");
      await expect(page.getByTestId("zen-command-summary")).toContainText(
        "every tab that contains search",
      );
      await expect(page.getByTestId("zen-tab-pane-title")).toHaveText("To close");
    },
    clip: "omnibar",
  },
  {
    scene: "search-omnibar",
    file: "custom-todo-compose.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page.locator("[data-testid='zen-search-input']").fill("@call Sam in 20m");
      await expect(page.getByTestId("zen-search-todo-timer")).toBeVisible();
    },
    around: ".zs-search-lcd, [data-testid='zen-todo-column']",
  },
  {
    scene: "search-omnibar",
    file: "query-operator-status.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page.locator("[data-testid='zen-search-input']").fill("status:green");
      await expect(page.getByText("Improve tab search").first()).toBeVisible();
    },
    clip: "omnibar",
  },
  {
    scene: "search-omnibar",
    file: "query-tag.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page.locator("[data-testid='zen-search-input']").fill("tag:Bug");
      // The tagged issue is also a todo, so it sits in Todos as a row button.
      const entry = page.getByRole("button", { name: /Fix the search results/ }).first();
      await expect(entry).toBeVisible();
    },
    clip: "omnibar",
  },
  {
    scene: "search-omnibar",
    file: "issue-tags.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      // The tagged issue is also a todo, so it sits in Todos as a row button.
      const issue = page.getByRole("button", { name: /Fix the search results/ }).first();
      await issue.scrollIntoViewIfNeeded();
      await issue.hover();
      // The chips sit beside the row button, not inside it.
      await expect(page.getByRole("button", { name: "Remove tag Bug" })).toBeVisible();
    },
    clip: "omnibar",
  },
  {
    scene: "search-omnibar",
    file: "issues-grouped.png",
    ready: async (page) => {
      await waitForSearch(page, true);
      await expect(
        page.locator("[data-testid='zen-issue-folder']").filter({ hasText: "#123" }).first(),
      ).toBeVisible();
    },
    clip: "omnibar",
  },
  {
    scene: "collapsed-folders",
    file: "collapse-all.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page.locator("[data-testid='zen-collapse-tabs']").click();
      await expect(page.locator("[data-testid='zen-collapse-tabs']")).toHaveText("Expand all");
    },
    clip: "omnibar",
  },
  {
    scene: "timers-from-search",
    file: "timers-from-search.png",
    ready: async (page) => {
      await page.locator("[data-testid='zen-search-input']").waitFor();
      await page.locator("[data-omnibar-stage='open']").waitFor();
      await expect(page.getByText("Active timers")).toBeVisible();
    },
    clip: "omnibar",
  },
  {
    scene: "timer-form",
    file: "timer-form.png",
    ready: async (page) => {
      await page.locator("[data-testid='zen-search-input']").waitFor();
      await page.locator("[data-omnibar-stage='open']").waitFor();
      await expect(page.getByRole("textbox", { name: "Days" })).toBeVisible();
    },
    clip: "omnibar",
  },
  {
    scene: "search-omnibar",
    file: "tab-context-menu.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await (await tabRow(page)).click({ button: "right" });
      await expect(page.locator("[data-testid='zen-tab-context-menu']")).toBeVisible();
    },
  },
  {
    scene: "search-omnibar",
    file: "tab-status.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page
        .locator("[data-testid='zen-status-button']")
        .first()
        .evaluate((button) => {
          if (button instanceof HTMLButtonElement) {
            button.click();
          }
        });
      await expect(page.locator("[data-testid='zen-traffic-light-menu']")).toBeVisible();
    },
    locator: "[data-testid='zen-traffic-light-menu']",
  },
  {
    scene: "search-omnibar",
    file: "rename-tab.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await (await tabRow(page)).click({ button: "right" });
      await page.getByRole("menuitem", { name: "Rename" }).click();
      await expect(page.getByText("Rename tab")).toBeVisible();
    },
    around: ".zs-dialog",
  },
  {
    scene: "search-omnibar",
    file: "tab-move-to-folder.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await (await tabRow(page)).click({ button: "right" });
      await page.getByRole("menuitem", { name: "Move to folder" }).click();
      await expect(page.locator("[data-testid='zen-tab-folder-menu']")).toBeVisible();
    },
    clip: "omnibar",
  },
  {
    scene: "search-omnibar",
    file: "quick-actions.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      const row = page.getByRole("option", { name: /Architecture guide/ });
      await row.hover();
      await expect(row.getByTestId("zen-tab-actions")).toBeVisible();
    },
    locator: "[role='option']:has-text('Architecture guide')",
  },
  {
    scene: "search-omnibar",
    file: "pinned-url.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page
        .locator("[data-testid='zen-essential-grid'] [data-testid='zen-search-item']")
        .first()
        .click({ button: "right" });
      await page.getByRole("menuitem", { name: "Edit pinned URL" }).click();
      await expect(page.getByText("Edit pinned URL").first()).toBeVisible();
    },
    clip: "omnibar",
  },
  {
    scene: "search-omnibar",
    file: "web-search.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page.locator("[data-testid='zen-search-input']").fill("firefox keyboard shortcuts");
      await page.locator("[data-testid='zen-search-engine']").click();
      await expect(page.locator("[data-testid='zen-search-engine-menu']")).toBeVisible();
    },
    around:
      "[data-testid='zen-search-engine-picker'], [data-testid='zen-search-engine-menu'], [data-testid='zen-search-input']",
  },
  {
    scene: "shortcut-notice",
    file: "shortcut-notice.png",
    ready: async (page) => {
      await waitForSearch(page, true);
      await expect(page.getByTestId("zen-shortcut-notice")).toBeVisible();
    },
    clip: "omnibar",
  },
  {
    scene: "display-colors",
    file: "display-colors.png",
    ready: (page) => waitForSearch(page, true),
    clip: "omnibar",
  },
  {
    scene: "spacing-size-and-zoom",
    file: "spacing-size-and-zoom.png",
    ready: (page) => waitForSearch(page, true),
    clip: "omnibar",
  },
  {
    scene: "search-omnibar",
    file: "settings-gear.png",
    ready: (page) => waitForSearch(page, true),
    after: (page) => highlight(page.getByRole("button", { name: "Open display settings" })),
    clip: "omnibar",
  },
  {
    // The other hero: Deck's tab list in Chrome's side panel.
    scene: "sidebar",
    file: "chrome-sidebar.png",
    ready: (page) => waitForSidebar(page),
  },
  {
    scene: "sidebar",
    file: "sidebar.png",
    ready: (page) => waitForSidebar(page),
    locator: ".cd-sidebar",
  },
  {
    scene: "sidebar",
    file: "sidebar-picked.png",
    ready: (page) => waitForSidebar(page),
    after: async (page) => {
      const active = page.locator(".cd-row", { hasText: "Architecture guide" });
      const unloaded = page.locator(".cd-row", { hasText: "Release checklist" });
      await active.click({ modifiers: ["Control"] });
      await unloaded.click({ modifiers: ["Control"] });
      await expect(unloaded).toHaveAttribute("data-picked", "true");
    },
    locator: ".cd-sidebar",
  },
  {
    scene: "sidebar",
    file: "sidebar-tab-menu.png",
    ready: (page) => waitForSidebar(page),
    after: async (page) => {
      await page.locator(".cd-row", { hasText: "Staging dashboard" }).click({ button: "right" });
      await expect(page.locator("[data-testid='zen-tab-context-menu']")).toBeVisible();
    },
    around: "[data-testid='zen-tab-context-menu'], .cd-row:has-text('Staging dashboard')",
  },
  {
    scene: "sidebar",
    file: "sidebar-background-menu.png",
    ready: (page) => waitForSidebar(page),
    after: async (page) => {
      await page.locator(".cd-tail").click({ button: "right" });
      await expect(page.locator("[data-testid='cd-sidebar-menu']")).toBeVisible();
    },
    locator: "[data-testid='cd-sidebar-menu']",
  },
  {
    scene: "sidebar",
    file: "sidebar-space-menu.png",
    ready: (page) => waitForSidebar(page),
    after: async (page) => {
      await page.locator("[data-testid='cd-space']").first().click({ button: "right" });
      await expect(page.locator("[data-testid='cd-space-menu']")).toBeVisible();
    },
    locator: "[data-testid='cd-space-menu']",
  },
  {
    scene: "newtab",
    file: "chrome-newtab.png",
    ready: (page) => waitForSearch(page, false),
  },
  {
    scene: "search-popup",
    file: "search-popup.png",
    ready: (page) => waitForSearch(page, false),
    clip: "popup",
  },
  {
    scene: "display-settings",
    file: "complexity-settings.png",
    ready: async (page) => {
      await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
    },
    locator: "section:has([data-testid='zen-complexity-preset'])",
  },
  {
    scene: "display-settings",
    file: "theme-colors.png",
    ready: async (page) => {
      await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
      await expect(page.getByTestId("zen-theme-colors")).toBeVisible();
    },
    around: "[data-testid='zen-theme-colors']",
  },
  {
    scene: "custom-colors-settings",
    file: "custom-colors-settings.png",
    ready: async (page) => {
      await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
      await expect(page.getByTestId("zen-theme-colors")).toBeVisible();
      await expect(page.getByTestId("zen-theme-colors")).toContainText("#E0943A");
    },
    around: "[data-testid='zen-theme-colors']",
  },
  {
    scene: "display-settings",
    file: "gap-settings.png",
    ready: async (page) => {
      await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
    },
    locator: "section:has([data-testid='zen-gapPaddingRatio'])",
  },
  {
    scene: "display-settings",
    file: "sound-settings.png",
    ready: async (page) => {
      await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
    },
    locator: "section:has([data-testid='zen-sound-enabled'])",
  },
  {
    scene: "display-settings",
    file: "external-links-settings.png",
    ready: async (page) => {
      await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
    },
    after: async (page) => {
      await page.locator("[data-testid='zen-reuseExternalTabs']").check();
    },
    locator: "section:has([data-testid='zen-reuseExternalTabs'])",
  },
  {
    scene: "display-settings",
    file: "display-settings.png",
    ready: async (page) => {
      await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
    },
    fullPage: true,
  },
  {
    scene: "timer-popup",
    file: "timer-popup.png",
    ready: async (page) => {
      await expect(page.getByRole("textbox", { name: "Days" })).toBeVisible();
    },
    clip: "card",
  },
  {
    scene: "timer-popup",
    file: "timer-natural-language.png",
    ready: async (page) => {
      await expect(page.getByRole("textbox", { name: "Days" })).toBeVisible();
    },
    after: async (page) => {
      await page.getByPlaceholder(/tomorrow at 9am/).fill("friday at 5pm");
      await expect(page.getByText("Use a time like")).toHaveCount(0);
    },
    clip: "card",
  },
];

// The display theme defaults to "system", so the browser's colour scheme
// decides which theme renders: light keeps the bare names, dark goes to dark/.
captureScenes({
  captures,
  outputDir: screenshotsRoot,
  describe: "Chrome Deck README screenshots",
  clips: {
    omnibar: "[data-omnibar]",
    popup: "[data-harness-popup]",
    card: "[data-harness-card]",
  },
});
