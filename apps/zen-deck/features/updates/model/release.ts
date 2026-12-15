import * as v from "valibot";
import { parseVersion } from "@browser-deck/deck/features/updates/model/version";
import type { LatestRelease } from "@browser-deck/deck/shared/types";

/** Where releases are published; `scripts/release.mjs` creates them with `gh release create`. */
export const RELEASES_REPO = "SanderCokart/browser-deck";

/**
 * The repo name before the browser-deck rename. Asset URLs of releases
 * published under it carry this name forever, so the updater and the
 * in-place installer accept both until every install has moved over.
 */
export const LEGACY_RELEASES_REPO = "SanderCokart/Zen-Deck";

/**
 * Recent releases, newest first. The list (not GitHub's `releases/latest`)
 * so a ChromeDeck release — tag `chrome-vX.Y.Z`, no Firefox zip — sharing
 * this repository can never hide Zendeck updates.
 */
export const LATEST_RELEASE_API_URL = `https://api.github.com/repos/${RELEASES_REPO}/releases?per_page=30`;

/**
 * Release-asset URL prefixes the in-place install accepts. Anything else
 * would mean the GitHub response is not what the release script produced.
 */
export const RELEASE_DOWNLOAD_PREFIX = `https://github.com/${RELEASES_REPO}/releases/download/`;
export const LEGACY_RELEASE_DOWNLOAD_PREFIX = `https://github.com/${LEGACY_RELEASES_REPO}/releases/download/`;
export const RELEASE_DOWNLOAD_PREFIXES = [RELEASE_DOWNLOAD_PREFIX, LEGACY_RELEASE_DOWNLOAD_PREFIX];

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
