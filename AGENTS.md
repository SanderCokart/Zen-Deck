# Browser Deck — monorepo guide

Turborepo + pnpm workspaces holding the Deck browser extensions. Each app has
its own `AGENTS.md`; read it before working in that app.

| Path               | What                                                                                                 | Guide                        |
| ------------------ | ---------------------------------------------------------------------------------------------------- | ---------------------------- |
| `apps/zen-deck`    | Zen / Firefox extension (MV2), the full product                                                      | `apps/zen-deck/AGENTS.md`    |
| `apps/chrome-deck` | Chrome extension (MV3), port in progress                                                             | `apps/chrome-deck/AGENTS.md` |
| `apps/chrome-mcp`  | Standalone Node MCP server for Chrome Deck (port 47653; Zen Deck's MCP stays in `apps/zen-deck/mcp`) | `apps/chrome-mcp/README.md`  |
| `packages/*`       | Shared code and tooling (below)                                                                      | this file                    |

## Before you commit

```bash
pnpm check   # at the root: typecheck + lint + test for every workspace
```

Inside one app, `pnpm check` runs just that app. The pre-commit hook (root
`.husky/`) runs lint-staged with each app's own `lint-staged` block.

## Installing

`pnpm install` **only at the root**. There is one `pnpm-lock.yaml`. pnpm does
not hoist: a workspace can import only what its own `package.json` declares,
so a missing dependency fails there even if another workspace has it. Consequences:

- Never hard-code `node_modules/<pkg>/…` in a script or config. Resolve it:
  `dirname(createRequire(import.meta.url).resolve("<pkg>/package.json"))`.
- Add a dependency to the workspace that uses it:
  `pnpm add <pkg> --filter zen-deck` (or `--filter @browser-deck/core`). Workspace
  packages are `"workspace:*"`.
- Keep shared versions in step across apps (Preact, Vitest, WXT, Tailwind).

## Packages

| Package                            | Holds                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@browser-deck/core`               | Browser-agnostic logic with tests: `debug` (WXT_DEBUG logging), `number`, `search/ranking`, `search/web-search` (engines, `searchEngineHome`), `search/reuse-url` (match an already-open tab, unwrap mail links). No `browser.*`, no DOM.                                                                                           |
| `@browser-deck/deck`               | The Deck search UI both apps render (`features/search/ui/SearchApp`) and everything it imports: the message protocol (`shared/messaging/protocol`), display settings, complexity presets, parts of timers/tags/todos/forge/hosts. Paths mirror zen-deck's old ones under `src/`. `styles.css` = ui styles + a scan of this package. |
| `@browser-deck/ui`                 | Zen Deck's design system: `styles.css` tokens, `primitives/`, `hardware/*.css`, `sound/`, `theme`, `cn`. Each module is listed in `exports`.                                                                                                                                                                                        |
| `@browser-deck/tsconfig`           | `base.json` for packages; `wxt-app.json` layered over `.wxt/tsconfig.json`.                                                                                                                                                                                                                                                         |
| `@browser-deck/eslint-config`      | `browserDeckConfig()` and `boundary(files, banned, message)`.                                                                                                                                                                                                                                                                       |
| `@browser-deck/vitest-config`      | `browserDeckVitest(new URL(".", import.meta.url), { include })`.                                                                                                                                                                                                                                                                    |
| `@browser-deck/prettier-config`    | Prettier settings.                                                                                                                                                                                                                                                                                                                  |
| `@browser-deck/screenshot-harness` | `harnessViteConfig`, `harnessPlaywrightConfig`, and `captureScenes` from `/capture`.                                                                                                                                                                                                                                                |

`packages/deck/AGENTS.md` maps the shared search UI; each app's AGENTS.md maps
only that app.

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

## Handoff

At the end of every push, update `.agents/handoff.md`: a short recap of where
the work stands, what was just pushed, what is next, and the things a new agent
must know before touching it (gotchas, decisions, unverified bits). Replace
stale entries rather than appending a log; git history is the log.

Porting Zen Deck into Chrome Deck: `.agents/chrome-deck-transfer.md`. After
each transferred feature, check that item off and point handoff **Next** at
the next unchecked box.

Chrome Deck **direction** (2026-12-11): Deck owns the tab list and behaves
like Zen; the side panel is the tab list and a Chrome tab exists only while a
Deck tab is loaded. Plan: `.agents/deck-state-plan.md`. It replaces
`.agents/trim.md`. `.agents/custom-plan.md` stays abandoned (its UI commits
are reused, not its model).

## Releases

Each app releases from this repository with its own tag prefix, so they
never collide: Zen Deck `vX.Y.Z` (`apps/zen-deck/scripts/release.mjs`,
assets `zen-deck-<tag>-firefox.zip` + `zen-deck-mcp.mjs`), Chrome Deck
`chrome-deck@X.Y.Z` (`apps/chrome-deck/scripts/release.mjs`, asset
`chrome-deck-<version>-chrome.zip`). Zen Deck's in-extension updater scans
the releases list and only trusts plain-semver tags carrying a
`-firefox.zip` asset under either repo name (browser-deck, or the
pre-rename Zen-Deck its older releases live under), so Chrome Deck releases
never hide Zen Deck updates.

Each app has its own newest release, found by its tag prefix. The READMEs
link Zen Deck to `releases/latest` and Chrome Deck to
`releases?q=tag%3Achrome-deck%401`: GitHub's plain release search also
matches release notes (Zen Deck 5.7.0's mention Chrome Deck), and `tag:`
only prefix-matches from the version on, so bump that `1` at Chrome Deck
2.0. GitHub's repo-wide **Latest**
badge stays on Zen Deck: installs on Zen Deck 5.6.0 or older read
`releases/latest` for updates, and every Zen Deck version documents
`releases/latest/download/zen-deck-mcp.mjs`. So a Chrome Deck release is
published with `--latest=false`, prerelease (the script's default) or
`--full`; it is still the newest Chrome Deck. By hand:
`gh release edit <tag> --draft=false --latest=false`.

**Planned: Zen Deck moves to Changesets-style tags (`zen-deck@X.Y.Z`).**
Chrome Deck uses them from 1.0.0. Zen Deck keeps `vX.Y.Z` for now: the
updaters in 5.6.0, 5.6.1 and 5.7.0 accept only tags matching
`^v?\d+\.\d+\.\d+$` and read the version from the tag, so a
`zen-deck@` tag is invisible to them. The migration, like the rename shim:

1. A `vX.Y.Z` release whose updater (`features/updates/model/release.ts`,
   `parseVersion`) also accepts `zen-deck@X.Y.Z`, with tests.
2. The next release onward is tagged `zen-deck@X.Y.Z`. Older installs take
   two hops: to the last `v` release, then on. The Zen Deck release script
   finds the previous tag in both styles (`--match`), and the docs' `q=v5`
   release filters change.
3. Accepted cost: installs on 5.6.0 (which read `releases/latest`) stop
   seeing updates once Latest carries a `zen-deck@` tag; they install by
   hand, as after the rename.

**Publish order matters.** Zen Deck 5.7.0 (the first monorepo build; the
branch's `main` shipped 5.6.0 from the old layout) must publish _before_
the GitHub repo is renamed `Zen-Deck` → `browser-deck`: installs on 5.6.0
or older only accept download URLs under the Zen-Deck name, in both the
updater and the `zenUpdate` experiment. 5.7.0 accepts both names, so after
it ships the rename is safe. Release Zen Deck with an exact version
(`pnpm release 5.7.0 --title "…" --notes-since v5.6.0`): a minor bump
from this branch's 5.5.0 base would collide with the existing `v5.6.0`
tag. See `.agents/handoff.md` for the full runbook.

Chrome Deck **beta** (unpacked, `feature/monorepo` only): `pnpm build:chrome-beta`
writes `chrome-deck/` (Load unpacked) and `chrome-deck.zip` at the repo root.
Do not land those artifacts on `main`.
