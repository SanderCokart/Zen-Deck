# Browser Deck

Monorepo for the Deck browser extensions: Turborepo + npm workspaces.
Contributor and agent rules are in [AGENTS.md](AGENTS.md); each app has its own
README and AGENTS.md.

```bash
npm install          # at the root; installs every app and package
npm run check        # typecheck + lint + test, everywhere
npm run build        # builds both extensions
npm run dev:zen      # Zen/Firefox dev build
npm run dev:chrome   # Chrome dev build
npm run screenshots  # Playwright captures (apps with a screenshots/ harness)
```

## Apps

| App                | Browser             | Notes                                                                          |
| ------------------ | ------------------- | ------------------------------------------------------------------------------ |
| `apps/zen-deck`    | Zen / Firefox (MV2) | The full extension. History preserved via `git subtree` from `zen-tab-search`. |
| `apps/chrome-deck` | Chrome (MV3)        | Port in progress. Its README documents how Chrome's limits were worked around. |

## Packages

| Package                            | Holds                                                                                                                                                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@browser-deck/core`               | Browser-agnostic logic (no `browser.*`), with tests: debug logging, number helpers, tab ranking.                                                                                                                       |
| `@browser-deck/ui`                 | Zen Deck's design system: tokens (`styles.css`), primitives, hardware CSS, sounds, theme. `styles.css` makes Tailwind scan the package; an app that does not import it imports `@browser-deck/ui/sources.css` instead. |
| `@browser-deck/tsconfig`           | `base.json` for packages; `wxt-app.json` layered over an app's `.wxt/tsconfig.json`.                                                                                                                                   |
| `@browser-deck/eslint-config`      | `browserDeckConfig()` plus `boundary()` for import-direction rules.                                                                                                                                                    |
| `@browser-deck/vitest-config`      | `browserDeckVitest(rootUrl, { include })`: Preact, Tailwind, happy-dom, `@/` alias.                                                                                                                                    |
| `@browser-deck/prettier-config`    | Shared Prettier settings.                                                                                                                                                                                              |
| `@browser-deck/screenshot-harness` | Vite + Playwright plumbing and `captureScenes` for README screenshots. Apps keep their own mock, demo data and scenes in `screenshots/`.                                                                               |

Packages ship TypeScript source; the apps' Vite builds compile it, so there is no
package build step.

## Conventions

- Shared code moves **down**: app → `packages/core` (pure logic) or
  `packages/ui` (components). Packages never import from apps.
- Don't hard-code `node_modules/<pkg>` paths: workspaces hoist packages to the
  root. Resolve them (`createRequire(import.meta.url).resolve("<pkg>/package.json")`).
- Git hooks live at the root (`.husky/`); `lint-staged` uses the closest config,
  so each app keeps its own `lint-staged` block.
