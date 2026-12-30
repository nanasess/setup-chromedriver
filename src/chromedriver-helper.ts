/**
 * Pure helper functions for Chrome / ChromeDriver version parsing, platform
 * mapping and download-URL construction.
 *
 * These were originally derived from the now-removed setup-chromedriver.sh /
 * setup-chromedriver.ps1 reference implementations and are the production
 * source of truth for that logic. They are deliberately side-effect free so
 * they can be covered by fast, offline unit tests (and the shell-equivalence
 * test in __tests__/).
 */

// ---------------------------------------------------------------------------
// Version parsing
// ---------------------------------------------------------------------------

export function parseMajorVersion(version: string): number {
  const major = parseInt(version.split(".")[0], 10);
  if (isNaN(major)) {
    throw new Error(`Invalid version string: ${version}`);
  }
  return major;
}

export function parseVersion3(version: string): string {
  const parts = version.split(".");
  if (parts.length < 3) {
    throw new Error(`Version must have at least 3 parts: ${version}`);
  }
  return parts.slice(0, 3).join(".");
}

// ---------------------------------------------------------------------------
// API selection
// ---------------------------------------------------------------------------

export function isLegacyVersion(majorVersion: number): boolean {
  return majorVersion < 115;
}

// ---------------------------------------------------------------------------
// Platform mapping
// ---------------------------------------------------------------------------

export function mapArchitecture(
  platform: NodeJS.Platform,
  arch: string,
): string {
  switch (platform) {
    case "win32":
      return "win32";
    case "darwin":
      return arch === "arm64" ? "mac-arm64" : "mac64";
    case "linux":
      return arch === "arm64" ? "linux-arm64" : "linux64";
    default:
      return "linux64";
  }
}

/**
 * Whether the (mapped) arch is a Linux one, i.e. takes the apt dependency
 * installation path in the Unix installer.
 */
export function isLinuxArch(arch: string): boolean {
  return arch === "linux64" || arch === "linux-arm64";
}

/**
 * Map a Linux ChromeDriver arch to the Debian architecture name used in the
 * Google Chrome apt source line (`deb [arch=...]`).
 */
export function convertArchForApt(arch: string): string {
  return arch === "linux-arm64" ? "arm64" : "amd64";
}

// Chrome for Testing publishes `linux-arm64` builds starting with
// 153.0.8001.0. Neither the legacy (<115) storage API nor the earlier Chrome
// for Testing releases ship a Linux arm64 ChromeDriver.
export const LINUX_ARM64_MIN_MAJOR_VERSION = 153;

export function isSupportedLinuxArm64Version(majorVersion: number): boolean {
  return majorVersion >= LINUX_ARM64_MIN_MAJOR_VERSION;
}

export function convertArchForLegacyAPI(arch: string): string {
  // Legacy API doesn't have mac-arm64, use mac64 instead
  if (arch === "mac-arm64") {
    return "mac64";
  }
  return arch;
}

export function convertArchForModernAPI(arch: string): string {
  // Modern API uses mac-x64 instead of mac64
  if (arch === "mac64") {
    return "mac-x64";
  }
  return arch;
}

// ---------------------------------------------------------------------------
// URL construction (Legacy API)
// ---------------------------------------------------------------------------

/**
 * @param versionPrefix A major version (`114`) or a `major.minor.build` prefix
 *   (`114.0.5735`). The API publishes a LATEST_RELEASE file for both.
 */
export function buildLegacyLatestReleaseUrl(
  versionPrefix: number | string,
): string {
  return `https://chromedriver.storage.googleapis.com/LATEST_RELEASE_${versionPrefix}`;
}

export function buildLegacyDownloadUrl(version: string, arch: string): string {
  return `https://chromedriver.storage.googleapis.com/${version}/chromedriver_${arch}.zip`;
}

// ---------------------------------------------------------------------------
// JSON response parsing (Modern API)
// ---------------------------------------------------------------------------

export interface ChromeDriverDownload {
  platform: string;
  url: string;
}

export interface ChromeVersion {
  version: string;
  downloads: {
    chromedriver?: ChromeDriverDownload[];
  };
}

export interface ChromeKnownGoodVersions {
  versions: ChromeVersion[];
}

export function extractDriverUrlFromJson(
  json: ChromeKnownGoodVersions,
  version: string,
  platform: string,
): string | null {
  const entry = json.versions.find((v) => v.version === version);
  const chromedrivers = entry?.downloads?.chromedriver;
  if (!chromedrivers) {
    return null;
  }
  const download = chromedrivers.find((d) => d.platform === platform);
  return download?.url ?? null;
}

export function findFallbackVersion(
  json: ChromeKnownGoodVersions,
  version3: string,
): string | null {
  const prefix = version3 + ".";
  const matches = json.versions.filter((v) => v.version.startsWith(prefix));
  if (matches.length === 0) {
    return null;
  }
  // Return the last matching version (same as jq `last`)
  return matches[matches.length - 1].version;
}

// ---------------------------------------------------------------------------
// Default paths
// ---------------------------------------------------------------------------

export function getDefaultChromePath(platform: NodeJS.Platform): string {
  switch (platform) {
    case "win32":
      return "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
    case "darwin":
      return "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
    default:
      return "google-chrome-stable";
  }
}

export function getInstallPath(platform: NodeJS.Platform): string {
  switch (platform) {
    case "win32":
      return "C:\\SeleniumWebDrivers\\ChromeDriver";
    default:
      return "/usr/local/bin/chromedriver";
  }
}
