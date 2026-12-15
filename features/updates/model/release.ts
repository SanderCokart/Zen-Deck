import * as v from "valibot";
import { parseVersion } from "@/features/updates/model/version";
import type { LatestRelease } from "@/shared/types";

/** Where releases are published; `scripts/release.mjs` creates them with `gh release create`. */
export const RELEASES_REPO = "SanderCokart/Zen-Deck";

/**
 * The repository's name after its planned rename to browser-deck. Asset URLs
 * in GitHub responses switch to this name the moment the rename happens,
 * including for releases published before it, so the update check accepts
 * both names' download URLs. This 5.6.1 shim exists to teach installed
 * 5.6.0 clients that second name so 5.7.0 stays reachable across the rename.
 */
export const BROWSERDECK_RELEASES_REPO = "SanderCokart/browser-deck";

/**
 * Recent releases, newest first, under both repo names, tried in order.
 * The list (not GitHub's `releases/latest`) keeps a future ChromeDeck
 * release — tag `chrome-vX.Y.Z`, no Firefox zip — from ever hiding Zendeck
 * updates. The Zen-Deck name comes first: canonical until the rename, and
 * after it GitHub redirects the old path (which fetch follows) or errors,
 * in which case the browser-deck endpoint answers directly. Either way a
 * 5.6.1 install resolves releases on both sides of the rename.
 */
export const RELEASES_API_URLS = [
  `https://api.github.com/repos/${RELEASES_REPO}/releases?per_page=30`,
  `https://api.github.com/repos/${BROWSERDECK_RELEASES_REPO}/releases?per_page=30`,
];

/** The first endpoint `fetchReleasesListResponse` tries (the current repo name). */
export const LATEST_RELEASE_API_URL = RELEASES_API_URLS[0]!;

/**
 * Fetches the releases list, trying each repo name in order until one
 * answers. Before the rename the Zen-Deck endpoint succeeds at once;
 * after it, a failed or redirected-away legacy answer falls through to
 * the canonical browser-deck endpoint.
 */
export async function fetchReleasesListResponse(): Promise<unknown> {
  let lastError: unknown;
  for (const url of RELEASES_API_URLS) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
      });
      if (response.ok) {
        return response.json();
      }
      lastError = new Error(`GitHub answered ${response.status}.`);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("GitHub releases unreachable.");
}

/**
 * Release-asset URL prefixes the in-place install accepts: the current repo
 * name and the post-rename one. Anything else would mean the GitHub
 * response is not what the release script produced.
 */
export const RELEASE_DOWNLOAD_PREFIX = `https://github.com/${RELEASES_REPO}/releases/download/`;
export const BROWSERDECK_RELEASE_DOWNLOAD_PREFIX = `https://github.com/${BROWSERDECK_RELEASES_REPO}/releases/download/`;
export const RELEASE_DOWNLOAD_PREFIXES = [
  RELEASE_DOWNLOAD_PREFIX,
  BROWSERDECK_RELEASE_DOWNLOAD_PREFIX,
];

/** The part of GitHub's release response the update check reads. */
const githubReleaseSchema = v.object({
  tag_name: v.string(),
  html_url: v.string(),
  draft: v.optional(v.boolean()),
  prerelease: v.optional(v.boolean()),
  assets: v.array(
    v.object({
      name: v.string(),
      browser_download_url: v.string(),
    }),
  ),
});

type GithubRelease = v.InferOutput<typeof githubReleaseSchema>;

/** The update a single release offers, if it is a Zendeck release at all. */
function updateFromRelease(release: GithubRelease): LatestRelease | undefined {
  // Canaries (prereleases) and drafts never show up as updates.
  if (release.draft || release.prerelease) {
    return undefined;
  }
  // Tag must be plain semver: `chrome-v1.0.0` and friends are not Zendeck.
  if (!parseVersion(release.tag_name)) {
    return undefined;
  }
  const zip = release.assets.find(
    (asset) =>
      asset.name.endsWith("-firefox.zip") &&
      RELEASE_DOWNLOAD_PREFIXES.some((prefix) => asset.browser_download_url.startsWith(prefix)),
  );
  if (!zip) {
    return undefined;
  }
  return {
    version: release.tag_name.replace(/^v/, ""),
    zipUrl: zip.browser_download_url,
    releaseUrl: release.html_url,
  };
}

/**
 * The version, release page and Firefox zip of the newest Zendeck release
 * in a GitHub releases response (the list endpoint, or a single release
 * object). Undefined when no listed release is a Zendeck release.
 */
export function parseLatestRelease(response: unknown): LatestRelease | undefined {
  const list = v.safeParse(v.array(githubReleaseSchema), response);
  if (list.success) {
    for (const release of list.output) {
      const update = updateFromRelease(release);
      if (update) {
        return update;
      }
    }
    return undefined;
  }
  const single = v.safeParse(githubReleaseSchema, response);
  return single.success ? updateFromRelease(single.output) : undefined;
}
