# Browser Deck

Monorepo for the Deck browser extensions: Turborepo + pnpm workspaces.
Contributor and agent rules are in [AGENTS.md](AGENTS.md); each app has its own
README and AGENTS.md.

```bash
pnpm install          # at the root; installs every app and package
pnpm check        # typecheck + lint + test, everywhere
pnpm build        # builds both extensions
pnpm build:chrome-beta  # unpacked Chrome beta at ./chrome-deck (this branch)
pnpm dev:zen      # Zen/Firefox dev build
pnpm dev:chrome   # Chrome dev build
pnpm screenshots  # Playwright captures (apps with a screenshots/ harness)
```

On `feature/monorepo`, Chrome Deck beta is already built at the repo root:
`chrome-deck/` (Load unpacked) and `chrome-deck.zip` (unzip first). Developer
mode must stay on.

## Apps

| App                                  | Browser             | Notes                                                                                                                      |
| ------------------------------------ | ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `apps/zen-deck` (**Zen Deck**)       | Zen / Firefox (MV2) | The full extension. History preserved via `git subtree` from `zen-tab-search`.                                             |
| `apps/chrome-deck` (**Chrome Deck**) | Chrome (MV3)        | The same deck on a tab model Chrome Deck owns outright. Its README documents how Chrome's limits were worked around.       |
| `apps/chrome-mcp`                    | Node (MCP server)   | Standalone MCP server for Chrome Deck (port 47653). Zen Deck's MCP server still lives in `apps/zen-deck/mcp` (port 47652). |

## One deck, two browsers

Both apps render the same search UI from `@browser-deck/deck` and borrow from
each other constantly:

- **Chrome Deck borrowed from Zen Deck:** the deck itself — search, commands
  and filters, timers, todos, tags, status, the issue navigator, settings,
  themes and sounds — plus Zen's sidebar behaviour, which Chrome Deck's side
  panel recreates as its tab list.
- **Zen Deck borrowed (back) from the Chrome Deck port:** `>` commands planned
  against tab rows so tabs with no live browser tab stay reachable, the
  active-tab picking model and command planning, and the navigator's section
  model. A few port behaviours stay Chrome Deck-only where Zen Deck's native
  spaces answer differently: by-issue navigator grouping, **Pin unpinned**,
  and **Open all**.
- **Zen Deck-only** (needs Zen's experiment APIs): host overrides and the
  AI-agent MCP bridge. **Chrome Deck-only** (needs a Deck-owned tab store):
  spaces and essentials as Deck state, pins that remember their page, and a
  side-panel tab list.

Even the MCP servers are twins: ZenMCP (in `apps/zen-deck/mcp`, port 47652) and the standalone `chrome-mcp` app (port 47653) drive the same Deck in their own browser.

Store copy, loglines and announcement skeletons live in
[docs/marketing.md](docs/marketing.md).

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
