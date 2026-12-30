/**
 * Unit tests for the Windows ChromeDriver installer (`src/installer/windows.ts`).
 *
 * All external I/O is mocked: version detection / download resolution
 * (`./version`), zip download & extraction (`./download`) and file moves
 * (`@actions/io`). No network access or filesystem mutation occurs.
 *
 * These tests assert the Windows installer behavior:
 *   - the Chrome FileVersion is detected (via version.ts) only when no version
 *     was requested,
 *   - legacy (<115) vs modern (>=115) branching,
 *   - the modern download uses the native `win64` build and the zip is
 *     single-nested (`chromedriver-win64/chromedriver.exe`), while the legacy
 *     branch keeps `win32`, and
 *   - the binary is installed to `C:\SeleniumWebDrivers\ChromeDriver`.
 */

import { jest } from "@jest/globals";
import * as path from "path";

jest.unstable_mockModule("@actions/io", () => ({
  which: jest.fn(),
  cp: jest.fn(),
  mkdirP: jest.fn(),
  mv: jest.fn(),
}));
jest.unstable_mockModule("../src/installer/download.js", () => ({
  downloadAndExtractZip: jest.fn(),
}));
jest.unstable_mockModule("../src/installer/version.js", () => ({
  detectFullChromeVersion: jest.fn(),
  resolveLegacyDownload: jest.fn(),
  resolveLegacyVersion: jest.fn(),
  resolveModernDownload: jest.fn(),
}));

const io = await import("@actions/io");
const { installOnWindows } = await import("../src/installer/windows.js");
const downloadMod = await import("../src/installer/download.js");
const versionMod = await import("../src/installer/version.js");

const mockedIo = jest.mocked(io);
const mockedDownloadAndExtractZip = jest.mocked(
  downloadMod.downloadAndExtractZip,
);
const mockedDetectFullChromeVersion = jest.mocked(
  versionMod.detectFullChromeVersion,
);
const mockedResolveLegacyDownload = jest.mocked(
  versionMod.resolveLegacyDownload,
);
const mockedResolveLegacyVersion = jest.mocked(versionMod.resolveLegacyVersion);
const mockedResolveModernDownload = jest.mocked(
  versionMod.resolveModernDownload,
);

const INSTALL_PATH = "C:\\SeleniumWebDrivers\\ChromeDriver";
const DEFAULT_CHROME_PATH =
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

beforeEach(() => {
  jest.clearAllMocks();
  mockedIo.mkdirP.mockResolvedValue(undefined as never);
  mockedIo.cp.mockResolvedValue(undefined as never);
  mockedDownloadAndExtractZip.mockResolvedValue("C:\\extracted");
});

describe("installOnWindows (modern, >=115)", () => {
  beforeEach(() => {
    mockedDetectFullChromeVersion.mockResolvedValue("120.0.6099.109");
    mockedResolveModernDownload.mockResolvedValue({
      version: "120.0.6099.109",
      url: "https://example.com/chromedriver-win64.zip",
    });
  });

  it("detects the full Chrome version via version.ts for win32", async () => {
    await installOnWindows({ version: "", chromeapp: "" });

    expect(mockedDetectFullChromeVersion).toHaveBeenCalledWith(
      "win32",
      DEFAULT_CHROME_PATH,
    );
  });

  it("uses the provided chromeapp path when given", async () => {
    const customApp = "D:\\Chrome\\chrome.exe";
    await installOnWindows({ version: "", chromeapp: customApp });

    expect(mockedDetectFullChromeVersion).toHaveBeenCalledWith(
      "win32",
      customApp,
    );
  });

  it("creates the install directory C:\\SeleniumWebDrivers\\ChromeDriver", async () => {
    await installOnWindows({ version: "", chromeapp: "" });

    expect(mockedIo.mkdirP).toHaveBeenCalledWith(INSTALL_PATH);
  });

  it("resolves the modern download using the detected version when none requested", async () => {
    await installOnWindows({ version: "", chromeapp: "" });

    expect(mockedResolveModernDownload).toHaveBeenCalledWith(
      "120.0.6099.109",
      "win64",
    );
    expect(mockedResolveLegacyVersion).not.toHaveBeenCalled();
  });

  it("resolves the modern download using the requested version when provided", async () => {
    await installOnWindows({ version: "121.0.6167.85", chromeapp: "" });

    expect(mockedResolveModernDownload).toHaveBeenCalledWith(
      "121.0.6167.85",
      "win64",
    );
  });

  it("does not need Chrome when a version is requested", async () => {
    mockedDetectFullChromeVersion.mockRejectedValue(new Error("no Chrome"));

    await installOnWindows({ version: "121.0.6167.85", chromeapp: "" });

    expect(mockedDetectFullChromeVersion).not.toHaveBeenCalled();
    expect(mockedIo.cp).toHaveBeenCalledTimes(1);
  });

  it("copies the single-nested chromedriver-win64/chromedriver.exe to the install path", async () => {
    await installOnWindows({ version: "", chromeapp: "" });

    expect(mockedDownloadAndExtractZip).toHaveBeenCalledWith(
      "https://example.com/chromedriver-win64.zip",
    );
    expect(mockedIo.cp).toHaveBeenCalledWith(
      path.join("C:\\extracted", "chromedriver-win64", "chromedriver.exe"),
      path.join(INSTALL_PATH, "chromedriver.exe"),
      { force: true },
    );
  });
});

describe("installOnWindows (legacy, <115)", () => {
  beforeEach(() => {
    mockedDetectFullChromeVersion.mockResolvedValue("114.0.5735.90");
    mockedResolveLegacyVersion.mockResolvedValue("114.0.5735.90");
  });

  it("resolves the legacy version via LATEST_RELEASE and does not touch the modern API", async () => {
    await installOnWindows({ version: "", chromeapp: "" });

    expect(mockedResolveLegacyVersion).toHaveBeenCalledWith(114);
    expect(mockedResolveLegacyDownload).not.toHaveBeenCalled();
    expect(mockedResolveModernDownload).not.toHaveBeenCalled();
  });

  it("downloads the legacy chromedriver_win32.zip from chromedriver.storage.googleapis.com", async () => {
    await installOnWindows({ version: "", chromeapp: "" });

    expect(mockedDownloadAndExtractZip).toHaveBeenCalledWith(
      "https://chromedriver.storage.googleapis.com/114.0.5735.90/chromedriver_win32.zip",
    );
  });

  it("copies chromedriver.exe from the zip root to the install path", async () => {
    await installOnWindows({ version: "", chromeapp: "" });

    expect(mockedIo.cp).toHaveBeenCalledWith(
      path.join("C:\\extracted", "chromedriver.exe"),
      path.join(INSTALL_PATH, "chromedriver.exe"),
      { force: true },
    );
  });

  it("honors the requested legacy version without detecting Chrome", async () => {
    const url = "https://example.com/100.0.4896.20/chromedriver_win32.zip";
    mockedResolveLegacyDownload.mockResolvedValue({
      version: "100.0.4896.20",
      url,
    });

    await installOnWindows({ version: "100.0.4896.20", chromeapp: "" });

    expect(mockedDetectFullChromeVersion).not.toHaveBeenCalled();
    expect(mockedResolveLegacyDownload).toHaveBeenCalledWith(
      "100.0.4896.20",
      "win32",
    );
    expect(mockedDownloadAndExtractZip).toHaveBeenCalledWith(url);
    expect(mockedResolveLegacyVersion).not.toHaveBeenCalled();
    expect(mockedResolveModernDownload).not.toHaveBeenCalled();
  });
});
