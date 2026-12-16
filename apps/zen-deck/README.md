<p align="center">
  <img src="icon.png" alt="Zen Deck logo" width="128" height="128" />
</p>

<h1 align="center">Zen Deck</h1>

<p align="center">
  <strong>Find any tab, switch spaces, add context, and stay focused in Zen Browser.</strong>
</p>

<p align="center">
  <a href="https://github.com/SanderCokart/Zen-Deck/releases?q=v5&expanded=true">Download</a>
  ·
  <a href="#installation">Install</a>
  ·
  <a href="#features">Features</a>
  ·
  <a href="mcp/README.md">AI agents (MCP)</a>
  ·
  <a href="https://buymeacoffee.com/sandercokart">Buy me a coffee</a>
</p>

Zen Deck is a control surface for [Zen Browser](https://zen-browser.app/): search tabs and spaces, run timers, pin hosts, track issues, and let AI agents drive the same deck.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/search-omnibar.png">
    <img src="docs/screenshots/search-omnibar.png" alt="Zen Deck's omnibar with spaces, essential tabs, folders, the issue navigator and todos" width="100%" />
  </picture>
</p>

Zen Deck has a twin. [Chrome Deck](../chrome-deck/README.md) brings the same deck to Chrome, and the two make up [Browser Deck](../../README.md). They render one shared search UI, and features travel both ways between them: search, commands, timers, todos, tags, the issue navigator, even the MCP servers (`zen_*` tools here, `chrome_*` in Chrome Deck). What Zen Deck keeps for itself rides on Zen's own APIs: native spaces and nested folders, renamed essentials, and per-tab host overrides.

## Contents

- [Installation](#installation)
  - [From a GitHub release (recommended)](#from-a-github-release-recommended)
  - [Build from source](#build-from-source)
- [Features](#features)
  - [Settings](#settings)
  - [Complexity presets](#complexity-presets)
  - [Omnibar](#omnibar)
  - [Commands](#commands)
  - [Filters](#filters)
  - [Tags](#tags)
  - [Quick actions](#quick-actions)
  - [Todos without a tab](#todos-without-a-tab)
  - [Folders](#folders)
  - [Web search](#web-search)
  - [Toolbar button](#toolbar-button)
  - [Status, rename, and the tab menu](#status-rename-and-the-tab-menu)
  - [Pinned URLs](#pinned-urls)
  - [Timers](#timers)
  - [Host overrides](#host-overrides)
  - [Layout and theme](#layout-and-theme)
  - [Gaps](#gaps)
  - [Sound](#sound)
  - [Reuse an open tab for links](#reuse-an-open-tab-for-links)
  - [AI agents (MCP)](#ai-agents-mcp)
- [Important notices](#important-notices)
- [Credits and license](#credits-and-license)
- [Why this cannot be published on AMO](#why-this-cannot-be-published-on-amo)
- [Creating a release](#creating-a-release)
- [Development](#development)
- [Project structure](#project-structure)
- [License](#license)

## Installation

### From a GitHub release (recommended)

1. Download `zen-deck-vX.Y.Z-firefox.zip` from the latest [Zen Deck release](https://github.com/SanderCokart/Zen-Deck/releases?q=v5&expanded=true). Chrome Deck releases (`chrome-deck@X.Y.Z`) live on the same page; skip those. (The repository is being renamed to `SanderCokart/browser-deck`; GitHub redirects the old address.)
2. Open `about:config` in Zen Browser.
3. Set these preferences and restart Zen:

- `extensions.experiments.enabled` = `true`
- `xpinstall.signatures.required` = `false`

4. Open `about:addons`, click the gear icon, and choose **Install Add-on From File…**.
5. Select the downloaded `.zip` (you can also drag it onto the page).

**Updating.** The extension checks GitHub for a newer release every few hours. When there is one, the status bar along the bottom of the omnibar shows _There is a new version available!_. Click it to install the update in place (your settings are kept) or to download the zip and install it the same way as above. Otherwise the status bar shows your version and a **Check for updates** button that asks GitHub straight away.

**Status bar.** Under the search, the omnibar counts your tabs, essential tabs and spaces, plus the GitHub and GitLab issue tabs, todos and running timers once there are any.

![Status bar with tab counts and the check for updates button](docs/screenshots/status-bar.png)

![A newer release in the status bar, with install, download and release notes](docs/screenshots/status-bar-update.png)

**Optional: let AI agents control Zen.** The same release has a `zen-deck-mcp.mjs` asset, the MCP server for Claude, Cursor and other MCP clients. It needs Node.js 20 or newer. See [mcp/README.md](mcp/README.md#install) to download it, turn it on in the settings, and register it with your client.

### Build from source

```bash
pnpm install          # at the repository root (Browser Deck monorepo)
cd apps/zen-deck
pnpm zip
```

The zip is produced by WXT and writes only the Firefox zip, with debug off. `pnpm zip:sources` also writes a sources archive beside it. Install it using the same `about:addons` → gear → **Install Add-on From File…** flow above.

## Features

Change or assign shortcuts in `about:addons` → **Zen Deck** → **Manage Extension Shortcuts** (`Ctrl+Shift+A` opens `about:addons`).

### Settings

Every option in this guide lives in **Display options**. Open it by clicking Zen Deck's toolbar button, or from the ⚙ gear at the right of the search field on the omnibar. It also sits in `about:addons` → **Zen Deck** → **Preferences**. Changes apply as you make them, with no save button.

![The gear beside the search field opens Display options](docs/screenshots/settings-gear.png)

<details>
<summary>The full Display options page</summary>

![Display options page](docs/screenshots/display-settings.png)

</details>

### Complexity presets

The **Complexity** slider at the top of Display options picks how much deck you get. **Simple** is a single Spotlight-style list. **Enhanced** adds timers and row keys. **Pro** adds the todo column and status colours. **Dev** adds the issue navigator, tags and forge labels. Every feature also has its own switch under the slider; change one and the preset reads **Custom**.

<table>
  <tr>
    <th width="50%">Simple</th>
    <th width="50%">Enhanced</th>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/concept-simple.png">
        <img src="docs/screenshots/concept-simple.png" alt="The Simple preset: one list, no grids" width="100%" />
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/concept-enhanced-timers.png">
        <img src="docs/screenshots/concept-enhanced-timers.png" alt="The Enhanced preset with timers and row keys" width="100%" />
      </picture>
    </td>
  </tr>
  <tr>
    <th width="50%">Pro</th>
    <th width="50%">Dev</th>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/concept-pro.png">
        <img src="docs/screenshots/concept-pro.png" alt="The Pro preset with the todo column and status colours" width="100%" />
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/concept-dev.png">
        <img src="docs/screenshots/concept-dev.png" alt="The Dev preset with the issue navigator and tags" width="100%" />
      </picture>
    </td>
  </tr>
</table>

### Omnibar

`Alt+F` opens the omnibar over the whole browser window, in the browser chrome. Here is what you get:

- **Search** titles, URLs, and custom labels across every Zen space.
- **Spaces and essential tabs** sit in grids above the list. Zen folders become their own sections.
- **NOW strip** under the search field shows the tab you are on, with its status, timer, and todo controls. Click the strip to close the search: that tab is already on screen. The keys on the strip keep the search open.
- **The current tab** is ringed and tagged **NOW** wherever it appears, in the tab list and in the issue navigator. When its folder or project is folded, it still peeks out.
- **Tab keys** for close, rename, todo, copy link, timer, and host sit on the right of each row; you choose which ones, and add your own (see [Quick actions](#quick-actions)). They appear when you point at the row, and the timer and host readout steps aside for them.
- **Tooltips** print each key's legend on a small LCD when the pointer rests on it. A cut-off title shows in full the same way.
- **Issues** from GitHub and GitLab open in a navigator beside the tabs, grouped by project, with each request's target branch shown.
- **Todos** sit in a third column as tinted blocks, each with a **Mark as done** button and a **Clear…** dropdown for the whole column.
- **Keyboard:** `Up` and `Down` move one result, `Left` and `Right` jump several, `Enter` activates, `Escape` closes, and `Tab` moves between the tab list and the issue navigator.
- **Prefixes:** `#` lists issues, `!` lists merge and pull requests, and `@` jumps to todos. Type as usual to filter; `Shift+Enter` on an `@` query adds a custom todo (see [Todos without a tab](#todos-without-a-tab)). `status:`, `is:`, `space:`, `in:`, `timer:` and `tag:` narrow the list (see [Filters](#filters)). `>` starts a command (see [Commands](#commands)).
- **Web:** `Shift+Enter` opens what you typed as a site, or searches the web for it, unless the query starts with `@` or `>`. See [Web search](#web-search).

> **Note:** the browser chrome is the browser's own interface around the page, such as the toolbars, sidebar and tab strip. It is not Google Chrome. Zen is built on Firefox, so this is the Firefox-style chrome you already know.

<details>
<summary>Why the omnibar lives in the browser chrome</summary>

The omnibar is hosted by the browser window rather than drawn on top of the page. Search therefore works on any page, including pages that have no content the extension can draw over, such as Zen's built-in pages.

</details>

<p align="center">
  <img src="docs/gifs/search-omnibar.gif" alt="The omnibar opening over the browser window" width="100%" />
</p>

Type to filter. **Show issues only in the Issue Navigator** and **Show merge requests or pull requests only in the Issue Navigator** keep those tabs in the middle column and drop them out of the tab list, independently.

![Filtering the omnibar to GitLab issues and merge requests](docs/screenshots/search-query.png)

The navigator's sort cycles number and recency in both directions. Its organize button files issue and request tabs into Zen folders, either in the order the list shows them or grouped with the issue they belong to.

|                          Sorting the navigator                           |                       Organizing issue tabs into folders                       |
| :----------------------------------------------------------------------: | :----------------------------------------------------------------------------: |
| ![Sorting the navigator by number and recency](docs/gifs/issue-sort.gif) | ![Filing issue and request tabs into Zen folders](docs/gifs/organize-tabs.gif) |

### Commands

Type `>` at the start of the query, or after a filter. The names appear under Search, each with a line saying what it does. `Shift+Enter` runs the command; `Enter` still opens the highlighted tab.

What you typed is the filter, and the highlighted row is the target. `>close` unloads the selected tab. Add `*` for every tab still in the list: `>close * search`. A comma adds another word to match: `>close * gitlab, docs`. Once the command has a name, the line under Search says what will happen, such as _This will close every tab that contains search._

| Command             | What it does                                                                                                                         |
| :------------------ | :----------------------------------------------------------------------------------------------------------------------------------- |
| `>close`            | Unload the tab. It stays in the list, parked. Zen's hidden empty tab takes the selection.                                            |
| `>delete`           | Remove the tab.                                                                                                                      |
| `>todo` / `>done`   | Mark the tab as a todo, or clear that todo.                                                                                          |
| `>timer`            | Set a timer on the tab: `>timer 20m`, `>timer every 25 minutes`.                                                                     |
| `>alarm`            | A timer with no tab: `>alarm stretch in 20m`. It sits in the timers dock.                                                            |
| `>open`             | Switch to the tab.                                                                                                                   |
| `>group`            | Put the tabs in a folder. `>group Google -- Work` keeps Google and names the folder Work. Without `--`, the name is also the filter. |
| `>space`            | Move the tabs to a space, with the same `--` destination as group.                                                                   |
| `>reload`           | Reload the tab.                                                                                                                      |
| `>fold` / `>unfold` | Collapse or expand folders in the list.                                                                                              |
| `>clear-todos`      | Clear every todo, including ones with no tab.                                                                                        |
| `>dedupe`           | Delete extra copies of the same page, keeping one.                                                                                   |

Open, close, delete, group and space leave essential tabs alone. While you type close, delete, group, space or dedupe, the Tabs pane becomes **To close**, **To delete**, **To group · dest** or **To move · dest**, a flat list of what the command will touch. Issue and request tabs show there too, so `>close * 346323` reaches a merge request.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/command-close-all.png">
    <img src="docs/screenshots/command-close-all.png" alt="Closing every tab that contains search" width="100%" />
  </picture>
</p>

|                  `>close`, then `* search`                   |                             The command list                             |
| :----------------------------------------------------------: | :----------------------------------------------------------------------: |
| ![Typing >close, then * search](docs/gifs/command-close.gif) | ![The > command list under the search field](docs/gifs/command-menu.gif) |

### Filters

These terms narrow tabs, and issues when the navigator is on. They complete from a dropdown, stack with ordinary search words, and a comma adds another word to match.

| Term      | Example            | Keeps                                                                           |
| :-------- | :----------------- | :------------------------------------------------------------------------------ |
| `status:` | `status:red`       | Red, orange, green, or `none` for no light                                      |
| `is:`     | `is:todo`          | `essential`, `pinned`, `todo` or `timer`; repeat `is:` to require more than one |
| `space:`  | `space:Work`       | Tabs in that space                                                              |
| `in:`     | `in:Search`        | Tabs in that folder                                                             |
| `timer:`  | `timer:on`         | `on` has a timer, `off` does not                                                |
| `tag:`    | `tag:Bug,"my tag"` | Issues that have every named tag                                                |
| `-`       | `-beta`            | Hides titles that contain that word                                             |

|                   Completing a filter                    |                        Hiding a word with `-`                        |
| :------------------------------------------------------: | :------------------------------------------------------------------: |
| ![Completing status:green](docs/gifs/query-operator.gif) | ![Excluding titles that contain a word](docs/gifs/query-exclude.gif) |

### Tags

Name tags and pick their colours in Settings (they are backed up with your settings). Issue and request rows show their tags as chips under the title. The tag key, the fifth key on those rows, adds or removes one. Right-click an issue for quick tags: your starred tags, or every tag when none are starred, plus a field that finds a tag or creates it. Right-click a chip to add its name to the query. Tags are on in the **Dev** preset, the one that has the issue navigator; without it there are no rows to tag.

|                                                                                           Tag chips on an issue                                                                                            |                `tag:` in the search                 |
| :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/issue-tags.png"><img src="docs/screenshots/issue-tags.png" alt="An issue row with tag chips" width="100%" /></picture> | ![Filtering issues by tag](docs/gifs/tag-query.gif) |

### Quick actions

Settings → **Quick actions** decides which keys sit on a tab row. Turn off the built-in keys you do not use (To-do, Copy link, Timer, Status, Tags; Reload starts off). Add your own keys: a timer of a set length, such as 25 minutes, or a tag toggle, each with an icon, a name and a tooltip you choose.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/quick-actions.png">
    <img src="docs/screenshots/quick-actions.png" alt="A tab row's quick-action keys" width="720" />
  </picture>
</p>

### Todos without a tab

Besides marking a tab as todo, type `@` then a sentence and press `Shift+Enter`: `@call Sam in 20m`. The time in the sentence becomes a timer, which can repeat (`@stretch every 30m`). These todos sit under the tab todos in the todo column. Drag to reorder, `Enter` to rename. They survive restarts, are backed up with your settings, and their timers fire even when the omnibar is closed.

|                     A todo with a timer, from one sentence                     |                      Dragging to reorder                      |
| :----------------------------------------------------------------------------: | :-----------------------------------------------------------: |
| ![Typing @call Sam in 20m and pressing Shift+Enter](docs/gifs/custom-todo.gif) | ![Dragging a todo to a new place](docs/gifs/todo-reorder.gif) |

### Folders

Click a folder's header to fold it, and the folder eases open or shut again. Folders can be nested, and each subfolder folds on its own.

<p align="center">
  <img src="docs/gifs/folder-groups.gif" alt="Nested folders folding and unfolding" width="720" />
</p>

The Tabs and Issues and requests headers each have a **Collapse all** button in the middle of the rule. It turns into **Expand all** once every group in that column is folded, so one click folds or opens the whole column.

A folded folder still shows its current tab, in the folder where that tab lives, so you always see where you are. Its other tabs stay hidden until you open the folder again. While you type a query, every match shows, even inside folded folders.

In a tab's context menu, **Move to folder** lists every folder as `Space · Parent / Folder`, parents first, and highlights the folder the tab is in. **Remove from folder** takes the tab out of its folder.

<table>
  <tr>
    <th width="50%">Collapse all, with the current tab still showing</th>
    <th width="50%">Move to folder</th>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/collapse-all.png">
        <img src="docs/screenshots/collapse-all.png" alt="Tabs and issues collapsed, with the current PR still showing in its folder" width="100%" />
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/tab-move-to-folder.png">
        <img src="docs/screenshots/tab-move-to-folder.png" alt="Move to folder menu listing spaces and nested folders" width="100%" />
      </picture>
    </td>
  </tr>
</table>

### Web search

The engine sits at the left end of the search field. Click it to pick Google, DuckDuckGo, Bing, Brave, Kagi, Startpage, or Ecosia; the choice is remembered.

`Shift+Enter` takes whatever is in the field to the web, in a new tab, except when the query starts with `@` (that adds a todo):

- **A site** opens directly: `github.com/zen-browser`, `localhost:3000`, or an IP address.
- **Anything else** is searched with your engine. Start the query with `?` to search for something that looks like a site.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/web-search.png">
    <img src="docs/screenshots/web-search.png" alt="The search engine menu at the left of the search field" width="720" />
  </picture>
</p>

### Toolbar button

Clicking Zen Deck's toolbar button opens **Display options** in its own window. Use `Alt+F` to open the omnibar.

### Status, rename, and the tab menu

Right-click a tab to open its context menu. All of the extension's extra features are gathered there, and some of Zen's own browser features are built into it too:

- **Close tab**, **Rename**, **Copy link**, and **Move to folder** or **Remove from folder**
- The pinned URL actions for pinned and essential tabs
- A status row
- **Mark as todo**, **Timer**, and **Host overrides**

The right-click opens this menu and nothing else, so Zen's own menu does not appear underneath it. `Alt+R` auto-labels GitLab and GitHub issues and MRs/PRs, or opens Zen's Change Label editor on other pages.

The status is a traffic light you set per tab: red, orange, and green dots, plus a forbidden sign for no status. It tints the tab's row in every column. The colours are blank canvas: what they mean is entirely up to you.

|                        Context menu                        |                            Status                             |
| :--------------------------------------------------------: | :-----------------------------------------------------------: |
| ![Tab context menu](docs/screenshots/tab-context-menu.png) | ![Traffic-light status menu](docs/screenshots/tab-status.png) |

![Rename dialog on a result](docs/screenshots/rename-tab.png)

#### Renaming essential tabs

Zen does not offer a way to rename essential tabs, but Zen Deck does. Rename one from its tile and the extension keeps that name itself. It shows on the tile, and search matches it too, so `inbox` finds the essential you named Inbox even though its page is titled Mail. You can find an essential tab by its URL, by the page title from the browser, or by your custom name. The name lives only in the extension's views; Zen's own sidebar keeps the page title.

![Renaming the Mail essential tab to Inbox](docs/screenshots/rename-essential.png)

### Pinned URLs

A pinned tab and an essential tab each keep a stored address in Zen. Their context menu has two actions:

- **Edit pinned URL** opens a dialog with the address. Enter a web address and press **Save**. Anything else is refused with a message.
- **Replace pinned URL with current** stores the address the tab is showing now.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/pinned-url.png">
    <img src="docs/screenshots/pinned-url.png" alt="Edit pinned URL dialog over the omnibar" width="720" />
  </picture>
</p>

### Timers

`Alt+T` sets a timer on the current tab. The clock on a result and **Timer** in the tab menu open the same controls. Running timers show a countdown on the row. A timer can repeat: `every 25 minutes` or `every weekday at 9am` in the **When** field starts it again each time it ends, and a circling-arrow icon beside the countdown marks it. The timers dock sits at the bottom of the omnibar. It shows the soonest running timer as a large LCD readout, with quiet **Edit** and **Clear** on that readout, and up to two upcoming timers listed beneath it, each with **Edit** and **Clear** buttons. Countdowns that run longer than an hour read as days, hours and minutes. The to-dos column above it takes the remaining height and scrolls when it runs long.

The ⏱ button beside the search field, with a badge counting the running timers, opens the **Active timers** list with all of them. From there you can jump to a tab, edit a timer, or clear them all. While the list is open the button becomes ✕.

<p align="center">
  <img src="docs/screenshots/timers-button.png" alt="The active timers button beside the search field" width="240" />
</p>

<p align="center">
  <img src="docs/gifs/timers-from-search.gif" alt="Opening the active timers list from the search field" width="720" />
</p>

Timers survive a restart, including on tabs in a space you haven't opened yet. When one finishes you get a notification, and clicking it switches to the tab. If the tab was closed, the notice says so, and clicking it searches for the tab by name instead.

Besides the presets, the **When** field reads plain language. It has the keyboard as soon as the timer controls open; the search field stays inactive until you go back. Type a duration like `45m`, `2h`, or `1d 30m`, or a moment like `tomorrow at 9am`, `friday at 5pm`, or `next monday`. **Ends at** fills in as you type, so you can check the result before pressing **Set**, or pick the date and time there directly.

<p align="center">
  <img src="docs/screenshots/timer-natural-language.png" alt="Typing friday at 5pm fills in the end time" width="560" />
</p>

<table>
  <tr>
    <th width="50%">Active timers</th>
    <th width="50%">Create or edit a timer</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/timers-from-search.png" alt="Active timers list" width="100%" /></td>
    <td width="50%"><img src="docs/screenshots/timer-form.png" alt="Timer form with presets and a plain-language field" width="100%" /></td>
  </tr>
</table>

### Host overrides

Pin a tab’s hostnames to a fixed IP, like a per-tab hosts file. Open the editor from the ⇄ button beside the search field, from **Host overrides** in a result's menu, or by right-clicking any page: Zen's own context menu has **Host overrides** → **Manage host overrides…**, plus **Turn all off** to switch off every override for that tab.

<p align="center">
  <img src="docs/screenshots/host-overrides-browser-menu.png" alt="Host overrides in Zen's page context menu" width="400" />
</p>

<p align="center">
  <img src="docs/screenshots/host-popup.png" alt="Host overrides for a staging tab" width="560" />
</p>

### Layout and theme

The **Theme** module picks **System**, **Light**, or **Dark**. System follows the browser's colour scheme. Accent, frame, panels, and text start on **AUTO**, which takes each colour from the theme, so light and dark keep a fitting palette until you pick your own.

**Background opacity** is a slider from 0% to 100%, in 5% steps, and it starts at 80%. It fades the panels so the page behind the omnibar shows through. Text, keys, and the timer readout stay solid. The options page is not affected.

The interface uses IBM Plex Mono and Inter, bundled with the extension, so the overlay looks the same on every machine.

**Transition** picks how the omnibar arrives: **Fade** (the default), from the **Top**, **Bottom**, **Left** or **Right**, **Zoom**, or **None**, with a duration slider beside it.

<table>
  <tr>
    <td width="33%"><img src="docs/gifs/transition-fade.gif" alt="Fade" width="100%" /><p align="center">Fade</p></td>
    <td width="33%"><img src="docs/gifs/transition-top.gif" alt="From the top" width="100%" /><p align="center">Top</p></td>
    <td width="33%"><img src="docs/gifs/transition-zoom.gif" alt="Zoom" width="100%" /><p align="center">Zoom</p></td>
  </tr>
</table>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/background-opacity-settings.png">
    <img src="docs/screenshots/background-opacity-settings.png" alt="Theme module with System, Light and Dark, the auto colours and the background opacity dial" width="720" />
  </picture>
</p>

Hide the spaces grid, the essential-tabs grid, or both; hidden ones still turn up as soon as you search. **Truncate** shortens long tab and issue titles by default. Switch it off to wrap the full title onto several lines. Font size, density, and the gap sliders reshape the omnibar, and the omnibar keeps its size whatever the page zoom. On the omnibar, **Ctrl + mouse wheel** changes the font size one pixel per notch, the same as the Font size slider. Accent, frame, panels, and text each have their own reset.

The four colour keys start on AUTO. Light and dark each keep their own palette until you pick a colour:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/theme-colors.png">
    <img src="docs/screenshots/theme-colors.png" alt="Accent, frame, panels and text colour keys on AUTO" width="560" />
  </picture>
</p>

|                                         Hidden grids                                         |                                   Wrapping titles                                   |
| :------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------: |
| ![Omnibar without spaces or essential tabs](docs/screenshots/hide-spaces-and-essentials.png) | ![Long titles wrapping onto several lines](docs/screenshots/display-truncation.png) |

**Custom colors** tint the hardware tokens: the red accent, the chassis frame, the cards, and the ink. Pick a colour for each and the omnibar uses it in both light and dark. Each colour has a reset that returns it to AUTO. The example is a warm dark palette, bronze on brown, with the text left on AUTO.

|                                           Color keys                                           |                          On the omnibar                           |
| :--------------------------------------------------------------------------------------------: | :---------------------------------------------------------------: |
| ![Accent, frame and panels set to a kiln palette](docs/screenshots/custom-colors-settings.png) | ![Omnibar with themed panel colors](docs/gifs/display-colors.gif) |

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/spacing-size-and-zoom.png">
    <img src="docs/screenshots/spacing-size-and-zoom.png" alt="Omnibar with a larger font size and density" width="720" />
  </picture>
</p>

### Gaps

The **Gaps** module has a slider for each kind of neighbour: spaces, essentials, tabs, sections, folders, issues and requests, and todos. The **Padding to gap ratio** dial decides how each of those amounts is spent. At 1 it is split evenly; turn it down and the space becomes gap between the elements, turn it up and it becomes padding inside them, so rows get roomier without drifting apart.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/gap-settings.png">
    <img src="docs/screenshots/gap-settings.png" alt="The Gaps module with a slider per neighbour and the ratio dial" width="720" />
  </picture>
</p>

|                       Ratio 0: all gap                        |                       Ratio 4: mostly padding                       |
| :-----------------------------------------------------------: | :-----------------------------------------------------------------: |
| ![Rows separated by gaps](docs/screenshots/gap-ratio-gap.png) | ![Rows with taller padding](docs/screenshots/gap-ratio-padding.png) |

### Sound

**Interface sounds** are on by default. Key clicks, latches, and chimes play while you search, rename a tab, edit a pinned URL, set todos, and set timers. The **Volume** dial sets the level. The **Click**, **Tick**, and **Chime** buttons play each voice so you can hear it before you use it. The switch turns every sound off.

The sounds come from the hardware kit in [SPEC-01](https://github.com/shuding/spec-01). Click around the UI and listen to them: they are Shu Ding's work, and we cannot commend him enough. See [Credits and license](#credits-and-license).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/sound-settings.png">
    <img src="docs/screenshots/sound-settings.png" alt="Sound module with the volume dial, the interface sounds switch and test buttons" width="560" />
  </picture>
</p>

### Reuse an open tab for links

When another app opens a link in Zen (a mail client, Slack, a terminal), or you click a link on a page that opens in a new tab, Zen normally opens a new tab every time. Turn on **Reuse an open tab** under **External links** in Display options, and Zen switches to a tab that already has that address instead, across spaces, so the same page does not pile up in duplicates. Middle-clicks and Ctrl/Shift-clicks on page links still open a second copy, so you can still ask for one on purpose.

**For example:**

1. A developer messages you on Slack with a link to a merge request.
2. You already have that merge request open, either as a pinned tab or as an ordinary tab.
3. You click the link. Zen switches to your existing tab instead of opening a second copy.

![External links setting](docs/screenshots/external-links-settings.png)

### AI agents (MCP)

Claude, Cursor, and other MCP clients can list tabs and folders, apply a tree patch to create/rename/move spaces, folders and tabs (and set a tab's host overrides), close and delete, reorder tabs, set colors, timers and todos (including tabless custom todos), edit a pinned tab's restore URL, and label GitHub and GitLab tabs. Turn the bridge on in Display options, then follow [mcp/README.md](mcp/README.md). It only listens on this computer and only accepts the token from your settings. For an agent on another machine, see [Remote agents over SSH](mcp/README.md#remote-agents-over-ssh).

Chrome Deck has the twin of this server: [`chrome-mcp`](../chrome-mcp/README.md) (port 47653, attached to Chrome Deck releases as `chrome-deck-mcp.mjs`) drives the same deck in Chrome. One agent can register both and work in either browser.

![AI agents (MCP) setting](docs/screenshots/mcp-settings.png)

## Important notices

- This extension is exclusive to Zen Browser and relies on Zen's internal workspace and tab APIs.
- It uses privileged `experiment_apis`, so it cannot be published on addons.mozilla.org (AMO) and must be installed from a zip file.
- `extensions.experiments.enabled` must be `true` for Zen's extension APIs to be available.
- `xpinstall.signatures.required` must be `false` to install the unsigned zip.

## Credits and license

Zen Deck stands on two pieces of work we could not have done without:

- **Anton Dobrovinskiy** — Zen Deck is a fork of [Zen Tab Search](https://github.com/AntonDobrovinskiy/Zen-Tab-Search) (MIT). Anton retains copyright as per that license. The git history here was rewritten.
- **Shu Ding** ([@shuding](https://github.com/shuding)) — [SPEC-01](https://github.com/shuding/spec-01) is the hardware kit behind the look and the interface sounds ([live demo](https://spec-01.vercel.app)). The keys, wells, LCD, and the clicks, latches, and chimes are his design.

See [LICENSE](LICENSE) for the full MIT license text.

If Zen Deck is useful to you, you can [buy me a coffee](https://buymeacoffee.com/sandercokart) to support its development.

## Why this cannot be published on AMO

Mozilla intentionally blocks extensions that declare `experiment_apis` (privileged Experiment APIs) from being submitted to addons.mozilla.org, so this repository does not maintain an AMO signing flow. End users still need `extensions.experiments.enabled` set to `true` for the Zen-specific APIs (`browser.zenTabs`) to be available, and `xpinstall.signatures.required` set to `false` to install the unsigned zip.

The only supported distribution method for this extension is sideloading a zip (or XPI) as described above.

## Creating a release

Releases are published as GitHub release zips from this monorepo, tagged `vX.Y.Z` (Chrome Deck's tags are `chrome-deck@X.Y.Z`, so the two never collide). Zen Deck is planned to move to the same style, `zen-deck@X.Y.Z`, once a release's updater accepts both; see the Releases section of the root `AGENTS.md`. Run the script from `apps/zen-deck`. It bumps the package version, commits the version files, tags the commit, builds the extension zip and the MCP server bundle, creates a GitHub release, and attaches both.

```bash
pnpm release patch --message "Maintenance release"
pnpm release minor --title "Dial in the deck" --notes-file ./RELEASE.md
pnpm release patch --generate-notes
pnpm release major --title "A new feel for Zen" --canary --notes-file ./RELEASE.md
pnpm release patch --dry-run --generate-notes
```

Use `patch`/`bump`, `minor`, `major`, or an exact `x.y.z` version. Minor and major (`x.y.0`) need `--title`, which becomes the GitHub title `Zen Deck x.y.0 — …`. Patches stay `vX.Y.Z`. Release notes can be supplied with `--message`, loaded with `--notes-file`, or generated from commits since the latest tag with `--generate-notes`. Add `--canary` to publish that tag as a GitHub prerelease, so it is not marked Latest. The script requires a clean working tree and an authenticated GitHub CLI session (`gh auth login`) before it starts.

Release checklist:

1. Start from `main` with `git status` clean (the whole repository, not just this app).
2. Confirm GitHub CLI auth with `gh auth status`.
3. Preview the release with `pnpm release patch --dry-run --generate-notes`.
4. Run the release command, for example `pnpm release patch --generate-notes`.
5. Confirm the GitHub release contains both assets: `zen-deck-<version>-firefox.zip` and `zen-deck-mcp.mjs`.

If a release fails, follow the recovery instructions printed by the script before retrying.

## Development

Install once at the root of the Browser Deck monorepo (this app is
`apps/zen-deck`), then start the dev build:

```bash
pnpm install          # at the repository root
cd apps/zen-deck
pnpm dev          # or `pnpm dev:zen` from the root
```

While the dev server is running, WXT rebuilds and reloads the extension on file changes.

README stills come from a mocked UI harness, not from Zen itself. Generate them with:

```bash
pnpm screenshots
```

That writes PNGs to `docs/screenshots/`, and the dark-theme captures to `docs/screenshots/dark/`. The README shows the dark captures to readers who use a dark colour scheme. `pnpm screenshots:dev` serves the harness at `http://127.0.0.1:4177/screenshots/index.html?scene=search-omnibar` so you can inspect a scene before capturing it.

Load in Zen Browser:

1. Open `about:debugging`
2. Click **This Firefox**
3. **Load Temporary Add-on…**
4. Select `manifest.json` from `.output/firefox-mv2/`

Run quality checks:

```bash
pnpm lint
pnpm format
pnpm test
pnpm lint:web-ext
```

Pre-commit hooks run through Husky (installed at the repository root) and lint-staged, which uses this app's `lint-staged` block for its files. They format staged JSON, Markdown, and CSS files, run ESLint fixes for staged JavaScript/TypeScript files, and run the `web-ext` lint wrapper when extension files change. The wrapper allows the known privileged `experiment_apis` finding because this project is distributed as a sideload-only Zen Browser zip.

## Project structure

Zen Deck is `apps/zen-deck` in the Browser Deck monorepo. The search UI it shares with Chrome Deck is `@browser-deck/deck` (`packages/deck`), the design system is `@browser-deck/ui`, and shared tooling lives in `packages/` too; see the [root README](../../README.md).

```
entrypoints/          WXT entry points (background, content script, options)
app/                  Background wiring that spans features
features/             search, timers, todos, status, tags, actions, forge, settings, zen, bridge, hosts, intercept, updates
shared/               Wire protocol, types, logging, styles
mcp/                  MCP server that lets AI agents drive Zen through the extension
public/experiment/    Privileged Experiment API (zenTabs) — required for cross-space Zen support
public/icon/          Extension icons
scripts/              Build and release helpers
docs/screenshots/     Feature stills used above, generated by `pnpm screenshots`
docs/gifs/            Feature recordings used above, generated by `node scripts/record-gif.mjs`
screenshots/          Mocked UI harness (scenes, mock, demo data); plumbing from @browser-deck/screenshot-harness
```

## License

MIT — see [LICENSE](LICENSE). The original author (Anton Dobrovinskiy) retains copyright as per the MIT terms.
