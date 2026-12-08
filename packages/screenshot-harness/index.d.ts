import type { UserConfig } from "vite";
import type { PlaywrightTestConfig } from "@playwright/test";

export function harnessViteConfig(
  appRootUrl: string | URL,
  options?: { port?: number; allow?: string[] },
): UserConfig;

export function harnessPlaywrightConfig(
  appRootUrl: string | URL,
  options?: {
    port?: number;
    testMatch?: string;
    viewport?: { width: number; height: number };
    deviceScaleFactor?: number;
    viteConfig?: string;
  },
): PlaywrightTestConfig;
