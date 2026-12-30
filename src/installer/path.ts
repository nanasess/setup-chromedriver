/**
 * Makes sure that running `chromedriver` by name starts the installed binary.
 *
 * The install directories are on PATH on the GitHub-hosted runners, but not
 * necessarily on self-hosted runners or custom images (#573).
 */

import * as core from "@actions/core";
import * as io from "@actions/io";
import { realpath } from "fs/promises";
import * as path from "path";

/** Resolve symlinks, falling back to the path itself (e.g. broken links). */
async function resolvePath(file: string): Promise<string> {
  try {
    return await realpath(file);
  } catch {
    return file;
  }
}

/** Whether PATH contains the directory. Windows paths are case-insensitive. */
function isOnWindowsPath(directory: string): boolean {
  const normalize = (p: string) => path.win32.resolve(p).toLowerCase();
  return (process.env.PATH ?? "")
    .split(";")
    .some((entry) => entry && normalize(entry) === normalize(directory));
}

/**
 * Add the install directory to PATH where that is safe, and warn when
 * `chromedriver` still does not resolve to the installed binary.
 */
export async function ensureOnPath(
  chromedriverPath: string,
  platform: NodeJS.Platform,
): Promise<void> {
  const isWindows = platform === "win32";

  // The Windows directory only holds ChromeDriver. `/usr/local/bin` is shared:
  // `core.addPath` puts it first, where its other tools would take precedence
  // over those of earlier steps (e.g. the `node` of actions/setup-node).
  if (isWindows) {
    const directory = path.win32.dirname(chromedriverPath);
    if (!isOnWindowsPath(directory)) {
      core.info(`Adding ${directory} to PATH`);
      core.addPath(directory);
    }
  }

  const found = await io.which("chromedriver", false);
  if (found) {
    const [actual, expected] = await Promise.all([
      resolvePath(found),
      resolvePath(chromedriverPath),
    ]);
    if (
      actual === expected ||
      (isWindows && actual.toLowerCase() === expected.toLowerCase())
    ) {
      return;
    }
  }

  const problem = found
    ? `\`chromedriver\` runs ${found}, which comes first on PATH, instead of the installed ${chromedriverPath}.`
    : `ChromeDriver was installed to ${chromedriverPath}, but that directory is not on PATH.`;
  core.warning(
    `${problem} Use the \`chromedriver-path\` output to run the installed version, or fix PATH.`,
  );
}
