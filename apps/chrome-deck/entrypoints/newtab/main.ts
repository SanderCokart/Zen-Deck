/**
 * Chrome Deck replaces Chrome's New Tab page and forwards it to the chosen
 * search engine picked in the search (the same setting Zen Deck uses). Chrome lets no extension draw on its own New Tab page, so
 * Alt+F there could only open the small toolbar popup; on the engine's site it
 * opens the full centred overlay.
 */
import { searchEngineHome } from "@browser-deck/core/search/web-search";
import { readDisplaySettings } from "@browser-deck/deck/features/settings/model/display-settings";

// replace(), not assign(): Back should not return to this blank page.
location.replace(searchEngineHome((await readDisplaySettings()).searchEngine));
