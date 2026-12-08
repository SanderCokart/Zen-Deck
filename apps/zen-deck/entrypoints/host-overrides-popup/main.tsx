import { render } from "preact";
import { HostOverridesPopup } from "@browser-deck/deck/features/hosts/ui/HostOverridesPopup";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

const root = document.getElementById("app");
if (!root) {
  throw new Error("Missing host overrides popup app mount.");
}

const tabId = Number(new URLSearchParams(window.location.search).get("tabId"));
render(<HostOverridesPopup tabId={tabId} onClose={() => window.close()} />, root);
