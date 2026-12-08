import type { UserConfig } from "vitest/config";

export const preactAliases: Record<string, string>;

export function browserDeckVitest(
  rootUrl: string | URL,
  options?: { include?: string[] },
): UserConfig;
