/** Unit tests for src/installer/channel.ts. The network layer is mocked. */

import { jest } from "@jest/globals";

jest.unstable_mockModule("@actions/core", () => ({ info: jest.fn() }));
jest.unstable_mockModule("../src/installer/http.js", () => ({
  fetchText: jest.fn(),
}));

const { fetchText } = await import("../src/installer/http.js");
const { resolveRequestedVersion } = await import("../src/installer/channel.js");

const mockedFetchText = jest.mocked(fetchText);

beforeEach(() => {
  jest.clearAllMocks();
});

describe("resolveRequestedVersion", () => {
  it.each(["", "131", "2.46", "114.0.5735", "131.0.6778.87"])(
    "returns '%s' unchanged without a request",
    async (version) => {
      await expect(resolveRequestedVersion(version)).resolves.toBe(version);
      expect(mockedFetchText).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["stable", "STABLE"],
    ["beta", "BETA"],
    ["dev", "DEV"],
    ["canary", "CANARY"],
    ["Stable", "STABLE"],
  ])("resolves %s via LATEST_RELEASE_%s", async (requested, channel) => {
    mockedFetchText.mockResolvedValue("159.0.8154.112\n");

    await expect(resolveRequestedVersion(requested)).resolves.toBe(
      "159.0.8154.112",
    );
    expect(mockedFetchText).toHaveBeenCalledWith(
      `https://googlechromelabs.github.io/chrome-for-testing/LATEST_RELEASE_${channel}`,
    );
  });

  it.each(["latest", "v131", "stable-1"])(
    "rejects '%s' with the accepted values",
    async (requested) => {
      await expect(resolveRequestedVersion(requested)).rejects.toThrow(
        /Invalid chromedriver-version: .*stable, beta, dev, canary/,
      );
      expect(mockedFetchText).not.toHaveBeenCalled();
    },
  );

  it("rejects a response that is not a version", async () => {
    mockedFetchText.mockResolvedValue("<html>proxy error</html>");

    await expect(resolveRequestedVersion("stable")).rejects.toThrow(
      "Unexpected response from",
    );
  });

  it("propagates request failures", async () => {
    const error = new Error("ECONNRESET");
    mockedFetchText.mockRejectedValue(error);

    await expect(resolveRequestedVersion("stable")).rejects.toBe(error);
  });
});
