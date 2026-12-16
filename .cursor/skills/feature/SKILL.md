---
name: start-new-feature
description: When working on feature branches
disable-model-invocation: true
---

> **Monorepo:** Zen Deck is `apps/zen-deck` in the browser-deck monorepo. Run the commands below and resolve paths from `apps/zen-deck`; run `pnpm install` only at the repository root.

Create a feature branch that is in the scope of the current branch.

For small features based on master simply use /feat.
For large features create a /feat/FEATURE_NAME/main and from there you can scope new feature branches to /feat/FEATURE_NAME/example-sub-feature
