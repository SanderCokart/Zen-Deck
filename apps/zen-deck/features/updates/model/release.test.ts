import { describe, expect, it } from "vitest";
import {
  LEGACY_RELEASE_DOWNLOAD_PREFIX,
  parseLatestRelease,
  RELEASE_DOWNLOAD_PREFIX,
} from "@/features/updates/model/release";

const zipUrl = `${RELEASE_DOWNLOAD_PREFIX}v4.0.2/zen-deck-v4.0.2-firefox.zip`;

function release(overrides: Record<string, unknown> = {}) {
  return {
    tag_name: "v4.0.2",
    html_url: "https://github.com/x/y/releases/tag/v4.0.2",
    assets: [
      {
        name: "zen-deck-mcp.mjs",
        browser_download_url: `${RELEASE_DOWNLOAD_PREFIX}v4.0.2/mcp`,
      },
      { name: "zen-deck-v4.0.2-firefox.zip", browser_download_url: zipUrl },
    ],
    ...overrides,
  };
}

describe("parseLatestRelease", () => {
  it("picks the version, release page and Firefox zip", () => {
    expect(parseLatestRelease(release())).toEqual({
      version: "4.0.2",
      zipUrl,
      releaseUrl: "https://github.com/x/y/releases/tag/v4.0.2",
    });
  });

  it("ignores a release without a version tag or a Firefox zip", () => {
    expect(parseLatestRelease(release({ tag_name: "screenshot-generator" }))).toBeUndefined();
    expect(parseLatestRelease(release({ assets: [] }))).toBeUndefined();
    expect(parseLatestRelease({ message: "API rate limit exceeded" })).toBeUndefined();
  });

  it("refuses a zip hosted anywhere but this repository's releases", () => {
    const assets = [
      {
        name: "zen-deck-v4.0.2-firefox.zip",
        browser_download_url: "https://evil.test/a.zip",
      },
    ];
    expect(parseLatestRelease(release({ assets }))).toBeUndefined();
  });

  it("accepts a zip under the pre-rename repo name", () => {
    const legacyZipUrl = `${LEGACY_RELEASE_DOWNLOAD_PREFIX}v4.0.2/zen-deck-v4.0.2-firefox.zip`;
    const assets = [
      { name: "zen-deck-v4.0.2-firefox.zip", browser_download_url: legacyZipUrl },
    ];
    expect(parseLatestRelease(release({ assets }))?.zipUrl).toBe(legacyZipUrl);
  });

  it("walks the releases list past ChromeDeck and canary releases", () => {
    const chrome = release({
      tag_name: "chrome-v1.0.0",
      html_url: "https://github.com/x/y/releases/tag/chrome-v1.0.0",
      assets: [
        {
          name: "chrome-deck-chrome-v1.0.0-chrome.zip",
          browser_download_url:
            "https://github.com/SanderCokart/browser-deck/releases/download/chrome-v1.0.0/chrome-deck-chrome-v1.0.0-chrome.zip",
        },
      ],
    });
    const canary = release({ tag_name: "v9.9.9", prerelease: true });
    expect(parseLatestRelease([chrome, canary, release()])).toEqual({
      version: "4.0.2",
      zipUrl,
      releaseUrl: "https://github.com/x/y/releases/tag/v4.0.2",
    });
    expect(parseLatestRelease([chrome, canary])).toBeUndefined();
    expect(parseLatestRelease([])).toBeUndefined();
  });
});
