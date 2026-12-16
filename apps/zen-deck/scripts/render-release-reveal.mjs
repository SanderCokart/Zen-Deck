import { createRequire } from "node:module";
import { chromium } from "@playwright/test";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const version = process.argv[2] ?? "5.5";
const tagline = process.argv[3] ?? "Tag in action.";
const outFile = process.argv[4] ?? join(repoRoot, "docs", "releases", `v${version}.0-reveal.png`);

// Workspaces hoist packages to the monorepo root, so resolve them, not a path.
const require = createRequire(import.meta.url);
const fontsourceDir = (name) => dirname(require.resolve(`@fontsource/${name}/package.json`));

const iconUrl = pathToFileURL(join(repoRoot, "icon.png")).href;
const plexUrl = pathToFileURL(
  join(fontsourceDir("ibm-plex-mono"), "files/ibm-plex-mono-latin-600-normal.woff2"),
).href;
const interUrl = pathToFileURL(
  join(fontsourceDir("inter"), "files/inter-latin-500-normal.woff2"),
).href;

const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      @font-face {
        font-family: "IBM Plex Mono";
        font-weight: 600;
        src: url("${plexUrl}") format("woff2");
      }
      @font-face {
        font-family: "Inter";
        font-weight: 500;
        src: url("${interUrl}") format("woff2");
      }
      html,
      body {
        margin: 0;
        width: 1600px;
        height: 900px;
        background: #111111;
        color: #f2f2f2;
      }
      .card {
        width: 1600px;
        height: 900px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 28px;
      }
      img {
        width: 420px;
        height: 420px;
        display: block;
      }
      h1 {
        margin: 8px 0 0;
        font-family: "IBM Plex Mono", ui-monospace, monospace;
        font-weight: 600;
        font-size: 72px;
        letter-spacing: 0.04em;
        line-height: 1;
      }
      p {
        margin: 0;
        font-family: Inter, system-ui, sans-serif;
        font-weight: 500;
        font-size: 36px;
        letter-spacing: 0.08em;
        color: #c8c8c8;
      }
      .rule {
        width: 72px;
        height: 3px;
        background: #e02424;
        border-radius: 2px;
      }
    </style>
  </head>
  <body>
    <div class="card">
      <img src="${iconUrl}" alt="" />
      <h1>Zen Deck ${version}</h1>
      <div class="rule"></div>
      <p>${tagline}</p>
    </div>
  </body>
</html>
`;

const htmlPath = join(repoRoot, "docs", "releases", ".reveal.html");
await mkdir(dirname(outFile), { recursive: true });
await writeFile(htmlPath, html, "utf8");

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 2,
});
await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "networkidle" });
await page.screenshot({ path: outFile, type: "png" });
await browser.close();
await unlink(htmlPath);
console.log(outFile);
