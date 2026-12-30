/**
 * Resolution of Chrome release channel names (`stable`, `beta`, `dev`,
 * `canary`) given as the requested version.
 */

import * as core from "@actions/core";

import { fetchText } from "./http.js";

const CHANNELS = ["stable", "beta", "dev", "canary"];

/**
 * Resolve a requested version to a version number.
 *
 * A channel name (case-insensitive) becomes the current version of that channel
 * in Chrome for Testing. Anything starting with a digit, and an empty value
 * (match the installed Chrome), is returned unchanged.
 */
export async function resolveRequestedVersion(
  requested: string,
): Promise<string> {
  if (requested === "" || /^\d/.test(requested)) {
    return requested;
  }
  const channel = requested.toLowerCase();
  if (!CHANNELS.includes(channel)) {
    throw new Error(
      `Invalid chromedriver-version: "${requested}". ` +
        `Specify a version number or one of: ${CHANNELS.join(", ")}.`,
    );
  }

  const url = `https://googlechromelabs.github.io/chrome-for-testing/LATEST_RELEASE_${channel.toUpperCase()}`;
  const version = (await fetchText(url)).trim();
  // A 200 response with unexpected content (e.g. a proxy's error page) must not
  // be used as a version.
  if (!/^\d+(\.\d+){3}$/.test(version)) {
    throw new Error(`Unexpected response from ${url}`);
  }
  core.info(`The current ${channel} version is ${version}`);
  return version;
}
