import type { Page } from "@playwright/test";

export type CaptureTheme = {
  name: string;
  colorScheme: "light" | "dark";
  outputDir: string;
};

export type Capture<Clip extends string = string> = {
  /** Scene id the harness page reads from `?scene=`. */
  scene: string;
  /** Output file name, relative to the theme's output folder. */
  file: string;
  /** Waits until the scene has rendered. */
  ready?: (page: Page) => Promise<void>;
  /** Interactions before the shot (typing, opening menus). */
  after?: (page: Page) => Promise<void>;
  fullPage?: boolean;
  /** A named region from `clips`. */
  clip?: Clip;
  /** Screenshots just this element. */
  locator?: string;
  /** Clips to the box around every element the selector matches, plus a margin. */
  around?: string;
};

export function defaultThemes(outputDir: string): CaptureTheme[];

export function captureScenes<Clip extends string>(options: {
  captures: Capture<Clip>[];
  outputDir: string;
  themes?: CaptureTheme[];
  /** Named clip regions: clip id → CSS selector. */
  clips?: Record<Clip, string>;
  pageUrl?: (scene: string) => string;
  describe?: string;
}): void;
