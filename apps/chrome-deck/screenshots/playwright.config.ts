import { harnessPlaywrightConfig } from "@browser-deck/screenshot-harness";

export default harnessPlaywrightConfig(new URL("..", import.meta.url), {
  port: 4178,
  // Taller than Zen's harness: the full-window overlay plus Chrome's own
  // tab strip and toolbar need the height, or the omnibar runs off the bottom.
  viewport: { width: 1600, height: 1150 },
});
