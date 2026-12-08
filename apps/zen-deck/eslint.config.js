import { boundary, browserDeckConfig } from "@browser-deck/eslint-config";

export default [
  ...browserDeckConfig({ ignores: ["mcp/dist/**"] }),
  // Architectural boundaries. Dependencies point one way:
  //   entrypoints -> app -> features -> shared
  // so a feature can be read, moved or deleted without chasing back-references.
  boundary(
    ["shared/**/*.{ts,tsx}"],
    ["@/features/*", "@/app/*", "@/entrypoints/*"],
    "shared/ is the bottom layer: it must not import from features/, app/ or entrypoints/.",
  ),
  boundary(
    ["features/**/*.{ts,tsx}"],
    ["@/app/*", "@/entrypoints/*"],
    "features/ must not import from app/ or entrypoints/; those wire features together, not the other way round.",
  ),
  boundary(
    ["mcp/**/*.{ts,tsx}"],
    ["@/features/*", "@/app/*", "@/entrypoints/*"],
    "mcp/ runs in Node, not the extension: it may share only shared/ (the wire protocol) with the extension.",
  ),
];
