import { render } from "preact";
import {
  createSearchSessionCache,
  SearchApp,
} from "@browser-deck/deck/features/search/ui/SearchApp";
import {
  CHROME_SEARCH_INTERACTION,
  CHROME_SETTINGS_CAPABILITIES,
} from "@browser-deck/deck/features/settings/model/complexity";
import { CHROME_REQUIRED_SHORTCUTS } from "@/features/search/required-shortcuts";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

/**
 * chrome_url_overrides.newtab. This page *is* chrome://newtab for this
 * profile (not incognito). It is an extension document: full chrome.* APIs,
 * no host page to overlay. Alt+F therefore does nothing here — the search
 * is already mounted, and the toolbar popup must not cover it.
 */
for (const el of [document.documentElement, document.body, document.getElementById("app")!]) {
  el.style.height = "100%";
  el.style.overflow = "hidden";
  el.style.margin = "0";
}

const root = document.getElementById("app");
if (!root) throw new Error("Missing new tab mount.");

render(
  <SearchApp
    onClose={() => undefined}
    pageJump={5}
    layout="newtab"
    cache={createSearchSessionCache()}
    reveal={1}
    settingsCapabilities={CHROME_SETTINGS_CAPABILITIES}
    searchInteraction={CHROME_SEARCH_INTERACTION}
    requiredShortcuts={CHROME_REQUIRED_SHORTCUTS}
  />,
  root,
);
