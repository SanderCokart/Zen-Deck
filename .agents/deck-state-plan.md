# Chrome Deck: Deck-owned tabs (plan v2)

**Status: approved direction (2026-12-11), not built.** Replaces `trim.md`
and the bookmark-spaces / Zen-pins workarounds. `custom-plan.md` stays
abandoned; this plan reuses some of its UI code, not its model.

## The idea

Chrome Deck keeps its own tab list and **behaves exactly like Zen**:
spaces, pinned tabs, essentials, folders, normal tabs, Ctrl+W unloads pins
and closes normal tabs, the context menu edits a pin's URL. The **side
panel is the tab list** (Zen's sidebar). Chrome's tab strip is not used.

A Chrome tab exists only while a Deck tab is loaded. Unloading **removes**
the Chrome tab instead of discarding it. So Chrome holds only what you are
using, restores nothing expensive at launch, and has nothing left to
conflict with.

As in Zen, **nothing is removed unless you close it.** Pins, folders,
essentials and normal tabs all survive a browser restart, unloaded. The
difference between a pin and a normal tab is what Ctrl+W does: it unloads
a pin and closes a normal tab.

## Why this is not the abandoned custom-plan

`custom-plan.md` (commits `848bf9a`..`93d88e4`, removed in `fd923c9`) kept a
Deck tree **beside** a full Chrome strip. Every Deck tab was still a live
or discarded Chrome tab, and every Chrome event had to be reconciled with
the tree.

| Old pain                                         | Why it goes away here                                                |
| ------------------------------------------------ | -------------------------------------------------------------------- |
| Chrome restores every pin at launch              | Deck never Chrome-pins. Chrome has nothing pinned to restore         |
| `tabs.discard` refuses loading/active tabs       | Deck never discards. `tabs.remove` always works, even mid-load       |
| Ctrl+W spam bounces between loading pins         | Removing a loading tab is instant; Deck picks the next tab (story 4) |
| Tab ids change across restarts, fuzzy rematch    | Launch starts empty. Ids only need to hold for one session           |
| Active space keyed by window id, lost on restart | Spaces live in Deck state; the last space per window is stored       |
| Bookmarks as space source of truth               | Spaces live in `storage.local` (and optionally `storage.sync`)       |
| Two kinds of "pinned" (Chrome pin vs Zen pin)    | Only one: Deck pin. Chrome's pin is never used                       |

The UI pieces from that branch (drag reorder `e2d17f2`, multi-pick and close
rules `b7c7c02`, folders `2f1a0dc`, pin + folder `93d88e4`) can be brought
back from git history.

## Vocabulary

| Term            | Meaning                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Deck tab**    | One row Deck owns: stable UUID, URL, title, favicon, kind (essential / pinned / normal), folder, space, order, last used |
| **Loaded**      | Has a Chrome tab right now (`chromeTabId`). Only loaded tabs use memory                                                  |
| **Unloaded**    | No Chrome tab. Still listed and searchable, with labels, timers and todos                                                |
| **Pinned**      | Kept across restarts. Has a pinned URL. Ctrl+W unloads it. Lives in a space, optionally in a folder                      |
| **Essential**   | A pin shown in every space                                                                                               |
| **Normal**      | Kept across restarts, unloaded, like Zen. Ctrl+W closes it (removes it from Deck)                                        |
| **Folder**      | Holds pinned tabs, as in Zen. Never a Chrome tab group                                                                   |
| **Space**       | Pins, folders and normal tabs. A window shows one space at a time; windows may share one                                 |
| **Placeholder** | A Deck page standing in for a tab that is live in another window (story 11). Not a Deck tab                              |
| **Stranger**    | A Chrome tab Deck did not create (link with `target=_blank`, external app, restore). Adopted as a normal tab             |

## The contract

1. Deck state is the only truth. Chrome tabs are views of loaded Deck tabs.
2. Every Chrome tab in a normal window is a loaded Deck tab or Deck's New
   Tab page. A stranger becomes a normal Deck tab once it has a URL.
3. Unloaded means "no Chrome tab". Deck never discards and never Chrome-pins.
4. Every change goes through one queue and one pure reducer
   (`state + event → state + effects`). Effects (create, remove, activate)
   run after the state is saved. Chrome tab ids Deck is about to remove or
   create are recorded, so the events they cause are not mistaken for
   something the user did.

## User stories

### 1. First run after installing

Onboarding asks first, as an explicit step (decided 2026-12-11): "Import
your open tabs?" with what it will do. Yes: Chrome's pinned tabs become Deck
pins in the first space, open tabs become normal tabs, Chrome's pins are
unpinned. No: Deck starts empty and the tabs stay open as they are. The old
Chrome Deck bookmark spaces are **not** imported: the extension was never
released, so there is nothing to stay compatible with or clean up. The
side panel opens and shows it all.

The setup card, and a warning bar in the side panel until it is fixed,
asks for the **Ctrl+W** and **Alt+F** bindings. The manifest leaves them
empty because Chrome refuses both as suggested keys on Windows. Deck reads
`commands.getAll()` to see what is missing and has a button that opens
`chrome://extensions/shortcuts`. The card also recommends Chrome's
**On startup → Open the New Tab page** (button to `chrome://settings/onStartup`).

### 2. Launching Chrome the next morning

Chrome opens on Deck's New Tab page. The side panel shows the window's last
space: essentials, pins and folders, all unloaded, with names, labels,
timers and todos, and yesterday's normal tabs. Everything is unloaded and
nothing is loading. Click a row and only that tab loads.

If Chrome restored tabs anyway (startup setting unchanged), each restored
tab that matches a Deck tab's URL links to it as loaded. The rest become
normal tabs. Nothing is closed silently.

### 3. Opening a tab

Click a row in the side panel, pick it in Alt+F, or press Enter in search.
If it is loaded, Deck focuses it. If not, Deck creates its Chrome tab.
When Chrome still has that tab in its recently-closed list (25 entries),
`sessions.restore` brings it back with its back/forward history; otherwise
`tabs.create` loads the stored URL. A pin opens at the URL it was unloaded
at. **Reset to pinned URL**, **Set current URL as pinned** and **Edit pinned
URL** are in its context menu, as in Zen.

### 4. Ctrl+W (as in Zen)

| On                               | Result                                                              |
| -------------------------------- | ------------------------------------------------------------------- |
| A normal tab                     | Closes it. The Deck tab is gone (reopen with Deck's reopen command) |
| A pin or essential               | Unloads it. The row stays at the URL it had                         |
| A tab still loading              | Same, at once: removal works mid-load                               |
| Deck's New Tab with no other tab | Nothing                                                             |

**Where you land** (observed in Zen, 2026-12-11). "Most recent" means
most recently used, within the same space.

1. Closing a **normal** tab: the most recent other normal tab, loaded or
   not (an unloaded one loads). Pins are never the landing spot here, even
   loaded ones. No normal tab left: Deck's New Tab page.
2. Unloading a **pin**: the most recent tab among the normal tabs and the
   **loaded** pins. Unloaded pins are never the landing spot. None left:
   Deck's New Tab page.

Zen checks behind each rule:

| Setup                                               | Ctrl+W on | Lands on        | Rule |
| --------------------------------------------------- | --------- | --------------- | ---- |
| Pins A, B loaded, normal N; used N, then A          | A         | N               | 2    |
| Pins A, B loaded, normal N; swapped A ↔ B, on A     | A         | B               | 2    |
| Pins A, B loaded, no normal tabs; used A, then B    | B         | A               | 2    |
| Pin A loaded, normal N only; on N                   | N         | New Tab (not A) | 1    |
| One loaded pin, no normal tabs, no other loaded pin | that pin  | New Tab         | 2    |

Pressing Ctrl+W over and over closes the normal tabs one by one, loading
each as it comes up, and ends on the New Tab page. That is safe now: each
press removes the tab at once, loading or not, so nothing bounces.

Deck activates the landing tab **before** removing the current one, so
Chrome never jumps to a neighbour you did not choose.

### 5. Closing a tab Chrome's way

Chrome's ×, middle-click and "Close other tabs" cannot be intercepted, only
observed afterwards. Deck applies the Ctrl+W rule: normal tabs close, pins
unload. People are expected to use the side panel, but nothing breaks if
they don't.

### 6. New tabs Deck did not open

- **A link clicked inside a page** that stays in the same tab: just a
  navigation; the row follows the page (story 7). Not a new tab.
- **A link that opens in a new tab** (`target=_blank`, Ctrl+click,
  `window.open`): a normal tab placed right after its opener, as in Zen.
  Chrome names the opener in `openerTabId`, and
  `webNavigation.onCreatedNavigationTarget` gives the source tab even for
  `rel=noopener` links.
- **An external link**, meaning one that **another application** hands to
  Chrome (Slack, mail, terminal, a banking or OAuth app returning to the
  browser): if its URL matches a Deck tab (reuse-url matcher), that tab
  loads or is focused and the duplicate is removed. Otherwise a new normal
  tab at the **top** of the normal list, so it is easy to find (Zen puts it
  at the bottom; deviating on purpose, decided 2026-12-11).
  Chrome has no API that says "this came from another app" (Zen Deck uses
  its `consumeExternalTab` experiment). Chrome Deck infers it: a tab
  created **with a real URL already set** (`pendingUrl`) and **no opener**.
  It cannot stop the tab from being created, only act on it in
  `tabs.onCreated` before the page loads, so a reused tab shows a brief
  flash of the duplicate. The same signature also matches a bookmark
  opened in a new tab and links opened by other extensions; those are
  treated as external too, which is harmless.
- **Ctrl+T**: Deck's New Tab page. Not a Deck tab until you go somewhere.
- **Ctrl+Shift+T** (Chrome's reopen): Chrome makes a tab with no opener;
  like an external link it reuses the Deck tab with that URL (a pin comes
  back as itself), else it is a new normal tab. No Deck reopen command.

### 7. Navigating inside a pin

The row follows the page. The pinned URL stays. The row shows a "moved
away" marker when they differ, as in Zen.

### 8. Pinning, unpinning, folders

Drag a normal tab into the pinned section or a folder, or use **Pin**: it
becomes a pin and will survive restarts. Unpin turns it back into a normal
tab. Folders hold pins only, as in Zen. Drag between spaces and onto the
essentials row works the same way.

### 9. Switching space

As in Zen, switching space **unloads nothing**. Loaded tabs of every space
stay open in Chrome; Deck's state says which space each belongs to. Only
the side panel changes: it now shows the new space. Deck focuses the new
space's last-active tab (loading it if needed), or Deck's New Tab if the
space has none. Essentials belong to every space.

Ways to switch:

- the space bar at the bottom of the side panel, Alt+F's Spaces grid, or
  the next/previous space shortcuts;
- **opening a tab that lives in another space** (search finds tabs across
  every space): Deck switches to that space under the hood and focuses the
  tab, which Zen does visually;
- **clicking another space's tab on Chrome's strip**: the strip mixes the
  loaded tabs of all spaces, so Deck follows `tabs.onActivated` and
  switches the side panel to that tab's space.

The only Chrome event that changes a tab's state is its **removal** (story
5). Loading, navigating and activating only update the row.

### 10. Closing a window or quitting Chrome

Every tab in it unloads. Nothing is removed from Deck (story 2).

### 11. A second window

As in Zen (decided 2026-12-11). Each window shows one space, and **two
windows may show the same space**. The state is the same for both: one
tab list, one set of pins. What they cannot share is a **tab**: a Deck tab
has one Chrome tab, and a Chrome tab lives in one window.

- A new window shows the last space used.
- **Opening a tab that is loaded in another window** moves its Chrome tab
  into this window (`tabs.move`, so the page keeps its state) and makes it
  active here. The other window always keeps a **stale placeholder** at
  the tab's index, so a window never loses a tab because another window
  took it (2026-12-11): a Deck page showing a dimmed screenshot of the tab
  and its current title and address, like Zen's locked tab. Only a tab
  that was on screen there is captured (`tabs.captureVisibleTab` just
  before the move) and its placeholder opened active; one in the
  background gets a background placeholder.
- **Focusing a window whose active tab is a placeholder** (clicking into
  it, or Alt+Tab) pulls the real tab back the same way: the tab moves to
  the focused window, the placeholder there is removed, and the window it
  left gets a placeholder. So the window in focus always has the live tab.
- **Closing the tab** (Ctrl+W, ×, the side panel) closes it everywhere: the
  real tab and every placeholder of it go. A window that was showing the
  placeholder is left on whatever Chrome selects next.
- A placeholder of a tab that unloaded (its window closed) opens the tab
  again when its window is focused.
- Placeholders are not Deck tabs: they are never adopted, never listed,
  never a Ctrl+W landing spot.

### 12. Issues and requests

The issue/MR navigator is built from **all** Deck tabs, loaded or not.
Scrape fills labels and target branch while a tab is loaded, and the values
stay on the Deck tab after it unloads.

### 13. Timers, todos, labels, tags, status

Keyed by Deck tab id, which never changes. They survive unloading and
worker sleep and restarts, on pins and normal tabs alike. They go only
when their tab is closed.

### 14. Another computer

With the **Sync spaces** switch on (Settings, off by default), spaces, pins, folders and
essentials follow the Chrome profile to other computers through
`storage.sync`. Normal tabs, loaded state and per-tab metadata never sync.

### 15. Incognito, popups, app windows

Not tracked. Deck only owns `normal`, non-incognito windows, so OAuth
popups and incognito behave like plain Chrome.

## Storage: where state lives and who can read it

| What                                              | Area              | Why                                                  |
| ------------------------------------------------- | ----------------- | ---------------------------------------------------- |
| Spaces, pins, folders, essentials, their metadata | `storage.local`   | Survives restarts and extension reloads              |
| Normal tabs, their metadata, last-used times      | `storage.local`   | Survive restarts, worker sleep and extension reloads |
| Chrome tab id links, expected effects             | `storage.session` | Meaningless after a restart. In memory only          |
| Synced copy of spaces/pins/folders (opt-in)       | `storage.sync`    | Other computers on the same Chrome profile           |

Only links to live Chrome tabs go in `storage.session`. Chrome clears it
on browser restart and also on extension reload and update; links are
rebuilt from `tabs.query` on worker start, which is safe within a session
because Chrome tab ids do not change there.

**Who can read it** (Chrome's `storage` reference, checked 2026-12-11):

- **Other extensions and websites: no.** Each extension's storage is its
  own; pages cannot reach it.
- **Our own content scripts: yes, by default**, for `local` and `sync`.
  Deck's overlay content script runs inside every page it is injected into.
  Call `storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" })`
  (and the same for `sync`) at worker start, so only extension pages and
  the worker can read it. The overlay is an extension-page iframe, so it
  keeps working. Phase 1.
- **Other programs on the computer: yes.** `storage.local` is a file in the
  Chrome profile, and Chrome's docs do not say it is encrypted. Anything
  running as your OS user can read it, as it can Chrome's history and
  cookies. Nothing an extension can do changes that. Do not store tokens or
  secrets in it; Deck stores URLs and titles.
- **`storage.sync`** travels with your Google account through Chrome Sync,
  with the same protection as your bookmarks and history.

**`storage.sync` limits:** 100 KB total, 8 KB per item, 512 items, 120
writes a minute. Store one item per space (and split a space that grows
past 8 KB), write after a short debounce, and keep URLs and titles only.
That fits dozens of spaces with dozens of pins. Two computers editing the
same space at once: the last write wins for that space.

**Fixed extension id.** An unpacked extension's id comes from its folder
path unless the manifest has a `key`. Different paths give different ids,
so `storage.sync` would not match between computers. Add a fixed `key` to
the Chrome manifest (generate one keypair, commit the public key only).
This also keeps the id the same when the beta is reinstalled from another
folder.

**Reinstalling the beta** (removing the unpacked extension) deletes
`storage.local`. With **Sync spaces** on, the spaces come back from
`storage.sync` on reinstall, provided the id is fixed; verify this once
in the beta, because Chrome's docs don't say whether uninstalling clears
sync data. Settings also gets an export/import JSON for everything,
including metadata.

## Things that could confuse, and the answer

- **"Where did my tabs go?"** on first run, when Chrome's strip shrinks to
  the loaded tabs. The setup card says so and opens the side panel.
- **Chrome's strip and the side panel disagree.** They are meant to. The
  strip shows the loaded tabs of **every** space, mixed; the side panel is
  the tab list of one space. Clicking a tab on the strip switches the panel
  to its space (story 9). A loaded dot on each row shows which tabs are
  open in Chrome. Collapsing Chrome's strip is not possible from an
  extension.
- **The side panel is closed.** Then there is no visible tab list. Alt+S
  toggles it, Alt+F still searches everything, and the side panel reopens
  itself in each new window if it was open (where Chrome allows that without
  a user gesture; verify).
- **History is lost on unload** unless the tab is still in Chrome's
  recently-closed list. Discard kept it. That is the price of removing.
- **Unsaved form input is lost on unload**, as with Zen's unload. A page's
  `beforeunload` prompt is left to Chrome.
- **Shortcuts unbound.** Chrome's own Ctrl+W still ends in story 5's rule,
  so pins unload either way. The warning bar stays until both are bound.
- **Alt+F on Deck's New Tab** must do nothing; the search is already there.
  Fixed in phase 0.

## How it stays reliable

- **One reducer tested without a browser** (`features/deck-state/model/`).
  Every story above becomes unit tests of `state + event → state + effects`.
  This is where reliability is checked, instead of end-to-end tests.
- **One queue** for every Chrome event, command and UI message that changes
  tabs. It replaces `window-queue`, `pinSyncChain` and the scattered
  `zenPins` writes.
- **No fuzzy rematching** except at browser start (story 2). Within a
  session Chrome tab ids are stable; `onReplaced` moves a link to the new id.
- **Versioned, validated state.** A corrupt store falls back to the synced
  copy or the last export prompt, never silently to empty.

## Phases

One phase per change. Each ends with `pnpm check`, a beta rebuild and a
handoff entry.

0. **Done (2026-12-11).** Small fixes: Alt+F does nothing on Deck's New Tab. Manifest
   leaves Alt+F and Ctrl+W unbound; warning bar plus setup card with a
   button to `chrome://extensions/shortcuts`.
1. **Done (2026-12-11).** Model and storage in
   `apps/chrome-deck/features/deck-state/`: `model/schema.ts`
   (`DeckState`, `DeckSession`), `model/reducer.ts` (`reduceDeck`: events →
   model + effects), `model/landing.ts` (story 4), `background/store.ts`
   (corrupt state is copied to `deckStateCorrupt` before starting over),
   `background/access-level.ts` (called at worker start). Not wired to
   Chrome yet. Story 6's reuse-url match is not in it (phase 4).
2. **Done (2026-12-11).** Chrome adapter in `features/deck-state/background/`:
   `adapter.ts` (one queue; reduce, save, then run effects; `createTab` and
   `createPlaceholder` report `linked`/`placeholderLinked` before the next
   event), `register.ts` (Chrome tab/window events in arrival order,
   `syncDeckStateWithChrome` links restored tabs by URL when there is no
   session), `entrypoints/stale/` (placeholder page). New reducer events:
   `chromeTabFound`, `chromeTabReplaced`, `chromeTabAttached`. Behind an
   **experimental switch**: toolbar icon right-click → "Deck-owned tabs
   (experimental)" (`storage.local` `deckStateEnabled`), on unless
   unticked. Off: the old
   Zen-pin model runs as before. On: Zen-pin listeners and external-tab
   reuse stand aside, Ctrl+W goes through the model. No UI shows Deck tabs
   until phase 3.
3. **First cut (2026-12-11).** The shared search list shows Deck state:
   `background/snapshot.ts` (`deckTabInfos`: essentials, the space's pins,
   normal tabs; `domId` = Deck id, `id` = Chrome id only when live in this
   window, `loaded: false` rows dimmed) and `background/ui-requests.ts`
   (open, close, unload, reorder, pin/unpin, folders, pinned URL → reducer
   events). The model notifies open lists on every change, so every window
   mirrors it. `CHROME_SEARCH_INTERACTION` turns on reorder, bulk pin/close
   and folders. **Second cut:** Zen's divider between loose pins and
   normal tabs (`SearchResultsList` `onArrange`, `arrangeDeckTabs`, reducer
   `arrange`): dragging across it pins or unpins. "Unload" in the tab menu.
   Pinned-URL requests take a `deckTabId`, so unloaded pins have them.
   **Third cut:** the side panel is its own tab list
   (`features/sidebar`), not `SearchApp`; folder collapse lives in Deck
   state; drag into and out of folders. Phase 3 is done once tried in
   Chrome.
   Original scope: essentials grid, pinned section with
   folders, normal tabs, space switcher, loaded dot, drag reorder,
   multi-pick, context menu with pinned-URL actions. Bring back the UI from
   the commits above.
4. **Done (2026-12-11), not tried in Chrome.** Ctrl+W, Chrome close,
   reopen closed tab (stories 4–6). Links from other apps
   (`background/external.ts`: no opener, not a New Tab page) reuse a Deck
   tab of the window's space with the same URL (`reuseFor`): a loaded one
   is shown and the new Chrome tab closes, an unloaded one adopts the new
   Chrome tab. Deck's own Reopen closed tab was tried and
   dropped (2026-12-11): Chrome's Ctrl+Shift+T makes a tab with no opener,
   which the link reuse above matches to the pin it came from; a reopened
   normal tab comes back as a new normal tab.
5. **Spaces and windows** (stories 9–11). **First cut (2026-12-11), not
   tried in Chrome:** Deck-owned tabs are the only mode; Alt+F has Zen's
   Spaces and Essential tabs grids (the header dropdown is gone); the
   sidebar's space bar (dot or emoji icon, +, right-click Change icon /
   Rename / Delete); essentials by drag with a dashed slot; `next-space` /
   `previous-space` (Alt+Shift+→/←: Chrome refuses Ctrl+Alt); drag a tab
   over a space icon to go there, or drop on it to move it; Add to /
   Remove from essentials in the menu. Open: folders across spaces.
6. **First run** (story 1), decided 2026-12-11: an explicit import step in
   onboarding (Chrome pins → Deck pins, open tabs → normal tabs; no
   bookmark spaces). Per-tab extras (timers, labels, todos, tags, status)
   are keyed by Deck id so they survive unload and restarts, and work
   exactly as in Zen Deck.
7. **Sync and backup:** fixed manifest `key`, opt-in `storage.sync` of
   spaces (Chrome's own sync, no server), export/import JSON of all spaces.
8. **Remove what this replaces:** `zenPins`, `pin-store`, `active-space`,
   bookmark spaces, `window-queue`, `unloadWhenReady`, discard-based
   unload, Organize "In tabs" / "In bookmarks", bookmark stash. Organize
   becomes Zen Deck's: arrange tabs in the issues pane's structure.
   Issues and requests always leave the tab list for the issues pane
   (no setting), unless the Issues feature is off in Settings.

**Later, not for the first version:** the MCP bridge and the rest of the
transfer checklist. **Releases:** Chrome Deck aims for the Chrome Web Store
(it uses no experimental APIs); a GitHub release with its own tag prefix
and an in-extension updater is the fallback, and Zen Deck's updater must
skip Chrome releases.

## Settled decisions

- The side panel is the tab list. Zen behaviour is the reference for every
  interaction.
- Ctrl+W landing follows story 4's two rules, taken from Zen: a closed
  normal tab lands on the most recent normal tab; an unloaded pin lands on
  the most recent normal tab or loaded pin; New Tab when there is none.
- Chrome's own close is treated like Ctrl+W; users are expected to use the
  side panel.
- Spaces live in `storage.local`, not bookmarks. Nothing is removed unless
  the user closes it: normal tabs survive restarts unloaded, as in Zen.
- Chrome's strip order is left alone (no sorting it, no reading drags from
  it). Tabs are dragged and moved in Deck's own list in the side panel, as
  in Zen: within pins, folders and normal tabs, between them, and between
  spaces.
- Alt+F and Ctrl+W have no default key; the UI warns and links to the
  shortcuts page.
- No end-to-end tests.
- Switching space unloads nothing. Loaded tabs of every space stay in
  Chrome; opening a tab from another space switches to that space under the
  hood. Deck only reacts to a Chrome tab being removed.
- `storage.sync` is off by default, behind a **Sync spaces** switch in
  Settings.
- Two windows may show the same space. A tab live in one window shows as a
  stale placeholder in the other; focusing that window pulls the tab over
  (story 11).

## Open decisions

None.
