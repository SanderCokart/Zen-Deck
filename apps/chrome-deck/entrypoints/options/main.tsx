import { mountChromeSettings } from "@/features/settings/ui/mount";

const root = document.getElementById("app");
if (!root) {
  throw new Error("Missing settings app mount.");
}

mountChromeSettings(root);
