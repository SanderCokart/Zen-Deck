# Handoff

Recap for the next agent. Updated at the end of every push (see root `AGENTS.md`).

## Docs

Each AGENTS.md maps only its own folder: `packages/deck/AGENTS.md` for the
shared search UI, the app guides for app code (rows spanning both stay in the app).

**Chrome Deck port:** feature-by-feature checklist is
`.agents/chrome-deck-transfer.md`. One unchecked box per commit; check it off
and point **Next** here at the following box.

**Chrome Deck direction (2026-12-11):** `.agents/deck-state-plan.md`. Deck
owns the tab list in the side panel and behaves like Zen; a Chrome tab exists
only while a Deck tab is loaded. Replaces `.agents/trim.md`. The pins, bookmark
spaces and Ctrl+W code described below is the old model that plan removes.

## Where things stand (branch `feature/monorepo`)

- Turborepo + pnpm 12 (`pnpm check` at the root runs typecheck, lint, tests for all).
- `apps/zen-deck`: the shipping Firefox/Zen extension.
- `packages/deck`: search UI (`SearchApp`), display settings, complexity presets,
  message protocol. Both apps render it.
- `apps/chrome-deck`: Chrome MV3 port. Deck owns the tab list (deck-state is
  the only mode); side panel = Zen-style tab list. Phases 0–6 of
  `deck-state-plan.md` done (2026-12-11).

## Just pushed

- **Picking parity, sidebar + Alt+F (Chrome Deck, 2026-12-11; todo list was
  the untracked repo-root `to-dos.md`, one commit per item).** The shared
  pick model (`list-multi-select` `clickListItem`) now takes the active
  tab's id: it is always picked (ctrl-clicking another tab picks it too;
  ctrl-clicking the active tab away hands active to the **topmost**
  remaining pick via `activateId`, and the sole active pick cannot be
  toggled off); Shift-click ranges from the anchor, else the active tab
  (never `ordered[0]` — the old Alt+F anchor bug), and **opens the clicked
  tab**; plain click picks+anchors the clicked tab. Sidebar applies it
  directly; Alt+F's `useListMultiSelect.click` returns the model result and
  opens `activateId` under the overlay without closing it. **Picks stay
  separate per surface** (sidebar never shares Alt+F's). Sidebar picks are
  now **per space** (`picksBySpace`): switching shows that space's pick
  (essentials too), the other's stays unseen; picks in a shut folder also
  stay and count — bulk reads go through `tabsForIds` over **all** tabs,
  ranges/Ctrl+A stay visible-only. Sidebar keys: Delete/Backspace closes
  the pick (normals `closeDeckTabs`, pins/essentials `removeDeckTabs`),
  Ctrl+A select-all-visible, Escape clears, arrows move a red cursor row
  (`data-cursor`/`data-pick-id`), Enter opens it plainly; prompt/input/menu
  guards apply. A pin row's hover button is now the **unload icon** (× and
  middle-click still act on the one tab; menus act on the pick). Essentials
  drag: no grid/slot appears at dragstart — hovering the essentials area
  (tiles, or the space name where they would sit) makes Zen's pseudo-space;
  dropping on the space name makes an essential for a candidate drag.
  Folder menus (sidebar + Alt+F) gained **Select all in folder / Unload all
  tabs / Delete all tabs** (confirm). `createDeckFolder` gained optional
  `pinned`: the sidebar background menu takes its side of the divider, and
  a folder made for a tab/pick follows that tab's section (protocol →
  reducer `createFolder`). **Reopen is Deck's own stack**
  (`DeckState.closedTabs`, cap 25, persisted): every row that leaves for
  good is remembered (`removeTabRow`/`removeTabs`), unloaded ones included
  — Chrome sessions permission dropped; Zen's router restores via
  `browser.sessions` instead. **Bookmark asks for a folder name** (shared
  `bookmarkTabs` helper in the deck package: named bar folder reused when
  present, every URL offered, refused schemes skipped) in sidebar menu, tab
  menu and Alt+F; no more dated folders or http-only filtering. Alt+F's tab
  list gained a **background menu** (New tab, New folder, Reload/Bookmark
  selected, Select all, Reopen) behind `SearchInteraction.listBackgroundMenu`
  (Chrome on, Zen off); the New Tab row itself has no right-click menu
  anywhere. A single **essential can move to a folder** (`canMove` in
  `TabContextMenu`: Deck id + deckFolders). Kept as decided: Clear confirms
  first; Close sidebar is the panel's `window.close()`; essential tiles
  have no hover × (menu-only Close/Unload). Follow-up: essentials not live
  here (live in another window or unloaded) now offer **Reload** in the
  divider section, and **Unload** while loaded anywhere, both by Deck id
  (`reloadTabs`/`sleepTabs` gained optional `deckTabIds`; the Chrome
  background reloads the live Chrome tab wherever it is, loads an unloaded
  one, and unloads by Deck id). `pnpm check` green; beta
  rebuilt. **Not tried in Chrome**: the per-space pick restore, keyboard
  cursor scroll, hover-slot drag feel, and reopen of a tab whose space or
  folder was deleted since (falls back to the window's space).

- **Sidebar background menu (Chrome Deck, 2026-12-11).** Right-clicking dead
  space in the sidebar (not a row/tile/head/button/menu) opens, in order:
  Close sidebar (`window.close()`, the panel page close), divider, New tab,
  New folder (prompt, no tab attached), divider, Reload selected tabs
  (`reloadTabs`, picked Chrome ids only, disabled without a loaded pick),
  Bookmark selected tabs (folder-name prompt; the shared `bookmarkTabs`
  helper reuses a same-named bar folder and offers every URL; disabled
  without a picked URL), Select all tabs (whole
  pick order), Reopen closed tab (Deck's own `closedTabs` stack via
  `reopenClosedDeckTab` — supersedes the earlier Chrome-sessions version;
  the `sessions` permission is gone again). Tests in `TabSidebar.test.tsx`.

- **Sidebar multi-pick + bulk drag (Chrome Deck, 2026-12-11).** `TabSidebar`
  keeps its own `ListSelection` (shared pure model, not the Alt+F hook):
  Ctrl/Cmd-click toggles a row without opening it, Shift-click picks the
  visible range from the anchor, and a **plain click anchors
  on the opened tab** — the first cut anchored on nothing, so Shift-click
  ranged from the top essential down. Shift-click with no live anchor picks
  just that tab. Esc clears. Picked rows get `data-picked` (2px inset ring).
  Essentials **are** pickable (user, after first asking them out): they head
  the pick order, so a range anchored below them still never sweeps them up,
  while anchoring on one ranges down from it. Bulk Close deletes a picked
  essential (`removeDeckTabs`); bulk drags carry it like any tab.
  Right-clicking a picked row keeps the pick; the menu carries its own
  `pickedTabs` snapshot, so bulk **Pin/Unpin** and **Close** (pins via
  `removeDeckTabs`) apply to it. **Dragging a picked row drags the block**
  (`Dragged.ids` in list order): the divider line decides pin vs unpin
  (above = `pinnedEnd`, below = `normalStart`; the old 44px zones are gone,
  they shoved the list). The strip alone was too thin to aim at, so the
  side-of-line rule now covers all dead space in the scroll area (New Tab
  row, space name, gaps, empty sections — `scrollDragOver`/`scrollDrop` on
  `.cd-scroll`, rows still stopPropagation with their precise inserts).
  Feedback is Zen's insertion line only: accent (`--zs-red`) full-width with
  a dot at the left end, on the divider while it is the target and on rows
  for before/after (big tinted blocks over the list were tried and removed
  — they overlay badly with many tabs). Zen's **↓ Clear** sits on the
  divider line at its right end (shown only when the space has normal
  tabs): confirm,
  then `removeDeckTabs` for every normal tab below the line incl. normal
  folders'; pins, pinned folders and essentials stay. Row insert, folder header
  (`moveDeckTabsToFolder` ids), essentials row (room-checked in `dropPlan`;
  one message to `setDeckTabsEssential`, or per-tab `placeDeckEssential`
  before an anchor essential) and space icons (`moveDeckTabsToSpace` ids).
  All picked rows dim while dragging. Tests: `TabSidebar.test.tsx` +
  `drop.test.ts` bulk cases; beta rebuilt (`chrome-deck/` locally). Not
  tried in Chrome. **Essential drag-out fixed:** essentials are
  `essential: true`, not `pinned: true`, in the snapshot, so they read as
  below-divider and only the pin zone showed; the divider-side drop (above
  pins, below unpins) covers essentials, folds and foreign tabs with no
  special-casing (reducer `arrange` turns an essential in the pinned/normal
  list into a pin/normal tab of the space). Sequential essential drags
  tested in `TabSidebar`. Clicking empty space in the scroll area clears
  the pick. A picked tab's own right-click menu now also gets bulk
  **Reload**, **Bookmark** (single tabs get Bookmark too), **Move to
  folder** for the whole pick and **New folder…** filing the pick straight
  into the new folder (shared `TabContextMenu` props `onReloadTabs` /
  `onBookmarkTabs` / `onMoveTabsToFolder` / `onCreateFolderForTabs`; Alt+F
  passes them too now — see the picking-parity entry above).

- **Inline timer form no longer stretches the Alt+F / New Tab row** (user,
  2026-12-11). Cause: digit size used `62cqh` against a size container on the
  well, so opening the form grew the row and the digits together; Chrome's
  Motion `Reorder.Item` then scaled the row. Digits follow `--timer-well-h`;
  reorder items use `layout="position"`. Reload
  `apps/chrome-deck/.output/chrome-mv3`.

- **Alt+F open/close whoosh (Chrome Deck, 2026-12-11).** Culprit: the MV3
  worker has no DOM, so it cannot play audio; the overlay iframe's
  AudioContext stays suspended (Alt+F is not a page gesture). An offscreen
  document with `AUDIO_PLAYBACK` is the speaker. A first cut still stayed
  silent because that page called `storage` (Chrome only exposes `runtime`
  there) and tried a live AudioContext (`AUDIO_PLAYBACK` unlocks
  `HTMLAudioElement`). The worker now reads settings, keeps the offscreen
  page, and sends voice+volume; the page renders a WAV and plays it as
  media. Reload `apps/chrome-deck/.output/chrome-mv3`.

- **Current tab: full 2px inset ring** (user, 2026-12-11). Outline missed the
  corner radius and a title-only mark jumped when the inline timer opened.
  `box-shadow: inset 0 0 0 2px` on `[data-current]`; the left lamp is hidden
  on that row so the ring is the only current-tab mark.

- **Phase 5, first cut (spaces and essentials), not tried in Chrome:**
  - **Deck-owned tabs are the only mode** (user, 2026-12-11). The toolbar
    "Deck-owned tabs (experimental)" item is gone; `isDeckStateOn()` always
    resolves true and the old `deckStateEnabled` key is removed at start.
    The old model's branches behind it are dead code until phase 8.
  - **Alt+F** shows Zen Deck's Spaces and Essential tabs grids: `getSnapshot`
    fills `spaces` from Deck state (`deckSpaceInfos`), `getSpaces` and
    `switchSpace` go to the reducer. `CHROME_SETTINGS_CAPABILITIES.grids` is
    on. `ChromeDeckSpacesMenu` (the header dropdown) is deleted.
  - **Sidebar space bar** (always shown): a dot per space until it has an
    emoji icon, click switches, **+** asks a name (`createDeckSpace`),
    right-click → Change icon… (`EmojiPicker`, search over
    `unicode-emoji-json` names, loaded on open; a pasted emoji is offered
    as-is), Rename…, Delete space (asks; not offered for the last space).
  - **Essentials by drag:** the dashed slot (`cd-essential-slot`) appears
    only while the dragged tab hovers the essentials area (tiles, or the
    space name where they would sit) — starting a drag shifts nothing;
    dropping there or on an essential sends `placeDeckEssential`.
    Essentials drag back into pins or tabs (`arrange` now takes essentials
    into the space).
  - **Across spaces:** a tab dragged onto another space's icon and held
    there `SPACE_HOVER_MS` (500 ms) switches the window to that space; the
    drag goes on and drops like any other (`arrange` takes tabs from other
    spaces). Let go on the icon: `moveDeckTabsToSpace` (pins stay pins).
    Switching removes the dragged row, so the sidebar also ends a drag on
    the next `pointermove` (unverified in Chrome: whether the drag survives
    its source row going away). Folders cross the same way (`placeFolder` with `spaceId`,
    `moveDeckFolderToSpace` on the icon); their tabs go along.
    A tab brought over that way is in neither section of the new space,
    so both areas show ("Drop to pin" and "Drop in tabs").
  - **Essentials grid** (Zen): one column per tile up to 4, at most 12
    (`MAX_ESSENTIALS`, enforced in the reducer's `move` and in `dropPlan`).
    With no essentials the drag slot spans the row and reads "Drop to add
    to essentials".
  - **Menu:** Add to essentials / Remove from essentials
    (`setDeckTabsEssential`; removed ones become a pin of the window's
    space), in the sidebar and Alt+F.
  - **Chrome's strip:** activating another space's tab switches the window's
    space (reducer test already covered it).
  - **Space shortcuts:** `next-space` / `previous-space` (reducer
    `stepSpace`, wraps). The user asked for Ctrl+Alt+arrows, but Chrome
    refuses Ctrl+Alt combinations (AltGr), so they suggest Alt+Shift+→/←
    and are in `CHROME_REQUIRED_SHORTCUTS` (warning bar until bound).
    Suggested keys only apply on first install.

- **Side panel toggle** (`features/side-panel/panel-toggle.ts`): each
  press flips the last press's intent; reports carry a `pageId` so an old
  page's late "closed" is ignored; 400 ms after presses stop the worker
  pings each window's panel page (`PING_SIDE_PANEL`, the page answers
  `true`) and corrects the state. Do **not** use `runtime.getContexts` for
  this: with it every open panel read as closed and Alt+S stopped closing
  (inferred, its side panel entries do not name their window reliably).
- **Close tab deletes a pin or essential outright** (user, 2026-12-11): the
  shared `TabContextMenu`'s Close sends `removeDeckTabs` for a Deck pin
  (loaded or not; `zen-remove-pin-menu` is now that Close item, there is no
  separate Remove). **Unload** (`sleepTabs`) is the keep-the-row action on a
  loaded pin. Gated on `onRemoveTabs`, which only Chrome Deck passes
  (`deckOwned`), so Zen's menu is unchanged. Ctrl+W, the sidebar × and
  middle-click still unload a pin (Zen behaviour). Bulk Close in Alt+F
  removes picked pins and closes picked normal tabs.
- **Reopen closed tab removed** (user, 2026-12-11): Chrome's Ctrl+Shift+T
  plus link reuse already brings a pin back. Alt+F's empty list says
  "No open tabs." once loaded instead of "Loading tabs and spaces…".

- **Phase 4 done** (see the plan): link reuse for tabs from other apps
  (also what makes Ctrl+Shift+T bring a pin back). Also fixed:
  normal tabs in a folder below the divider lost their folder on reload
  (`normalizeTab` now keeps a folder's own section's tabs, and
  `pinnedTitle`/`pinnedFavicon`).

- **Pins remember their page (Zen):** pinning records `pinnedUrl`,
  `pinnedTitle`, `pinnedFavicon` from the page it is on. Closing a pin
  (Ctrl+W, ×, Chrome's × — not a closing window, not Unload) puts it back
  on that page (`backToPin`). Edit pinned URL on an unloaded pin shows the
  new page at once; Replace with current takes the page's title and icon.
- **Tab names:** `DeckTab.name` on any tab kind (`renameTab`, request
  `renameDeckTab`; kept through pin/unpin). Snapshot sends `customLabel`
  (wins over Chrome-tab labels in `withCustomLabels`), `pinnedUrl` and
  `deckOwned: true`. `canRenameTab` allows any `deckOwned` row (loaded or
  not); Alt+F's Rename (`useTabRename`) sends `renameDeckTab` for those.
  Sidebar `rowLabels`: a pin shows its name at its pinned page or
  unloaded, else the live title with the name on hover; a normal tab
  always shows its name.

- **Section area while dragging** (sidebar): something below the divider
  gets a "Drop to pin" strip above it; a pin or pinned folder gets "Drop to
  unpin" / "Drop to move to tabs" below it, never the other. Full size
  for the whole drag (user's call), lit while it is the drop target. A row takes a drop above itself on its upper
  half and below on its lower half (`after` target), so a pin can go after
  the last pin without falling past the divider. The divider is only a line, never a
  drop target: pinning and unpinning go through the section areas. Insertion marks are a neutral ink line (they
  were red, which read as a warning). Tests fire Preact's "DragStart"-cased
  events because happy-dom lacks `ondragstart` (`dragEvent` in
  `TabSidebar.test.tsx`).
- **Folders have a section** (`DeckFolder.pinned`, default true). A folder
  below the divider holds normal tabs, so Ctrl+W/× closes them for good; a
  tab filed into a folder takes the folder's kind (`move`). Dragging a
  folder (sidebar, `placeDeckFolder` → reducer `placeFolder`) moves it and
  turns its tabs into pins or normal tabs; folders keep their dropped order.
  **Deleting a folder deletes its tabs** (Chrome tabs and placeholders
  closed; a window showing one lands first). The sidebar shows pinned
  folders after the loose pins and normal folders above the loose normal
  tabs. Its tab right-click menu is the shared `TabContextMenu` (which now
  has a single-tab Pin/Unpin); the folder menu uses the same look.

- **The side panel is now only Deck's tab list** (user, 2026-12-11: "a
  replacement of Google's tab sidebar or Zen's sidebar … just a tab view").
  `features/sidebar/ui/TabSidebar.tsx` replaces `SearchApp` there:
  essentials grid, space name, loose pins, folders (collapse stored in Deck
  state via `toggleDeckFolder`; a shut folder still shows its active tab),
  divider, New Tab row, normal tabs, space dots when there is more than one
  space. Unloaded rows are dimmed. Click opens; × or middle-click closes a
  normal tab and unloads a pin. Native drag and drop: across the divider
  pins/unpins, onto a folder header (or a row in it) files the pin there,
  onto the pinned area takes it out of its folder (`model/drop.ts`). Own
  right-click menu (pin, unload, pinned URL, folders, copy link, close).
  The unbound-shortcut warning is no longer in the side panel (popup and
  New Tab still show it). Not tried in Chrome.

- **Phase 3, second cut (side panel):** a divider splits loose pins from
  normal tabs; drag a tab across it to pin or unpin (`arrangeDeckTabs` →
  reducer `arrange`, tested). "Unload" in the tab menu (`sleepTabs`).
  Pinned-URL requests now take an optional `deckTabId` (and `tabId` became
  optional; Zen's router ignores a missing one), so unloaded pins keep
  Edit/Replace pinned URL. The divider's drag is not unit-tested (motion's
  Reorder in jsdom); try it in Chrome.

- **Picking a tab while on Deck's New Tab closes that New Tab** (as in
  Zen): `open.replaceChromeTabId`, filled by the router when the window's
  active tab is Deck's New Tab (`isDeckNewTabTab`). Never a Deck tab or a
  placeholder. Leaving New Tab any other way (Chrome's strip, Alt+Tab to
  a tab) also closes it, and Ctrl+T closes an older New Tab in that window
  (`register.ts`, onActivated/onCreated): New Tab exists only when the
  window has nothing else or you asked for it. Alt+F is the search over a
  page. Decided with the user 2026-12-11.

- **Two-window bounce fixed.** Opening a tab from window B's panel while it
  was on screen in window A pulled it straight back. Two causes:
  - The side panel and popup have no tab, so the router guessed their
    window as "last focused". They now call `setSenderWindow` (packages/deck
    `shared/messaging/client`), which adds `senderWindowId` to every
    request; the router reads it before validating.
  - Chrome's `onActivated` for the placeholder Deck had just opened was
    read as the user picking it. Now a placeholder pulls only when it was
    not already the window's active tab. Focus (`background/focus.ts`):
    after 120 ms of quiet, report the window `windows.getLastFocused` says
    really has focus; the reducer ignores focus for `MOVE_SETTLE_MS`
    (500 ms) after its own move, because a placeholder opened active in
    the other window can raise that window on Windows _after_ Deck focused
    the right one (that ping-pong broke the state). While the focused
    window still shows a placeholder, focus is asked again every 300 ms
    (5 tries), so a click inside the settle time is not lost.
  - **Tab-strip clicks:** Chrome fires `onActivated` on mouse-down and
    refuses every tab edit ("Tabs cannot be edited right now (user may be
    dragging a tab)") until the button comes up. Picking a placeholder on
    the strip therefore failed its move while the model already said it
    moved, and the windows drifted apart. The adapter now retries an effect
    while Chrome says that (every 75 ms, ~5 s), and if an effect still
    fails it asks Chrome where every linked tab and placeholder really is
    (`tabWindow`) and corrects the model (`repair`).
  - `background/fake-chrome.ts` + `two-windows.test.ts`: the adapter and
    reducer against a fake Chrome that sends Chrome's echo events and the
    late raise; the reported sequence plus 30 seeded random runs checking
    consistency and that the picked tab ends on screen, and the user's run
    from two fresh windows. The fake also refuses edits while a strip click
    is held. Verified to fail with the settle guard off and with retries
    off. When a two-window bug comes in, reproduce
    it here first.
  - Every move leaves a placeholder in the window the tab left, also for
    a tab in that window's background (`createPlaceholder.active: false`,
    no screenshot). Before, such a tab just vanished from that window.
  - After moving a tab between windows Deck focuses the receiving window
    (`focusWindow` effect): opening the placeholder in the other window
    raised that window on Windows.
  - The stale page follows `deckState` in `storage.local`: title and
    address update when the live tab navigates; the screenshot does not.

- **Deck-state plan phase 3, first cut:** the side panel, popup and New Tab
  list Deck's tabs (all windows mirror one state). Rows: `domId` is the Deck
  id; `id` is a Chrome id only when the tab is live in that window;
  `loaded: false` (new optional `TabInfo` field) dims the row. List
  requests go through `features/deck-state/background/ui-requests.ts`
  first (`NOT_HANDLED` falls through to the Chrome path). Reducer gained
  `reorder` (dragged ids keep their slots) and `unload`. **Not tried in
  Chrome**; gaps are listed under phase 3 in the plan.

- **Deck-owned tabs are the only mode.** Every window starts in the space
  "Default".
- **Deck-state plan phase 2** (Chrome adapter).
  - `background/adapter.ts`: one queue; effects run in order and a failing
    one is logged and skipped. `createTab`/`createPlaceholder` dispatch
    `linked`/`placeholderLinked` inside the same step, so Chrome's
    `onCreated` for that tab finds it linked and does not adopt it.
  - `background/register.ts`: listeners are added at worker start and check
    the switch when they fire; a second queue keeps the async checks (switch,
    normal window) in arrival order. Popups, devtools and incognito are not
    Deck windows. With no session it replays Chrome's windows/tabs as
    `windowOpened` + `chromeTabFound` and the focused window.
  - Placeholder: `entrypoints/stale/` reads its screenshot from
    `storage.session` (`deckStale:<deckTabId>`), title from the URL.
  - Per-tab values (`deck/background/tab-values.ts`) live under
    `deckTabValues:<namespace>` keyed by Deck tab id; `forgetTab` drops
    them via the adapter's `forgetTabValues`. Old `tabValues:*` (Chrome
    ids) move once on first read by link, url, then title.
  - The shared UI keys timers, todos, statuses and tags by `TabKey`
    (`shared/types.ts`): the browser id, or a Deck row's `domId` when it
    has no live tab here. Snapshot items carry `domId` (tabId 0) for those;
    per-tab messages take `deckTabId` (Zen's router requires `tabId`).
  - Chrome's pinned tabs become Deck pins at sync and on `pinned: true`
    (`chromeTabPinned`); the `unpinChromeTab` effect unpins them in Chrome.
  - Timer notifications are `tab-timer:<deckTabId>:<timerId>`; a click
    runs `deckOpenTab` in the last focused window.
  - **Not tried in Chrome.** Watch: `captureVisibleTab` needs the window
    visible (it fails silently, then the placeholder has no picture); the
    move flicker; `onCreated` for a tab Deck opened arriving before
    `tabs.create` resolves (should be fine: the event waits in the queue).

- **Deck-state plan phase 1**: `apps/chrome-deck/features/deck-state/`.
  - `reduceDeck(model, event, ctx)` is pure (clock and ids come in `ctx`)
    and clones the model; it returns the next model and ordered effects
    (`createTab`, `activateTab`, `removeTab`, `navigateTab`, `moveTabs`,
    `openNewTab`, `forgetTab`). Story tests in `reducer.test.ts`.
  - The adapter must answer each `createTab` with a `linked` event before
    it handles the next Chrome event, so `onCreated` for Deck's own tab is
    seen as linked (the queue gives this). Removals Deck makes unlink
    first, so their `onRemoved` is ignored without an "expected" set.
  - `chromeTabChanged` covers both `onCreated` and `onUpdated`; a tab with
    a placeholder URL (New Tab, `about:blank`) is adopted only once it has
    a real one.
  - Windows (story 11, as in Zen): several windows may show one space.
    A Deck tab is live in one window; opening it in another moves the
    Chrome tab there (`moveTabs`) and, if it was on screen in the old
    window, emits `createPlaceholder` first (capture the tab, then open
    `stale.html` active in its place, then report `placeholderLinked`).
    `windowFocused` on a window whose active tab is a placeholder pulls the
    live tab back. A placeholder activating in an unfocused window is
    ignored, so Deck's own placeholder does not pull straight back.
    Closing a normal tab removes its placeholders; a pin unloading keeps
    them in other windows.
  - Deleting a space deletes its tabs; the last space cannot be deleted.
  - `restrictStorageToTrustedContexts()` now runs at worker start: content
    scripts can no longer read `storage.local` / `sync`. Nothing in the
    overlay content script used them; not yet tried in Chrome.

- **Deck-state plan phase 0** (`.agents/deck-state-plan.md`):
  - Alt+F does nothing on Deck's New Tab. Cause (inferred, not seen in
    Chrome): the override reports `url: chrome://newtab/`, not the
    `chrome-extension://…/newtab.html` the old check matched, so the script
    injection failed and fell back to the toolbar popup. `isDeckNewTabTab`
    now treats `chrome://newtab` outside incognito as Deck's New Tab.
  - `SearchApp` `requiredShortcuts` prop shows `ShortcutNotice`
    (`packages/deck/src/features/shortcuts/`) while Alt+F or Ctrl+W is
    unbound (`commands.getAll`, re-read on focus). **Set shortcuts** opens
    `chrome://extensions/shortcuts`. Chrome passes
    `CHROME_REQUIRED_SHORTCUTS` on popup, overlay, New Tab and side panel;
    Zen passes nothing.
  - Not yet tried in Chrome: both need a check in the rebuilt beta.

- First-run setup card shows on the New Tab page too (both apps).
- Chrome Deck: Deck's **Close tab** forgets the Zen pin, unpins, then closes
  (`closeTabFromDeck`). Ctrl+W still unloads pins.
- Chrome Deck: bulk close no longer opens one New Tab per closed tab. Cause:
  each `tabs.onRemoved` ran `ensureUnpinnedTab` at once, all saw "only pins".
  Both New Tab creators now share a per-window queue
  (`features/pins/background/window-queue.ts`) and go through `openNewTab`,
  which logs `opened New Tab` and warns `duplicate New Tabs in window`.
  Repro needs **recorded** Zen pins (pin via `tabs.update`, not `create`).
- Chrome refuses both suggested keys on Windows: Alt+F (Chrome menu) and
  Ctrl+W. README setup says to bind both at `chrome://extensions/shortcuts`.
- Debugging in Playwright: set `complexitySetupDone: true` in
  `storage.local` first, or the setup card covers the UI.

- Chrome Deck **bookmark spaces are the source of truth** per window. Switch
  records the active space and tab id → bookmark URL (sites redirect: GitHub
  issue → pull). Deck **Close tab** on any tab of that space (pinned or
  grouped) deletes its bookmark. **No space** in the Spaces menu clears the window (pins forgotten,
  so no respawn), keeps bookmarks. Switching now forgets the old space's pins
  too (they used to respawn). Spaces button shows the active space's name.
- Decided: a space bookmark goes only when its tab is really closed (Deck's
  Close tab, pinned or grouped). Ctrl+W unloads, so the pin stays and so does the bookmark.
  Still open: Chrome's own Unpin and closing a non-pinned space tab do not
  touch bookmarks; new tabs are not added. Active space is lost on browser
  restart (window ids change). Old-Chrome discard re-keys tab ids; then the
  sync falls back to URL matching.

**Phase 8 cleanup done (2026-12-12).** The old Chrome-strip model is gone:
`isDeckStateOn` and every guard deleted (register listeners dispatch
unconditionally; external-tab reuse registration deleted — the reducer
adopts external tabs itself); `entrypoints/background.ts` rewritten without
Zen-pin sync/respawn, page pinned-URL menus, `closeOrUnloadTab`/
`unloadWhenReady` (Ctrl+W is `deckCtrlW` alone; the router's close/sleep
handlers just remove/discard unclaimed tabs); `features/pins/**`,
`active-space`, bookmark spaces (`chrome-deck-spaces`) and the bookmark
stash (`stash-forge-bookmarks`) deleted with their tests — pinned-URL
messages are answered by `ui-requests.ts` only. Organize dropped its
Chrome-only **In tabs / In bookmarks** modes (`chromeDeckSpaces`/
`stashForgeBookmarks` capabilities gone, `ForgeLayoutDialog` and the
bookmark-draft builders in `forge-tab-organize.ts` deleted): both apps now
organize as Zen does (As in this list / Group with issues). The
`filterIssuesInOverlay`/`filterRequestsInOverlay` settings are gone:
detected issue/request tabs **always** leave the tab list (detection off
keeps them as ordinary tabs). `pnpm check` green (15/15), beta rebuilt.
Not tried in Chrome: Ctrl+W on a tab Deck does not own (Deck New Tab now
simply does nothing, as the reducer intends), and organize on Deck tabs
(it still drives live Chrome tabs/groups through the old snapshot path).

**Next: phase 7** (fixed manifest `key`, opt-in `storage.sync`,
export/import).

**Added 2026-12-11 (after phase 6):** commands `set-tab-timer` (Alt+T,
timer popup window; takes `?deckTabId=` for unloaded tabs) and `rename-tab`
(Alt+R, `window.prompt` injected into the page, so it fails on chrome://
pages); both need binding in chrome://extensions/shortcuts (listed in
`required-shortcuts.ts`). Sidebar menu has Timer, Todo and Status (reads
`getSnapshot` + `getTodos`); todo and status leave the context menu open
(Alt+F too). TabContextMenu has dividers between groups; `menu.css` hides
leading, trailing and doubled ones.

**Icons:** the `favicon` permission; rows with no saved icon use Chrome's
cache (`chromeFaviconUrl` in `deck-state/background/snapshot.ts`), and the
sidebar falls back to it when a saved icon fails. Pins on their pinned page
update `pinnedFavicon`/`pinnedTitle` as the page loads. Unverified in Chrome
(the permission must be accepted on reload of the unpacked build).

Context menu has Remove timer (`onClearTimer`). The inline timer stretch is
fixed (see Just pushed).

**User still to verify phase 6 in Chrome:** status/todo/timer on unloaded
pins; notification click opens the tab; Chrome pins imported; the sidebar
row countdown (`cd-timer`, from `getTimers`). Not verified:
the one-off move of old `tabValues:*` on a real profile; the toolbar timer
popup window still needs a live tab. Add to essentials hides at
`MAX_DECK_ESSENTIALS` (`@browser-deck/deck/shared/types`).

## Chrome Deck, what works

- **Alt+F** injects `overlay.content.ts`: closed shadow root, full-viewport
  iframe of `popup.html?overlay`. Esc/close posts `chrome-deck:close`. Close
  is two-phase (`chrome-deck:request-close`) so exit motion and whoosh play.
  Open/close voices match Zen (`openTransitionVoice` in the content script,
  because Chrome suspends `AudioContext` in the iframe). On chrome://, stock
  NTP and the Web Store: toolbar popup (800×600). Deck New Tab (`newtab.html`)
  already is the search; Alt+F is a no-op there.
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
  snapshot row (or `tabs.get` if missing; Chrome tab id only). `hideOmnibar` uses the same
  overlay exit as Alt+F. `setTabLabel` writes the per-tab store. `getSpaces` /
  `switchSpace` / `moveTabsToNamedSpace` are unsupported (Zen spaces were dropped).
  Chrome Deck **bookmark spaces** use `listChromeDeckSpaces` /
  `switchChromeDeckSpace`. MR/PR rows get `forgeTargetBranch` from
  `forgeTargetBranches` storage, GitHub/GitLab API fill, or bookmark
  ` → branch` suffix. Everything else throws `Chrome Deck does not support "…" yet.`
- **Per-tab store**: `features/deck/background/tab-values.ts` (`tabValueHub`).
  Chrome has no `sessions.getTabValue`. Values live in `storage.local` keyed by
  Chrome tab id. Worker start rematches leftovers (including old Deck UUIDs)
  by URL, then title. Closing a Chrome tab forgets the row. Overlay names use namespace `labels`
  (`tab-labels.ts`). Names are overlay-only;
  Chrome's tab strip keeps the page title. GitHub/GitLab issue and MR/PR
  tabs get `ISSUE:` / `MR:` / `PR:` overlay names on load (`auto-label.ts`);
  a hand-typed name is kept. The issue tree **strips** that prefix in the
  row (tag + `#n` / `!n` + title), so a working rename looks unchanged.
  Chrome cannot rename the strip (title overrides get replaced), so the
  context-menu rename (`renameTabs: true`) writes Deck's own name to this
  store. Forge auto-labels drop only auto names when the tab leaves a
  ticket URL; a typed name is never cleared. Overlay right-click needs Context menu
  (Enhanced).
- **Forge page scrape**: `page-info.ts` injects a self-contained
  `executeScript` func (Chrome does not close over module helpers). GitHub's
  React PR UI: `PullRequestBranchName` chips and `baseRefName`. Missing
  targets: `fetchForgeTargetBranch` (GitHub `base.ref`, GitLab `target_branch`).
  Manifest `host_permissions` http(s) so the worker can scrape without a click.
- **Snapshot**: `features/deck/background/snapshot.ts`. `getSnapshot` /
  `getTabs` / `getTimers` share `searchSnapshot.compose`. Lists are empty
  until a service calls `searchSnapshot.provide`. `getLabels` paints
  `customLabel` on tab rows. The tab list is `tabs.query` of the search
  window. Chrome tab groups paint as folders. No Deck-owned tree.
- **Layout mapping** (do not invent Zen APIs): no Zen spaces (2.1 removed), live
  Chrome tab group = folder heading (display only), no essentials (N.6), no
  parked-window workspaces (N.7). No Edge sniffing for Workspaces (N.8).
  Saved tab groups are not queryable.
- **New Tab** is `SearchApp` `layout="newtab"` (`entrypoints/newtab/main.tsx`).
  Not incognito. Alt+F skips the toolbar popup (`skipOmnibarToolbarPopup`).
- **Side panel**: `entrypoints/sidepanel/` + `features/side-panel/` opens
  `features/sidebar` (Deck's tab list) in Chrome's side panel.
- **Zen pins**: every Chrome-pinned tab is a Zen pin. `syncPins()` at worker
  start and after pin/unpin bursts (`scheduleSyncPins` → `reconcilePins` vs
  `tabs.query({ pinned: true })`). Ctrl+W (`close-or-unload`, user binds at
  chrome://extensions/shortcuts): last-used **live** (non-discarded) tab,
  then discard; pin on NTP reuses that NTP. Closed pin respawns unloaded.
  Context menu: Reset / Set current / Edit. Overlay pin protocol uses the same store.
  Chrome session restore and Memory Saver keep pins live; there is no setting
  to leave them discarded.
- **Bookmark spaces**: folders under the **Chrome Deck** bookmarks root.
  (Old model; the header Spaces menu is gone.) Switch reuses tabs already open at those URLs, closes extras, then
  re-applies Organize (tree / byIssue / pin). Same-space switch must not wipe
  first. Stash (`stashForgeTabsInBookmarks`) is **flat** bookmarks; titles
  encode ` → target` (`forgeBookmarkTitle`, max 200, suffix must stay intact).
- **Organize**: Chrome **In tabs** (flatten / byIssue / pin) and **In
  bookmarks**. `byIssue` groups only when issue + PR match
  (`relatedIssueIdFromLabel` needs `PR: #n - !`); unmatched Issues first,
  then Pull/Merge requests, then issue groups. `tabGroups.move` after pins
  (`moveTabGroupsInOrder`).
- **Reuse external tab** (1.6): flag `reuseExternalTabs`. Chrome has no
  `consumeExternalTab`; a new tab with no `openerTabId` and an http(s) or
  blank URL is treated as external. On the first comparable URL, focus the
  existing tab and close the duplicate. Matcher:
  `@browser-deck/core/search/reuse-url`. New Tab and in-page opens (`openerTabId`)
  are left for 1.7.

## Not verified / known gaps

- Overlay full height, two-step Ctrl+W, pin sync, settings window, overlay
  voices, spaces switch, and organize were type/lint-checked; try them in
  Chrome before treating them as proven.
- After `host_permissions`, Chrome prompts to allow site access on reload.
- WXT still injects `<all_urls>` for the web-accessible popup (item 4.4).
- Releases: only Zen Deck. Tag prefixes before any Chrome GitHub release, or
  Zen's updater will see it (transfer item 4.1).
- Chrome Deck beta on this branch: `pnpm build:chrome-beta` writes root
  `chrome-deck/` and `chrome-deck.zip`. Do not merge those artifacts to `main`.
- GitHub scrape can miss `base.ref` on some PR UIs; API fill covers stash
  and space restore. `tabs.ungroup` needs a non-empty tuple for TS.
- **Forge labels** (Chrome): `forge-label-service.ts` + a label reader
  copied inside `page-info.ts` (executeScript cannot import; keep it in step
  with `@browser-deck/deck` `forge-label-dom`). Only while the
  `forgeLabels` setting is on (Dev preset). Not yet tried in Chrome, nor
  the context-menu rename.
- `scripts/build-chrome-beta.mjs` spawns pnpm through a shell on Windows
  (DEP0190 warning is expected).

## Chrome Deck direction (2026-12-08)

**Trim:** Deck-owned tab store is gone. Chrome's strip is the tab list.
`.agents/trim.md` still lists other companion cuts. Custom-plan is abandoned.

**This pass:** GitHub/GitLab labels on Chrome rows, and context-menu tab
rename kept in Deck state (`labels` per-tab store). Auto-label no longer
wipes typed names off ticket URLs. Bookmark spaces + Organize
In tabs / In bookmarks landed on `feature/custom-system` and merged into
`feature/monorepo`.

## Next

See **Next: phase 7** above (phase 8 cleanup is done). Rebuild `chrome-deck/`
after Chrome Deck source changes (`pnpm build:chrome-beta`).
