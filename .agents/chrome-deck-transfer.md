# Chrome Deck feature transfer

Checklist for porting Zen Deck behaviour into Chrome Deck. The search UI already
lives in `@browser-deck/deck`; almost every remaining item is a **background
handler** (and Chrome-shaped persistence) so that UI can stop getting
`Chrome Deck does not support "…" yet.`

Work **one unchecked item**, then check it off. Do not start the next item in
the same change. Skip a box only by marking it `[x]` and writing **Chrome:
…** on the line under it (what was done instead, or why it is closed).

## Session

1. Read `apps/chrome-deck/AGENTS.md` and `apps/chrome-deck/README.md`.
2. Take the first unchecked item whose **Blocked by** boxes are already `[x]`.
3. Implement only that item. Source paths are under `apps/zen-deck/` unless
   noted. Destination is `apps/chrome-deck/` unless the model already lives in
   `packages/deck` — then write a Chrome service that **imports the model**,
   do not copy the model.
4. `pnpm check` in `apps/chrome-deck`. If `packages/` changed, `pnpm check` at
   the repo root.
5. Mark the item `[x]`. If Chrome’s shape differs from Zen, add a one-line
   **Chrome:** note under the item.
6. Point `.agents/handoff.md` **Next** at the next unchecked item.
7. Commit that item.

Done when: the box is `[x]`, `pnpm check` is green, and the matching
`ExtensionRequest` type in `packages/deck/src/shared/messaging/protocol.ts`
either has a Chrome handler or a written **Chrome:** close-out.

## Rules

- The UI talks only through `sendExtensionMessage`. Add or extend the handler
  in `apps/chrome-deck/features/deck/background/message-router.ts`.
- Browser-specific code stays in the app. Move a model into `packages/deck`
  only when Chrome needs the **same** pure logic Zen already has there (or
  still has under `apps/zen-deck/features/*/model`).
- Persist in `storage.local` (and `chrome.alarms`). The MV3 worker sleeps;
  tab IDs change across restarts — never store a tab ID as the only key.
- Chrome has no `sessions.getTabValue`. Do not import
  `apps/zen-deck/shared/tab-session-values.ts`.
- Chrome has no `contextMenus` `"tab"` (tab-strip) context. Overlay
  `TabContextMenu` is the Chrome menu; page/action menus are for pins.
- Chrome has no Zen spaces, essentials, or experiment APIs. Map or close
  those items; do not stub a fake Zen API. The mapping is:

  | Zen                                                         | Chrome Deck                                                                                                                                                                                                                    | Not this                                                                                                                                                                 |
  | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | Space (isolated tab set you switch)                         | A **normal window**. `SpaceInfo.id` = `windowId`. `space:` / `>space` / the spaces grid switch or move between windows (item 2.1).                                                                                             | Tab groups (same strip). Edge Workspaces (no extension API, N.8).                                                                                                        |
  | Folder (nested inside a space)                              | A **tab group** in that window. `folderId` = `groupId`, `folderName` = group title. One level only (item 1.8).                                                                                                                 | Nested `folderPath`. Saved/pinned groups on the bookmarks bar: `tabGroups.query` only sees **open** groups, group ids die with the session, and there is no restore API. |
  | Essential tab (global, every space, skip close/group/space) | **Nothing.** Leave `essential` unset. `is:essential` matches no rows. Overlay essentials grid stays empty. Hide the spaces/essentials settings; flags still live in presets. Pins are per-window and are not essentials (N.6). | A fake essentials row, parking tabs in a hidden window, or treating pinned tabs as `essential: true`.                                                                    |
  | Pin                                                         | Chrome **pinned tab** (already shipped).                                                                                                                                                                                       |                                                                                                                                                                          |

  Do not invent workspaces by moving idle tabs into a minimized window. That is a fake Zen API and it destroys tab groups (Chrome drops the group when a tab changes window).

## Already in Chrome Deck

- [x] Shared `SearchApp` + display settings + complexity flags (`packages/deck`)
- [x] Floating settings window (`openSettings` → `settings.html` 940×820)
- [x] Wipe (`resetExtensionData`)
- [x] Forced Simple preset removed
- [x] Alt+F overlay + toolbar-popup fallback + open/close voices
- [x] Zen-style pins, Ctrl+W `close-or-unload`, pin context menus
- [x] New Tab → `displaySettings.searchEngine`
- [x] `getSnapshot` / `getTabs` (tabs only; spaces/timers/statuses/tags empty)
- [x] `switchTab`, `closeTab`, `reloadTabs`, `sleepTabs`, `openUrl`, `getTabZoom`
- [x] `getUpdateStatus` stub (`latest: null`, `canInstall: false`)
- [x] `getBridgeStatus` stub (`connected: false`)
- [x] `getSpaces` / `getTimers` / `getFolders` return `[]`; `getTodos` is the per-tab store
- [x] `getTab` (snapshot row; `tabs.get` if the tab is missing from the query)
- [x] `hideOmnibar` (same overlay exit as Alt+F)
- [x] Copy link (`copyText` + `clipboardWrite` / iframe `clipboard-write`)
- [x] Overlay `TabContextMenu` (shared UI; no tab-strip menu)
- [x] Status bar (stubs for update + MCP)
- [x] Pin protocol (`getPinnedUrl` / `setPinnedUrl` / `replacePinnedUrlWithCurrent`)
- [x] `setTabLabel` (per-tab store → snapshot `customLabel`)
- [x] Windows as spaces (`getSpaces` / `switchSpace` / `moveTabsToNamedSpace`)
- [x] Tab todos (`getTodos` / `setTodo` / `clearTodos`)
- [x] Custom todos (`customTodos` + `custom-todo-timer:<id>` alarms)
- [x] Status colours (`setTabStatus` / snapshot `statuses`)
- [x] Tags (`setTabTags` / `removeTagFromTabs` / snapshot `tags`)
- [x] Forge issue navigator (`parseForgeUrl` + `getForgePageInfo` via scripting)

## 0. Shared plumbing

Do these before Enhanced features that store per-tab state.

- [x] **0.1 Chrome per-tab store**
      Done when: a small module can get/set/remove a valibot-parsed value keyed
      by live `tabId`, persist to `storage.local`, drop entries on
      `tabs.onRemoved`, and re-bind by URL (and title) after a restart the way
      pins already re-bind.
      Source: `apps/zen-deck/shared/tab-session-values.ts` (shape of the API
      only). Dest: `apps/chrome-deck/features/deck/background/tab-values.ts`
      (name may vary). Tests for bind / unbind / restart rematch.
      **Chrome:** `storage.local` key `tabValues:<name>`; rematch is tab ID,
      then URL, then non-empty title. Rows survive `onRemoved` when the window
      is closing so a restored session can re-bind. Features call
      `tabValueHub.of(name, schema)` then `tabValueHub.rematch()` after
      registering (worker start already rematches whatever is registered).

- [x] **0.2 Snapshot composition**
      Blocked by: 0.1 (only once a service writes into the snapshot).
      Done when: `getSnapshot` / `getTabs` still work, and empty arrays for
      timers/statuses/tags/folders become the live lists as those services
      land — one composition function, not a copy-paste `getSnapshot` per
      feature.
      Source: `apps/zen-deck/features/search/background/snapshot.ts`.
      Dest: chrome message-router / a `snapshot.ts` beside it.
      **Chrome:** `searchSnapshot.provide({ getTimers, getStatuses, … })`. Lists
      stay `[]` until a service provides them. No snapshot cache (the worker
      sleeps). No Zen last-opened / target-branch merge.

- [x] **0.3 `getTab`**
      Done when: `{ type: "getTab", tabId }` returns the same `TabInfo`
      shape as a snapshot row (including fields later items add).
      Source: zen `message-router` `getTab`.
      **Chrome:** reads `tabInfoAt(snapshot.tabs, tabId)` so folder and
      window fields land with 1.8 / 2.1. Falls back to `tabs.get` +
      `toTabInfo` if the query missed it.

- [x] **0.4 `hideOmnibar`**
      Done when: the overlay content script tears down (exit motion + close
      voice, same path as Alt+F toggle-off) when the search UI sends
      `hideOmnibar`.
      Chrome already has `chrome-deck:request-close` / `chrome-deck:close`.
      **Chrome:** background sends `chrome-deck:hide-omnibar` to the host
      tab (overlay) or the toolbar popup. Overlay reuses Alt+F exit.

- [ ] **0.5 Manifest permissions as features need them**
      Done when: this file’s later items that need `alarms`, `notifications`,
      `tabGroups`, or `webNavigation` add that permission **in the same
      commit as the feature**, and `wxt.config.ts` lists why.

## 1. Enhanced (`PRESETS.enhanced`)

Flags: `copyLink`, `timers`, `reuseExternalTabs`, `groupFolders`, `contextMenu`.

- [x] **1.1 Copy link**
      Done when: with the Copy link flag on, the row action and overlay
      context-menu item copy the tab URL in both overlay iframe and toolbar
      popup. No new message type if the UI already writes the clipboard.
      Source: `packages/deck` `TabActions` / `TabContextMenu` (`copyLink`).
      If the overlay iframe blocks clipboard, grant what Chrome requires in
      that same commit.
      **Chrome:** UI already calls `copyText`. Overlay iframe has
      `allow="clipboard-write"`; manifest has `clipboardWrite` for the
      toolbar popup. No message type.

- [x] **1.2 Tab timers — storage + alarms**
      Blocked by: 0.1, 0.2, 0.5 (`alarms`).
      Done when: `getTimers`, `setTimer`, `clearTimer`, `clearAllTimers` work
      across a service-worker sleep; `chrome.alarms` fires at `endAt`;
      snapshot `timers` matches. Duration still 1 minute–31 days
      (`isAllowedTimerEnd` in `packages/deck`).
      Source: `apps/zen-deck/features/timers/background/timer-service.ts`
      plus `packages/deck` timer model. **Do not** call Zen `setLabel`; Chrome
      has no tab labels — keep countdown in snapshot/UI only.
      Move `apps/zen-deck/features/timers/model/timer-match.ts` into
      `packages/deck` in this commit if Chrome uses it.
      **Chrome:** `tabValues:timers` + `tab-timer:<timerId>` alarms. Countdown
      is overlay-only. `timer-match.ts` stayed in zen-deck; rematch is the
      per-tab store. Fired alarms drop the row (notify/repeat is 1.3).

- [x] **1.3 Timer notifications + repeat**
      Blocked by: 1.2, 0.5 (`notifications`).
      Done when: a fired alarm notifies; interval/weekly `repeat` reschedules
      (`packages/deck` `parseTimerSchedule` / `nextRepeatEndAt`).
      Source: `apps/zen-deck/features/timers/background/timer-notifications.ts`.
      **Chrome:** `notifications.create` on fire; `nextRepeatEndAt` writes a
      new `endAt` (storage re-arms). No session mark or click-to-find-tab
      (no `setLabel` / sessions API).

- [x] **1.4 `openTimerPopup`**
      Blocked by: 1.2.
      Done when: the header/row timer control opens the Deck timer UI. Prefer
      the existing overlay (`SearchApp` already hosts timer view) over a new
      window; a `windows.create` popup is acceptable if the overlay is not
      available (toolbar-popup fallback pages).
      Source: `apps/zen-deck/features/timers/background/popup.ts`,
      `entrypoints/timer-popup/`.
      **Chrome:** overlay already `setView({ kind: "timer" })`. Toolbar popup
      opens `timer-popup.html?tabId=` (920×720).

- [x] **1.5 Tabless timers**
      Blocked by: 1.2.
      Done when: timers with no tab persist under the existing
      `TABLESS_TIMERS_STORAGE_KEY` schema in `packages/deck` and fire alarms.
      Source: `apps/zen-deck/features/timers/background/tabless-timers.ts`.
      **Chrome:** overlay already writes `tablessTimers`; background arms
      `tabless-timer:<id>` and notifies / repeats like custom todos.

- [x] **1.6 Reuse an open tab (external)**
      Done when: with the flag on, another app opening a URL Chrome already
      has focuses the existing tab and closes the duplicate.
      Source: `apps/zen-deck/features/intercept/background/external-tab.ts`
      and `features/intercept/model/reuse-url.ts` (move the model to
      `packages/deck` or `packages/core` if Chrome imports it).
      Chrome: `tabs.onCreated` + `webNavigation` / `tabs.onUpdated` for the
      URL; no Zen `consumeExternalTab` experiment.
      **Chrome:** no opener + http(s) or blank, then `tabs.onUpdated` for the
      URL. Matcher is `@browser-deck/core/search/reuse-url`. New Tab and
      tabs with `openerTabId` are left alone (1.7). No `webNavigation`.

- [ ] **1.7 Reuse an open tab (in-page link)**
      Blocked by: 1.6 (shared matcher).
      Done when: `{ type: "linkOpensNewTab" }` from a content script, plus
      the click interceptor, focus an existing tab instead of stacking
      duplicates when the flag is on.
      Source: `apps/zen-deck/features/intercept/background/page-link.ts`,
      `features/intercept/content/link-clicks.ts`,
      `features/intercept/model/link-claims.ts`.

- [ ] **1.8 Chrome tab groups as folders**
      Blocked by: 0.5 (`tabGroups`).
      Done when: snapshot rows carry `folderId` / `folderName`; `getFolders`
      lists **open** `chrome.tabGroups`; `groupTabs`, `moveTabToFolder`,
      `removeTabFromFolder` call `chrome.tabs.group` / `ungroup` and
      `tabGroups.update({ title })`. Overlay folder grouping matches Zen’s
      `groupFolders` flag. `>group` stays grouping, never window-switching.
      Source: zen `workspace.groupTabs` / folder fields on `TabInfo`.
      Chrome: a tab group is a folder. Nested Zen folder paths are a
      single-element `folderPath` or empty. Group ids are session-only;
      rematch by title inside the window if a restart is in play. Saved
      groups on the bookmarks bar are out of scope until Chrome exposes them.

- [x] **1.9 Overlay context menu**
      Done when: with the Context menu flag on, right-click in the overlay
      offers the Deck menu (rename/move/copy/timer/todo as those flags and
      handlers exist). No Firefox `"tab"` strip menu.
      Source: `packages/deck` `TabContextMenu`. Pin page-menus already exist.
      **Chrome:** `SearchApp` already mounts `TabContextMenu` in overlay and
      toolbar popup when the flag is on. Items that need timers, labels, or
      pin protocol still fail until those handlers land.

- [x] **1.10 Pin protocol**
      Done when: `getPinnedUrl`, `setPinnedUrl`, `replacePinnedUrlWithCurrent`
      read and write the existing `zenPins` store (same URLs as the page
      context menus). Overlay pin actions then work.
      Source: zen handlers; dest: `entrypoints/background.ts` pin helpers
      exposed through the message router.
      **Chrome:** `features/pins/background/pin-store.ts`. Set refuses an
      unpinned tab. `getPinnedUrl` falls back to the live tab URL.

- [x] **1.11 `setTabLabel`**
      Done when: either Chrome can persist a display name the overlay shows
      as `customLabel`, or this box is closed with **Chrome: no tab labels**
      and the overlay rename item is hidden or no-ops with the same error
      the UI already displays.
      Source: zen `workspace.setLabel` (experiment). Prefer a
      `storage.local` map rematched like 0.1 over injecting a page title.
      **Chrome:** `features/deck/background/tab-labels.ts` (`tabValues:labels`).
      Empty label forgets the row. Snapshot `getLabels` paints `customLabel`.
      Names are overlay-only — Chrome has no tab-title API and we do not
      rewrite `document.title`. GitHub/GitLab issue and MR/PR tabs also get
      an overlay name on load (`auto-label.ts`); a hand-typed name is kept.

## 2. Pro (`PRESETS.pro`)

Adds fullscreen (already the overlay), grids, todos, status colours.

- [x] **2.1 Windows as spaces (grids)**
      Done when: `getSpaces` / `switchSpace` treat **normal windows** as
      spaces (`SpaceInfo.id` = `windowId`), snapshot tabs set `workspaceId`
      / `workspaceName`, and the spaces grid + `space:` / `>space` commands
      switch windows. `moveTabsToNamedSpace` moves tabs to a window of that
      name (or creates one). Window title is the space name when Chrome
      has one; otherwise a stable fallback (e.g. "Window 3").
      Chrome: no workspaces, no essentials. Tab groups are folders (1.8),
      not spaces. Leave `essential` unset. `hideEssentialsInOverlay` /
      `hideSpacesInOverlay` stay stored flags (settings hide the switches).
      The essentials grid is empty; the spaces grid is the window list.
      **Chrome:** `features/deck/background/window-spaces.ts`. No window
      title API; fallback is "Window N". A `>space` name is stored until
      that window closes. Popup windows (settings) are not spaces.

- [x] **2.2 Tab todos**
      Blocked by: 0.1, 0.2.
      Done when: `getTodos`, `setTodo`, `clearTodos` persist via the per-tab
      store; snapshot `todos` drive the todo column when the flag is on.
      Source: `apps/zen-deck/features/todos/background/todo-service.ts`.
      Model stays in `packages/deck`.
      **Chrome:** `features/deck/background/tab-todos.ts` (`tabValues:todos`).
      `none` forgets the row. `clearTodos` can close via the pin-aware
      closer. Overlay `getTodos` is a separate request; a late empty list
      must not wipe a todo just marked (`useSearchSnapshot`).

- [x] **2.3 Custom (tabless) todos**
      Blocked by: 2.2.
      Done when: `@` + Shift+Enter creates a custom todo; alarms named
      `custom-todo-timer:<id>` fire; storage key `customTodos` matches Zen.
      Source: `apps/zen-deck/features/todos/background/custom-todo-timers.ts`,
      `packages/deck` custom-todo model.
      **Chrome:** overlay already writes `customTodos`. Background
      `features/todos/background/custom-todo-timers.ts` hydrates, syncs on
      storage change, finishes on alarm. Manifest: `alarms`, `notifications`.

- [x] **2.4 Status colours**
      Blocked by: 0.1, 0.2.
      Done when: `setTabStatus` persists; snapshot `statuses` paint traffic
      lights when the flag is on.
      Source: `apps/zen-deck/features/status/background/status-service.ts`.
      **Chrome:** `features/deck/background/tab-statuses.ts` (`tabValues:statuses`).
      `none` forgets the row. Snapshot `getStatuses` paints. `clearTodos`
      also drops the colour.

## 3. Dev (`PRESETS.dev`)

- [x] **3.1 Tags**
      Blocked by: 0.1, 0.2. Tags in the UI are for issue/request rows, so
      land with or immediately before 3.2.
      Done when: `setTabTags` / `removeTagFromTabs` persist tag IDs; names
      and colours stay in `tagDefinitions` (`packages/deck`); snapshot
      `tags` fills; `tag:` search works on rows that have tags.
      Source: `apps/zen-deck/features/tags/background/tag-service.ts`.
      **Chrome:** `features/deck/background/tab-tags.ts` (`tabValues:tags`).
      Empty list forgets the row. `removeTag` walks every stored tab.

- [x] **3.2 Forge issue navigator**
      Done when: GitLab/GitHub tabs populate the issue tree (`forgeTree`
      flag) using models already in `packages/deck`
      (`forge-label`, `forge-ref-filter`). `getForgePageInfo` reads the
      tab (scripting / a content script), not a Zen experiment.
      Source: `apps/zen-deck/features/forge/background/page-info.ts`.
      **Chrome:** the tree is `parseForgeUrl` on snapshot URLs (shared UI).
      `features/forge/background/page-info.ts` reads title/body via
      `scripting.executeScript`. Target branch on rows is 3.4.

- [ ] **3.3 Organize forge tabs**
      Blocked by: 3.2, 1.8 (groups).
      Done when: `organizeForgeIssueTabs` groups issue/MR/PR tabs the way
      Zen does, using Chrome tab groups.
      Source: `apps/zen-deck/features/forge/background/forge-tab-organize-service.ts`.

- [x] **3.4 Forge target branch on rows**
      Blocked by: 3.2.
      Done when: snapshot `forgeTargetBranch` is set from page info.
      Source: `apps/zen-deck/features/forge/background/target-branch-service.ts`,
      `packages/deck` / zen `target-branch` model.
      **Chrome:** model is `packages/deck` `target-branch`. Page info reads
      the base branch (retries). Snapshot merges `forgeTargetBranch`. Without
      it the navigator shows "target unknown".

- [x] **3.5 Status bar**
      Done when: with the flag on, the overlay bottom bar shows version /
      MCP state from `getUpdateStatus` / `getBridgeStatus` (stubs are
      enough until 3.6 / 4.x). Mostly `packages/deck` UI; Chrome only
      supplies the two status messages.
      **Chrome:** `StatusBar` is already in `SearchApp`. Stubs:
      `latest: null`, `canInstall: false`, `connected: false`.

- [ ] **3.6 MCP bridge**
      Done when: the Dev MCP flag shows a real pairing UI (not the
      placeholder in `apps/chrome-deck/features/settings/ui/mount.tsx`);
      `getBridgeStatus` reflects a live connection; tools that only need
      `chrome.tabs` work.
      Source: `apps/zen-deck/features/bridge/`, `apps/zen-deck/mcp/`.
      Chrome: loopback WebSocket from the extension is the likely shape;
      no Zen experiment. Ship a Chrome-specific MCP package or a second
      binary — do not teach Zen’s updater to install it.

## 4. Shipping / Chrome-only

Not complexity flags. Do after the preset the user is targeting, or when
publishing is the task.

- [ ] **4.1 In-extension updates**
      Done when: `getUpdateStatus` / `openUpdate` / `installUpdate` have a
      written Chrome policy: Chrome Web Store (then `installUpdate` is
      `false` and “open store listing”) **or** a GitHub zip with a tag
      prefix that Zen’s updater skips (root `AGENTS.md` Releases).
      Source: `apps/zen-deck/features/updates/`. Do not share Zen’s
      `zenUpdate` experiment.

- [ ] **4.2 `getDebugInfo`**
      Done when: the overlay debug surface (Dev) prints Chrome tab/group
      ids, not Zen experiment dumps.
      Source: `apps/zen-deck/features/zen/debug.ts`.

- [ ] **4.3 Pin store → bookmarks** (planned in `README.md`)
      Done when: pins survive restart without URL-only rematch, via a
      bookmark folder the README already names as the plan.

- [ ] **4.4 Drop WXT `<all_urls>`** if `activeTab` + runtime injection is
      enough for the overlay. Names are overlay-only now, so strip-title
      host access is no longer a reason to keep `<all_urls>`.

- [ ] **4.5 Commands**
      Done when: Chrome exposes the commands that still make sense:
      `show-omnibar` (have), `close-or-unload` (have), timer
      (`set-tab-timer` → 1.4), rename (`change-tab-label` → 1.11, have:
      Alt+R + page **Rename tab…**). Chrome allows more than Firefox’s
      four suggested keys.

## Closed: not porting

Check these only to record the decision. Do not implement.

- [x] **N.1 Host overrides / `zenHosts` experiment**
      Chrome: no privileged per-tab proxy. Hide the hosts (and MCP) toggle
      via `CHROME_SETTINGS_CAPABILITIES`; stored flags still follow presets.
      Handlers stay unsupported.

- [ ] **N.2 Settings file backup / `zenBackup` experiment**
      Chrome keeps `storage.local` on disable; wipe is enough.

- [ ] **N.3 Omnibar attached to the browser chrome**
      Chrome: in-page iframe + 800×600 popup fallback. Already shipped.

- [ ] **N.4 Firefox `"tab"` context-menu on the tab strip**
      Chrome: overlay menu + page/action pin menus.

- [ ] **N.5 Creating a tab that starts discarded**
      Chrome: respawned pins load, then `tabs.discard`. Already shipped.

- [x] **N.6 Essential tabs**
      Chrome: no equivalent. Pins stay pins (`pinned: true`), never
      `essential: true`. Commands that skip essentials in Zen skip nothing
      extra here (pins already have their own close/unload path).

- [x] **N.7 Fake workspaces (hidden/minimized windows, `tabs.hide`)**
      Chrome has no `tabs.hide()` and no workspace API. Parking idle tabs
      in another window would drop their tab groups and is closed.

- [x] **N.8 Edge Workspaces / a separate Edge Deck**
      Edge is Chromium, so this same app can load there (WXT `-b edge`
      when we care about the Edge Add-ons store). Do **not** sniff Edge
      to turn on Zen spaces or essentials. Edge Workspaces exist in the
      browser UI; Microsoft's extension API list has `tabs`, `windows`,
      and `tabGroups` only, and Microsoft said workspace name/id is not
      available to JS (Q&A, Dec 2024). Essentials are still Zen-only.
      Folders are the same `chrome.tabGroups` call on Edge as on Chrome.
      Edge Collections are saved pages, not live-tab folders. Do not split
      a folder adapter per browser. A third app (`apps/edge-deck`) waits
      until Edge ships a workspaces extension API. Until then Chrome Deck
      on Edge is windows-as-spaces, groups-as-folders, same as Chrome.
