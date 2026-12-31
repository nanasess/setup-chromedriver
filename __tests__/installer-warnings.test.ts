import { jest } from "@jest/globals";

jest.unstable_mockModule("@actions/core", () => ({
  debug: jest.fn(),
  warning: jest.fn(),
}));
jest.unstable_mockModule("@actions/io", () => ({ which: jest.fn() }));
jest.unstable_mockModule("../src/installer/version.js", () => ({
  detectFullChromeVersion: jest.fn(),
}));

const core = await import("@actions/core");
const io = await import("@actions/io");
const { detectFullChromeVersion } = await import("../src/installer/version.js");
const { warnOnMajorMismatch, warnOnSubstitution } =
  await import("../src/installer/warnings.js");

const mockedWarning = jest.mocked(core.warning);

/** Make these binaries available, given as path -> `--version` result. */
function installChrome(binaries: Record<string, string | Error>) {
  jest
    .mocked(io.which)
    .mockImplementation(async (tool) => (tool in binaries ? tool : ""));
  jest
    .mocked(detectFullChromeVersion)
    .mockImplementation(async (_platform, chromeapp) => {
      const version = binaries[chromeapp];
      if (version instanceof Error) {
        throw version;
      }
      return version;
    });
}

describe("warnOnSubstitution", () => {
  it.each([
    ["131.0.6778.999", "131.0.6778.264"],
    ["114.0.5735.999", "114.0.5735.90"],
  ])("warns when %s is replaced by %s", (requested, installed) => {
    warnOnSubstitution(requested, installed);

    expect(mockedWarning).toHaveBeenCalledTimes(1);
    expect(mockedWarning.mock.calls[0][0]).toContain(requested);
    expect(mockedWarning.mock.calls[0][0]).toContain(installed);
  });

  it.each([
    ["131.0.6778.264", "131.0.6778.264"],
    ["131", "131.0.6778.264"],
    ["131.0.6778", "131.0.6778.264"],
    ["stable", "131.0.6778.264"],
  ])("does not warn when %s selects %s", (requested, installed) => {
    warnOnSubstitution(requested, installed);

    expect(mockedWarning).not.toHaveBeenCalled();
  });
});

describe("warnOnMajorMismatch", () => {
  const DRIVER = "131.0.6778.264";
  const DEFAULT = "google-chrome-stable";

  it("warns when the major versions differ", async () => {
    installChrome({ [DEFAULT]: "159.0.8154.112" });

    await warnOnMajorMismatch(DRIVER, "", "linux");

    expect(mockedWarning).toHaveBeenCalledTimes(1);
    expect(mockedWarning.mock.calls[0][0]).toContain(
      "159.0.8154.112 (google-chrome-stable)",
    );
  });

  it("does not warn when only the patch differs", async () => {
    installChrome({ [DEFAULT]: "131.0.6778.85" });

    await warnOnMajorMismatch(DRIVER, "", "linux");

    expect(mockedWarning).not.toHaveBeenCalled();
  });

  it.each([
    ["linux", DEFAULT, "chrome"],
    [
      "darwin",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "Google Chrome for Testing",
    ],
    [
      "win32",
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "chrome",
    ],
  ] as const)(
    "accepts a matching Chrome from an earlier step on %s",
    async (platform, preinstalled, added) => {
      installChrome({ [preinstalled]: "159.0.8154.112", [added]: DRIVER });

      await warnOnMajorMismatch(DRIVER, "", platform);

      expect(mockedWarning).not.toHaveBeenCalled();
    },
  );

  it("only checks chromeapp when it is given", async () => {
    installChrome({ [DEFAULT]: DRIVER, "chrome-beta": "160.0.8200.10" });

    await warnOnMajorMismatch(DRIVER, "chrome-beta", "linux");

    expect(mockedWarning).toHaveBeenCalledTimes(1);
    expect(mockedWarning.mock.calls[0][0]).toContain("(chrome-beta)");
  });

  it("does nothing without Chrome", async () => {
    installChrome({});

    await warnOnMajorMismatch(DRIVER, "", "win32");

    expect(detectFullChromeVersion).not.toHaveBeenCalled();
    expect(mockedWarning).not.toHaveBeenCalled();
  });

  it.each([new Error("cannot run"), "", "unknown"])(
    "neither fails nor warns when the version cannot be read (%s)",
    async (version) => {
      installChrome({ [DEFAULT]: version });

      await expect(
        warnOnMajorMismatch(DRIVER, "", "linux"),
      ).resolves.toBeUndefined();
      expect(mockedWarning).not.toHaveBeenCalled();
    },
  );
});
