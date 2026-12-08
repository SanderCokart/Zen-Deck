# Handoff

Recap for the next agent. Updated at the end of every push (see root `AGENTS.md`).

## Docs

Each AGENTS.md maps only its own folder: `packages/deck/AGENTS.md` for the
shared search UI, the app guides for app code (rows spanning both stay in the app).

## Where things stand (branch `feature/monorepo`)

- Turborepo + pnpm 12 (`pnpm check` at the root runs typecheck, lint, tests for all).
- `apps/zen-deck`: the shipping Firefox/Zen extension. Its build output was
  verified identical to `main` after every move (only diff: an unused `.italic`
  CSS rule Tailwind used to pick up from `.cursor` docs).
- `packages/deck`: Zen Deck's search UI (`SearchApp`) and its whole import
  closure (187 files), moved verbatim. Both apps render it.
- `apps/chrome-deck`: Chrome MV3 port running that same `SearchApp` in the
  Simple preset.

## Chrome Deck, what works

- **Alt+F** injects `overlay.content.ts`: a closed shadow root holding a
  full-viewport iframe of `popup.html?overlay`, which renders `SearchApp`
  (layout `overlay`). Esc/close posts `chrome-deck:close` to the parent.
  On chrome://, New Tab and the Web Store it falls back to the toolbar popup
  (layout `popup`, 800×600 max).
- **Message protocol**: `features/deck/background/message-router.ts` answers the
  Deck protocol with `chrome.tabs`. Implemented: snapshot, switch, close (pin
  aware), reload, sleep, openUrl, zoom, update/bridge stubs. Everything else
  returns an error — add handlers there as Simple → Enhanced features land.
- **Simple preset forced** at each service-worker start, and the first-run
  complexity card is skipped (`simple-preset.ts`). Settings UI comes later.
- **New Tab** override forwards to the engine picked in the search
  (`displaySettings.searchEngine`). It cannot be switched off except by
  disabling the extension.
- **Zen pins**: every Chrome-pinned tab is a Zen pin. `syncPins()` reconciles
  stored pins with `tabs.query({ pinned: true })` at every start;
  `tabs.onUpdated` `pinned` adds/drops them. Ctrl+W (user binds
  `close-or-unload` at chrome://extensions/shortcuts): pin off its URL → back to
  the pinned URL; pin on its URL → activate neighbour, then discard. A closed
  pin respawns unloaded. Context menu: Reset to / Set current as / Edit
  (`window.prompt` via `scripting`, so not on chrome:// pages) pinned URL.

## Not verified / known gaps

- The latest Chrome changes (overlay full height, two-step Ctrl+W, pin sync,
  pin menu) were built and type/lint-checked but not yet tried in Chrome by an agent.
- The full-viewport overlay frame covers the page; zoomed pages rely on
  `getTabZoom` compensation in `SearchApp`.
- WXT adds `<all_urls>` host permission for the web-accessible popup; remove it
  if possible before publishing.
- Releases: only Zen Deck releases. Give apps their own tag prefixes before a
  Chrome release, or Zen's updater will see Chrome releases.

## Next

- Chrome Deck: Enhanced-preset features (copy link, timers, context menu,
  folders) need their messages in the Chrome router.
- Chrome Deck settings page (complexity, theme) — then drop the forced preset.
- Consider bookmarks as durable pin storage (idea from earlier discussion).
