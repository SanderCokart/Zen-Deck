# Future ideas

Parked designs that should not grow into the omnibar until the command line
(`tag:`, `status:`, `>`, `@`) is in daily use.

## Same-URL grouping

Not built yet. `>dedupe` already closes extras using the same group key
(forge issue/MR/PR identity, otherwise origin + pathname, never across
spaces, never essentials). Grouping would *show* that key as one row.

**Scenario.** You are in the Work space reviewing GitLab merge request `!84`.
Over the afternoon you open it from Slack, from the pipeline email, and from
the issue that mentions it. The sidebar has four tabs:

- `…/merge_requests/84`
- `…/merge_requests/84#note_10221`
- `…/merge_requests/84?tab=commits`
- `…/merge_requests/84/diffs`

They are one review. The tab list should show a single row, `MR: !84`, with
`×4`. Enter focuses the NOW copy if you are on it, otherwise the newest.
Expand the row (or Right) to close the three hashes you are not using.
`>dedupe` without the grouped chrome already does that last step: keep one,
close the rest.

A pathname-only key would also smash distinct Google Docs that share
`/document/d/` but differ by id — those ids stay in the path, so they stay
separate. Tracking query (`utm_`) and `#` fragments collapse; document ids
do not.

## Forge extras

The issue navigator is URL archaeology. It never calls GitHub or GitLab.
Labels, `#` / `!`, related-issue parsing, and the pipeline *icon* are local.

### A. More URLs, still no API

Recognize pipelines, Actions runs, commits, compare views, project home.
They can sit in the same column as another kind, or as a badge on the
project group. Helps search; no login.

### B. Badge from the page you already have

If a tab is open, a content script can read CI / review state from the DOM
and cache it on the tab. Accurate only for open tabs, which is most of what
the navigator shows. No token.

### C. API inbox

“Review requested”, failed pipeline, unread notification. Needs a PAT in
settings, a host allow-list, and a poll that does not melt quotas. This is a
different product (a notification client). Do not start here.
