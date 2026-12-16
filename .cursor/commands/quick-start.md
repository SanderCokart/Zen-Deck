Get this Zen Deck Firefox extension project running locally. Execute the steps yourself — do not only list instructions.

This extension is Firefox/Zen only (MV2). `webExt.disabled` is intentional: `pnpm dev` does not launch a browser. The user loads the temporary add-on by hand.

## Prerequisites

Confirm:

- Node.js 18 or newer (`node -v`). If it is missing or older, stop and say so. Do not install Node.
- pnpm (`corepack enable`, or install pnpm 12). Do not switch package managers.

## Step 1: Install dependencies

This app is `apps/zen-deck` in the browser-deck monorepo. Install from the **repository root** (one lock file, `pnpm-lock.yaml`), then work in `apps/zen-deck`:

```bash
pnpm install
cd apps/zen-deck
```

The root `prepare` installs Husky. This app's `postinstall` runs `scripts/generate-icons.mjs` when `icon.png` exists, then `wxt prepare`. Leave `.env` as-is (`WXT_DEBUG=false`). Write `WXT_DEBUG=true` to gitignored `.env.local` only when the user asks for debug logs.

## Step 2: Verify

```bash
pnpm check
```

That is typecheck, ESLint, and Vitest. Do not run `pnpm format` across the tree during setup. Do not zip or release.

## Step 3: Start development

If a `pnpm dev` / `wxt -b firefox` process is already running for this repo, leave it. Otherwise start it in the background:

```bash
pnpm dev
```

It stays running. File changes rebuild into `.output/firefox-mv2/`. WXT's reload shortcut is disabled (`dev.reloadCommand: false`) because it is Alt+R, which the label command uses; the file watcher still rebuilds.

Wait until the log reports a successful build and this file exists:

`.output/firefox-mv2/manifest.json`

## Step 4: Load in Zen Browser

Tell the user to:

1. Open `about:debugging` → **This Firefox** → **Load Temporary Add-on…**
2. Select `.output/firefox-mv2/manifest.json`
3. For Zen workspace APIs, set `extensions.experiments.enabled` to `true` in `about:config` and restart. `xpinstall.signatures.required` is only for installing a release zip (set it to `false`); it is not needed for this temporary load.

Shortcuts (change them in `about:addons` → **Manage Extension Shortcuts**):

- `Alt+F` — in-page search overlay
- toolbar popup — unmapped by default
- `Alt+T` — timer for the current tab
- `Alt+R` — forge label, or Zen's Change Label editor

## Step 5: Report

Summarize:

- Node version
- Whether `pnpm install` and `pnpm check` passed
- Dev server status and the manifest path
- The load steps above
