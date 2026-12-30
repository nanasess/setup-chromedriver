/**
 * Unit tests for src/installer/legacy.ts.
 *
 * Only the network layer (./download and ./http) is mocked, by a fake legacy
 * storage, so the real LATEST_RELEASE lookup in ./version is exercised too.
 */

import { jest } from "@jest/globals";

class ArchiveNotFoundError extends Error {}
class HttpStatusError extends Error {
  readonly statusCode: number;

  constructor(url: string, statusCode: number) {
    super(`Request to ${url} failed with status code ${statusCode}`);
    this.statusCode = statusCode;
  }
}

jest.unstable_mockModule("@actions/core", () => ({
  info: jest.fn(),
  warning: jest.fn(),
}));
jest.unstable_mockModule("../src/installer/download.js", () => ({
  ArchiveNotFoundError,
  downloadAndExtractZip: jest.fn(),
}));
jest.unstable_mockModule("../src/installer/http.js", () => ({
  HttpStatusError,
  fetchJson: jest.fn(),
  fetchText: jest.fn(),
}));

const core = await import("@actions/core");
const { downloadAndExtractZip } = await import("../src/installer/download.js");
const { fetchText } = await import("../src/installer/http.js");
const { downloadLegacyVersion } = await import("../src/installer/legacy.js");

const mockedDownload = jest.mocked(downloadAndExtractZip);
const mockedFetchText = jest.mocked(fetchText);

const BASE = "https://chromedriver.storage.googleapis.com/";
// A subset of what the real storage serves.
const ARCHIVES = ["114.0.5735.16", "114.0.5735.90", "2.46"].map(
  (v) => `${BASE}${v}/chromedriver_win32.zip`,
);
const LATEST: Record<string, string> = {
  [`${BASE}LATEST_RELEASE_114.0.5735`]: "114.0.5735.90\n",
  [`${BASE}LATEST_RELEASE_114`]: "114.0.5735.90\n",
};

beforeEach(() => {
  jest.clearAllMocks();
  // Returns the URL as the "directory", to assert on what was downloaded.
  mockedDownload.mockImplementation(async (url) => {
    if (!ARCHIVES.includes(url)) {
      throw new ArchiveNotFoundError(url);
    }
    return url;
  });
  mockedFetchText.mockImplementation(async (url) => {
    if (!(url in LATEST)) {
      throw new HttpStatusError(url, 404);
    }
    return LATEST[url];
  });
});

describe("downloadLegacyVersion", () => {
  it.each(["114.0.5735.16", "2.46"])(
    "downloads an existing version as is, with no extra request: %s",
    async (version) => {
      await expect(downloadLegacyVersion(version, "win32")).resolves.toEqual({
        version,
        extractedDir: `${BASE}${version}/chromedriver_win32.zip`,
      });
      expect(mockedDownload).toHaveBeenCalledTimes(1);
      expect(mockedFetchText).not.toHaveBeenCalled();
      expect(core.warning).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["114", "LATEST_RELEASE_114", 0],
    ["114.0", "LATEST_RELEASE_114", 0],
    ["114.0.5735", "LATEST_RELEASE_114.0.5735", 0],
    ["114.0.5735.999", "LATEST_RELEASE_114.0.5735", 1],
    ["114.0.9999.1", "LATEST_RELEASE_114", 1],
  ])(
    "falls back from %s to %s (warnings: %i)",
    async (version, latest, warnings) => {
      await expect(downloadLegacyVersion(version, "win32")).resolves.toEqual({
        version: "114.0.5735.90",
        extractedDir: `${BASE}114.0.5735.90/chromedriver_win32.zip`,
      });
      expect(mockedFetchText).toHaveBeenLastCalledWith(`${BASE}${latest}`);
      expect(core.warning).toHaveBeenCalledTimes(warnings);
    },
  );

  it("does not fall back when the download fails for another reason", async () => {
    const error = new Error("Failed after 10 attempts");
    mockedDownload.mockRejectedValue(error);

    await expect(downloadLegacyVersion("114.0.5735.16", "win32")).rejects.toBe(
      error,
    );
    expect(mockedFetchText).not.toHaveBeenCalled();
  });

  it.each([new HttpStatusError("url", 503), new Error("ECONNRESET")])(
    "does not switch to the major release on %s",
    async (error) => {
      mockedFetchText.mockRejectedValue(error);

      await expect(
        downloadLegacyVersion("114.0.5735.999", "win32"),
      ).rejects.toBe(error);
      expect(mockedFetchText).toHaveBeenCalledTimes(1);
    },
  );

  it("throws when the major version does not exist either", async () => {
    await expect(downloadLegacyVersion("99.0.0.0", "win32")).rejects.toThrow(
      "LATEST_RELEASE_99 failed with status code 404",
    );
  });
});
