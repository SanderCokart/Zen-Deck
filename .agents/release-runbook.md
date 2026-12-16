# Release runbook: 5.6.1 → 5.7.0 + Chrome Deck 1.0.0 → rename

Validated 2026-12-16 against the real draft assets, the updater code of
5.6.0 / 5.6.1 / 5.7.0, and GitHub's behaviour on a renamed repo
(`nodejs/io.js` → `nodejs/node`: API `301` to `repositories/<id>`, which
`fetch` follows; old download URLs `301`; old raw URLs served directly).
Run every command from the repo root unless a phase says otherwise.
`R=SanderCokart/Zen-Deck` until Phase 4. **All phases done 2026-12-16; the repo is now `SanderCokart/browser-deck`.**

## Rename replay (verified 2026-12-16)

Each version's real update service and `zenUpdate` experiment were run
against a local server replaying GitHub's post-rename answers (captured
from `zeit/hyper` → `vercel/hyper`: old-name API `301` to
`repositories/<id>`, new-name asset URLs in the body), using the real
`Zen-Deck` releases list with the drafts published and the full Chrome
Deck release listed first:

| Installed | Before rename  |               Renamed               |    Renamed, old name 404     |
| :-------- | :------------: | :---------------------------------: | :--------------------------: |
| 5.6.0     |  finds 5.7.0   |              no update              | no update (accepted: manual) |
| 5.6.1     | installs 5.7.0 | installs 5.7.0 (`browser-deck` zip) |        installs 5.7.0        |
| 5.7.0     | installs 5.7.1 |           installs 5.7.1            |        installs 5.7.1        |

Downloads already go `302` to GitHub's asset host today; after the rename
there is one extra `301` from the old name. The installer checks the
starting URL's prefix (both names) and the package's add-on ID and
version.

## Rules that make this safe

- **GitHub "Latest" always belongs to a Zen Deck release.** 5.6.0 reads
  `releases/latest` for updates, and every Zen Deck version documents
  `releases/latest/download/zen-deck-mcp.mjs`. Chrome Deck is published
  with `--latest=false`, always, and before 5.7.0 in Phase 3.
- **5.6.1 is the compatibility layer.** Users who update to 5.6.1 reach
  5.7.0 in place, before and after the rename. Users who stay on 5.6.0
  install 5.7.0 by hand once the repo is renamed (5.6.0 accepts downloads
  only under `Zen-Deck`). That is **accepted**: the 5.6.1 and 5.7.0 notes
  tell them how, and no step below waits on them.
- **5.6.1 and 5.7.0 accept both names**, for the list lookup and the
  download prefix (checked inside the 5.6.1 zip and in 5.7.0's source).
- **Never create a repo named `Zen-Deck` again** after the rename: it
  would break every redirect, including old release-note media.

## Phase 0 — land the work

1. Commit and push `feature/monorepo` (docs overhaul, name sweep, updater
   fallback, Chrome never-Latest).
2. Shim worktree (`C:\Users\cokar\AppData\Local\Temp\ZenDeck-main-shim-561`):
   commit the README notice on `main`, then `git push origin main`
   (fast-forward from `249a93b`). The `v5.6.1` tag stays at `2d613d7`.

## Phase 1 — release 5.6.1

From the shim worktree:

```bash
gh release edit v5.6.1 -R $R --title "Zen Deck 5.6.1 — Making room for a twin" --notes-file docs/releases/v5.6.1.md
gh release edit v5.6.1 -R $R --draft=false --latest
```

Check:

- `gh api repos/$R/releases/latest -q .tag_name` → `v5.6.1`
- the release page shows the logo (raw URL pinned to tag `v5.6.1`)
- a 5.6.0 install offers 5.6.1 (Check for updates) and installs it in place

How long to wait before Phase 3 is your call; nothing depends on it.
(Zen Deck checks for updates every 6 hours, so 5.6.1 reaches active users
within a day.)

## Phase 2 — re-cut 5.7.0 and Chrome Deck 1.0.0 (still drafts)

The current draft zips say "Zendeck" / "ChromeDeck" and lack the updater
fallback; their tags lack the Chrome GIFs the notes embed.

1. Join histories so `v5.6.0`/`v5.6.1` become ancestors and `main` can
   fast-forward later (the monorepo already carries every 5.6.x feature,
   so its side wins):

   ```bash
   git fetch origin
   git checkout feature/monorepo
   git merge -s ours origin/main v5.6.1 -m "Merge main (Zen Deck 5.6.x) into the monorepo"
   ```

2. Rebuild exactly as the release scripts do:

   ```bash
   (cd apps/zen-deck && WXT_DEBUG=false pnpm zip --tag v5.7.0 && pnpm mcp:build)
   (cd apps/chrome-deck && pnpm build && pnpm zip)
   pnpm --filter chrome-mcp build
   ```

   Check: `apps/zen-deck/.output/zen-deck-v5.7.0-firefox.zip` manifest is
   `Zen Deck 5.7.0`, ID `zen-deck@extension.example`, and
   `experiment/zenTabs/api.js` has `const DEBUG = false;`; the Chrome zip
   manifest is `Chrome Deck 1.0.0`.

3. Move the tags (drafts follow tag names, so they stay attached):

   ```bash
   git tag -fa v5.7.0 -m "Release v5.7.0"
   git tag -a chrome-deck@1.0.0 -m "Release chrome-deck@1.0.0"
   git push origin feature/monorepo
   git push --force origin v5.7.0
   git push origin chrome-deck@1.0.0
   # Chrome Deck moves to Changesets-style tags: point its draft at the new
   # tag, then drop the old one (it only ever carried the draft).
   gh release edit chrome-v1.0.0 -R $R --tag chrome-deck@1.0.0
   git push origin :refs/tags/chrome-v1.0.0 && git tag -d chrome-v1.0.0
   ```

4. Replace assets, titles and bodies:

   ```bash
   gh release upload v5.7.0 -R $R --clobber apps/zen-deck/.output/zen-deck-v5.7.0-firefox.zip apps/zen-deck/mcp/dist/zen-deck-mcp.mjs
   gh release upload chrome-deck@1.0.0 -R $R --clobber apps/chrome-deck/.output/chrome-deck-1.0.0-chrome.zip apps/chrome-mcp/dist/chrome-deck-mcp.mjs
   gh release edit v5.7.0 -R $R --title "Zen Deck 5.7.0 — Two of a kind" --notes-file apps/zen-deck/docs/releases/v5.7.0.md
   gh release edit chrome-deck@1.0.0 -R $R --title "Chrome Deck 1.0.0 — Separated at build" --notes-file apps/chrome-deck/docs/releases/v1.0.0.md
   ```

5. Check: download both drafts' assets and re-read their manifests; every
   `raw.githubusercontent.com/$R/<tag>/…` URL in both bodies answers 200.

## Phase 3 — release 5.7.0 and Chrome Deck 1.0.0 together

Chrome first, so it can never take Latest:

```bash
gh release edit chrome-deck@1.0.0 -R $R --draft=false --prerelease=false --latest=false
gh release edit v5.7.0 -R $R --draft=false --latest
git push origin feature/monorepo:main     # fast-forward: main becomes the monorepo
```

Check:

- `gh api repos/$R/releases/latest -q .tag_name` → `v5.7.0`
- a 5.6.1 install offers 5.7.0 and installs it in place; settings survive
  (also worth one manual 5.6.0 → 5.7.0 pass: 5.6.0 sees 5.7.0 as Latest
  directly while the name is still `Zen-Deck`)
- 5.7.0's Check for updates answers (browser-deck 404s, Zen-Deck answers)
- the repo home page shows the Browser Deck README

Phase 4 can follow straight away: 5.6.1 and 5.7.0 installs keep updating
across the rename, and 5.6.0 installs take the accepted manual route.

## Phase 4 — rename

Preconditions (checked 2026-12-16): `SanderCokart/browser-deck` is free;
no Pages site, workflows or webhooks; Latest is `v5.7.0`.

```bash
gh repo rename browser-deck -R SanderCokart/Zen-Deck --yes
git remote set-url origin git@github.com:SanderCokart/browser-deck.git
```

Check:

- `https://github.com/SanderCokart/Zen-Deck` → 301 to `browser-deck`
- `api.github.com/repos/SanderCokart/Zen-Deck/releases` → 301, then 200
- release-note images (old-name raw URLs) still load
- 5.6.1 and 5.7.0 installs still find updates

Afterwards: update the repo description and topics; sweep
`SanderCokart/Zen-Deck` → `SanderCokart/browser-deck` in READMEs and docs
(keep `LEGACY_RELEASES_REPO` and the experiment's legacy prefix); commit
and push.

## Phase 5 — Chrome Deck 1.0.1

First Chrome Web Store submission. Unpacked installs do not auto-update;
users re-download each release until the store listing exists.
