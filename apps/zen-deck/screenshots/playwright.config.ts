import { harnessPlaywrightConfig } from "@browser-deck/screenshot-harness";

export default harnessPlaywrightConfig(new URL("..", import.meta.url));
