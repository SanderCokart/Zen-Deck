/// <reference types="vite/client" />
import "wxt/browser";

// Apps get `browser` as a WXT auto-import and a generated getURL that knows
// their public paths. The package has neither, so declare both loosely here.
declare module "wxt/browser" {
  interface WxtRuntime {
    getURL(path: string): string;
  }
}

declare global {
  const browser: typeof import("wxt/browser").browser;
}
