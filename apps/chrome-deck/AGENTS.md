# Chrome Deck — agent guide

Chrome (MV3) port of Zen Deck. WXT + Preact + Tailwind v4. Lives at
`apps/chrome-deck` in the browser-deck monorepo; monorepo rules are in the root
`AGENTS.md`. Read `README.md` first: it explains which Chrome limits shaped
each feature, and those limits are easy to forget.

## Before you commit

```bash
pnpm check   # tsc + eslint + vitest, in apps/chrome-deck
```

Install with `pnpm install` at the repository root, never here.

Porting a Zen Deck feature: `.agents/chrome-deck-transfer.md` (one checkbox per
commit; check it off when the Chrome handler exists).

**Direction:** `.agents/deck-state-plan.md`. Deck owns the tab list (side
panel, Zen behaviour); Chrome tabs exist only for loaded Deck tabs. Until
its phases land, the code below still describes the old model (Chrome's
tabs as the list, Zen pins, bookmark spaces). `.agents/trim.md` is
superseded; `.agents/custom-plan.md` stays abandoned.

## Where things are

| To change…                       | Edit                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permissions, commands, manifest  | `wxt.config.ts` → `manifest`                                                                                                                                                                                                                                                                                                                                                                                               |
| What Alt+F / Alt+S / Ctrl+W do   | `entrypoints/background.ts` (`toggleOmnibar`, `registerOpenSidePanelCommand`, `closeOrUnloadActiveTab`). Alt+S toggles: `open()` in the same turn as the gesture; close via `sidePanel.close` or the panel `window.close()`. Do not await `windows.getCurrent()` before `open()`.                                                                                                                                          |
| The in-page overlay frame        | `entrypoints/overlay.content.ts` (injected on demand). Open/close voices: `features/search/overlay-transition-sound.ts`. Alt+F and `hideOmnibar` ask the frame to animate out (`features/search/overlay-hide.ts`).                                                                                                                                                                                                         |
| Overlay tab names                | `features/deck/background/tab-labels.ts`. Snapshot paints `customLabel`. Chrome's tab strip is left alone.                                                                                                                                                                                                                                                                                                                 |
| The search UI                    | `@browser-deck/deck` `SearchApp`: overlay/popup `entrypoints/popup/main.tsx`, New Tab `layout="newtab"`, side panel `layout="sidepanel"`                                                                                                                                                                                                                                                                                   |
| Messages the search UI sends     | `features/deck/background/message-router.ts` (answers the Deck protocol with `chrome.tabs`; unsupported types error)                                                                                                                                                                                                                                                                                                       |
| Snapshot lists                   | `features/deck/background/snapshot.ts`. `searchSnapshot.provide({ getTimers })` fills `getSnapshot`; do not copy `getSnapshot` in a feature. `getTab` uses `tabInfoAt` on that snapshot. Labels paint `customLabel`; the list is **Chrome tabs** of the search window (`tabs.query`), with Chrome tab groups as folders. Timers: `tab-timers.ts`. Todos: `tab-todos.ts`. Statuses: `tab-statuses.ts`. Tags: `tab-tags.ts`. |
| Deck-owned tab model (new)       | `features/deck-state/`: `model/reducer.ts` (`reduceDeck`, pure, story tests beside it), `model/schema.ts`, `model/landing.ts` (Ctrl+W), `background/store.ts`, `background/adapter.ts` (queue + effects), `background/register.ts` (Chrome events, switch `deckStateEnabled`, on by default), `background/snapshot.ts` + `background/ui-requests.ts` (the list UI reads and edits Deck state), `entrypoints/stale/` (placeholder page). See `.agents/deck-state-plan.md`. `background/access-level.ts` runs at worker start (content scripts cannot read storage). |
| Per-tab values (no sessions API) | `features/deck/background/tab-values.ts`. `tabValueHub.of(name, schema)` writes `storage.local` keyed by **Chrome tab id**. Worker start rematches leftover keys (including old Deck UUIDs) by URL, then title. Closing a Chrome tab forgets the row. Overlay names: `tab-labels.ts`. Timers: `tab-timers.ts` (`tab-timer:<timerId>` alarms). Todos: `tab-todos.ts`. Statuses: `tab-statuses.ts`. Tags: `tab-tags.ts`.     |
| Settings page                    | Gear sends `openSettings` → `features/settings/background/popup.ts` opens `settings.html` as a 940×820 popup window (`entrypoints/settings/`). `entrypoints/options/` is Chrome's Extensions Options dialog. Wipe is `features/settings/background/wipe.ts`. Mount with `CHROME_SETTINGS_CAPABILITIES` (no spaces/essentials, hosts, MCP, nested folders).                                                                 |
| Pins (sync, Ctrl+W, menus)       | `entrypoints/background.ts` (`syncPins` / `scheduleSyncPins` after pin bursts, `closeOrUnloadTab`, context menu). Overlay pin URL messages: `features/pins/background/pin-store.ts` (`reconcilePins`).                                                                                                                                                                                                                     |
| Tab names                        | Chrome cannot rename the strip (title overrides get replaced). Context-menu rename (`renameTabs: true`) writes Deck's own name to the `labels` per-tab store; the snapshot paints it. Forge auto-labels (`auto-label.ts`) paint ISSUE/MR/PR names and drop only those auto names when the tab leaves a ticket URL; a typed name is never cleared.                                                                                                                                                                                            |
| Timer popup                      | Overlay swaps in the timer form. Toolbar popup sends `openTimerPopup` → `features/timers/background/popup.ts` opens `timer-popup.html?tabId=` (`entrypoints/timer-popup/`, shared `TimerPopup`).                                                                                                                                                                                                                           |
| Tabless timers                   | Overlay writes `tablessTimers` in `storage.local`. Background `features/timers/background/tabless-timers.ts` arms `tabless-timer:<id>` alarms.                                                                                                                                                                                                                                                                             |
| Custom (tabless) todos           | Overlay writes `customTodos` in `storage.local`. Background `features/todos/background/custom-todo-timers.ts` arms `custom-todo-timer:<id>` alarms.                                                                                                                                                                                                                                                                        |
| New Tab override                 | `entrypoints/newtab/` mounts `SearchApp` `layout="newtab"` (full Deck, stays open). Not incognito. Alt+F does not inject or open the toolbar popup on this page (`skipOmnibarToolbarPopup` in `features/search/deck-new-tab.ts`).                                                                                                                                                                                          |
| Side panel                       | `entrypoints/sidepanel/` mounts `SearchApp` `layout="sidepanel"`: issues, requests, todos, timers. Stays open across tab switches. Toolbar click still opens the popup. Open via Chrome’s side-panel UI, command `open-side-panel`, or the page/action context menu.                                                                                                                                                       |
| Tab ranking, URL detection       | `packages/core/src/search/ranking.ts` (shared, tested)                                                                                                                                                                                                                                                                                                                                                                     |
| Reuse external tab               | `features/intercept/background/external-tab.ts`. Flag `reuseExternalTabs`. No opener + http(s)/blank → wait for URL, focus the existing tab, close the duplicate. Matcher: `@browser-deck/core/search/reuse-url`. In-page links are 1.7.                                                                                                                                                                                   |
| Forge page info                  | `features/forge/background/page-info.ts`. `scripting.executeScript` on http(s) (`host_permissions`); the collector is self-contained because Chrome serializes only `func` (its label reader mirrors `@browser-deck/deck` `forge-label-dom`; keep them in step). Labels: `forge-label-service.ts` → snapshot `forgeLabels` while the setting is on. Issue tree itself is `parseForgeUrl`. Target branch: `target-branch-service.ts` → snapshot `forgeTargetBranch`.                                                                                                                                |
| Forge auto names                 | `features/forge/background/auto-label.ts`. On load (and a few retries), GitHub/GitLab issue/MR/PR tabs get overlay `ISSUE:` / `MR:` / `PR:` names. A name the user typed is left alone.                                                                                                                                                                                                                                    |
| Organize issues/requests         | Organize → **In tabs** (flattened groups, groups per issue, or pin all) or **In bookmarks** (named space under **Chrome Deck**, issues and PRs **flat** so Chrome can Open all; MR/PR titles keep `→ target`). The Spaces dropdown opposite the current tab lists those folders (`listChromeDeckSpaces` / `switchChromeDeckSpace`) and **closes every other tab in the window** on switch. The switched-to space is **active** for that window (`features/forge/background/active-space.ts`, keyed by window id with tab id → bookmark URL): closing one of its tabs (pinned or grouped) from Deck (`closeTabFromDeck`) deletes that bookmark. **No space** (`leaveChromeDeckSpace`) clears the active space first, then empties the window to one New Tab; bookmarks stay.                                 |

## Chrome gotchas

- **Nothing can draw over Chrome's own UI.** Full-window UI is an iframe of an
  extension page injected into the active page. It cannot run on `chrome://`
  pages, the stock New Tab page or the Web Store; there the background falls
  back to `action.openPopup()` (max 800×600), except on Deck’s own New Tab
  override (already the search). Tab names are Deck-only state, never the
  strip. Forge auto-labels clear off ticket URLs; typed names stay.
- **`tabs.discard` refuses the active tab and tabs still loading.** Activate a
  neighbour first and wait for `status === "complete"` (`unloadWhenReady`).
- **Chrome cannot create a tab that starts unloaded.** A respawned pin loads
  briefly before it is discarded.
- **Ctrl+W cannot be suggested in the manifest or cancelled by a page.** The
  user binds it to `close-or-unload` at `chrome://extensions/shortcuts`; once
  bound, Chrome no longer closes the tab itself. With it bound, the handler is
  the only thing that closes tabs on Ctrl+W, so it must close normal tabs too.
  After close, `tabs.remove` then activate a remaining non-NTP tab (live
  first, then sleeping unpinned). Skip unloaded pins and do not leave Chrome
  on New Tab when another page exists. On Deck New Tab with no live page, do
  not close.
- **The MV3 service worker sleeps.** Keep state in `storage`, not module
  variables, except for short-lived guards.
- **Tab IDs change across restarts.** Never persist a tab ID as the only key.
- **No spaces, workspaces, or essentials.** Chrome has tab **groups** (a coloured chip on the same strip) and **windows**. Windows are not spaces: each window keeps its own state, and the search lists only the window it was opened in. Tab groups are folders. essential stays unset. Do not park tabs in a hidden window to fake workspaces; Chrome drops the group when a tab changes window. Do not sniff Edge to enable Zen spaces: Edge Workspaces have no extension API (N.8).
