---
name: zip
description: Build the Zen Deck Firefox extension zip for testing or installation. Use when the user invokes /zip or asks to create, rebuild, or package the extension zip.
disable-model-invocation: true
---

> **Monorepo:** Zen Deck is `apps/zen-deck` in the browser-deck monorepo. Run the commands below and resolve paths from `apps/zen-deck`; run `npm install` only at the repository root.

# Zip

Run the package command immediately from `apps/zen-deck`:

```bash
npm run zip
```

The zip is a production build. `WXT_DEBUG` is forced off, so debug logging from `.env.local` is not included. `npm run dev` is the debug build.

By default this creates a demo Firefox zip with no sources archive:

- `.output/zen-deck-demo-firefox.zip`

To also build the sources archive:

```bash
npm run zip:sources
```

- `.output/zen-deck-demo-sources.zip`

Optional naming:

```bash
npm run zip -- my-build
npm run zip -- --name my-build
npm run zip -- --tag v2.0.5
```

Report the Firefox zip path after the command succeeds. Do not bump the version, publish a release, or run unrelated validation unless the user asks.

called '/zip' that does: calls the needed zip command instantly
