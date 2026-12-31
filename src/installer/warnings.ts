/**
 * Warnings about a requested version that is likely not what the user wants.
 * They never fail the action: installing ChromeDriver without Chrome, or for a
 * Chrome that is installed later, is a valid use.
 */

import * as core from "@actions/core";
import * as io from "@actions/io";

import {
  getDefaultChromePath,
  parseMajorVersion,
} from "../chromedriver-helper.js";
import { detectFullChromeVersion } from "./version.js";

/**
 * Warn when a full version was requested and another one was installed. Partial
 * versions and channel names select a release by design.
 */
export function warnOnSubstitution(requested: string, installed: string): void {
  if (/^\d+(\.\d+){3}$/.test(requested) && requested !== installed) {
    core.warning(
      `ChromeDriver ${requested} is not available for this platform. ` +
        `${installed} was installed instead.`,
    );
  }
}

/**
 * The Chrome binaries the tests may use: the given one, or else the default one
 * and the one an earlier step put on PATH (`browser-actions/setup-chrome` does
 * so, next to the Chrome that is preinstalled on the runner).
 */
function chromeCandidates(
  chromeapp: string,
  platform: NodeJS.Platform,
): string[] {
  if (chromeapp) {
    return [chromeapp];
  }
  return [
    getDefaultChromePath(platform),
    platform === "darwin" ? "Google Chrome for Testing" : "chrome",
  ];
}

/**
 * Warn when Chrome is available, but no Chrome has the major version of the
 * installed ChromeDriver.
 */
export async function warnOnMajorMismatch(
  installed: string,
  chromeapp: string,
  platform: NodeJS.Platform,
): Promise<void> {
  const major = parseMajorVersion(installed);
  const others: string[] = [];
  for (const candidate of chromeCandidates(chromeapp, platform)) {
    try {
      // Look it up first: running a missing binary would log an error.
      const found = await io.which(candidate, false);
      if (!found) {
        continue;
      }
      const version = await detectFullChromeVersion(platform, found);
      if (parseMajorVersion(version) === major) {
        return;
      }
      others.push(`${version} (${found})`);
    } catch (error) {
      core.debug(`Skipping the version check of ${candidate}: ${error}`);
    }
  }
  if (others.length > 0) {
    core.warning(
      `ChromeDriver ${installed} only supports Chrome ${major}, but the Chrome found is ${others.join(" and ")}. ` +
        "Leave out `chromedriver-version` to match the installed Chrome, " +
        "or set `chromeapp` to the Chrome that you use.",
    );
  }
}
