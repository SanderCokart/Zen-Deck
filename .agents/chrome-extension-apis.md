# Chrome extension APIs — what Chrome Deck can actually own

Researched against Chrome’s own docs (December 2026). Goal: decide whether a
Deck-owned tab tree is worth fighting for, and what a **developer-only** Chrome
Deck can still do well.

Primary index: [Chrome extension API reference](https://developer.chrome.com/docs/extensions/reference/api)
([machine list](https://developer.chrome.com/docs/extensions/reference/api/llms.txt)).

## Verdict

Chrome will not let an extension replace the tab strip, cancel a close, hide
tabs, rename a tab in the strip, pin a tab inside a group, or persist tab-group
IDs across sessions. That is why the custom tab store fought the browser.

Chrome **will** let an extension:

- Sit in the **browser side panel** (Chrome 114+), stay open across tab
  switches, and use full extension APIs from that page.
- Inject a **page overlay** (what Alt+F does today) that covers the page, not
  the chrome.
- Read and switch **live** tabs; group them; discard (unload) them; search URLs.
- Scrape GitHub/GitLab pages, timers, todos, tags, overlay names.

For a trimmed Chrome Deck, the side panel is the interesting unused surface.
Keep Alt+F as a command that opens that panel (or the overlay as a fallback on
`chrome://`). Do not try to own tab identity again.

## Official UI catalog (what extensions may add)

Chrome’s own list is
[User interface](https://developer.chrome.com/docs/extensions/develop/ui).
That is the complete set of **browser chrome** touchpoints. Vertical-tab
extensions put a tab _list_ in a side panel; the top strip stays Chrome’s.

| Touchpoint                                    | API / manifest         | Chrome Deck today             | Trimmed product                                     |
| --------------------------------------------- | ---------------------- | ----------------------------- | --------------------------------------------------- |
| **Side panel**                                | `sidePanel`            | Unused                        | **Primary UI:** issues, requests, todos             |
| **Toolbar icon + popup**                      | `action`               | Popup 800×600 fallback        | Icon opens the side panel; popup only where needed  |
| **Badge on the icon**                         | `action.setBadgeText`  | Unused                        | Optional open-todo / timer count                    |
| **Tooltip on the icon**                       | `action.default_title` | Name only                     | Keep                                                |
| **Commands**                                  | `commands`             | Alt+F, Alt+R, optional Ctrl+W | Alt+F opens the panel; drop Ctrl+W as a product     |
| **Context menu**                              | `contextMenus`         | Rename, Zen pin               | “Open Deck”, maybe “add todo”                       |
| **Omnibox keyword**                           | `omnibox`              | Unused                        | Optional `deck` → issue/request                     |
| **Override one of NTP / History / Bookmarks** | `chrome_url_overrides` | New Tab → search engine       | Keep NTP; do not steal History/Bookmarks            |
| **DevTools panel**                            | `devtools.panels`      | Unused                        | Optional later (issues while inspecting)            |
| **Page overlay**                              | content scripts        | Alt+F iframe                  | Optional full-page search; never on `chrome://`     |
| **Notifications**                             | `notifications`        | Timer fire                    | Keep for todos/timers                               |
| **Themes**                                    | theme package, no JS   | Not this extension            | Zen theme lives _inside_ Deck UI, not Chrome chrome |

Settings already use a separate `windows.create` popup. That is allowed; it is
not a catalog “touchpoint” for the browser chrome.

## Where UI can live

Chrome documents these surfaces. None of them draw over the tab strip or
toolbar.

| Surface                                                             | Official limit                                                                                                                                                                                            | Fit for Deck                                                                                                     |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Side panel** (`chrome.sidePanel`, Chrome 114+)                    | Browser-owned pane beside the page. Can stay open across tabs. `open()` needs a **user gesture** (command, action click, context menu). Users pick left/right in Chrome settings.                         | Best persistent home for issues, requests, todos. Same HTML as today’s overlay, without injecting into the page. |
| **Action popup**                                                    | 25×25 to **800×600**, anchored to the toolbar icon, closes on outside click. [`action` docs](https://developer.chrome.com/docs/extensions/reference/api/action)                                           | Keep as `chrome://` / Web Store fallback. Not a workspace.                                                       |
| **Injected overlay** (content script + iframe of an extension page) | Any size **inside the page**. Blocked on `chrome://`, NTP, Web Store.                                                                                                                                     | Keep for full-window search if wanted; it will never cover the strip.                                            |
| **`windows.create({ type: "popup" })`**                             | Separate OS window with a frame. [`windows` docs](https://developer.chrome.com/docs/extensions/reference/api/windows). `type: "panel"` is deprecated / allowlisted.                                       | Settings already. Not a tab manager.                                                                             |
| **Override pages**                                                  | One of `newtab`, `bookmarks`, `history` per extension. NTP override **does not run in incognito**. [Override Chrome pages](https://developer.chrome.com/docs/extensions/develop/ui/override-chrome-pages) | New Tab already maps to the search engine. Do not steal History/Bookmarks unless that _is_ the product.          |
| **Omnibox keyword**                                                 | Address-bar keyword, then suggestion list. [`omnibox`](https://developer.chrome.com/docs/extensions/reference/api/omnibox)                                                                                | Cheap “type `deck ` then issue number” without overlay.                                                          |
| **Offscreen document**                                              | Hidden DOM for clipboard/audio/etc. **Not visible UI.** [`offscreen`](https://developer.chrome.com/docs/extensions/reference/api/offscreen)                                                               | Worker helpers only.                                                                                             |
| **Document Picture-in-Picture**                                     | Always-on-top HTML window from a **page** (user gesture). [PiP docs](https://developer.chrome.com/docs/web-platform/document-picture-in-picture)                                                          | Gimmick for a mini todo list; dies with the opener tab.                                                          |

Side panel details from
[sidePanel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel) and
[Create a side panel](https://developer.chrome.com/docs/extensions/develop/ui/create-a-side-panel):

- Manifest: `"permissions": ["sidePanel"]` and `"side_panel": { "default_path": "…" }`.
- `setPanelBehavior({ openPanelOnActionClick: true })` makes the toolbar icon
  open the panel instead of the popup.
- `setOptions({ tabId, enabled, path })` can show the panel only on GitHub/GitLab.
- The panel is an extension page: `tabs`, `storage`, messaging all work. It has
  **no page DOM**; scrape still needs `scripting` + host permissions.

## Tab and window APIs — hard walls

From [`chrome.tabs`](https://developer.chrome.com/docs/extensions/reference/api/tabs),
[`chrome.tabGroups`](https://developer.chrome.com/docs/extensions/reference/api/tabGroups),
[`chrome.sessions`](https://developer.chrome.com/docs/extensions/reference/api/sessions),
and MDN’s
[`tabs.hide` compat](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs)
(Chrome: **no**):

**Cannot**

- Draw on or replace the tab strip.
- `tabs.hide()` (Firefox-only).
- Cancel × / middle-click / default Ctrl+W (`tabs.onRemoved` is after the fact).
  Ctrl+W is stealable only if the **user** binds an extension command at
  `chrome://extensions/shortcuts`.
- Set the strip title (`tabs.update` has no `title`; Firefox `sessions.setTabValue`
  does not exist). Overlay `customLabel` is display-only.
- Create a discarded tab (`discarded: true` on create is Firefox).
  `tabs.discard` refuses the **active** tab and tabs still loading. Discarded
  tabs **stay visible** on the strip.
- Pin a tab that is in a group (Chrome’s own rule).
- Query or restore **saved** tab groups. Open `tabGroups` IDs are
  **session-scoped**. `TabGroup.shared` exists in Chrome 137+; that is not a
  restore API.
- Park tabs in a hidden window without destroying groups (already learned).

**Can (live Chrome tabs only)**

- `tabs.query` / `create` / `update` / `move` / `reload` / `remove` / `highlight`.
- `tabs.group` / `ungroup`; `tabGroups.update` (title, color, **collapsed**).
  Collapsing a group hides those tabs on the strip while they stay alive —
  that is the only “spaces” trick regular MV3 extensions have. It is still
  Chrome groups, not Deck folders.
- `tabs.discard` for unload-style pins (already used). Chrome 132+ exposes
  `frozen` (in-memory but not running); there is no extension method to freeze
  a tab, only to observe it.
- `sessions.getRecentlyClosed` / `restore` (max 25). `getDevices()` for other
  signed-in devices’ **open windows**, not a full tree.
- `tabs.captureVisibleTab` (screenshot of the visible page).
- Zoom (`tabs.getZoom` / `setZoom`).

If Chrome Deck stops owning tab identity, treat the strip as source of truth:
list what `tabs.query` returns, optional `tabGroups` as one-level folders, no
ghosts, no Deck UUID store.

## APIs that fit a developer-only Deck

These do not require owning the strip. They match “issues, requests, todos,
theming, a few settings.”

| API                            | Why it matters                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `scripting` + host permissions | GitHub/GitLab scrape, auto `ISSUE:` / `MR:` / `PR:` overlay names, target branch. Already in the port. |
| `tabs` + `tabGroups`           | Switch to an issue tab; optional `>group`. Do not invent a second tree.                                |
| `sidePanel`                    | Persistent issue/todo column while coding.                                                             |
| `commands`                     | Alt+F / Alt+R stay. Bind “open side panel” to the same keys.                                           |
| `contextMenus`                 | Rename, pin-unload, “open Deck” on a page.                                                             |
| `storage`                      | Display settings, tags, todos, complexity.                                                             |
| `alarms` + `notifications`     | Tab timers and custom todo timers.                                                                     |
| `search`                       | New Tab / query → engine. Already used.                                                                |
| `omnibox`                      | Keyword jump to `#42` / `!9` without overlay.                                                          |
| `bookmarks`                    | Optional export of _issue URLs_, not a fake session tree.                                              |
| `history` / `topSites`         | Extra search sources if wanted.                                                                        |
| `readingList` (Chrome 120+)    | “Read later” is Chrome’s list, not Deck folders.                                                       |
| `devtools.panels`              | A Deck panel **in DevTools** (network/issues while inspecting). Heavy, optional.                       |
| `favicon` permission           | `_favicon?pageUrl=` for rows without a live `favIconUrl`.                                              |
| `clipboardWrite`               | Copy link. Already used.                                                                               |

Skip for a trim: custom Deck tab store, folder CRUD, spaces, essentials,
Ctrl+W intercept as a product feature, bookmark-sync of the whole session,
MCP unless you still want it for Cursor.

## APIs that look powerful and are the wrong fight

- **`debugger` / remote debugging protocol** — can do almost anything to a
  page, Store policy and warnings are severe. Not for tab management.
- **`declarativeNetRequest` / `webRequest` / `proxy`** — network rewriting.
  Hosts in Zen; Chrome settings already hide hosts.
- **`userScripts` (Chrome 120+)** — user-supplied scripts; extra toggle on the
  extension page. Not Deck.
- **`desktopCapture` / `tabCapture`** — screen capture.
- **`identity`** — Google sign-in. Would only matter if Deck grew a cloud
  backend.
- **Enterprise / ChromeOS-only** (`loginState`, `fileSystemProvider`,
  `documentScan`, `audio` kiosk, …) — ignore.

## Recommendation for the product change

1. **Abandon** Deck-owned tab identity on Chrome (`deckTabStore`, overlay as
   tab strip, pin+folder as Chrome-independent state).
2. **Use the side panel** as the main Chrome Deck UI: issues, requests, todos,
   tags, timers, theme. Toolbar action opens the panel (`openPanelOnActionClick`).
3. **Keep** Alt+F as a command: open the side panel when possible; overlay or
   800×600 popup on pages that cannot host a content script.
4. **List tabs** only as a picker for “which GitHub tab is this issue”, not as
   a second browser.
5. **Optional later:** omnibox keyword; DevTools panel; `tabGroups` collapse as
   a cheap “focus this repo’s tabs” — still Chrome’s groups.

Sources: Chrome API index and the pages linked above; popup size from
[`chrome.action`](https://developer.chrome.com/docs/extensions/reference/api/action);
`tabs.hide` from [MDN tabs](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs);
frozen tabs from [Chrome 132 what’s new](https://developer.chrome.com/docs/extensions/whats-new).
