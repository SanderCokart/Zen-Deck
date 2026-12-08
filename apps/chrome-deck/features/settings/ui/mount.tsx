import { render } from "preact";
import { DisplaySettingsApp } from "@browser-deck/deck/features/settings/ui/DisplaySettingsApp";
import { CHROME_SETTINGS_CAPABILITIES } from "@browser-deck/deck/features/settings/model/complexity";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

/** Shared mount for the floating settings window and chrome://extensions Options. */
export function mountChromeSettings(root: HTMLElement): void {
  render(
    <DisplaySettingsApp
      productName="Chrome Deck"
      wipeHint="Clears this extension's storage. Uninstalling does not, so onboarding would not run again."
      capabilities={CHROME_SETTINGS_CAPABILITIES}
    />,
    root,
  );
}
