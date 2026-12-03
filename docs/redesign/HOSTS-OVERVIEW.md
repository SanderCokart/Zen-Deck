# Host overrides redesign: grouped overview + seen hosts

The current popup (`features/hosts/ui/HostOverridesPopup.tsx`, `HostGroupCard`, `HostGroupForm`)
shows one card per IP group and a big form. Replace it with a calm, column-aligned overview that
also lists the hosts the tab actually contacted. Same storage, same `HostOverrideGroup` shape,
same messages for reading and writing groups.

## Data model stays

- A group is one IP + label (`description`) + hostnames + `enabled`. IP is unique per list.
- Two lists: this tab's groups and global groups. A tab group wins over a global one.
- `findHostOverrideConflict` still applies: one enabled group per hostname per list.

## Model additions (`features/hosts/model/`, each with tests)

1. **Wildcard collapse** — `collapseCoveredHostnames(hostnames)`: drop every name a `*.x`
   wildcard in the same list already matches (`matchesHostPattern`). `*.acme.dev` covers
   `gitlab.acme.dev` and `a.b.acme.dev`, not `acme.dev`. Apply it in `parseHostOverrideDraft`
   and whenever the UI adds a hostname to a group. Adding a name a wildcard in the target group
   already covers is a no-op (the editor says "Already covered by *.acme.dev").
2. **Hosts file parsing** — `parseHostsFile(text)`: one entry per line `{ line, ip, hostnames,
   label?, error? }`. `#` starts a comment; a whole-line comment directly above an entry becomes
   that entry's `label`. Skip blank lines. Invalid IP → `error`. Drop `localhost`,
   `ip6-localhost`, `ip6-loopback`, `broadcasthost` hostnames (reported as skipped).
3. **Import plan** — `planHostsImport(groups, parsed)`: per hostname, one of
   `add` (to existing group with that IP), `new-group` (IP not in list; label from comment or empty),
   `already` (already routed to that IP), `conflict` (enabled in another group of this list),
   `skipped`, `invalid`. Plus `applyHostsImport(groups, plan) → HostOverrideGroup[]` that returns
   the new list (wildcard collapse applied). New groups start enabled.
4. **List edits** (pure, used by the UI): `addHostname(groups, ip, label, hostname)`,
   `removeHostname(groups, groupId, hostname)` (removes the group when it becomes empty),
   `moveHostname(...)` if useful. Keep them small.
5. **Seen hosts** — type `SeenHost = { hostname, count, lastSeen }` (schema in `protocol.ts`).
   `sameSite(a, b)`: last two DNS labels equal (simple heuristic, document it).
   `unroutedSeenHosts(seen, tabGroups, globalGroups, pageHostname)` → seen hosts no enabled
   group routes, each with `sameSite` flag, sorted same-site first then by count.

## Background

- In `host-override-service.ts`, record every request's hostname per usable tab in
  `resolveProxy` **before** the `enabledIps.size === 0` early return:
  `Map<tabId, Map<hostname, {count,lastSeen}>>`. Cap at 200 hostnames per tab (drop oldest).
  `getSeenHosts(tabId)` returns entries seen in the last 5 minutes. `forget(tabId)` clears it.
  Skip `moz-extension:` and non-http(s) URLs.
- New message `getSeenHosts { tabId }` → `SeenHost[]`: `extensionRequestSchema`,
  `ExtensionSuccessMap`, the response parser switch and the type list in `protocol.ts`;
  handler in `app/background/message-router.ts` + `message-router.test.ts` mock;
  wire in `entrypoints/background.ts`; mock in `screenshots/browser-mock.ts`.

## UI (`features/hosts/ui/`)

Use the existing design tokens (`--zen-space-*`, `--zen-text-*`, `text-zen-subtle`,
`text-zen-faint`, `zs-*` classes, `@/shared/ui/primitives/*`). No hard-coded px sizes.
Use the existing icon system the search UI uses for icons (look at how `TabActions` /
`features/actions/model/icons.ts` render icons) — need: route, globe, plus, chevron, trash.

### Overview (default)

A grid with fixed columns: `[dot] [name] [ip] [switch]`, same columns on every row.

```
 ⇄ Host overrides                              gitlab.acme.dev
 ──────────────────────────────────────────────────────────────
 ●  Staging                      10.0.0.12          [on ]
      *.acme.dev
 ○  Local  🌐                     127.0.0.1          [off]
      api.stripe.com
 +  Add route
 ──────────────────────────────────────────────────────────────
 ›  3 other hosts seen                       1 from this site
 ──────────────────────────────────────────────────────────────
 Proxy running                                  Paste hosts file
```

- Group heading row: status dot (accent/green when enabled, muted when off), label (falls back
  to IP when empty), IP in mono, on/off switch. **Global groups show a globe icon** after the
  label (with tooltip "All tabs"); tab groups show nothing extra.
- Hostname rows: indented under the heading, mono, no other columns. Disabled groups are faint.
- Hovering a hostname row shows a trash icon in the switch column. Clicking the row opens the
  editor on that row. Clicking a heading opens the group editor.
- Tab groups first, then global ones. Empty state: one faint line "No routes yet." above Add route.
- Footer: "Proxy running" / "Proxy stopped" / "Proxy error" (danger colour) with the full
  stats (`formatProxyStatus`) and log path in a tooltip. "Paste hosts file" link on the right.
- No warning banner, no request counts, no scope pills.

### Seen hosts (collapsed by default)

- One line: chevron + "N other hosts seen" + on the right, in warning colour,
  "N from this site" when any same-site unrouted host exists **and** the page's own host is routed.
- Expanded: one row per unrouted seen host; same-site ones (when the page is routed) get a
  warning dot. Right column: "Route" link → opens the editor prefilled with that hostname.
- Poll `getSeenHosts` with the existing 2s status poll (always, not only while routing).
- Hide the whole section when there are no unrouted seen hosts.

### Editor (one component, inline, replaces the row it edits or the "Add route" row)

```
 [ api.acme.dev          ] → [ Staging · 10.0.0.12   ▾ ]
 ☐ Use *.acme.dev instead                    [Esc] [Add]
```

- Hostname field (prefilled with the tab's hostname for Add route, or the seen host).
- Destination dropdown: every existing group from both lists, as "Label · IP" with a globe
  icon for global ones and "N hosts", plus a last item "New IP…". Default: the group the
  hostname is in, else the first enabled group, else "New IP…".
- "New IP…" swaps the dropdown for: IP field + Label field + a two-way switch
  "This tab / All tabs (globe)". Validation errors show inline under the fields
  (danger colour), using the schema messages.
- Checkbox "Use *.{parent} instead" when the hostname has ≥3 labels: saves the wildcard,
  which (via collapse) also removes the specific names it covers from that group.
- Editing an existing hostname adds a "Delete" button on the left. Changing the
  destination moves the hostname (remove from old group, add to new; old group disappears
  if empty).
- Enter saves, Escape cancels (Escape inside the omnibar: only closes the editor; outside the
  editor keep current behaviour).

### Group editor (click a heading)

Label field, IP field, scope switch (This tab / All tabs) which moves the group between lists,
Delete group button, Esc / Save.

### Delete with undo

Deleting a hostname or a group saves immediately and shows an undo bar at the bottom for
6 seconds: "Removed api.stripe.com" + Undo. Undo restores both lists to their state before
the delete. No confirm dialogs.

### Paste hosts file

Replaces the overview body: a textarea (mono), and below it a live preview from
`planHostsImport`, one row per hostname with an icon + status text
(add to Staging / new group "qa" · 10.0.0.40 / already routed / skipped / invalid, line N).
A This tab / All tabs switch, then Cancel / "Add N routes" (disabled-looking but enabled with
an inline error when N = 0). Saves through the normal set messages.

## Done means

- `npm run check` passes (tsc, eslint, vitest). New model functions have tests.
- Old `HostGroupCard` / `HostGroupForm` removed if unused; `styles.ts` trimmed.
- Works embedded in the omnibar (`embedded` prop) and as the standalone popup.
- `npm run build` succeeds.

## Round 2: every tab's routes in one place

The omnibar header button (next to the timer button, `openHostOverrides(currentTabId)` in
`SearchApp.tsx`) opens the hosts view for the current tab. That view must also show every
**other** tab that has its own routes, so the user sees all active mappings at once.

### Data

- New message `getAllTabHostOverrides` → `{ tabId: number; groups: HostOverrideGroup[] }[]`,
  only tabs with at least one group. Background: `listAllTabs()` (from
  `features/zen/tabs-query.ts`, already created in `entrypoints/background.ts`) for the IDs —
  `browser.tabs.query` misses tabs in unopened Zen spaces — then `hostOverrideService.load(ids)`,
  then read `groupsByTab`. Add a `listTabOverrides()` to the service; keep the listing in
  `background.ts` wiring. Protocol + router + router test + screenshot mock, as for `getSeenHosts`.
- The popup fetches it alongside the other lists (same load + `snapshotChanged` refresh),
  and `getTab` for each tab to get title, favicon, url, `active`.

### Layout (inside `HostOverridesPopup`, below the current tab's overview, above seen hosts)

```
 ── Other tabs ───────────────────────────────────────────────
 [fav] Checkout MR !412              Work · shop.acme.dev    ›
    ●  Staging                       10.0.0.12          [on ]
         *.acme.dev
 [fav] Billing dashboard             Ops · billing.acme.dev  ›
    ○  QA box                        10.0.0.40          [off]
         billing.acme.dev
```

- Section label "Other tabs" in the same faint label style as "N other hosts seen".
  Hidden when no other tab has routes.
- One block per tab: tab row = favicon, title (truncate), faint "space · hostname" on the
  right, chevron. Clicking the tab row switches the view to that tab's routes
  (new optional prop `onSelectTab?(tabId)`; the omnibar passes
  `(tabId) => setView({ kind: "hosts", tabId })` through `OmnibarViewPanel`; when absent,
  e.g. the standalone popup window, the popup keeps an internal `tabId` state and switches it).
  The current-tab header then shows that tab, with NOW only if it is the active tab.
- Under the tab row, its groups in the **same column grid** as the main overview
  (dot, label + nothing else, IP, switch) with hostnames indented, read-only apart from the
  switch (toggle saves via `setHostOverrides` for that tab). Editing happens after switching to
  the tab. Reuse `HostOverview` pieces where possible (e.g. a `readOnly` mode) instead of a
  second grid implementation.
- When the viewed tab is not the active tab, add a small "Back to current tab" link in the
  header (only when `onSelectTab`/internal switching is available and the active tab is known);
  it switches back to the active tab.
- Global groups stay in the main overview with the globe; do not repeat them per tab.

### Done means

`npm run check` passes; new model/logic tested where it is pure; screenshot mock has two other
tabs with routes so `npm run screenshots -- -g "light.*host-popup"` shows the section.
