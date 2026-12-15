# Browser Deck marketing kit

One tab deck for two browsers. **Zen Deck** is the Zen/Firefox app
(`apps/zen-deck`), **Chrome Deck** is the Chrome app (`apps/chrome-deck`);
both render the shared search UI from `@browser-deck/deck`. Copy below is
the single source for store listings, the GitHub repo description, and
announcements — keep feature claims in step with the app READMEs.

## Names

| Thing           | Name                                                                                                            |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| Repository      | `SanderCokart/browser-deck` (renamed from `Zen-Deck`; links redirect)                                           |
| Family          | Browser Deck                                                                                                    |
| Zen/Firefox app | Zen Deck (package `zen-deck`, releases `vX.Y.Z`)                                                                |
| Chrome app      | Chrome Deck (package `chrome-deck`, releases `chrome-vX.Y.Z`)                                                   |
| Release assets  | `zen-deck-vX.Y.Z-firefox.zip`, `zen-deck-mcp.mjs` (kept for installed installs), `chrome-deck-X.Y.Z-chrome.zip` |
| npm scopes      | `@browser-deck/{core,deck,ui,...}` (unchanged by the rename)                                                    |

Both releases ship their MCP twin attached (`zen-deck-mcp.mjs` / `chrome-deck-mcp.mjs`): one agent can drive the same Deck in either browser.

## Loglines

- **Browser Deck** (family): one tab deck for Zen and Chrome — search every
  tab, pin the pages that matter, and stay focused.
- **Zen Deck**: control surface for Zen Browser: tab search, spaces, timers,
  hosts, and AI agents.
- **Chrome Deck**: Zen Deck's tab deck, rebuilt for Chrome — Deck owns your
  tabs: search them with `Alt+F`, live in them from the side panel, and pin
  pages that unload instead of disappearing.

## Store listing — Chrome Deck (Chrome Web Store)

**Name:** Chrome Deck

**Summary (short description):**

Search every tab, pin pages that unload instead of vanishing, and work in spaces with essentials.

**Detailed description:**

Chrome Deck is a tab deck for Chrome. Press `Alt+F` and search every tab you
have — across every space — by title, URL, or the name you gave it. Press
`Alt+S` for the side panel: essentials on top, pinned pages and folders,
then your normal tabs, with a space bar along the bottom.

- **Pins remember their page.** Close a pin the Deck way (`Ctrl+W`) and it
  unloads instead of disappearing — dimmed in the list, keeping its timers,
  todos and status, at zero memory cost. Open it again and it loads its
  pinned page.
- **Spaces and essentials are yours.** Group tabs into emoji-marked spaces;
  keep up to twelve essentials above every space. New Tab is the search.
- **Timers, todos, tags, status.** Count down on the row (even unloaded),
  repeat on a schedule, fire notifications that open the tab. Tabless todos
  from `@call Sam in 20m`. Traffic-light status colours and colour tags.
- **Issues and requests.** GitHub and GitLab issues, pull and merge
  requests — grouped, branch-aware, labelled, taggable — in their own
  navigator, with `#`, `!` and `@` prefixes to jump straight there.
- **Commands.** Type `>` in the search: `>close * gitlab`, `>timer 20m`,
  `>group Google -- Work`, `>space`, `>dedupe`. The pane shows exactly what
  a command will touch before you run it.
- **Reuse open tabs.** Links from mail, chat or terminals focus the tab you
  already have open instead of piling up duplicates.

Setup takes a minute: bind `Alt+F`, `Alt+S`, `Ctrl+W`, `Alt+T` and `Alt+R`
at `chrome://extensions/shortcuts` (Chrome won't set `Ctrl+W` for you; the
search shows a bar until the keys are bound).

Honest limits: Deck names live in Deck's list, panel and search — Chrome
offers no way to rename its tab strip. The search cannot overlay
`chrome://` pages or the Web Store; a compact toolbar popup stands in
there. Host overrides and AI-agent (MCP) control are Zen Deck-only today.
Nothing leaves your browser; there is no account and no analytics.

Chrome Deck is a fork, through Zen Deck, of Anton Dobrovinskiy's Zen Tab
Search (MIT). Look and interface sounds come from Shu Ding's SPEC-01
hardware kit. MIT licensed.

**Screenshots to upload:** `apps/chrome-deck/docs/screenshots/`
(`chrome-search`, `chrome-sidebar`, `chrome-newtab`, `sidebar`,
`search-popup`, `command-menu`, `timers-from-search`, `display-settings`),
1280px+ crops as the store requires. **Promo video:** the 1600px MP4s in
`apps/chrome-deck/docs/recordings/` (`overlay-open`, `search-typing`,
`command-close`, `sidebar-pick`).

## GitHub repository

**Description:**

Browser Deck — Zen Deck for Zen/Firefox and Chrome Deck for Chrome: one tab-search deck (spaces, pins, timers, todos, issue navigator) for two browsers.

**Topics:** `zen-browser`, `firefox-extension`, `chrome-extension`,
`tab-manager`, `productivity`, `browser-extension`

## Announcement skeletons

Fill `<version>`, `<tagline>` and the GIF/screenshot link from the release
notes (`apps/zen-deck/docs/releases/`, `apps/chrome-deck/docs/releases/`);
the release-announce skill (`.cursor/skills/release-announce`) turns a
shipped Zen Deck release into the full kit. Keep Chrome Deck claims inside
the honest-limits list above.

**X thread (Zen Deck or Chrome Deck):**

> `<App> <version> — <tagline>.`
> One deck, two browsers: the Browser Deck tab search now lives in <Zen/Chrome> too.
> <Highlight 1, with GIF>
> <Highlight 2, with GIF>
> Free and open source (MIT). <link>

**LinkedIn:**

> Zen Deck/Chrome Deck `<version>` is out: `<tagline>`. <Two sentences on the
> headline change and who it helps, with a screenshot.> Browser Deck is the
> monorepo behind both — one shared search UI, two browsers. <link>

**Discord / community:**

> 👋 `<App> <version>` — `<tagline>` is live. Highlights: <bullets>.
> Grab it: <link>. Feedback welcome in <channel>; known limits are listed
> in the release notes.

## What not to claim

- Chrome Deck has no host overrides and no MCP/AI-agent control yet.
- Chrome Deck cannot rename Chrome's tab strip, overlay `chrome://` pages,
  or create a tab that starts unloaded (a returning pin loads briefly).
- Zen Deck cannot be published on AMO (privileged experiment APIs);
  sideloading only. Chrome Deck installs unpacked today; Web Store wording
  changes only once the listing is live.
