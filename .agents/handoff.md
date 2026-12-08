# Handoff

Recap for the next agent. Updated at the end of every push (see root `AGENTS.md`).

## Docs

Each AGENTS.md maps only its own folder: `packages/deck/AGENTS.md` for the
shared search UI, the app guides for app code (rows spanning both stay in the app).

**Chrome Deck port:** feature-by-feature checklist is
`.agents/chrome-deck-transfer.md`. One unchecked box per commit; check it off
and point **Next** here at the following box.

## Where things stand (branch `feature/custom-system`)

- Turborepo + pnpm 12 (`pnpm check` at the root runs typecheck, lint, tests for all).
- `apps/zen-deck`: the shipping Firefox/Zen extension.
- `packages/deck`: search UI (`SearchApp`), display settings, complexity presets,
  message protocol. Both apps render it.
- `apps/chrome-deck`: Chrome MV3 port of that UI. Settings and overlay voices
  match Zen. Feature flags can be turned on; most Deck messages still error
  until the transfer checklist is worked.

## Chrome Deck, what works

- **Alt+F** injects `overlay.content.ts`: closed shadow root, full-viewport
  iframe of `popup.html?overlay`. Esc/close posts `chrome-deck:close`. Close
  is two-phase (`chrome-deck:request-close`) so exit motion and whoosh play.
  Open/close voices match Zen (`openTransitionVoice` in the content script,
  because Chrome suspends `AudioContext` in the iframe). On chrome://, New Tab
  and the Web Store: toolbar popup (800×600).
- **Settings**: gear → `openSettings` → 940×820 `windows.create` popup
  (`settings.html`). Same `DisplaySettingsApp` as Zen (`productName` Chrome
  Deck) with `CHROME_SETTINGS_CAPABILITIES`: no spaces/essentials, hosts,
  MCP, or nested-folder switches. Wipe implemented. Complexity first-run
  card uses the same hide list. Simple is **not** forced.
- **Message protocol**: `features/deck/background/message-router.ts`. Snapshot,
  switch, close (pin-aware), reload, sleep, openUrl, zoom, openSettings, wipe.
  `getFolders` returns `[]`. `getTimers` / `setTimer` / `clearTimer` /
  `clearAllTimers` use the per-tab store; alarms `tab-timer:<timerId>`
  fire a notification and, when `repeat` is set, write the next `endAt`.
  One-shot timers drop. Toolbar `openTimerPopup` opens `timer-popup.html`.
  Tabless timers use `tablessTimers` + `tabless-timer:<id>` alarms.
  `getTodos` / `setTodo` /
  `clearTodos` use the per-tab store. Custom todos live in `customTodos`;
  alarms `custom-todo-timer:<id>` fire from the background. `setTabStatus`
  paints snapshot `statuses`. `setTabTags` / `removeTagFromTabs` fill
  snapshot `tags`; names stay in `tagDefinitions`.
  `getUpdateStatus` / `getBridgeStatus` are stubs. `getTab` returns the
  snapshot row (or `tabs.get` if missing). `hideOmnibar` uses the same
  overlay exit as Alt+F. `setTabLabel` writes the per-tab store. `getSpaces` /
  `switchSpace` / `moveTabsToNamedSpace` are unsupported (spaces were dropped).
  MR/PR rows get `forgeTargetBranch` from `forgeTargetBranches` storage.
  Everything else throws `Chrome Deck does not support "…" yet.`
- **Per-tab store**: `features/deck/background/tab-values.ts` (`tabValueHub`).
  Chrome has no `sessions.getTabValue`. Values live in `storage.local` keyed by
  Deck UUID (numeric keys migrate on rematch). Closing a Chrome tab keeps the
  row; deleting the Deck row forgets it. Overlay names use namespace `labels`
  (`tab-labels.ts`). Names are overlay-only;
  Chrome's tab strip keeps the page title. GitHub/GitLab issue and MR/PR
  tabs get `ISSUE:` / `MR:` / `PR:` overlay names on load (`auto-label.ts`);
  a hand-typed name is kept. The issue tree **strips** that prefix in the
  row (tag + `#n` / `!n` + title), so a working rename looks unchanged.
  Rename: Alt+R, page **Rename tab…**. Overlay right-click needs Context menu
  (Enhanced).
- **Forge page scrape**: `page-info.ts` injects a self-contained
  `executeScript` func (Chrome does not close over module helpers). GitHub's
  React PR UI: `PullRequestBranchName` chips and `baseRefName`. Manifest
  `host_permissions` http(s) so the worker can scrape without a click.
- **Snapshot**: `features/deck/background/snapshot.ts`. `getSnapshot` /
  `getTabs` / `getTimers` share `searchSnapshot.compose`. Lists are empty
  until a service calls `searchSnapshot.provide`. `getLabels` paints
  `customLabel` on tab rows. The tab list is the search window only.
- **Layout mapping** (do not invent Zen APIs): no spaces (2.1 removed), tab
  group = folder (1.8) until custom-plan F.5, no essentials (N.6), no
  parked-window workspaces (N.7). No Edge sniffing for Workspaces (N.8).
  Saved tab groups are not queryable.
- **New Tab** override → `displaySettings.searchEngine`.
- **Zen pins**: every Chrome-pinned tab is a Zen pin. `syncPins()` at worker
  start and after pin/unpin bursts (`scheduleSyncPins` → `reconcilePins` vs
  `tabs.query({ pinned: true })`). Per-tab load/save on bulk unpin used to
  leave leftover `zenPins` rows. Ctrl+W (`close-or-unload`, user binds at
  chrome://extensions/shortcuts): pin off URL → back; pin on URL → neighbour
  then discard. Closed pin respawns unloaded. Context menu: Reset / Set
  current / Edit. Overlay pin protocol uses the same store.
- **Reuse external tab** (1.6): flag `reuseExternalTabs`. Chrome has no
  `consumeExternalTab`; a new tab with no `openerTabId` and an http(s) or
  blank URL is treated as external. On the first comparable URL, focus the
  existing tab and close the duplicate. Matcher:
  `@browser-deck/core/search/reuse-url`. New Tab and in-page opens (`openerTabId`)
  are left for 1.7.

## Not verified / known gaps

- Overlay full height, two-step Ctrl+W, pin sync, settings window, and overlay
  voices were type/lint-checked; try them in Chrome before treating them as
  proven.
- After `host_permissions`, Chrome prompts to allow site access on reload.
- WXT still injects `<all_urls>` for the web-accessible popup (item 4.4).
- Releases: only Zen Deck. Tag prefixes before any Chrome GitHub release, or
  Zen's updater will see it (transfer item 4.1).

## Chrome Deck direction (2026-12-08)

Chrome strip limits (pin + group, session group ids) pushed a **custom tab
system**: Deck-owned tab tree in `storage.local`, bookmark-folder export for
cross-device. Plan: `.agents/custom-plan.md`. Branch: `feature/custom-system`.
Spaces handlers are gone; the overlay lists only the search window's tabs.
Deck tab tree: `apps/chrome-deck/features/deck/background/deck-tabs/` (`deckTabStore`).
Worker start and tab events ingest Chrome tabs; closed rows stay unattached.
Snapshot order is Deck order (`domId` = Deck id, `id` = live Chrome id).
Overlay: click opens the tab; Ctrl/Cmd and Shift pick a set; empty chrome
clears the pick. Context menu bulk-pins (`deckPinned`) or bulk-closes unpinned
rows. Closed ghosts can be Removed. Deck pins restore their frozen URL then
unload (Ctrl+W `close-or-unload` and overlay Close). Drag reorders. Open key
still focuses or creates. Pick lives in `list-multi-select`. Overlay can
create/rename/delete one-level Deck folders and assign tabs (including ghosts)
via `moveDeckTabsToFolder`. Wipe still `clear()`s all of `storage.local`.

## Next

**E.1 Export tree to bookmarks** in `.agents/custom-plan.md`. Then E.2 import,
F.4 reuse, F.5 retire group mapping. Pause transfer folder/space/pin mapping
until custom-plan phases C–F catch up.
