/**
 * Reusable screenshot harness: an app renders its real UI in a plain page with
 * a mocked `browser` API (its own `screenshots/` folder: index.html, a mock,
 * demo data and scenes), and Playwright captures each scene to PNG.
 *
 * This package owns the plumbing that is the same for every app:
 * - `harnessViteConfig`: serves the app root with Preact + Tailwind and `@/`.
 * - `harnessPlaywrightConfig`: starts that server and runs the capture specs.
 * - `./capture`: `captureScenes` turns a scene list into Playwright tests.
 *
 * The app keeps what is specific to it: the mock, demo data and scenes.
 */
import { fileURLToPath } from "node:url";
import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig as defineViteConfig } from "vite";
import { defineConfig as definePlaywrightConfig } from "@playwright/test";

const DEFAULT_PORT = 4177;

function toPath(rootUrl) {
  return fileURLToPath(rootUrl).replace(/[\\/]$/, "");
}

/**
 * Vite config for the harness page.
 * @param {string | URL} appRootUrl the app's root (not its screenshots/ folder)
 * @param {{ port?: number, allow?: string[] }} [options] `allow`: extra folders
 *   the dev server may read, such as workspace packages.
 */
export function harnessViteConfig(appRootUrl, { port = DEFAULT_PORT, allow = [] } = {}) {
  const root = toPath(appRootUrl);
  return defineViteConfig({
    // App root so Tailwind v4 scans the app's sources for class names.
    root,
    publicDir: false,
    plugins: [preact({ reactAliasesEnabled: false }), tailwindcss()],
    resolve: {
      alias: {
        "@": root,
        react: "preact/compat",
        "react-dom": "preact/compat",
        "react/jsx-runtime": "preact/jsx-runtime",
      },
    },
    server: {
      host: "127.0.0.1",
      port,
      strictPort: true,
      fs: { allow: [root, ...allow] },
    },
  });
}

/**
 * Playwright config that starts the harness server and runs capture specs.
 * @param {string | URL} appRootUrl
 * @param {{ port?: number, testMatch?: string, viewport?: {width:number,height:number}, deviceScaleFactor?: number, viteConfig?: string }} [options]
 */
export function harnessPlaywrightConfig(
  appRootUrl,
  {
    port = DEFAULT_PORT,
    testMatch = "capture.spec.ts",
    viewport = { width: 1600, height: 1000 },
    deviceScaleFactor = 2,
    viteConfig = "screenshots/vite.config.ts",
  } = {},
) {
  const root = toPath(appRootUrl);
  return definePlaywrightConfig({
    testDir: `${root}/screenshots`,
    testMatch,
    fullyParallel: false,
    retries: 0,
    reporter: "list",
    use: { baseURL: `http://127.0.0.1:${port}`, viewport, deviceScaleFactor },
    webServer: {
      command: `pnpm exec vite --config ${viteConfig} --host 127.0.0.1 --port ${port} --strictPort`,
      cwd: root,
      url: `http://127.0.0.1:${port}/screenshots/index.html`,
      reuseExistingServer: false,
    },
    outputDir: `${root}/test-results/screenshots`,
  });
}
