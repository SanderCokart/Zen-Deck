# Chrome Deck

A Chrome (MV3) port of Zen Deck, built with WXT + Preact + Tailwind v4. It adds
two things Chrome lacks:

- **Alt+F tab search** that fills the browser window.
- **Zen-style pinned tabs**: closing a pin unloads it instead of closing it,
  and it goes back to its pinned URL.

It lives at `apps/chrome-deck` in the browser-deck monorepo. Install once at
the repository root, then work here:

```bash
pnpm install          # at the repository root
cd apps/chrome-deck
pnpm build        # .output/chrome-mv3 → chrome://extensions → Load unpacked
pnpm dev          # live-reloading dev build (or `pnpm dev:chrome` at the root)
pnpm check        # tsc + eslint + vitest
```

A **beta** people can load without building lives at the repo root on
`feature/monorepo` only: `chrome-deck/` (unpacked) and `chrome-deck.zip`.
Rebuild it with `pnpm build:chrome-beta` at the root.

## Setup in Chrome

1. Load the repo-root `chrome-deck/` folder (or, after a local build,
   `apps/chrome-deck/.output/chrome-mv3`) with **Load unpacked** on
   `chrome://extensions` (Developer mode on). Chrome does not load a `.zip`
   directly: unzip `chrome-deck.zip` first, then pick that folder.
2. Open `chrome://extensions/shortcuts`:
   - Set **Open the tab search** to `Alt+F`. It is the suggested key, but on
     Windows Chrome keeps `Alt+F` for its own menu and leaves the shortcut
     blank on install, so set it here.
   - **Open the Chrome Deck side panel** should be `Alt+S`. Chrome does not
     apply a new suggested key to an already-loaded extension; set it here if
     it is blank.
   - Assign `Ctrl+W` to **Close tab (unloads Zen pins instead)**. Chrome does
     not let an extension claim Ctrl+W by default, so this step is manual.
3. Pin the Chrome Deck icon to the toolbar, so the fallback popup (used on
   `chrome://` pages) hangs from it rather than the puzzle-piece menu.

Chrome cannot rename tabs. Deck shows Chrome's title (plus ISSUE/MR/PR
auto-labels on ticket pages). Overlay right-click needs the Context menu
flag (Enhanced and up).

Pin a tab with Chrome's own **Pin** or with **Zen pin this tab** in the page's
right-click menu. Only the second remembers a pinned URL to go back to.

## How Chrome's limits were worked around

Chrome gives extensions far less control over the browser than Zen's
privileged experiment APIs. Each feature below is built around a specific
limit.

### A search overlay as big as the window

Chrome has three places an extension can show UI. Only one can be that big:

| Surface                                 | Limit                                                                               |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| `chrome.windows.create({type:"popup"})` | Always a separate top-level window with its own frame. First attempt; dropped.      |
| Toolbar popup (`action.default_popup`)  | Frameless and over the browser, but capped at **800×600** and anchored to the icon. |
| **Frame injected into the page**        | Any size. Covers the whole page area — everything below the tab strip and toolbar.  |

So Alt+F (`show-omnibar` command → `toggleOmnibar` in
`entrypoints/background.ts`) injects `entrypoints/overlay.content.ts` into the
active tab:

- The script is **not declared** in the manifest (`registration: "runtime"`).
  The background injects it with `scripting.executeScript`, using the
  `activeTab` grant that a keyboard command gives. Running it again removes the
  overlay, so Alt+F toggles.
- It appends a `position:fixed; inset:0` **iframe of `popup.html?overlay`**
  inside a closed shadow root at the maximum z-index. The frame keeps the
  page's CSS out, and because it is an extension page it has full extension API
  access (tabs, search). `popup.html` is in `web_accessible_resources` so pages
  may frame it.
- The search page detects `?overlay` and fills the frame. Closing it posts
  `chrome-deck:close` to the parent; the content script only accepts that from
  its own frame (`event.source`), then removes it and restores focus.
- Before switching tabs the overlay closes itself, or it would stay open in the
  tab you left.

**Where it cannot run:** Chrome blocks extension scripts on `chrome://` pages,
the stock New Tab page and the Chrome Web Store. There the injection throws
and the background calls `action.openPopup()`, so the same page opens as the
800×600 toolbar popup instead. Deck’s New Tab override already mounts the
full search (`layout="newtab"`), so Alt+F does nothing there instead of
opening the toolbar popup over it. Incognito has no override and still gets
the popup.

Nothing can draw over Chrome's own tab strip or toolbar; Zen can, because its
experiment API attaches a panel to the browser window itself.

### Ctrl+W that unloads a pin instead of closing it

- A page cannot cancel Ctrl+W: `preventDefault()` in a `keydown` listener has
  no effect, because Chrome handles the shortcut before the page sees it.
- `chrome.commands` refuses Ctrl+W as a `suggested_key`.
- **But the user can bind it by hand** at `chrome://extensions/shortcuts`. Once
  an extension command owns Ctrl+W, Chrome no longer closes the tab itself.

So the manifest declares `close-or-unload` with no default key, and the user
assigns Ctrl+W to it once. `closeOrUnloadActiveTab` then:

- **Pinned tab:** activates a neighbour (Chrome cannot unload the active tab),
  navigates the tab back to its pinned URL if it moved away, waits for
  `status === "complete"`, then calls `tabs.discard`. Discarding a tab that is
  still loading fails silently, which is why it waits.
- **Other tab:** closes it, then focuses another real tab (not New Tab).
  Loaded tabs win; a sleeping unpinned tab is next. Unloaded pins are
  skipped. Chrome often selects New Tab on its own after close, so we
  activate the chosen tab _after_ `tabs.remove`. On New Tab with no other
  live page, Ctrl+W stays there.

### Pins that survive a real close

Clicking × or middle-clicking still closes a pin, and `tabs.onRemoved` cannot
cancel it. So pins made with the **Zen pin this tab** context-menu item are
stored in `storage.local` (the MV3 service worker sleeps between events), and a
closed pin is recreated in the same slot, pinned, at its pinned URL and then
discarded once loaded. Chrome cannot create a tab that starts unloaded
(Firefox's `discarded: true`), so the new tab briefly loads first.

Tab IDs change across restarts, so on startup pins are matched back to tabs by
URL. That is fragile; bookmarks are the planned store for pins (a `Chrome Deck`
bookmark folder whose structure mirrors Zen folders).

Organize **In bookmarks** already writes a named space under that **Chrome Deck**
folder (issues and pull requests together, flat). The Spaces dropdown opens a
space and closes every other tab in the window.

## Folders and essentials

Chrome is not Zen. There is no workspace API and no essential tabs. Each window keeps its own state: the search lists only the window it was opened in. Tab
groups are not spaces. **Chrome Deck spaces** are bookmark folders, not Zen
workspaces. Edge is Chromium, so this build can run there, but
Edge Workspaces are not exposed to extensions, so Edge gets the same mapping.

| In the overlay                  | In Chrome                                                   |
| ------------------------------- | ----------------------------------------------------------- |
| Folders, `in:`, `>group`        | **Tab groups** in that window (one level, open groups only) |
| Essentials grid, `is:essential` | Unused. Pins are still pins                                 |

## Known gaps

- Pins live in `storage.local` and are re-matched to tabs by URL after a
  restart. Bookmarks are the planned store (see above).
- The extension asks for access to all sites (`host_permissions` http(s) so
  the worker can scrape GitHub/GitLab without a click). Overlay injection
  can use `activeTab`; WXT still injects `<all_urls>` for the web-accessible
  popup (transfer item 4.4).
- Overlay rename is per tab, not per URL. Chrome has no tab-title API, so
  the browser tab strip keeps the page title. Deck shows `customLabel`.
- Settings (complexity flags, theme, size, sound, gaps) match Zen Deck. The
  flags can be turned on; tab timers, MCP and the rest still need Chrome
  message handlers before they work. Tab todos, custom todos, status
  colours, tags, and the issue navigator (from tab URLs) work.

## Layout

| Path                                     | Holds                                                    |
| ---------------------------------------- | -------------------------------------------------------- |
| `entrypoints/background.ts`              | Commands, pins, context menu, overlay injection          |
| `entrypoints/overlay.content.ts`         | The in-page overlay frame (injected on demand)           |
| `features/deck/background/tab-labels.ts` | Overlay-only names (`customLabel`)                       |
| `entrypoints/popup/`                     | The search page, used as the overlay frame and the popup |
| `entrypoints/settings/`                  | Floating settings window opened from the search gear     |
| `entrypoints/options/`                   | Chrome's Extensions Options page (same UI)               |
| `@browser-deck/core/search/ranking`      | Tab matching and ranking, with tests (`packages/core`)   |
