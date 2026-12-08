import { render } from "preact";
import { DisplaySettingsApp } from "@browser-deck/deck/features/settings/ui/DisplaySettingsApp";
import { FieldText, Module } from "@browser-deck/ui/primitives/Module";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

/** Shared mount for the floating settings window and chrome://extensions Options. */
export function mountChromeSettings(root: HTMLElement): void {
  render(
    <DisplaySettingsApp
      productName="Chrome Deck"
      wipeHint="Clears this extension's storage. Uninstalling does not, so onboarding would not run again."
      extra={(settings) =>
        settings.mcp ? (
          <Module title="MCP">
            <FieldText
              label="Bridge"
              hint="The MCP server and pairing token are not in Chrome Deck yet. This flag is stored so it will match Zen Deck when that feature lands."
            />
          </Module>
        ) : null
      }
    />,
    root,
  );
}
