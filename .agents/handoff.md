# Handoff

Updated 2026-12-16 — replaces earlier entries; git history is the log.
Read the root `AGENTS.md` and the touched app's `AGENTS.md` first.

## State

- **Runbook Phase 0 done for `feature/monorepo`** (pushed): updater
  fallback, release scripts (Chrome Deck tags `chrome-deck@X.Y.Z`, never
  repo-wide Latest), two-word name sweep, and the docs overhaul (Browser
  Deck root README with both logos, Zen Deck and Chrome Deck READMEs, twin
  release notes, Chrome Deck GIFs in `apps/chrome-deck/docs/gifs/`).
  `pnpm check` green.
- **Zen Deck 5.6.1 is published and Latest** (2026-12-16), titled "Zen
  Deck 5.6.1 — Making room for a twin", notes from the shim's
  `docs/releases/v5.6.1.md`. Assets unchanged (byte-identical to the
  verified draft); 5.6.0's update rules accept it.
- **Two drafts, re-cut and ready (runbook Phase 2 done):** `v5.7.0`
  ("Zen Deck 5.7.0 — Two of a kind") and `chrome-deck@1.0.0` ("Chrome Deck
  1.0.0 — Separated at build"). Both tags are on the merge commit
  `2d3804e`, which joins `main` and `v5.6.1` into `feature/monorepo`
  (`-s ours`, tree unchanged). Assets rebuilt from it, byte-checked against
  the uploads; bodies equal the repo notes; all 259 note URLs load. The
  old `chrome-v1.0.0` tag is deleted. The Chrome draft is still marked
  prerelease: Phase 3 publishes it with `--prerelease=false
--latest=false`. Publishing = `gh release edit`, **not** a release
  script.
- **5.6.1 shim**: worktree `C:\Users\cokar\AppData\Local\Temp\ZenDeck-main-shim-561`.
  `release-5.6.1-point` = tag `v5.6.1` = `2d613d7` (pushed). New notes in
  `docs/releases/v5.6.1.md` and the README twin/rename notice are
  committed on the shim's `main` and pushed with it (fast-forward from
  `249a93b`). Never publish from the `main` tip; the release is the tag.
- **Backups:** `backup/feature-monorepo-2026-12-16`,
  `backup/main-pre-5.6.1-2026-12-16`. Don't delete blindly.

## Naming (must know)

Prose, UI strings, manifest names and MCP messages: **Zen Deck**,
**Chrome Deck**, **Browser Deck**, always two words. Slugs/URLs only:
`zen-deck`, `chrome-deck`, `browser-deck`; the repo slug stays `Zen-Deck`
until the rename. The sweep fixed both manifest names (Zen's had regressed
to "Zendeck"; 5.6.0 shipped "Zen Deck"; Chrome's was "ChromeDeck", which
`apps/chrome-deck/scripts/release.mjs` also checks). Identifiers such as
`listChromeDeckSpaces` were left alone.

## Slogans

5.6.1 "Making room for a twin" · 5.7.0 "Two of a kind" · Chrome 1.0.0
"Separated at build" · root README "Two of a kind. One tab deck, dealt
twice." GitHub draft titles still carry the old ones.

## Media and the rename (researched)

- READMEs use **relative paths**: resolved at render time, so they survive
  the rename. GitHub strips `<video>` pointing at repo files (verified via
  the markdown API), so READMEs embed GIFs; MP4s stay for posts.
- Release bodies cannot use relative paths. They use
  `raw.githubusercontent.com/SanderCokart/Zen-Deck/<tag>/…`, which GitHub
  keeps serving after a rename (tested on renamed repos) **as long as no
  repo named `Zen-Deck` is ever created again**. Pinned to tags, so
  deleting `feature/monorepo` cannot break them.
- The 5.7.0 / Chrome Deck 1.0.0 notes reference files (Chrome GIFs) that the
  current tags lack: those 404 until the tags are re-cut.
- Links (not images) use the old slug and rely on redirects; after the
  rename, sweep `SanderCokart/Zen-Deck` → `SanderCokart/browser-deck`.

## Remaining, in order

Follow **`.agents/release-runbook.md`** (validated end to end). Phase 0
(land the work), Phase 1 (release 5.6.1) and Phase 2 (re-cut) are done;
next is Phase 3: release 5.7.0 and Chrome Deck 1.0.0 together → fast-forward
`main` → rename. 5.6.1 is the compatibility layer for users
who update; staying on 5.6.0 means a manual 5.7.0 install after the
rename, which is accepted (no waiting periods needed). Then:
Chrome Deck 1.0.1 to the Chrome Web Store; Zen Deck's planned move to
`zen-deck@X.Y.Z` tags (steps in root `AGENTS.md`, Releases); Zen's MCP to `apps/zen-mcp`;
optional ports to Zen Deck (by-issue grouping, Pin unpinned, Open all).

Fixed during validation (pushed, tested):

- 5.7.0's update check asked only `browser-deck` (404 until the rename);
  it now falls back to `Zen-Deck` (`fetchReleasesListResponse`). The MCP
  "release page" link uses the legacy name, which redirects later.
- `apps/chrome-deck/scripts/release.mjs` always passes `--latest=false`,
  `--full` included.
- `apps/zen-deck/scripts/release.mjs` finds the previous tag with
  `--match "v[0-9]*"` (it used to find Chrome Deck's tag).

## Gotchas

- `apps/zen-deck/docs/screenshots/dark/host-overrides-browser-menu.png`
  does not exist; those embeds are light-only on purpose.
- Chrome Deck's in-app update check always reports no update
  (`updateStatus()` in its message router); the READMEs no longer promise it.
