import { fileURLToPath } from "node:url";
import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";

/** Preact in place of React, for libraries that import react. */
export const preactAliases = {
  react: "preact/compat",
  "react-dom": "preact/compat",
  "react/jsx-runtime": "preact/jsx-runtime",
};

/**
 * Vitest config for an app or package.
 * @param {string | URL} rootUrl `new URL(".", import.meta.url)` of the caller.
 * @param {{ include?: string[] }} [options]
 */
export function browserDeckVitest(rootUrl, { include = ["**/*.test.{ts,tsx}"] } = {}) {
  const root = fileURLToPath(rootUrl).replace(/[\\/]$/, "");
  return defineConfig({
    root,
    envPrefix: ["VITE_", "WXT_"],
    plugins: [preact({ reactAliasesEnabled: false }), tailwindcss()],
    resolve: {
      // Mirrors the `@/*` alias WXT generates, so tests and builds resolve alike.
      alias: { "@": root, ...preactAliases },
    },
    test: {
      environment: "happy-dom",
      include,
      exclude: ["**/node_modules/**", "**/.output/**", "**/.wxt/**"],
      passWithNoTests: true,
    },
  });
}
