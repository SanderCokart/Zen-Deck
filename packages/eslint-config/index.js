import js from "@eslint/js";
import tseslint from "typescript-eslint";

/** Globals WXT injects into extension code. */
export const wxtGlobals = {
  browser: "readonly",
  chrome: "readonly",
  defineBackground: "readonly",
  defineContentScript: "readonly",
  defineUnlistedScript: "readonly",
  createShadowRootUi: "readonly",
  injectScript: "readonly",
};

const testGlobals = {
  describe: "readonly",
  it: "readonly",
  expect: "readonly",
  beforeEach: "readonly",
};

const nodeScriptGlobals = {
  console: "readonly",
  process: "readonly",
  URL: "readonly",
  require: "readonly",
  __dirname: "readonly",
  Buffer: "readonly",
  fetch: "readonly",
};

/**
 * One import-direction rule: files matching `files` may not import `banned`.
 * Use it to enforce a layering such as entrypoints -> app -> features -> shared.
 */
export function boundary(files, banned, message) {
  return {
    files,
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group: banned, message }] }],
    },
  };
}

/**
 * Shared config for a WXT + Preact extension app or a TS package.
 * @param {{ ignores?: string[] }} [options]
 */
export function browserDeckConfig({ ignores = [] } = {}) {
  return tseslint.config(
    {
      ignores: [
        ".output/**",
        ".wxt/**",
        ".turbo/**",
        "node_modules/**",
        "dist/**",
        "playwright-report/**",
        "test-results/**",
        ...ignores,
      ],
    },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
      files: ["**/*.{ts,tsx}"],
      languageOptions: { globals: wxtGlobals },
      rules: {
        "@typescript-eslint/no-explicit-any": "off",
        "@typescript-eslint/no-unused-vars": [
          "error",
          { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
        ],
      },
    },
    {
      files: ["**/*.test.{ts,tsx}"],
      languageOptions: { globals: testGlobals },
    },
    {
      // Node scripts and config files; not extension JS (e.g. experiment APIs).
      files: ["**/*.mjs", "**/*.config.js"],
      ...tseslint.configs.disableTypeChecked,
      rules: { "@typescript-eslint/no-require-imports": "off" },
      languageOptions: { globals: nodeScriptGlobals },
    },
  );
}
