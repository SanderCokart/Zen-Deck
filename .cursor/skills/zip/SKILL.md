---
name: zip
description: Build the Zen Deck Firefox extension zip for testing or installation. Use when the user invokes /zip or asks to create, rebuild, or package the extension zip.
disable-model-invocation: true
---

> **Monorepo:** Zen Deck is `apps/zen-deck` in the browser-deck monorepo. Run the commands below and resolve paths from `apps/zen-deck`; run `pnpm install` only at the repository root.

# Zip

Run the package command immediately from `apps/zen-deck`:

```bash
pnpm zip
```

The zip is a production build. `WXT_DEBUG` is forced off, so debug logging from `.env.local` is not included. `pnpm dev` is the debug build.

By default this creates a demo Firefox zip with no sources archive:

- `.output/zen-deck-demo-firefox.zip`

To also build the sources archive:

```bash
pnpm zip:sources
```

- `.output/zen-deck-demo-sources.zip`

Optional naming:

```bash
pnpm zip my-build
pnpm zip --name my-build
pnpm zip --tag v2.0.5
```

Report the Firefox zip path after the command succeeds. Do not bump the version, publish a release, or run unrelated validation unless the user asks.

called '/zip' that does: calls the needed zip command instantly
