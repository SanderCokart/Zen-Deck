import { render } from "preact";
import { DisplaySettingsApp } from "@/features/settings/ui/DisplaySettingsApp";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

const root = document.getElementById("app");
if (!root) {
  throw new Error("Missing settings app mount.");
}

render(<DisplaySettingsApp />, root);
