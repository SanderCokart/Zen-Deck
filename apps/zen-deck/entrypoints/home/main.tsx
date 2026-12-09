import { render } from "preact";
import { createSearchSessionCache, SearchApp } from "@browser-deck/deck/features/search/ui/SearchApp";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

/**
 * Fills the content area while a Zen space has no tab selected. The zenTabs
 * experiment shows it over Zen's hidden empty tab and hides it as soon as a
 * real tab is selected, so it always stays mounted and never closes itself.
 */
const root = document.getElementById("app");
if (!root) {
  throw new Error("Missing home mount.");
}

render(
  <SearchApp
    onClose={() => undefined}
    pageJump={5}
    layout="newtab"
    cache={createSearchSessionCache()}
    reveal={1}
  />,
  root,
);
