# Handoff

For Claude Opus. Updated 2026-12-16 — this replaces the earlier entries;
git history is the log. Read the root `AGENTS.md` and the touched app's
`AGENTS.md` before working there.

## State

- **`feature/monorepo` is pushed to origin at `f726d97`, tree clean.** The
  branch was 4 ahead (3 readiness commits + the media-URL fix) and was
  pushed for this handoff: `09f7b54..f726d97`. Root `pnpm check` was green
  just before that commit (18/18 tasks; `@browser-deck/deck` 813 tests).
- **Three GitHub drafts on `SanderCokart/Zen-Deck`, all still drafts:**
  - `v5.6.1` — the shim (below), unpublished. Title is just `v5.6.1`.
    https://github.com/SanderCokart/Zen-Deck/releases/tag/untagged-ea36b28fc4e181fc51a5
  - `v5.7.0` — "Zen Deck 5.7.0 — One deck, two browsers", draft, not a
    prerelease.
    https://github.com/SanderCokart/Zen-Deck/releases/tag/untagged-c4d3e1a5b1c6c3ba7f83
  - `chrome-v1.0.0` — "Chrome Deck 1.0.0 — Deck, owned", draft **and**
    prerelease.
    https://github.com/SanderCokart/Zen-Deck/releases/tag/untagged-c564d28ddde65a426e9e

  Draft `untagged-*` ids regenerate on every edit — refer to drafts by tag.

- **Latest is still `v5.6.0`.** Nothing below has been published.
- **5.6.1 shim** lives on `main` in the old single-app layout, in the
  worktree at `C:\Users\cokar\AppData\Local\Temp\ZenDeck-main-shim-561`.
  Routing commit `8dadfd5` ("resolve releases under both repo names") is
  exactly five updater files (`features/updates/background/update-service.ts`,
  `features/updates/model/release.ts` + its test, `public/experiment/zenUpdate/api.js`,
  `tests/experiments.test.ts`) — list-based release lookup with dual-name
  (`Zen-Deck` + `browser-deck`) fallback so 5.6.0 installs can find 5.7.0
  after the rename. `52d6ed1` on top strips the post-5.6.0 additions
  (coffee link) so the shim is routing-only. Release point is branch
  **`release-5.6.1-point` at `2d613d7`** ("Release v5.6.1"); diff vs
  `v5.6.0` is those five files plus the version bump. Tests 36/36. The
  worktree's `main` tip (`a3698f9`) has the coffee link restored
  (`a78d915`) for post-5.6.1 main — **publish 5.6.1 from the release
  point, not from the `main` tip.**
- **Chrome MCP is standalone** at `apps/chrome-mcp` (port 47653): 24
  `chrome_*` tools over stdio, `pnpm verify:mcp` 10/10 end-to-end. Zen
  Deck's MCP stays put for now in `apps/zen-deck/mcp` (port 47652).
- **Backups exist and were used throughout:**
  `backup/feature-monorepo-2026-12-16`, `backup/main-pre-5.6.1-2026-12-16`.
  Don't delete them blindly.

## Naming (must know)

Two words in prose — **Zen Deck**, **Chrome Deck**, **Browser Deck** —
and dashes only in slugs/URLs: `zen-deck`, `chrome-deck`, `browser-deck`
(the future repo name; it does not exist on GitHub yet — the live repo is
still `SanderCokart/Zen-Deck`). Forward references to `browser-deck` in
release copy are deliberate and marked as going live with the rename.

## Remaining, in order

1. **Publish 5.6.1 first**, from the shim worktree at
   `release-5.6.1-point`: `npm run release -- patch --message "<notes>"`
   with the notes text from `docs/releases/v5.6.1.md` in that worktree
   (the file is untracked there). Use `--message`, **not**
   `--generate-notes`. Then give 5.6.0 installs an uptake window to move
   to 5.6.1.
2. **Publish 5.7.0 and `chrome-v1.0.0` simultaneously** once 5.6.1 is
   live. The three drafts already exist with full notes/media; publishing
   is a release-script run per app (exact version `5.7.0` for Zen Deck —
   a minor bump collides with the existing `v5.6.0` tag; Chrome Deck
   stays a prerelease unless `--full` is deliberate). **Before merging or
   deleting `feature/monorepo`, repoint the drafts' media URLs** from the
   `SanderCokart/Zen-Deck/feature/monorepo/…` branch pin to the release
   tags — branch-pinned raw URLs break when the branch goes.
3. **GitHub rename `Zen-Deck` → `browser-deck` is LAST**, after both
   releases are out. Old URLs redirect; 5.6.1/5.7.0 accept both names.
   Update the local remote and repo description/topics afterwards.
4. **Move Zen MCP to `apps/zen-mcp` later**, mirroring the standalone
   `apps/chrome-mcp` shape. It stays in `apps/zen-deck/mcp` until then.
5. **Chrome Deck README polish** (`apps/chrome-deck/README.md`): embed
   the remaining 35 screenshots (49 of 84 are referenced today; most of
   the rest are dark twins of light-only embeds — the 4 light files not
   embedded at all are `command-close-all.png`, `custom-todo-compose.png`,
   `sidebar-tab-menu.png`, `timer-popup.png`), and add a dedicated MCP
   section like Zen Deck's "AI agents (MCP)" (capability list + setup),
   instead of the current passing mentions in Settings/Known limits.
6. **Optional ports to Zen Deck:** by-issue navigator grouping,
   Pin unpinned, and Open all (Chrome Deck-only today; Zen Deck's
   navigator groups by project/branch instead).
7. **Manual 5.7.0 smoke test was skipped** (install the official 5.6.0
   zip in a scratch Zen profile, then 5.7.0 over it via about:addons,
   confirm settings/tabs survive). It is mechanically verified instead:
   addon ID, permissions and the four experiments match the 5.6.0 zip,
   and the updater accepts same-ID + exact-version in-place updates.
   Still worth the manual pass before publishing if time allows.

## Constraints — do not break these

- **Nothing published beyond the three drafts.** No release goes live
  except by the sequence above; no draft is marked Latest (Chrome Deck's
  prerelease flag also keeps it out of Latest, which older Zen Deck
  installs read).
- **No rename** of `SanderCokart/Zen-Deck` until step 3 — installs on
  5.6.0/5.6.1 resolve releases under the `Zen-Deck` name first.
- **5.6.1 stays routing-only.** No feature ports or UI changes on the
  shim; publish from `release-5.6.1-point`, never from the `main` tip.
- **Install deps only at the repo root** (`pnpm install`); run
  `pnpm check` at the root before committing. LF line endings only.
- **Docs-only until publish:** the README item (5) and optional ports
  (6) are the only queued code/doc work; everything else is release
  mechanics.

## Gotchas

- Draft media URLs (screenshots, GIFs, MP4s, logos) currently pin the
  `feature/monorepo` branch under the live `Zen-Deck` slug and all
  resolve (246 unique URLs verified 200 after the `f726d97` push). They
  must be repointed to tags at publish/rename time — see step 2.
- Chrome Deck's README already embeds all 18 recording flows; an embed
  count that ignores `<picture>` `srcset` reads "62" and undercounts —
  the gallery really is 42 dark/light pairs = 84 screenshots.
- One Zen Deck gallery `<picture>` had its dark `<source>` dropped in
  `f726d97` because `dark/host-overrides-browser-menu.png` does not
  exist; the light `<img>` remains.
