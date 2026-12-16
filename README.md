<p align="center">
  <a href="apps/zen-deck/README.md"><img src="apps/zen-deck/icon.png" alt="Zen Deck logo" width="112" height="112" /></a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="apps/chrome-deck/README.md"><img src="apps/chrome-deck/icon.png" alt="Chrome Deck logo" width="112" height="112" /></a>
</p>

<h1 align="center">Browser Deck</h1>

<p align="center">
  <strong>Two of a kind.</strong><br />
  One tab deck, dealt twice: <strong>Zen Deck</strong> for Zen Browser and <strong>Chrome Deck</strong> for Chrome.
</p>

<p align="center">
  <a href="https://github.com/SanderCokart/browser-deck/releases/latest">Get Zen Deck</a>
  ·
  <a href="https://github.com/SanderCokart/browser-deck/releases?q=tag%3Achrome-deck%401&expanded=true">Get Chrome Deck</a>
  ·
  <a href="https://buymeacoffee.com/sandercokart">Buy me a coffee</a>
</p>

Browser Deck is the home of two twin browser extensions. They share one
search UI, so they look and work alike: tab search across every space, `>`
commands, filters, timers, todos, tags, an issue navigator for GitHub and
GitLab, themes, and the clicks and chimes of a piece of hardware. Under that
shared deck, each twin is built for its own browser.

<table>
  <tr>
    <th width="50%">
      <img src="apps/zen-deck/public/icon/48.png" alt="" width="24" height="24" align="center" />
      Zen Deck
    </th>
    <th width="50%">
      <img src="apps/chrome-deck/public/icon/48.png" alt="" width="24" height="24" align="center" />
      Chrome Deck
    </th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="apps/zen-deck/docs/screenshots/dark/search-omnibar.png">
        <img src="apps/zen-deck/docs/screenshots/search-omnibar.png" alt="Zen Deck's omnibar over Zen Browser, with spaces, essentials, tabs, the issue navigator and todos" width="100%" />
      </picture>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="apps/chrome-deck/docs/screenshots/dark/chrome-search.png">
        <img src="apps/chrome-deck/docs/screenshots/chrome-search.png" alt="Chrome Deck's search over a page in Chrome, with spaces, essentials, tabs and the issue navigator" width="100%" />
      </picture>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      A control surface for <a href="https://zen-browser.app/">Zen Browser</a>. It rides Zen's own
      spaces, folders and essentials through Zen's experiment APIs, and adds
      what Zen has no room for: per-tab host overrides, renamed essentials,
      and an MCP bridge for AI agents.
    </td>
    <td width="50%" valign="top">
      Zen's way of working, rebuilt for Chrome. Chrome has no spaces,
      essentials or parked tabs, so Chrome Deck keeps the tab list itself:
      a side panel laid out like Zen's sidebar, pins that remember their
      page, and a Chrome tab only while a Deck tab is loaded. You leave
      Chrome's own tab strip behind and live in Deck's side panel and
      full-window search.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Install:</strong> the <code>zen-deck-vX.Y.Z-firefox.zip</code> from a
      <a href="https://github.com/SanderCokart/browser-deck/releases/latest">Zen Deck release</a>,
      through <code>about:addons</code>. Updates install in place from the extension.<br /><br />
      <a href="apps/zen-deck/README.md"><strong>Read the Zen Deck guide →</strong></a>
    </td>
    <td width="50%" valign="top">
      <strong>Install:</strong> unzip <code>chrome-deck-X.Y.Z-chrome.zip</code> from a
      <a href="https://github.com/SanderCokart/browser-deck/releases?q=tag%3Achrome-deck%401&expanded=true">Chrome Deck release</a>
      and choose <strong>Load unpacked</strong> in <code>chrome://extensions</code>.
      A Chrome Web Store listing is planned.<br /><br />
      <a href="apps/chrome-deck/README.md"><strong>Read the Chrome Deck guide →</strong></a>
    </td>
  </tr>
</table>

## What the twins share, and what each keeps

|                                                                      | Zen Deck | Chrome Deck |
| :------------------------------------------------------------------- | :------: | :---------: |
| Tab search across every space, with spaces and essentials grids      |    ✓     |      ✓      |
| `>` commands (`>close`, `>group`, `>space`, `>dedupe` …) and filters |    ✓     |      ✓      |
| Timers (plain language, repeating), todos, tabless `@` todos         |    ✓     |      ✓      |
| Traffic-light status, tags, quick actions, renaming                  |    ✓     |      ✓      |
| GitHub and GitLab issue navigator with target branches               |    ✓     |      ✓      |
| Themes, gaps, the SPEC-01 interface sounds                           |    ✓     |      ✓      |
| AI agents over MCP (`zen-deck-mcp.mjs` / `chrome-deck-mcp.mjs`)      |    ✓     |      ✓      |
| Zen's native spaces, nested folders and sidebar                      |    ✓     |             |
| Per-tab host overrides                                               |    ✓     |             |
| In-place updates from inside the extension                           |    ✓     |             |
| Deck-owned spaces, essentials and pins that unload instead of close  |          |      ✓      |
| Side-panel tab list, New Tab page as the search                      |          |      ✓      |
| Navigator grouped by issue, **Pin unpinned**, **Open all**           |          |      ✓      |

Features travel both ways. Chrome Deck took the whole deck from Zen Deck.
In return, the port gave the shared deck `>` commands that reach unloaded
tabs, the active-tab picking model and the navigator's section model.

## Releases

Each twin has its own release line in this repository:

| App         | Tags                | Assets                                                |
| :---------- | :------------------ | :---------------------------------------------------- |
| Zen Deck    | `vX.Y.Z`            | `zen-deck-vX.Y.Z-firefox.zip`, `zen-deck-mcp.mjs`     |
| Chrome Deck | `chrome-deck@X.Y.Z` | `chrome-deck-X.Y.Z-chrome.zip`, `chrome-deck-mcp.mjs` |

Chrome Deck is not in the Chrome Web Store yet (it has not been through
review), so its release zip, loaded unpacked, is the way to install it.
GitHub's **Latest** badge always stays on a Zen Deck release.

> **Formerly `SanderCokart/Zen-Deck`.** This repository was renamed to
> `browser-deck` with the 5.7.0 release. GitHub redirects the old address,
> and Zen Deck 5.6.1 and later find updates under either name. On 5.6.0?
> Install the latest Zen Deck release by hand through `about:addons`; your
> settings are kept.

## Repository

A Turborepo + pnpm workspace. Contributor and agent rules are in
[AGENTS.md](AGENTS.md), and each app has its own README and AGENTS.md.

| Path                                                              | What                                                                                         |
| :---------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| [`apps/zen-deck`](apps/zen-deck)                                  | **Zen Deck**: Zen / Firefox extension (MV2), with its MCP server in `mcp/` (port 47652)      |
| [`apps/chrome-deck`](apps/chrome-deck)                            | **Chrome Deck**: Chrome extension (MV3)                                                      |
| [`apps/chrome-mcp`](apps/chrome-mcp)                              | Chrome Deck's standalone MCP server (port 47653)                                             |
| [`packages/deck`](packages/deck)                                  | `@browser-deck/deck`: the search UI both apps render, with its message protocol and settings |
| [`packages/ui`](packages/ui)                                      | `@browser-deck/ui`: the design system (tokens, primitives, hardware CSS, sounds, theme)      |
| [`packages/core`](packages/core)                                  | `@browser-deck/core`: browser-agnostic logic (ranking, web search, URL reuse, debug logging) |
| `packages/{tsconfig,eslint-config,vitest-config,prettier-config}` | Shared tooling configs                                                                       |
| [`packages/screenshot-harness`](packages/screenshot-harness)      | Vite + Playwright plumbing behind the README screenshots                                     |

```bash
pnpm install       # at the root only: one lockfile for every workspace
pnpm check         # typecheck + lint + test, everywhere
pnpm build         # builds both extensions
pnpm dev:zen       # Zen / Firefox dev build
pnpm dev:chrome    # Chrome dev build
pnpm screenshots   # regenerate README screenshots
```

Packages ship source with no build step; the apps' Vite builds compile them.
Dependencies point down (apps → packages), and pnpm does not hoist: a
workspace imports only what its own `package.json` declares. Store copy and
loglines are in [docs/marketing.md](docs/marketing.md).

## Credits and license

Both apps grew from **Anton Dobrovinskiy's**
[Zen Tab Search](https://github.com/AntonDobrovinskiy/Zen-Tab-Search) (MIT).
Their look and interface sounds come from **Shu Ding's**
[SPEC-01](https://github.com/shuding/spec-01) hardware kit.

MIT. See the license in each app: [Zen Deck](apps/zen-deck/LICENSE),
[Chrome Deck](apps/chrome-deck/LICENSE).
