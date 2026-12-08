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

**Custom tab system** (Deck-owned tabs, folders, order — not Chrome’s strip):
`.agents/custom-plan.md`. On branch `feature/custom-system`, work that checklist
instead of transfer items that map folders/pins/spaces to Chrome tab APIs.

## Where things are

| To change…                       | Edit                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permissions, commands, manifest  | `wxt.config.ts` → `manifest`                                                                                                                                                                                                                                                                                                                                                                                                                          |
| What Alt+F / Ctrl+W do           | `entrypoints/background.ts` (`toggleOmnibar`, `closeOrUnloadActiveTab`)                                                                                                                                                                                                                                                                                                                                                                               |
| The in-page overlay frame        | `entrypoints/overlay.content.ts` (injected on demand). Open/close voices: `features/search/overlay-transition-sound.ts`. Alt+F and `hideOmnibar` ask the frame to animate out (`features/search/overlay-hide.ts`).                                                                                                                                                                                                                                    |
| Overlay tab names                | `features/deck/background/tab-labels.ts`. Snapshot paints `customLabel`. Chrome's tab strip is left alone.                                                                                                                                                                                                                                                                                                                                            |
| The search UI                    | `@browser-deck/deck` `SearchApp`, mounted by `entrypoints/popup/main.tsx` (`?overlay` = in-page frame, else toolbar popup)                                                                                                                                                                                                                                                                                                                            |
| Messages the search UI sends     | `features/deck/background/message-router.ts` (answers the Deck protocol with `chrome.tabs`; unsupported types error)                                                                                                                                                                                                                                                                                                                                  |
| Snapshot lists                   | `features/deck/background/snapshot.ts`. `searchSnapshot.provide({ getTimers })` fills `getSnapshot`; do not copy `getSnapshot` in a feature. `getTab` uses `tabInfoAt` on that snapshot. Labels paint `customLabel`; the list is only the search window's tabs (no spaces). Timers: `tab-timers.ts`. Todos: `tab-todos.ts`. Statuses: `tab-statuses.ts`. Tags: `tab-tags.ts`.                                                                         |
| Deck tab tree                    | `features/deck/background/deck-tabs/`. Valibot store in `storage.local` (`deckTabStore`). Reconcile on worker start and tab events. Snapshot lists Deck order (`domId` = Deck id). `reorderDeckTabs` / `moveDeckTabsToFolder` / `setDeckTabsPinned` / `closeDeckTabs` / `switchTab`+`domId` open or create.                                                                                                                                           |
| Per-tab values (no sessions API) | `features/deck/background/tab-values.ts`. `tabValueHub.of(name, schema)` writes `storage.local` keyed by **Deck tab id**. Worker start migrates leftover Chrome-id keys, then rematches. Closing a Chrome tab keeps the row; `closeDeckTabs` forgets it. Overlay names: `tab-labels.ts`. Timers: `tab-timers.ts` (`tab-timer:<timerId>` alarms, notify + `nextRepeatEndAt`). Todos: `tab-todos.ts`. Statuses: `tab-statuses.ts`. Tags: `tab-tags.ts`. |
| Settings page                    | Gear sends `openSettings` → `features/settings/background/popup.ts` opens `settings.html` as a 940×820 popup window (`entrypoints/settings/`). `entrypoints/options/` is Chrome's Extensions Options dialog. Wipe is `features/settings/background/wipe.ts`. Mount with `CHROME_SETTINGS_CAPABILITIES` (no spaces/essentials, hosts, MCP, nested folders).                                                                                            |
| Pins (sync, Ctrl+W, menus)       | `entrypoints/background.ts` (`syncPins` / `scheduleSyncPins` after pin bursts, `closeOrUnloadTab`, context menu). Overlay pin URL messages: `features/pins/background/pin-store.ts` (`reconcilePins`).                                                                                                                                                                                                                                                |
| Rename tab                       | `features/labels/background/rename-prompt.ts`. Page/action menu **Rename tab…** and command `change-tab-label` (Alt+R). Overlay `TabContextMenu` still needs the Context menu flag.                                                                                                                                                                                                                                                                   |
| Timer popup                      | Overlay swaps in the timer form. Toolbar popup sends `openTimerPopup` → `features/timers/background/popup.ts` opens `timer-popup.html?tabId=` (`entrypoints/timer-popup/`, shared `TimerPopup`).                                                                                                                                                                                                                                                      |
| Tabless timers                   | Overlay writes `tablessTimers` in `storage.local`. Background `features/timers/background/tabless-timers.ts` arms `tabless-timer:<id>` alarms.                                                                                                                                                                                                                                                                                                        |
| Custom (tabless) todos           | Overlay writes `customTodos` in `storage.local`. Background `features/todos/background/custom-todo-timers.ts` arms `custom-todo-timer:<id>` alarms.                                                                                                                                                                                                                                                                                                   |
| New Tab → search engine          | `entrypoints/newtab/` (reads `displaySettings.searchEngine`)                                                                                                                                                                                                                                                                                                                                                                                          |
| Tab ranking, URL detection       | `packages/core/src/search/ranking.ts` (shared, tested)                                                                                                                                                                                                                                                                                                                                                                                                |
| Reuse external tab               | `features/intercept/background/external-tab.ts`. Flag `reuseExternalTabs`. No opener + http(s)/blank → wait for URL, focus the existing tab, close the duplicate. Matcher: `@browser-deck/core/search/reuse-url`. In-page links are 1.7.                                                                                                                                                                                                              |
| Forge page info                  | `features/forge/background/page-info.ts`. `scripting.executeScript` on http(s) (`host_permissions`); the collector is self-contained because Chrome serializes only `func`. Issue tree itself is `parseForgeUrl`. Target branch: `target-branch-service.ts` → snapshot `forgeTargetBranch`.                                                                                                                                                           |
| Forge auto names                 | `features/forge/background/auto-label.ts`. On load (and a few retries), GitHub/GitLab issue/MR/PR tabs get overlay `ISSUE:` / `MR:` / `PR:` names. A name the user typed is left alone.                                                                                                                                                                                                                                                               |

## Chrome gotchas

- **Nothing can draw over Chrome's own UI.** Full-window UI is an iframe of an
  extension page injected into the active page. It cannot run on `chrome://`
  pages, the New Tab page or the Web Store; there the background falls back to
  `action.openPopup()` (max 800×600). Overlay tab names still work there
  because they live in our store, not on the page.
- **`tabs.discard` refuses the active tab and tabs still loading.** Activate a
  neighbour first and wait for `status === "complete"` (`unloadWhenReady`).
- **Chrome cannot create a tab that starts unloaded.** A respawned pin loads
  briefly before it is discarded.
- **Ctrl+W cannot be suggested in the manifest or cancelled by a page.** The
  user binds it to `close-or-unload` at `chrome://extensions/shortcuts`; once
  bound, Chrome no longer closes the tab itself. With it bound, the handler is
  the only thing that closes tabs on Ctrl+W, so it must close normal tabs too.
- **The MV3 service worker sleeps.** Keep state in `storage`, not module
  variables, except for short-lived guards.
- **Tab IDs change across restarts.** Never persist a tab ID as the only key.
- **No spaces, workspaces, or essentials.** Chrome has tab **groups** (a coloured chip on the same strip) and **windows**. Windows are not spaces: each window keeps its own state, and the search lists only the window it was opened in. Tab groups are folders. essential stays unset. Do not park tabs in a hidden window to fake workspaces; Chrome drops the group when a tab changes window. Do not sniff Edge to enable Zen spaces: Edge Workspaces have no extension API (N.8).
