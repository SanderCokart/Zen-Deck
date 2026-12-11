# Browser Deck — monorepo guide

Turborepo + pnpm workspaces holding the Deck browser extensions. Each app has
its own `AGENTS.md`; read it before working in that app.

| Path               | What                                            | Guide                        |
| ------------------ | ----------------------------------------------- | ---------------------------- |
| `apps/zen-deck`    | Zen / Firefox extension (MV2), the full product | `apps/zen-deck/AGENTS.md`    |
| `apps/chrome-deck` | Chrome extension (MV3), port in progress        | `apps/chrome-deck/AGENTS.md` |
| `packages/*`       | Shared code and tooling (below)                 | this file                    |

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

Only Zen Deck releases today (`apps/zen-deck/scripts/release.mjs`, tags
`vX.Y.Z`). Its in-extension updater reads this repository's latest GitHub
release and its `-firefox.zip` asset. Before Chrome Deck publishes releases here,
give each app its own tag prefix and teach the Zen updater to skip Chrome
releases.

Chrome Deck **beta** (unpacked, `feature/monorepo` only): `pnpm build:chrome-beta`
writes `chrome-deck/` (Load unpacked) and `chrome-deck.zip` at the repo root.
Do not land those artifacts on `main`.
