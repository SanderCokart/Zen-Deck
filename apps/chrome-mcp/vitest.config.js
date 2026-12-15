import { browserDeckVitest } from "@browser-deck/vitest-config";

export default browserDeckVitest(new URL(".", import.meta.url), {
  include: ["src/**/*.test.ts"],
});
