import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BROWSERDECK_RELEASE_DOWNLOAD_PREFIX,
  fetchReleasesListResponse,
  parseLatestRelease,
  RELEASE_DOWNLOAD_PREFIX,
  RELEASES_API_URLS,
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

  // The 5.6.1 shim: after the repo is renamed to browser-deck, GitHub answers
  // with browser-deck asset URLs even for older releases. A 5.6.0 client
  // (single prefix, latest endpoint) cannot see 5.7.0 across that rename;
  // a 5.6.1 client must still find and accept it.
  it("accepts a zip under the post-rename browser-deck name", () => {
    const renamedZipUrl = `${BROWSERDECK_RELEASE_DOWNLOAD_PREFIX}v4.0.2/zen-deck-v4.0.2-firefox.zip`;
    const assets = [
      { name: "zen-deck-v4.0.2-firefox.zip", browser_download_url: renamedZipUrl },
    ];
    expect(parseLatestRelease(release({ assets }))?.zipUrl).toBe(renamedZipUrl);
  });

  it("walks the releases list past ChromeDeck and canary releases", () => {
    const chrome = release({
      tag_name: "chrome-v1.0.0",
      html_url: "https://github.com/x/y/releases/tag/chrome-v1.0.0",
      assets: [
        {
          name: "chrome-deck-1.0.0-chrome.zip",
          browser_download_url: `${BROWSERDECK_RELEASE_DOWNLOAD_PREFIX}chrome-v1.0.0/chrome-deck-1.0.0-chrome.zip`,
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

describe("fetchReleasesListResponse", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function okResponse(body: unknown): Response {
    return { ok: true, status: 200, json: async () => body } as Response;
  }

  it("stops at the Zen-Deck endpoint before the rename", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes("SanderCokart/Zen-Deck") ? okResponse([release()]) : okResponse([]),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchReleasesListResponse()).resolves.toEqual([release()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(RELEASES_API_URLS[0]);
  });

  it("falls through to the browser-deck endpoint after the rename", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes("SanderCokart/browser-deck")
        ? okResponse([release()])
        : ({ ok: false, status: 404, json: async () => ({}) } as Response),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchReleasesListResponse()).resolves.toEqual([release()]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(RELEASES_API_URLS[1]);
  });

  it("falls through when the Zen-Deck endpoint rejects outright", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("SanderCokart/browser-deck")) {
        return okResponse([release()]);
      }
      throw new Error("network unreachable");
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchReleasesListResponse()).resolves.toEqual([release()]);
  });

  it("throws when neither repo name answers", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response),
    );
    await expect(fetchReleasesListResponse()).rejects.toThrow("GitHub answered 404.");
  });
});
