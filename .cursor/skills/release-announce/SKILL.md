---
name: release-announce
description: Announce a Zen Deck GitHub release as a copy-paste kit — X launch thread, LinkedIn post, Discord message — from docs/releases/vX.Y.Z.md plus captured GIFs and screenshots. Use when asked to announce a version, write an X thread, LinkedIn or Discord copy, or social posts from release notes.
---

> **Monorepo:** Zen Deck is `apps/zen-deck` in the browser-deck monorepo. Run the commands below and resolve paths from `apps/zen-deck`; run `pnpm install` only at the repository root.

# Release announce

Turn existing GitHub release notes into a kit the user pastes into X, LinkedIn, and Discord. Produce copy only: no network posts, no API tokens, no edits to `scripts/release.mjs`.

Apply the `unslop` skill to every line of copy. Feature tweets still need room to explain the feature: named keys, what you type, what happens. Do not pad with hype.

## When

Run for a **minor or major** (`x.y.0`) that already has `docs/releases/vX.Y.Z.md`. Version comes from the user, else the notes file they named, else the latest `v*` tag that has notes.

Skip (say so in one sentence) when: patch, unless they asked; canary or draft; notes file missing.

## 1. Read the notes

Open `docs/releases/vX.Y.Z.md`. Collect:

| Field               | Where                                                                                                           |
| ------------------- | --------------------------------------------------------------------------------------------------------------- |
| Version display     | `Zen Deck X.Y` from the `<h1>` (drop `.0`)                                                                      |
| Tagline             | Centre `<strong>` under the title                                                                               |
| Highlights          | `## Highlights` bullets: lead phrase plus the rest of the bullet                                                |
| Features            | Each `<summary>` plus the body inside `<details>`                                                               |
| Bug fixes           | Same, under `## Bug fixes`                                                                                      |
| Install             | `## Install or update`                                                                                          |
| Upgrade callout     | `> [!IMPORTANT]` if present                                                                                     |
| Reveal card         | `docs/releases/vX.Y.Z-reveal.png`: logo, `Zen Deck X.Y`, tagline                                                |
| First feature still | First image after the Highlights list (`docs/screenshots/dark/…`)                                               |
| Per-feature media   | GIF then still from that feature's section; else a matching file under `docs/gifs/` or `docs/screenshots/dark/` |

Cosmetic, Removed, and MCP stay in the GitHub notes.

If the reveal card is missing, render it from `icon.png`:

```bash
node scripts/render-release-reveal.mjs X.Y "Tagline here."
```

Done when every Highlights feature, remaining Feature, and Fix has a body in your notes, and the reveal card plus per-feature media paths are known.

## 2. Voice and limits

Same voice as the notes: plain, second person, short sentences, named keys and labels. No hype, no emoji, no hashtag dump.

| Surface  | Limit                                      | URL                           |
| -------- | ------------------------------------------ | ----------------------------- |
| X        | 280 per post, including the `k/N` suffix   | Count each URL as 23 (`t.co`) |
| LinkedIn | One post. Hook in the first 210 characters | Real URL                      |
| Discord  | 2000 per message                           | Real URL                      |

X length: substitute each `http://` or `https://` token with 23 characters, then take the string length (the `k/N` suffix counts). Rewrite until every X post is ≤280. Split a feature onto the next tweet when 280 is not enough. Keep the same feature; no “cont.”

## 3. X thread

Order: parent, then one feature at a time, then fixes, then detailed install. Number every post `k/N` on its last line. `N` is the final count after packing.

1. **Parent.** `Zen Deck X.Y` plus the tagline. Then the Highlights in a few sentences (what you type, what you get). Then the GitHub release URL: `https://github.com/SanderCokart/browser-deck/releases/tag/vX.Y.Z`. Then `Walkthrough in the thread.` Attach the reveal card (`docs/releases/vX.Y.Z-reveal.png`). The image is the reveal: logo, version, slogan. Do not attach a product screenshot here.
2. **IMPORTANT** (only if the notes have one): one tweet, the upgrade-breaking fact, right after the parent.
3. **Features**, including those already named in Highlights, then the remaining Feature summaries, in notes order. One feature per tweet, two if 280 forces a split. Write what the person does and what the product does. Attach that feature's GIF (motion, under ~2 MB) or a still if there is no GIF.
4. **Fixes.** One tweet if it fits, else split. Describe each fix, not only the lead phrase. Text only.
5. **Install.** On the previous version: open the deck and choose **Install now** on the update notice. Otherwise download `zen-deck-vX.Y.Z-firefox.zip` from the GitHub release, then `about:addons` → **Install Add-on From File…**. Coming-from notes if the release notes have them. GitHub release URL on this post. Text only.

**Media.** Parent: reveal card. Feature tweets: that feature's GIF or still. Fixes and install: text only.

Done when the posts are numbered `1/N`…`N/N`, each ≤280, every feature and fix appears, and install is last.

## 4. LinkedIn and Discord

Same order, one post each when it fits: hook (highlights), release URL, then a short paragraph per feature, then fixes, then the detailed install. LinkedIn: reveal card, at most two hashtags and only if they earn it (`ZenBrowser`). Discord: under 2000 characters; GitHub raw URLs so images unfurl. First unfurl is the reveal card. If the body plus URLs exceeds 2000, first message is copy plus as many unfurls as fit; leftover GIFs are a follow-up message.

Raw URL shape (after the tag exists):

```
https://raw.githubusercontent.com/SanderCokart/browser-deck/vX.Y.Z/apps/zen-deck/docs/releases/vX.Y.Z-reveal.png
https://raw.githubusercontent.com/SanderCokart/browser-deck/vX.Y.Z/apps/zen-deck/docs/screenshots/dark/<file>.png
https://raw.githubusercontent.com/SanderCokart/browser-deck/vX.Y.Z/apps/zen-deck/docs/gifs/<file>.gif
```

If `git rev-parse vX.Y.Z` fails, Discord lists local files and says to paste after the GitHub release is up.

Done when LinkedIn is one post with a 210-character hook, and Discord is ≤2000 per message with either raw URLs or a post-release note.

## 5. Write the kit

Write `docs/releases/vX.Y.Z-announce.md`. Each paste body is a markdown fence whose only contents are what the user copies (X fences include the `k/N` line).

````markdown
# Zen Deck X.Y announce

## X

### X 1/N

Chars: <n>/280
Media: <repo-relative path>
Attach: <absolute path>

```
<paste>
```

### X 2/N

…

## LinkedIn

Chars: <n> (hook: <n>/210)
Media: <repo-relative path>
Attach: <absolute path>

```
<paste>
```

## Discord

Chars: <n>/2000
Unfurl: <raw url or "paste after the GitHub release is up">
Attach: <absolute paths>

```
<paste>
```
````

`Attach:` is the absolute path under the worktree (`docs/releases/…-reveal.png`, `docs/screenshots/dark/…`, or `docs/gifs/…`) so the user can drag the file onto the composer.

In chat, paste the same kit in post order: X 1/N, then each reply, then LinkedIn, then Discord, each with its Attach path.

Done when the file is on disk, every fence is copy-ready, every X count is ≤280, and the chat reply matches the file.
