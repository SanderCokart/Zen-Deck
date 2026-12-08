import { DisplaySettingsApp as SharedDisplaySettingsApp } from "@browser-deck/deck/features/settings/ui/DisplaySettingsApp";
import { BridgeSettings } from "@/features/bridge/ui/BridgeSettings";

/** Zen's settings page: the shared modules plus the MCP bridge when that flag is on. */
export function DisplaySettingsApp() {
  return (
    <SharedDisplaySettingsApp
      extra={(settings) => (settings.mcp ? <BridgeSettings /> : null)}
    />
  );
}
