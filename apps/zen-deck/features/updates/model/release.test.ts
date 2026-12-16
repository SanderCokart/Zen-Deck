import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchReleasesListResponse,
  LEGACY_RELEASE_DOWNLOAD_PREFIX,
  parseLatestRelease,
  RELEASES_API_URLS,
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
    const assets = [{ name: "zen-deck-v4.0.2-firefox.zip", browser_download_url: legacyZipUrl }];
    expect(parseLatestRelease(release({ assets }))?.zipUrl).toBe(legacyZipUrl);
  });

  it("walks the releases list past Chrome Deck and canary releases", () => {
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
    // Changesets-style Chrome Deck tag; GitHub encodes the @ in asset URLs.
    const chromeChangesets = release({
      tag_name: "chrome-deck@1.0.1",
      html_url: "https://github.com/x/y/releases/tag/chrome-deck%401.0.1",
      assets: [
        {
          name: "chrome-deck-1.0.1-chrome.zip",
          browser_download_url:
            "https://github.com/SanderCokart/browser-deck/releases/download/chrome-deck%401.0.1/chrome-deck-1.0.1-chrome.zip",
        },
      ],
    });
    const canary = release({ tag_name: "v9.9.9", prerelease: true });
    expect(parseLatestRelease([chromeChangesets, chrome, canary, release()])).toEqual({
      version: "4.0.2",
      zipUrl,
      releaseUrl: "https://github.com/x/y/releases/tag/v4.0.2",
    });
    expect(parseLatestRelease([chromeChangesets, chrome, canary])).toBeUndefined();
    expect(parseLatestRelease([])).toBeUndefined();
  });
});

describe("fetchReleasesListResponse", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function answer(status: number, body: unknown = [release()]) {
    return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
  }

  it("asks the browser-deck name first, then Zen-Deck", () => {
    expect(RELEASES_API_URLS).toEqual([
      "https://api.github.com/repos/SanderCokart/browser-deck/releases?per_page=30",
      "https://api.github.com/repos/SanderCokart/Zen-Deck/releases?per_page=30",
    ]);
  });

  it("stops at the browser-deck endpoint after the rename", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer(200));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchReleasesListResponse()).resolves.toEqual([release()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to the Zen-Deck endpoint before the rename", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(answer(404)).mockResolvedValueOnce(answer(200));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchReleasesListResponse()).resolves.toEqual([release()]);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(RELEASES_API_URLS[1]);
  });

  it("falls back when the first endpoint rejects outright", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(answer(200)),
    );
    await expect(fetchReleasesListResponse()).resolves.toEqual([release()]);
  });

  it("throws when neither name answers", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(404)));
    await expect(fetchReleasesListResponse()).rejects.toThrow("GitHub answered 404.");
  });
});
