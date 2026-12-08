# Browser Deck — monorepo guide

Turborepo + npm workspaces holding the Deck browser extensions. Each app has
its own `AGENTS.md`; read it before working in that app.

| Path               | What                                            | Guide                        |
| ------------------ | ----------------------------------------------- | ---------------------------- |
| `apps/zen-deck`    | Zen / Firefox extension (MV2), the full product | `apps/zen-deck/AGENTS.md`    |
| `apps/chrome-deck` | Chrome extension (MV3), port in progress        | `apps/chrome-deck/AGENTS.md` |
| `packages/*`       | Shared code and tooling (below)                 | this file                    |

## Before you commit

```bash
npm run check   # at the root: typecheck + lint + test for every workspace
```

Inside one app, `npm run check` runs just that app. The pre-commit hook (root
`.husky/`) runs lint-staged with each app's own `lint-staged` block.

## Installing

`npm install` **only at the root**. There is one `package-lock.json`, and
packages are hoisted to the root `node_modules/`. Consequences:

- Never hard-code `node_modules/<pkg>/…` in a script or config. Resolve it:
  `dirname(createRequire(import.meta.url).resolve("<pkg>/package.json"))`.
- Add a dependency to the workspace that uses it:
  `npm install <pkg> -w apps/zen-deck` (or `-w @browser-deck/core`).
- Keep shared versions in step across apps (Preact, Vitest, WXT, Tailwind).

## Packages

| Package                            | Holds                                                                                                                                        |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `@browser-deck/core`               | Browser-agnostic logic with tests: `debug` (WXT_DEBUG logging), `number`, `search/ranking`. No `browser.*`, no DOM.                          |
| `@browser-deck/ui`                 | Zen Deck's design system: `styles.css` tokens, `primitives/`, `hardware/*.css`, `sound/`, `theme`, `cn`. Each module is listed in `exports`. |
| `@browser-deck/tsconfig`           | `base.json` for packages; `wxt-app.json` layered over `.wxt/tsconfig.json`.                                                                  |
| `@browser-deck/eslint-config`      | `browserDeckConfig()` and `boundary(files, banned, message)`.                                                                                |
| `@browser-deck/vitest-config`      | `browserDeckVitest(new URL(".", import.meta.url), { include })`.                                                                             |
| `@browser-deck/prettier-config`    | Prettier settings.                                                                                                                           |
| `@browser-deck/screenshot-harness` | `harnessViteConfig`, `harnessPlaywrightConfig`, and `captureScenes` from `/capture`.                                                         |

Packages ship source (TypeScript, or JavaScript with `.d.ts`); there is no build
step. App Vite builds compile them.

## Rules

- **Dependencies point down:** apps → packages. A package never imports an app,
  and `core` never imports `ui`.
- **Move code down only when a second app needs it.** Zen Deck's `shared/` and
  `features/*/model` are candidates, but move them one area at a time with tests.
- **Browser-specific code stays in the app.** Zen's experiment APIs and Chrome's
  overlay and pin workarounds are not shared.
- **Tooling config lives in packages.** An app's `eslint.config.js`,
  `vitest.config.*`, `tsconfig.json` and `prettier.config.js` should be a few
  lines on top of the shared package.

## Releases

Only Zen Deck releases today (`apps/zen-deck/scripts/release.mjs`, tags
`vX.Y.Z`). Its in-extension updater reads this repository's latest GitHub
release and its `-firefox.zip` asset. Before Chrome Deck publishes releases here,
give each app its own tag prefix and teach the Zen updater to skip Chrome
releases.
