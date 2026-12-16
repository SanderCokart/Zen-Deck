# Handoff

Recap for the next agent. Updated at the end of every push (see root `AGENTS.md`).

## Docs

Each AGENTS.md maps only its own folder: `packages/deck/AGENTS.md` for the
shared search UI, the app guides for app code (rows spanning both stay in the app).

**Chrome Deck port:** feature-by-feature checklist is
`.agents/chrome-deck-transfer.md`. One unchecked box per commit; check it off
and point **Next** here at the following box.

**Direction:** `.agents/deck-state-plan.md` (Deck owns the tab list; a Chrome
tab exists only while a Deck tab is loaded). Replaces `.agents/trim.md`.
`.agents/custom-plan.md` stays abandoned.

**Release readiness (2026-12-15):** `docs/marketing.md` (names, store copy,
announcements); `apps/chrome-deck/docs/releases/v1.0.0.md` (draft 1.0.0 notes);
root `AGENTS.md` §Releases (tag policy + publish order). The GitHub repo is
**not renamed yet** — see the runbook below.

## Where things stand (branch `feature/monorepo`)

- Turborepo + pnpm 12 (`pnpm check` at the root runs typecheck, lint, tests
  for all; 15/15 green, deck 813 tests).
- `apps/zen-deck` (**Zen Deck**): the shipping Firefox/Zen extension. This
  branch has never shipped: `main` released 5.6.0 (2026-12-05) from the old
  single-app layout, and 15 of its commits are not here (see Upgrade path).
  Prepared version here: **5.7.0** (first monorepo build).
- `packages/deck`: shared search UI (`SearchApp`), display settings,
  complexity presets, message protocol. Both apps render it.
- `apps/chrome-deck` (**Chrome Deck**): Chrome MV3 port, Deck-owned tabs are
  the only mode (phases 0–6 + phase 8 cleanup). Prepared version: **1.0.0**.
  `pnpm verify:commands` 18/18 in real Chromium.
- `apps/chrome-mcp`: standalone MCP server for Chrome Deck (port 47653, so
  it runs alongside Zen Deck's MCP in `apps/zen-deck/mcp` on 47652). Built
  this session; `pnpm verify:mcp` 10/10 end-to-end.
- Naming sweep done: display names are Zen Deck / Chrome Deck / browser-deck
  (manifests, titles, READMEs, settings). Package ids (`zen-deck`,
  `chrome-deck`, `@browser-deck/*`), the add-on ID
  (`zen-deck@extension.example`), asset names (`zen-deck-<tag>-firefox.zip`,
  `zen-deck-mcp.mjs`) and storage keys are unchanged on purpose — installed
  clients and the updater depend on them.
- Screenshots fresh both apps (Zen Deck 114 captures, Chrome Deck 84);
  Chrome Deck recordings 18 MP4 flows (9 original + 9 added mirroring
  Zen Deck's: command-menu, query-operator, tag-query, query-exclude,
  issue-sort, todo-reorder, timer-form, folder-collapse, grouping-toggle).
  Zen Deck capture.spec was repaired (todo-row tag pattern, timer
  placeholder, collapse-all tabs-only) after the stacked-todos rework
  invalidated it; two early-scene timeouts are flakes (rerun passes).

## Just pushed / just committed (2026-12-16, `feature/monorepo` pushed to origin)

1. **The Dec-12 Deck-owned WIP** (previously uncommitted): by-issue
   navigator grouping with fork toggle, **Pin unpinned** + pin-off marks,
   **Open all**, per-space landing (`activeBySpace`) and picks, batch-unload
   Ctrl+W fix, `>` commands planned against tab rows (`splitTabKeys`,
   Deck-owned execution: removeDeckTabs / createDeckFolder / space moves),
   duplicate-rows dedupe, overlay colour-scheme iframe fix, screenshot
   harness + 84 stills, README rewrite, 9→18 recording flows,
   `verify:commands` (18/18). Organize filing deleted in both apps'
   Chrome paths; detected issue/request tabs always leave the tab list.
2. **Zen Deck 5.6.0 parity ports** (from `main`-only commits, so 5.7.0 is not
   a downgrade): `>open *` wakes discarded tabs together (new `openTabs`
   protocol message; Zen Deck adapter reloads discarded in parallel, activates
   last once; Chrome Deck router handles it too, UI only sends it outside
   Deck-owned mode); compact LCD upcoming-timer chips in the NOW row when
   stacked (`UpcomingTimersStrip`, `listSoonestTimers`); dark AUTO chassis/
   panels now `#000` (stored `#121212`/`#1b1b1b` migrate back to auto);
   Buy Me a Coffee link in shared settings (templated by productName) and
   both READMEs; stacked-mode todo **Clear** restored (`TodoClearMenu`
   extracted from TodoNavigator, wired as the stacked navigator header's
   `todoClear` — stacked mode had lost the button entirely).
3. **Release readiness:** versions Zen Deck 5.7.0 / Chrome Deck 1.0.0;
   name sweep (83 files); Chrome Deck `LICENSE`; list-based Zen Deck updater
   (walks releases, skips `chrome-v*` tags + prereleases, accepts Zen-Deck
   and browser-deck asset URLs; `zenUpdate` experiment and MCP download
   accept/fall back across both names); Chrome Deck `scripts/release.mjs`
   (`chrome-v` tags, prerelease by default, `--full` to lift; dry-run
   verified); marketing kit + cross-borrowing sections in root/both READMEs;
   draft `docs/releases/v1.0.0.md`; regenerated screenshots/recordings;
   deleted stale artifacts (Chrome Deck `organize-tabs.mp4`, three 0-byte
   Zen Deck GIFs).
4. **Chrome MCP** (afterthought pass, same session): standalone
   `apps/chrome-mcp` server (24 `chrome_*` tools, Deck-id addressed,
   `chrome_apply_patch` adapted for flat folders) plus the extension
   bridge in `apps/chrome-deck/features/bridge/` (offscreen WebSocket
   client with backoff, token lifecycle + keepalive alarm, command
   handlers over deck-state, pairing UI in Dev settings, real
   `getBridgeStatus`). Chrome Deck's release script now builds and attaches
   `chrome-deck-mcp.mjs`. ZenMCP still lacks a replace-pinned-url tool and
   tag tools (ChromeMCP ships both); its code stays in `apps/zen-deck/mcp`
   for 5.7.0.
5. **Cross-mentions** for the simultaneous 5.7.0/1.0.0 releases: both
   READMEs, both MCP READMEs, both draft release docs (new
   `apps/zen-deck/docs/releases/v5.7.0.md`), root README and
   `docs/marketing.md` now name the sibling app and its MCP twin, based-
   on-each-other/shared-functionality wording included, with app-specific
   behaviours called out honestly. Historical release docs untouched.
6. **Draft media URLs fixed + branch pushed (2026-12-16):** every raw media
   embed in the three draft release docs repointed from
   `SanderCokart/browser-deck/<tag>/…` (404: repo not renamed yet, and the
   tags exist only as drafts) to
   `SanderCokart/Zen-Deck/feature/monorepo/…`, and `feature/monorepo` pushed
   to origin so those raw URLs resolve. Chrome Deck's gallery already embeds
   all 84 screenshots (42 `<picture>` dark-`srcset`/light-`img` pairs) plus
   the 18 recordings and logo — nothing was missing (a `src`-only count
   reads 62 and misses every `srcset`). Zen Deck: dropped one `<source>`
   whose dark file (`dark/host-overrides-browser-menu.png`) does not exist;
   the light `<img>` remains. 5.6.1 shim logo remapped to
   `apps/zen-deck/public/icon/128.png` (there is no root `icon.png` on this
   branch). All three GitHub drafts were re-edited with the fixed notes via
   `gh release edit` and verified still drafts after the URL check.
   **Gotcha:** the draft media URLs pin the `feature/monorepo` branch —
   repoint them to the release tags (and the `browser-deck` slug) at
   publish/rename time, before the branch is merged or deleted.

Root `pnpm check` 15/15 after all of the above; `verify:commands` 18/18.

## Upgrade path: Zen Deck 5.6.0 (`main`) → 5.7.0 (this branch) — viable, with order

Mechanically sound, verified this session: addon ID, permissions and the
four experiments are byte-identical between the official 5.6.0 zip and this
branch's build; `zenUpdate` accepts same-ID + exact-version packages and
AddonManager keeps `storage.local`; settings schema is fully
fallback-based; MCP bridge protocol is v10 on both sides. The 5.6.0 zip
also installs and is recognised in a throwaway Zen profile (this machine
has Zen), but headless activation in that synthetic profile never
completed (experiments pref timing / hard-kill artifacts) — **do one manual
in-Zen smoke test before publishing 5.7.0**: install the official 5.6.0
zip in a scratch profile, then install the built 5.7.0 zip over it via
about:addons, and confirm settings/tabs survive and the omnibar works.

Feature parity: the 15 `main`-only commits were audited. Stacked/WQHD
todos already exist here (convergent implementation); everything else is
ported in (2) above. Docs/GIF-only commits need nothing. Remaining risk is
visual: stacked-mode polish details may differ slightly from 5.6.0's —
eyeball the regenerated `search-omnibar` still when smoke-testing.

## Publish runbook (do in this order)

1. Commit everything (this handoff included); `pnpm check` green.
2. **Zen Deck 5.7.0 first, repo still named Zen-Deck:**
   `cd apps/zen-deck && pnpm release 5.7.0 --title "<tagline>" --notes-file <notes>`
   (exact version — a minor bump collides with the existing `v5.6.0` tag;
   `--notes-since v5.6.0` if generating). This ships the dual-name updater
   to 5.6.0 installs while their Zen-Deck URL check still passes. Manual
   Zen smoke test (above) before this step.
3. **Rename the GitHub repo** `SanderCokart/Zen-Deck` → `browser-deck`
   (`gh repo rename browser-deck`; update the local remote). Old URLs
   redirect; 5.7.0 accepts both names. Update the repo description/topics
   from `docs/marketing.md`.
4. **Chrome Deck 1.0.0:** `cd apps/chrome-deck && pnpm release 1.0.0 --title "Deck, owned" --notes-file docs/releases/v1.0.0.md`
   (prerelease by default). Publish `--full` only after 5.7.0 has had time
   to propagate. Web Store submission is separate (phase 7 below: fixed
   manifest `key`, export/import, store listing from `docs/marketing.md`).

## Chrome Deck ↔ Zen Deck remaining differences (by design vs debt)

By design: host overrides + MCP (Zen Deck-only, needs experiments); nested
folders (Zen Deck-only); Deck-owned spaces/essentials/pins/side-panel and
per-space landing+picks (Chrome Deck-only — Zen Deck has native Zen spaces);
by-issue grouping, Pin unpinned, Open all (Chrome Deck-only, gated on
Deck-owned mode; port candidates — see the readiness report, undecided);
Alt+F background menu + Deck-id bulk menu actions (Chrome Deck); Deck's own
reopen stack (Chrome Deck; Zen Deck uses `browser.sessions`); bookmark-ask
(Chrome side panel/Alt+F only). Debt: `getUpdateStatus`/bridge stubs in
Chrome Deck's router (in-extension updates + MCP are transfer items 4.1/3.6,
both open); `getDebugInfo` prints Zen Deck-shaped data on Chrome (4.2).

## Next

**Publish sequence above**, then phase 7 (fixed manifest `key`, opt-in
`storage.sync`, export/import) for a real Web Store release. ChromeMCP is
built (`apps/chrome-mcp`, transfer 3.6 checked off); remaining MCP debt is
Zen Deck-side (replace-pinned tool, tag tools) and transfer 4.1
in-extension updates. Decide the port candidates from the
readiness report: by-issue grouping for Zen Deck, Zen-side e2e command
verification (Chrome Deck's `verify:commands` has no Zen Deck equivalent).

Known smaller things: Zen Deck GIFs beyond the 10 scripted flows are orphans
from older recording scripts (kept; release docs pin them by
`feature/monorepo` raw URL until publish — see item 6 above);
`to-dos.md` at the root is still uncommitted scratch. Rebuild `chrome-deck/`
after Chrome Deck source changes (`pnpm build:chrome-beta`).
