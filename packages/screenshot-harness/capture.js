import { mkdir } from "node:fs/promises";
import path from "node:path";
import { test } from "@playwright/test";

/**
 * Light keeps the bare file names; dark goes to `dark/` with the same names.
 * An app whose theme follows the system colour scheme gets both for free.
 */
export function defaultThemes(outputDir) {
  return [
    { name: "light", colorScheme: "light", outputDir },
    { name: "dark", colorScheme: "dark", outputDir: path.join(outputDir, "dark") },
  ];
}

/** The union of every box the selector matches, plus a margin. */
async function clipAround(page, selector, margin = 12) {
  const boxes = await page
    .locator(selector)
    .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().toJSON()));
  const left = Math.min(...boxes.map((box) => box.left)) - margin;
  const top = Math.min(...boxes.map((box) => box.top)) - margin;
  const right = Math.max(...boxes.map((box) => box.right)) + margin;
  const bottom = Math.max(...boxes.map((box) => box.bottom)) + margin;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Registers one Playwright test per capture per theme.
 * See capture.d.ts for the option types.
 */
export function captureScenes({
  captures,
  outputDir,
  themes = defaultThemes(outputDir),
  clips = {},
  pageUrl = (scene) => `/screenshots/index.html?scene=${scene}`,
  describe = "Screenshots",
}) {
  for (const theme of themes) {
    test.describe(`${describe} (${theme.name})`, () => {
      test.use({ colorScheme: theme.colorScheme });

      test.beforeAll(async () => {
        await mkdir(theme.outputDir, { recursive: true });
      });

      for (const capture of captures) {
        test(capture.file, async ({ page }) => {
          await page.goto(pageUrl(capture.scene));
          await capture.ready?.(page);
          await capture.after?.(page);
          const options = {
            path: path.join(theme.outputDir, capture.file),
            animations: "disabled",
          };
          if (capture.around) {
            await page.screenshot({ ...options, clip: await clipAround(page, capture.around) });
          } else if (capture.locator) {
            await page.locator(capture.locator).screenshot(options);
          } else if (capture.clip) {
            const selector = clips[capture.clip];
            if (!selector) throw new Error(`Unknown clip "${capture.clip}"`);
            await page.locator(selector).screenshot(options);
          } else {
            await page.screenshot({ ...options, fullPage: capture.fullPage === true });
          }
        });
      }
    });
  }
}
