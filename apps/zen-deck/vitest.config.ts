import { browserDeckVitest } from "@browser-deck/vitest-config";

// Tests live next to the code they cover, inside each feature slice.
export default browserDeckVitest(new URL(".", import.meta.url), {
  include: ["{app,entrypoints,features,mcp,screenshots,shared,tests}/**/*.test.{ts,tsx}"],
});
