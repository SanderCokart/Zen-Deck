# Chrome Deck trim

> **Superseded (2026-12-11)** by `.agents/deck-state-plan.md`: Deck owns the
> tab list again, in the side panel. Kept for history.

Wishes for cutting Chrome Deck down to a **developer companion**. Side panel + New Tab confirmed. Deck-owned tab store (`deck-tabs/`) is
stripped; Chrome's tabs are the source of truth. Zen Deck stays the full
product.

Related: `.agents/chrome-extension-apis.md` (what Chrome will and will not
allow). Custom tab work on `feature/custom-system` is **abandoned** as a
product direction, even though the code is still on the branch.

## Product

Chrome Deck is for people who already live in GitHub/GitLab issues, merge
requests, and todos. It is not a tab manager and it is not a Zen clone on
Chrome.

Chrome owns the tab strip. Deck does not fight it: no Deck-owned tab tree, no
fake spaces, no folders as a Chrome-strip replacement, no consumer “replace
the strip” features.

## Keep (Chrome)

- **Issues / requests** (Forge scrape, overlay names, target branch).
- **Todos** (per-tab and custom).
- **Timers** that help that work.
- **Theming** inside Deck UI.
- **Useful settings** (search engine, complexity, wipe, flags that still
  apply).
- **Alt+F overlay** as a command on pages that allow scripts.
- **Toolbar popup** (800×600) where the overlay cannot run (`chrome://`, Web
  Store). After the side-panel experiment, the toolbar icon may open the panel
  instead; the popup stays the fallback.

## Drop (Chrome)

- Deck-owned tab identity (`deckTabStore`, ghosts, Deck pin vs Chrome pin).
- Folders / tab-group mapping as a product.
- Spaces, essentials, parked windows.
- Anything whose job is to **look like** a tab strip (vertical tabs in our
  tree, pin badges on our list, reorder fighting Chrome’s order).
- Transfer and custom-plan items that assume Chrome tab groups or
  window-as-space.

A live `tabs.query` list as a **picker** (jump to an issue tab) is allowed in
the side panel. That list is Chrome’s tabs, not a second source of truth.

## Surfaces (evaluate, then pick)

| Surface               | Status                                                                     | Role after trim                                                          |
| --------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **Side panel**        | Probe in `apps/chrome-deck/entrypoints/sidepanel/`                         | Likely **primary** home: issues, requests, todos, stays open across tabs |
| **New Tab override**  | `SearchApp` `layout="newtab"`; Alt+F does not open the toolbar popup on it | Keep: this is the full-screen search when there is no page to overlay    |
| Toolbar popup 800×600 | Known                                                                      | Fallback / or drop if the panel replaces it                              |
| Page overlay          | Known; needs a page DOM                                                    | Optional full-page search; never on `chrome://`                          |
| Omnibox               | Unused; explain-only until asked                                           | Optional keyword later                                                   |
| Context menu          | Known                                                                      | “Open Deck”, maybe add-todo                                              |
| DevTools panel        | Unused, known                                                              | Optional later                                                           |
| Commands              | Known                                                                      | Open panel / overlay; drop Ctrl+W as a product                           |

One of New Tab / History / Bookmarks may be overridden. Do not steal History
or Bookmarks.

## Experiment (this pass)

1. **Side panel is the product surface** for issues, requests, todos, and
   timers (`SearchApp` `layout="sidepanel"`). It stays open when a row is
   activated. Forge scrape and target-branch detection are the existing
   background services.
2. New Tab still the probe page; next it should mount the same SearchApp as
   Alt+F (popup/overlay). Not this pass.
3. No omnibox, no DevTools panel, no product trim of the overlay yet.

## After confirmation

`deck-tabs/` is gone. Snapshot is `tabs.query`. Overlay folder/pin chrome is
off (`CHROME_SEARCH_INTERACTION`). Leave Zen and `@browser-deck/deck`
tab-tree affordances in place.
