import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

export default defineConfig({
  manifest: {
    name: "Chrome Deck",
    description: "Zen-style tab search and persistent pinned tabs for Chrome.",
    permissions: ["tabs", "storage", "contextMenus", "search", "activeTab", "scripting"],
    // The overlay frames the search page inside web pages.
    web_accessible_resources: [{ resources: ["popup.html"], matches: ["<all_urls>"] }],
    commands: {
      // In-page overlay; falls back to the toolbar popup where scripts cannot run.
      "show-omnibar": {
        suggested_key: { default: "Alt+F" },
        description: "Open the tab search",
      },
      // No suggested_key: Chrome rejects Ctrl+W there. Bind it by hand at
      // chrome://extensions/shortcuts to replace Chrome's tab close.
      "close-or-unload": { description: "Close tab (unloads Zen pins instead)" },
    },
  },
  vite: () => ({
    plugins: [preact({ reactAliasesEnabled: false }), tailwindcss()],
  }),
});
