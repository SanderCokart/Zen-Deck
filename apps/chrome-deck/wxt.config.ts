import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { defineConfig } from "wxt";

const require = createRequire(import.meta.url);
const packageDir = (name: string) => dirname(require.resolve(`${name}/package.json`));

// The search UI's fonts, shipped as plain files. Keep in step with
// packages/ui/src/fonts.css and zen-deck's wxt.config.ts.
const FONT_FILES = [
  { file: "ibm-plex-mono", weights: [400, 500, 600] },
  { file: "inter", weights: [400, 500] },
];

export default defineConfig({
  manifest: {
    name: "Chrome Deck",
    description: "Zen-style tab search and persistent pinned tabs for Chrome.",
    permissions: [
      "tabs",
      "storage",
      // Chrome's icon cache: unloaded tabs keep their site's icon.
      "favicon",
      "contextMenus",
      "search",
      "activeTab",
      "scripting",
      // Copy link in the overlay iframe (item 1.1). The frame also sets
      // allow="clipboard-write"; this covers the toolbar popup.
      "clipboardWrite",
      // `>group` puts tabs in a Chrome tab group, the Chrome stand-in for a folder (item 1.8).
      "tabGroups",
      "bookmarks",
      // Sidebar context menu: reopen the last closed tab.
      "sessions",
      // Tab timers (item 1.2) and custom todo timers (item 2.3).
      // Chrome drops sub-minute delays.
      "alarms",
      // Tab timer fire (item 1.3) and custom todo timers (item 2.3).
      "notifications",
      // Overlay open/close whoosh: the iframe and host page cannot start
      // Web Audio from Alt+F (no user gesture). Offscreen AUDIO_PLAYBACK can.
      "offscreen",
    ],
    // Worker-side scripting.executeScript on GitHub/GitLab (auto names +
    // target branch) has no user gesture, so activeTab is not enough.
    // Overlay injection stays runtime-registered.
    host_permissions: ["http://*/*", "https://*/*"],
    // The overlay frames the search page inside web pages.
    web_accessible_resources: [{ resources: ["popup.html"], matches: ["<all_urls>"] }],
    commands: {
      // In-page overlay; toolbar popup where scripts cannot run, except Deck NTP.
      "show-omnibar": {
        suggested_key: { default: "Alt+F" },
        description: "Open the tab search",
      },
      // No suggested_key: Chrome rejects Ctrl+W there. Bind it by hand at
      // chrome://extensions/shortcuts to replace Chrome's tab close.
      "close-or-unload": { description: "Close tab (unloads Zen pins instead)" },
      // Toolbar click still opens the popup. Chrome only applies suggested_key
      // on first install; set it again at chrome://extensions/shortcuts if needed.
      "open-side-panel": {
        suggested_key: { default: "Alt+S" },
        description: "Open the Chrome Deck side panel",
      },
      // Chrome refuses Ctrl+Alt combinations (they clash with AltGr), so the
      // space shortcuts suggest Alt+Shift+arrows. Four suggested keys at most.
      // Zen's Alt+T and Alt+R. Chrome takes 4 suggested keys at most, so
      // these are bound once in chrome://extensions/shortcuts.
      "set-tab-timer": { description: "Set a timer on the current tab (Alt+T)" },
      "rename-tab": { description: "Rename the current tab (Alt+R)" },
      "next-space": {
        suggested_key: { default: "Alt+Shift+Right" },
        description: "Switch to the next space",
      },
      "previous-space": {
        suggested_key: { default: "Alt+Shift+Left" },
        description: "Switch to the previous space",
      },
    },
  },
  dev: {
    reloadCommand: false,
  },
  hooks: {
    "build:publicAssets": (_wxt, files) => {
      for (const { file, weights } of FONT_FILES) {
        for (const weight of weights) {
          const name = `${file}-latin-${weight}-normal.woff2`;
          files.push({
            relativeDest: `fonts/${name}`,
            absoluteSrc: resolve(packageDir(`@fontsource/${file}`), "files", name),
          });
        }
      }
    },
  },
  vite: () => ({
    envPrefix: ["VITE_", "WXT_"],
    plugins: [preact({ reactAliasesEnabled: false }), tailwindcss()],
    build: {
      rollupOptions: {
        // Copied in by the hook above, after Vite has processed CSS.
        external: (id: string) => id.startsWith("/fonts/"),
      },
    },
    // Motion's Reorder imports `react`; Preact stands in through compat.
    resolve: {
      alias: {
        react: "preact/compat",
        "react-dom": "preact/compat",
        "react/jsx-runtime": "preact/jsx-runtime",
      },
    },
  }),
});
