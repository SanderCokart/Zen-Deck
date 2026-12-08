# Chrome Deck — custom tab system

Checklist for replacing Chrome’s tab strip as the source of truth with a
**Deck-owned tab model** persisted in `storage.local`, with optional bookmark
export for cross-device recovery. Zen Deck behaviour (pin + folder together,
drag reorder, essentials-like semantics) becomes possible because Chrome’s
pinned-tab and tab-group rules no longer gate the UI.

Work **one unchecked item**, then check it off. Do not start the next item in
the same change. Skip a box only by marking it `[x]` and writing **Chrome:**
on the line under it.

## Session

1. Read `apps/chrome-deck/AGENTS.md`, `apps/chrome-deck/README.md`, and this file.
2. Confirm you are on branch `feature/custom-system` (or a child of it).
3. Take the first unchecked item whose **Blocked by** boxes are already `[x]`.
4. Implement only that item. Keep browser-specific code in `apps/chrome-deck`;
   move pure models to `packages/deck` only when both apps need the same logic.
5. `pnpm check` in `apps/chrome-deck`; if `packages/` changed, `pnpm check` at
   the repo root.
6. Mark the item `[x]`. Add a one-line **Chrome:** note when behaviour differs
   from Zen.
7. Point `.agents/handoff.md` **Next** at the next unchecked item here (not
   `.agents/chrome-deck-transfer.md` while this track is active).
8. Commit that item.

The legacy port checklist (`.agents/chrome-deck-transfer.md`) stays for Zen
parity items that do not depend on native Chrome tabs (timers, forge, settings).
**Pause** transfer items that assume tab groups, window-as-space, or Chrome
pinned tabs as the folder/pin model until the matching phase here is done.

## Why

Chrome blocks or fights several Zen behaviours:

- Pinned tabs cannot be placed in tab groups.
- Tab group IDs are session-scoped; bookmark-bar “saved groups” are not a
  restore API.
- `tabs.discard`, active-tab rules, and MV3 sleep make “mirror the strip” fragile.
- Cross-window “spaces” via hidden windows destroyed groups.

Deck will keep a **stable tab identity** (UUID), display order, folder membership,
and Deck pin state. A row may link to a live `chrome.tabs.Tab` when that page is
open; closing in Chrome updates or clears the link without losing Deck state.
Opening from Deck creates or focuses the browser tab.

**Cross-device:** `chrome.storage.sync` is size-limited and not ideal for full
session trees. Phase 4 adds optional sync via a **Chrome Deck** bookmark folder
(tree mirrors folders + URLs + metadata exports).

## Concepts

| Deck         | Meaning                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------ |
| `DeckTab`    | Stable id, url, title, favicon hint, `deckPinned`, `folderId`, sort index, optional `browserTabId` when live       |
| `DeckFolder` | Stable id, name, parent id (nested allowed in Deck; Chrome groups stay one-level on the strip if we mirror at all) |
| `DeckWindow` | Which window’s Deck tree the overlay shows (start with “current window” only)                                      |
| Live link    | `browserTabId` set while Chrome tab exists; rematch on worker wake by url/title like `tab-values.ts`               |

Snapshot (`getSnapshot` / `getTabs`) should **read the Deck model** and merge
in live browser fields (active, loading) when linked. Per-tab metadata (labels,
timers, todos) eventually keys off **Deck tab id**, not raw `tabId`, with
migration from today’s tab-id store.

## UX principles (phase 1–2)

- Tab list usability first: reorder and folder moves must feel like Chrome’s
  strip and like todo reorder (`TodoNavigator` / `useRowDrag` / `Reorder`).
- A plain row click **opens** the tab (focus live, or create if unattached).
- **Ctrl/Cmd-click** toggles pick membership; **Shift-click** picks a range.
  The context menu bulk-pins or bulk-closes the pick. The pick model is
  shared (`list-multi-select`) so issues/requests can reuse it later.
- **Open tab** is a dedicated control: a builtin quick action that is always
  on, **not hideable**, and rendered **rightmost** in the row action strip
  (after user custom actions). Wire to `switchTab` / focus-or-create for the
  linked browser tab.

## Branch prep

- [x] **B.1 Land `unreviewed` on `feature/monorepo`**
      Done when: uncommitted work on `unreviewed` (spaces removal, snapshot
      window-scoped list, external-tab tweaks, transfer doc updates) is
      reviewed, committed, and merged into `feature/monorepo`.
      **Chrome:** landed on `feature/custom-system` (already cut) instead of
      merging back to `feature/monorepo` first.

- [x] **B.2 Create `feature/custom-system`**
      Done when: branch cut from updated `feature/monorepo`; handoff **Next**
      points at **C.1** below.

## Phase C — Core model

Blocked by: B.2.

- [x] **C.1 Deck tab schema + storage**
      Done when: valibot schemas, `storage.local` key(s), version field, wipe
      includes them. Tests for round-trip and corruption fallback.
      Dest: `apps/chrome-deck/features/deck/background/deck-tabs/`.

- [x] **C.2 Import / reconcile from Chrome**
      Done when: on worker start and on `tabs.onCreated` / `onUpdated` /
      `onRemoved` / `onAttached`, update Deck rows for the **current window**
      without deleting user ordering for tabs that closed (mark unattached or
      user preference — default: keep row, clear `browserTabId`).
      **Chrome:** read-only ingest; Deck order wins over strip order. Closed tabs
      stay as unattached rows (`browserTabId` cleared). New-tab URLs do not rematch.

- [x] **C.3 Snapshot feeds from Deck**
      Done when: `getSnapshot` / `getTabs` list Deck tabs for the overlay
      window, sorted by Deck order, with folders from Deck folders; `getTab`
      uses Deck id. Existing per-tab store still works via `browserTabId`
      bridge until **C.5**.
      **Chrome:** `TabInfo.id` is the live Chrome tab id; `domId` is the Deck UUID.

- [x] **C.4 Message: reorder + move folder**
      Done when: protocol types (e.g. `reorderDeckTabs`, `moveDeckTabsToFolder`)
      and Chrome handlers persist order/parent. UI not required in this commit.
      **Chrome:** `reorderDeckTabs` / `moveDeckTabsToFolder` by Deck UUID.

- [x] **C.5 Key metadata by Deck tab id**
      Done when: labels/timers/todos/statuses/tags can bind to Deck id;
      migration from tab-id keys on upgrade. Blocked by: C.1.
      **Chrome:** `tabValues:*` keys are Deck UUIDs; numeric keys migrate by
      live Chrome id, then URL, then title. Ghosts keep labels. `closeDeckTabs`
      forgets metadata.

## Phase D — Tab view UX (basics)

Blocked by: C.3, C.4.

- [x] **D.1 Tabs pane reads Deck order**
      Done when: search results / tabs grid order matches Deck, not
      `tabs.query` order.
      **Chrome:** `preserveTabOrder` skips essentials-first ranking.

- [x] **D.2 Folders in the UI**
      Done when: create/rename/delete Deck folders from the overlay; tabs
      assignable to a folder (one level minimum; nested optional if cheap).
      **Chrome:** one-level Deck folders; `createDeckFolder` / `renameDeckFolder` /
      `deleteDeckFolder`; overlay New folder, header Rename/Delete; moves by Deck id.

- [x] **D.3 Drag-and-drop reorder**
      Done when: same interaction model as todos (`useRowDrag`, framer
      `Reorder`); drag across folders updates Deck storage; tests for reorder
      ids.
      Source: `packages/deck/src/features/todos/ui/TodoNavigator.tsx`.
      **Chrome:** only the ungrouped tab list; query must be empty.

- [x] **D.4 Click opens; modifier pick**
      Done when: plain click opens; Ctrl/Cmd toggles pick; Shift picks a range;
      reusable list pick (tabs and forge).
      **Chrome:** `clickOpensTab` stays true; pick is `list-multi-select`.

- [x] **D.5 Open tab quick action (fixed, rightmost)**
      Done when: new builtin `openTab` (name TBD) in quick-actions model;
      cannot be toggled off in settings; renders last in `TabActions`; sends
      open/focus for linked tab or creates tab for url.
      Blocked by: D.4.
      **Chrome:** not in settings toggles; always last in `TabActions`. `switchTab`
      with `domId` creates the tab when unattached.

- [x] **D.6 Bulk pin and close**
      Done when: a multi-pick context menu can pin/unpin and close those Deck
      rows; pin writes `deckPinned` (not Chrome pin); close closes live tabs
      then drops Deck rows.
      **Chrome:** `setDeckTabsPinned` / `closeDeckTabs`. Forge rows use the same
      pick hook (bulk auto-rename later).

## Phase E — Bookmark export / import

Blocked by: C.1, D.2.

- [ ] **E.1 Export tree to bookmarks**
      Done when: user command or settings action writes/updates a **Chrome
      Deck** bookmark folder; subfolders match Deck folders; leaves are urls
      with optional title; metadata sidecar in note or encoded title (document
      format).

- [ ] **E.2 Import from bookmark folder**
      Done when: read that folder, rebuild Deck tree (merge or replace prompt);
      ids regenerated; browser tabs not auto-opened unless user chooses.

- [ ] **E.3 Document sync limits**
      Done when: README + settings blurb: sync follows Chrome bookmark sync;
      not a real-time multi-device tab mirror.

## Phase F — Deck semantics (after UX is solid)

Blocked by: D.3, D.5.

- [x] **F.1 Deck pin (independent of Chrome pin)**
      Done when: pin state in Deck; UI badge; optional mirror to Chrome pin
      behind a flag (default off).
      **Chrome:** `deckPinned` already maps to `TabInfo.pinned`; overlay pin
      badge; does not call `tabs.update({ pinned })`.

- [x] **F.2 Pin + folder together**
      Done when: Deck allows pinned rows inside folders; strip mirror best-effort
      only.
      **Chrome:** `deckPinned` and `folderId` are independent; overlay keeps the
      pin badge under the folder heading. Strip pin is not mirrored.

- [x] **F.3 Ctrl+W / close intercept**
      Done when: close in Deck detaches or unloads per Deck pin rules; aligns
      with existing `close-or-unload` command; normal tabs still closable.
      **Chrome:** Deck pins restore frozen URL then unload; overlay Close
      skips pinned rows; `close-or-unload` uses the same `pinCloseAction`.

- [ ] **F.4 Open URL / reuse external**
      Done when: external open attaches to existing Deck row + browser tab match;
      updates **C.2** rules.

- [ ] **F.5 Retire Chrome tab-group folder mapping**
      Done when: `getFolders` / group handlers from transfer **1.8** use Deck
      only; transfer doc items marked **Chrome: custom-plan F.5**.

## Phase G — Polish / Zen parity

Blocked by: F.1.

- [ ] **G.1 Essentials analogue (optional)**
      Done when: global Deck rows or flags if product wants Zen essentials;
      else document “not planned”.

- [ ] **G.2 Multi-window Deck**
      Done when: per-window trees or explicit window switcher; define behaviour.

- [ ] **G.3 Strip sync mode (optional)**
      Done when: setting to push Deck order to Chrome strip for users who want
      both; off by default.

## Out of scope (for now)

- Edge Workspaces API (none).
- Replacing Chrome’s New Tab page with a full Deck strip.
- Real-time `storage.sync` of full tab trees.

## Files likely to grow

| Area                | Path                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------- |
| Model + persistence | `apps/chrome-deck/features/deck/background/deck-tabs/`                                      |
| Snapshot            | `apps/chrome-deck/features/deck/background/snapshot.ts`                                     |
| Router              | `apps/chrome-deck/features/deck/background/message-router.ts`                               |
| Quick actions       | `packages/deck/src/features/actions/model/quick-actions.ts`, `TabActions.tsx`               |
| Tabs UI             | `packages/deck/src/features/search/ui/` (Chrome capability flag if Zen keeps click-to-open) |

When adding Chrome-only open behaviour, prefer `capabilities` on `SearchApp` /
settings (pattern: `CHROME_SETTINGS_CAPABILITIES`) so Zen behaviour stays
unchanged until Zen adopts the same model.
