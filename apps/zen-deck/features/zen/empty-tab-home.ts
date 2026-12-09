import { getZenTabsApi } from "@/features/zen/api";

/**
 * Shows `pageUrl` over the content area of every browser window while Zen's
 * hidden empty tab is selected (a space with no tab open). Returns how many
 * windows have it, or 0 when the experiment lacks the call.
 */
export async function enableEmptyTabHome(pageUrl: string): Promise<number> {
  return (await getZenTabsApi()?.enableEmptyTabHome?.(pageUrl)) ?? 0;
}
