import {
  COMPLEXITY_SETUP_DONE_KEY,
  PRESETS,
} from "@browser-deck/deck/features/settings/model/complexity";
import {
  readDisplaySettings,
  saveDisplaySettings,
} from "@browser-deck/deck/features/settings/model/display-settings";

/**
 * Chrome Deck runs the Simple preset only, until its settings page exists:
 * reapply its flags over the stored settings (keeping the search engine and
 * other choices made in the search) and skip the first-run complexity card.
 */
export async function applySimplePreset(): Promise<void> {
  const settings = await readDisplaySettings();
  await saveDisplaySettings({ ...settings, ...PRESETS.simple });
  await browser.storage.local.set({ [COMPLEXITY_SETUP_DONE_KEY]: true });
}
