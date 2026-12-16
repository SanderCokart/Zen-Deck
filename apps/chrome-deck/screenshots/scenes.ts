import {
  clampOpenTransitionMs,
  DEFAULT_DISPLAY_SETTINGS,
  OPEN_TRANSITIONS,
  type DisplaySettings,
  type OpenTransition,
} from "@browser-deck/deck/features/settings/model/display-settings";
import { applyPreset } from "@browser-deck/deck/features/settings/model/complexity";
import type { OmnibarView } from "@browser-deck/deck/shared/messaging/protocol";
import type { SearchLayout } from "@browser-deck/deck/features/search/ui/types";

export type HarnessSurface = "search" | "settings" | "timer" | "sidebar";

export interface HarnessScene {
  id: string;
  surface: HarnessSurface;
  layout?: SearchLayout;
  displaySettings?: Partial<DisplaySettings>;
  initialView?: OmnibarView;
  /** Leave the required shortcuts unbound, so the notice bar shows. */
  missingShortcuts?: boolean;
}

/**
 * Chrome Deck's settings capabilities hide the host-override and MCP
 * controls, so the harness keeps those flags off even on the Dev preset:
 * the shots show the product Chrome users get, with no host button.
 */
const CHROME_BASE = {
  ...applyPreset("dev"),
  hosts: false,
  mcp: false,
};

const SCENES: Record<string, HarnessScene> = {
  "search-omnibar": { id: "search-omnibar", surface: "search", layout: "overlay" },
  "concept-simple": {
    id: "concept-simple",
    surface: "search",
    layout: "overlay",
    displaySettings: applyPreset("simple"),
  },
  "search-popup": { id: "search-popup", surface: "search", layout: "popup" },
  newtab: { id: "newtab", surface: "search", layout: "newtab" },
  sidebar: { id: "sidebar", surface: "sidebar" },
  "shortcut-notice": {
    id: "shortcut-notice",
    surface: "search",
    layout: "overlay",
    missingShortcuts: true,
  },
  "timers-from-search": {
    id: "timers-from-search",
    surface: "search",
    layout: "overlay",
    initialView: { kind: "timers" },
  },
  "timer-form": {
    id: "timer-form",
    surface: "search",
    layout: "overlay",
    initialView: { kind: "timer", tabId: 1 },
  },
  // Detection off, so forge tabs stay in the tab list and the collapse
  // controls sit on the folder sections.
  "collapsed-folders": {
    id: "collapsed-folders",
    surface: "search",
    layout: "overlay",
    displaySettings: { detectForgeIssues: false },
  },
  "display-colors": {
    id: "display-colors",
    surface: "search",
    layout: "overlay",
    displaySettings: {
      theme: "dark",
      accentColor: "#e0943a",
      chassisColor: "#161311",
      panelColor: "#221c19",
    },
  },
  "spacing-size-and-zoom": {
    id: "spacing-size-and-zoom",
    surface: "search",
    layout: "overlay",
    displaySettings: {
      fontSize: 16,
      uiScale: 1.2,
      folderGap: 20,
      sectionGap: 12,
    },
  },
  "display-settings": { id: "display-settings", surface: "settings" },
  "custom-colors-settings": {
    id: "custom-colors-settings",
    surface: "settings",
    displaySettings: {
      theme: "dark",
      accentColor: "#e0943a",
      chassisColor: "#161311",
      panelColor: "#221c19",
    },
  },
  "timer-popup": { id: "timer-popup", surface: "timer" },
};

export function sceneFromSearch(search: string): HarnessScene {
  const id = new URLSearchParams(search).get("scene") ?? "search-omnibar";
  return SCENES[id] ?? SCENES["search-omnibar"]!;
}

function isOpenTransition(value: string | null): value is OpenTransition {
  return value !== null && (OPEN_TRANSITIONS as readonly string[]).includes(value);
}

/** `?transition=zoom&ms=500` overrides the scene so GIF flows can pick a motion. */
export function displaySettingsFor(scene: HarnessScene, search = ""): DisplaySettings {
  const params = new URLSearchParams(search);
  const transition = params.get("transition");
  const msRaw = params.get("ms");
  return {
    ...DEFAULT_DISPLAY_SETTINGS,
    ...CHROME_BASE,
    ...scene.displaySettings,
    ...(isOpenTransition(transition) ? { openTransition: transition } : {}),
    ...(msRaw !== null && msRaw !== ""
      ? { openTransitionMs: clampOpenTransitionMs(Number(msRaw)) }
      : {}),
  };
}
