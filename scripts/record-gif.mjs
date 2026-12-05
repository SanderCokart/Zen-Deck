// Records short demos of the mocked UI harness.
//
//   node scripts/record-gif.mjs                 # every flow
//   node scripts/record-gif.mjs command-preview # one flow
//
// GIF flows are written to docs/gifs; MP4 flows to docs/videos. Add flows to
// FLOWS below and mark MP4 outputs in MP4_FLOWS.
/* global document, HTMLElement, window */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));
const outDir = path.join(root, "docs", "gifs");
const videoDir = path.join(root, "docs", "videos");
const PORT = 4179;
const base = `http://127.0.0.1:${PORT}/screenshots/index.html`;
const SIZE = { width: 1500, height: 900 };
const VIDEO_SIZE = { width: 1920, height: 1080 };
const MP4_FLOWS = new Set(["command-preview"]);

const pause = (page, ms) => page.waitForTimeout(ms);

/**
 * Opens a harness scene. `prepare` runs before `readyAt`, so whatever it does
 * is trimmed from the recording.
 */
async function openScene(page, scene, extra = "", { prepare } = {}) {
  await page.goto(`${base}?scene=${scene}&busy=1${extra}`);
  await page.locator("[data-testid='zen-search-input']").waitFor();
  await page.locator("[data-omnibar-stage='open']").waitFor();
  await page.locator("[data-testid='zen-search-item']").first().waitFor();
  if (prepare) {
    await prepare(page);
    await pause(page, 300);
  }
  // The video starts blank; the encoder trims everything before this moment.
  page.readyAt = Date.now();
}

/** The GitLab project group in the issue pane. */
const gitlabProject = (page) => page.locator(".zs-tree-prefix-hit", { hasText: "GitLab" });

/**
 * The busy demo's Todos folder fills the issue pane, so the project groups
 * that sort, `-gitlab` and the prefix click change start below the fold.
 * Scrolling does not hold: each re-render scrolls the current PR back into
 * view. Folding Todos puts both projects on screen.
 */
async function foldTodos(page) {
  await page.getByTestId("zen-all-todos").locator(".zs-tree-trigger").first().click();
  await gitlabProject(page).first().waitFor();
}

async function showTaskCard(page, title, detail) {
  await page.evaluate(
    ({ taskTitle, taskDetail }) => {
      const overlay = document.createElement("div");
      overlay.dataset.demoTaskCard = "";
      overlay.style.cssText =
        "position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:48px;background:rgba(7,8,10,.78);color:#f5f5f5;font-family:Inter,system-ui,sans-serif;opacity:1;transition:opacity 350ms ease";
      const card = document.createElement("section");
      card.style.cssText =
        "max-width:1060px;padding:48px 64px;border:1px solid rgba(255,255,255,.16);border-radius:24px;background:#171719;box-shadow:0 28px 90px rgba(0,0,0,.55);text-align:center";
      const label = document.createElement("div");
      label.textContent = "TRY THIS";
      label.style.cssText =
        "margin-bottom:20px;color:#ff5b56;font-size:18px;font-weight:700;letter-spacing:.22em";
      const heading = document.createElement("h1");
      heading.textContent = taskTitle;
      heading.style.cssText =
        "margin:0;font-size:42px;line-height:1.2;font-weight:600;letter-spacing:-.02em";
      const description = document.createElement("p");
      description.textContent = taskDetail;
      description.style.cssText = "margin:22px 0 0;color:#a6a6ad;font-size:24px;line-height:1.4";
      card.append(label, heading, description);
      overlay.append(card);
      document.body.append(overlay);
    },
    { taskTitle: title, taskDetail: detail },
  );
  await pause(page, 1900);
  await page.evaluate(() => {
    const overlay = document.querySelector("[data-demo-task-card]");
    if (overlay instanceof HTMLElement) {
      overlay.style.opacity = "0";
      window.setTimeout(() => overlay.remove(), 350);
    }
  });
  await pause(page, 450);
}

/**
 * Enters text one word at a time. Typing character by character re-filters
 * the whole overlay on every key, so the GIF flashes through a new layout
 * every ~100 ms. A word at once gives one change per word, held long enough
 * to read.
 */
async function typeWords(page, text, { pauseAfterWord = 550 } = {}) {
  for (const token of text.match(/\s*[^\s]+/g) ?? []) {
    await page.keyboard.insertText(token);
    await pause(page, pauseAfterWord);
  }
}

/** Longer than the 150 ms default so a 15 fps GIF can show the motion. */
const DEMO_TRANSITION_MS = 500;

async function playOpenClose(page, kind) {
  await openScene(page, "concept-enhanced", `&transition=${kind}&ms=${DEMO_TRANSITION_MS}`);
  await pause(page, DEMO_TRANSITION_MS + 400);
  await page.keyboard.press("Escape");
  await pause(page, DEMO_TRANSITION_MS + 200);
  await page.locator("[data-testid='zen-search-item']").first().waitFor();
  await pause(page, DEMO_TRANSITION_MS + 400);
}

/** @type {Record<string, (page: import("@playwright/test").Page) => Promise<void>>} */
const FLOWS = {
  "organize-tabs": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 900);
    await page.locator("[data-testid='zen-organize-forge']").click();
    await pause(page, 500);
    await page.locator("[data-testid='zen-organize-forge-tree']").hover();
    await pause(page, 1600);
    await page.locator("[data-testid='zen-organize-forge-by-issue']").hover();
    await pause(page, 1800);
    await page.locator("[data-testid='zen-organize-forge-by-issue']").click();
    await pause(page, 1600);
  },
  "todo-reorder": async (page) => {
    await openScene(page, "concept-dev");
    const rows = page.locator("[data-testid='zen-todo-row']");
    await rows.first().waitFor();
    await pause(page, 900);
    const from = await rows.nth((await rows.count()) - 1).boundingBox();
    const to = await rows.first().boundingBox();
    if (!from || !to) throw new Error("todo rows not laid out");
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    const steps = 40;
    for (let i = 1; i <= steps; i += 1) {
      await page.mouse.move(
        from.x + from.width / 2,
        from.y + from.height / 2 + ((to.y - from.y - 4) * i) / steps,
      );
      await pause(page, 40);
    }
    await pause(page, 300);
    await page.mouse.up();
    await pause(page, 1600);
  },
  "issue-sort": async (page) => {
    await openScene(page, "concept-dev", "", { prepare: foldTodos });
    await pause(page, 900);
    const select = page.locator("[data-testid='zen-forge-sort']");
    for (const value of ["desc", "asc", "old", "recent"]) {
      await select.selectOption(value);
      await pause(page, 1100);
    }
  },
  "query-exclude": async (page) => {
    await openScene(page, "concept-dev", "", { prepare: foldTodos });
    await pause(page, 1200);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    await typeWords(page, "-gitlab");
    await pause(page, 1800);
  },
  "query-help": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    await page.getByTestId("zen-search-help").hover();
    await page.locator("[role='tooltip']").waitFor();
    await pause(page, 2200);
  },
  "command-close": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    await typeWords(page, ">close");
    await page.locator("[data-testid='zen-command-summary']").waitFor();
    await pause(page, 900);
    await typeWords(page, " *");
    await pause(page, 600);
    await typeWords(page, " search");
    await page.locator("[data-testid='zen-command-summary']").waitFor();
    await pause(page, 1800);
  },
  "command-menu": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    await page.keyboard.type(">");
    await page.locator("[data-testid='zen-tag-suggestions']").waitFor();
    await pause(page, 900);
    await page.keyboard.press("ArrowDown");
    await pause(page, 500);
    await page.keyboard.press("ArrowDown");
    await pause(page, 1600);
  },
  "command-preview": async (page) => {
    await openScene(page, "concept-dev&busy=1");
    await pause(page, 650);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    await showTaskCard(
      page,
      "Find Bug tabs in Work with orange status.",
      "Close them, but leave essential tabs open.",
    );
    await typeWords(page, ">close");
    await page.locator("[data-testid='zen-tag-suggestions']").waitFor();
    await pause(page, 800);

    await typeWords(page, " * space:w");
    await page.getByTestId("zen-tag-suggestions").waitFor();
    await expect(page.getByTestId("zen-tag-suggestion").first()).toContainText("Work");
    await pause(page, 600);
    await page.keyboard.press("Tab");
    await typeWords(page, " tag:");
    await page.getByTestId("zen-tag-suggestions").waitFor();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByTestId("zen-tag-suggestion").filter({ hasText: "Bug" })).toHaveAttribute(
      "data-active",
      "true",
    );
    await pause(page, 700);
    await page.keyboard.press("Tab");
    await typeWords(page, " status:orange");
    await expect(page.getByTestId("zen-command-summary")).toContainText(
      "in the Work space and is marked orange and is tagged Bug",
    );
    await expect(page.getByTestId("zen-tab-pane-title")).toHaveText("To close");
    await pause(page, 1800);

    await showTaskCard(
      page,
      "Group Review tabs in Work into Search.",
      "Choose the destination folder.",
    );
    await page.keyboard.press("Control+A");
    await typeWords(page, ">group * space:w");
    await page.getByTestId("zen-tag-suggestions").waitFor();
    await expect(page.getByTestId("zen-tag-suggestion").first()).toContainText("Work");
    await pause(page, 600);
    await page.keyboard.press("Tab");
    await typeWords(page, " tag:");
    await page.getByTestId("zen-tag-suggestions").waitFor();
    await expect(page.getByTestId("zen-tag-suggestion").first()).toContainText("Review");
    await pause(page, 600);
    await page.keyboard.press("Tab");
    await typeWords(page, " -- Search");
    await expect(page.getByTestId("zen-command-summary")).toContainText(
      "in the Work space and is tagged Review into Search",
    );
    await expect(page.getByTestId("zen-tab-pane-title")).toHaveText("To group · Search");
    await pause(page, 1800);

    await showTaskCard(
      page,
      "Set a timer on the selected tab every weekday at 9am.",
      "This is a recurring timer, not a one-time reminder.",
    );
    await page.keyboard.press("Control+A");
    await typeWords(page, ">timer every weekday at 9am");
    await expect(page.getByTestId("zen-command-summary")).toContainText("every weekday");
    await pause(page, 1800);
  },
  "compact-timers": async (page) => {
    await openScene(page, "concept-dev");
    await page.getByTestId("zen-upcoming-timers").waitFor();
    await pause(page, 900);
    const chip = page.getByTestId("zen-upcoming-timer").nth(1);
    await chip.locator(".truncate").hover();
    await page
      .getByTestId("zen-hover-card")
      .waitFor({ timeout: 2000 })
      .catch(() => undefined);
    await pause(page, 1400);
    await chip.getByRole("button", { name: "Edit timer" }).click();
    await page.getByRole("textbox", { name: "Days" }).waitFor();
    await pause(page, 1600);
  },
  "stacked-todos-pane": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 900);
    await expect(page.getByTestId("zen-all-todos")).toBeVisible();
    // End on Todos. Clicking back to All re-mounts the tree, which scrolls the
    // current PR into view and hides the Todos folder this demo is about.
    await page.getByRole("radio", { name: /^Todos/ }).click();
    await expect(page.getByTestId("zen-todo-row").first()).toBeVisible();
    await pause(page, 2200);
  },
  "prefix-collapse": async (page) => {
    await openScene(page, "concept-dev", "", { prepare: foldTodos });
    await pause(page, 1000);
    await gitlabProject(page).first().click();
    await pause(page, 1600);
    await gitlabProject(page).first().click();
    await pause(page, 1600);
  },
  "query-ref": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    await typeWords(page, "ref:#123");
    await expect(
      page.getByTestId("zen-issue-entry").filter({ hasText: "Todo drag handles" }),
    ).toBeVisible();
    await pause(page, 1800);
  },
  "hover-card": async (page) => {
    await page.goto(`${base}?scene=display-settings`);
    await page.getByRole("heading", { name: "Settings", exact: true }).waitFor();
    page.readyAt = Date.now();
    await pause(page, 700);
    await page.getByText("WQHD column", { exact: true }).hover();
    await page.getByTestId("zen-hover-card").waitFor();
    await pause(page, 2200);
  },
  "host-route-swap": async (page) => {
    await page.goto(`${base}?scene=host-overrides`);
    await page.locator("[data-testid='zen-hosts-header']").waitFor();
    page.readyAt = Date.now();
    await pause(page, 1400);
    await page.getByRole("button", { name: /Show routes for MR:/ }).click();
    await pause(page, 2800);
  },
  "query-operator": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    await typeWords(page, "status:");
    await page.keyboard.type("g");
    await pause(page, 700);
    await page.keyboard.press("Tab");
    await pause(page, 1800);
  },
  "tag-query": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    await typeWords(page, "tag:");
    await page.locator("[data-testid='zen-tag-suggestions']").waitFor();
    await pause(page, 700);
    await page.keyboard.press("ArrowDown");
    await pause(page, 400);
    await page.keyboard.press("Enter");
    await pause(page, 1600);
  },
  "custom-todo": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    await typeWords(page, "@call Sam in 20m");
    await page.locator("[data-testid='zen-search-todo-timer']").waitFor();
    await pause(page, 1800);
  },
  "transition-fade": (page) => playOpenClose(page, "fade"),
  "transition-zoom": (page) => playOpenClose(page, "zoom"),
  "transition-bottom": (page) => playOpenClose(page, "slide-up"),
  "transition-top": (page) => playOpenClose(page, "slide-down"),
  "transition-left": (page) => playOpenClose(page, "slide-right"),
  "transition-right": (page) => playOpenClose(page, "slide-left"),
};

function toGif(video, gif, trimSeconds) {
  const filter =
    "fps=15,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4";
  const result = spawnSync(
    "ffmpeg",
    ["-y", "-ss", trimSeconds.toFixed(2), "-i", video, "-vf", filter, "-loop", "0", gif],
    {
      stdio: "inherit",
    },
  );
  if (result.status !== 0) throw new Error("ffmpeg failed");
}

function toMp4(video, mp4, trimSeconds) {
  const result = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-ss",
      trimSeconds.toFixed(2),
      "-i",
      video,
      "-vf",
      "scale=1920:-2:flags=lanczos",
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "25",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      mp4,
    ],
    { stdio: "inherit" },
  );
  if (result.status !== 0) throw new Error("ffmpeg failed");
}

const wanted = process.argv.slice(2);
const names = wanted.length > 0 ? wanted : Object.keys(FLOWS);
for (const name of names) {
  if (!FLOWS[name])
    throw new Error(`Unknown flow "${name}". Known: ${Object.keys(FLOWS).join(", ")}`);
}

mkdirSync(outDir, { recursive: true });
mkdirSync(videoDir, { recursive: true });
const server = spawn(
  "npx",
  [
    "vite",
    "--config",
    "screenshots/vite.config.ts",
    "--host",
    "127.0.0.1",
    "--port",
    String(PORT),
    "--strictPort",
  ],
  { cwd: root, shell: true, stdio: "ignore" },
);
try {
  for (let i = 0; i < 60; i += 1) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* server not up yet */
    }
    await new Promise((resolve) => globalThis.setTimeout(resolve, 500));
  }
  const browser = await chromium.launch();
  for (const name of names) {
    const mp4 = MP4_FLOWS.has(name);
    const size = mp4 ? VIDEO_SIZE : SIZE;
    const dir = mkdtempSync(path.join(tmpdir(), "zen-gif-"));
    const context = await browser.newContext({
      colorScheme: "dark",
      viewport: size,
      recordVideo: { dir, size },
    });
    const startedAt = Date.now();
    const page = await context.newPage();
    await FLOWS[name](page);
    await context.close(); // flushes the video
    const video = readdirSync(dir).find((file) => file.endsWith(".webm"));
    const trimSeconds = Math.max(0, (page.readyAt - startedAt) / 1000);
    const gif = path.join(outDir, `${name}.gif`);
    toGif(path.join(dir, video), gif, trimSeconds);
    console.log(
      `${path.relative(root, gif).replaceAll("\\", "/")} ${(statSync(gif).size / 1024 / 1024).toFixed(2)} MB`,
    );
    if (mp4) {
      const output = path.join(videoDir, `${name}.mp4`);
      toMp4(path.join(dir, video), output, trimSeconds);
      console.log(
        `${path.relative(root, output).replaceAll("\\", "/")} ${(statSync(output).size / 1024 / 1024).toFixed(2)} MB`,
      );
    }
    rmSync(dir, { recursive: true, force: true });
  }
  await browser.close();
} finally {
  spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
}
