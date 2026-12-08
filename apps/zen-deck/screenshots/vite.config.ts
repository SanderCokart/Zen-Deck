import { harnessViteConfig } from "@browser-deck/screenshot-harness";

export default harnessViteConfig(new URL("..", import.meta.url));
