import * as core from "@actions/core";
import * as io from "@actions/io";
import * as tc from "@actions/tool-cache";
import { randomUUID } from "crypto";
import * as path from "path";

import { extractZipWithNode } from "./zip.js";

/** The requested archive does not exist (HTTP 404). */
export class ArchiveNotFoundError extends Error {}

/**
 * Downloads a ChromeDriver zip from the given URL and extracts it.
 *
 * Mirrors the shell scripts' `curl ... -o chromedriver.zip` + `unzip` /
 * `Expand-Archive` step.
 *
 * Note: @actions/tool-cache's downloadTool already retries transient failures
 * internally (3 attempts, exponential backoff). We wrap it in an additional
 * retry loop with a linear backoff between attempts so the overall behavior
 * approximates the shell scripts' curl `--retry 10` (which itself backs off
 * between retries). downloadTool throttles via HttpClient and does not expose
 * a retry-count argument, so the retry is implemented here.
 *
 * The caller (unix.ts / windows.ts) is responsible for resolving the final
 * binary path inside the returned directory, since the zip layout differs
 * between legacy (binary at the root), modern Unix (`chromedriver-${arch}/`)
 * and modern Windows (single-nested `chromedriver-win32/`).
 *
 * @param url The URL of the ChromeDriver zip archive.
 * @param options.throwOnNotFound Throw an `ArchiveNotFoundError` on the first
 *   404 instead of retrying, for callers that have a fallback.
 * @returns The absolute path of the directory the archive was extracted into.
 */
export async function downloadAndExtractZip(
  url: string,
  options: { throwOnNotFound?: boolean } = {},
): Promise<string> {
  const maxRetries = 10;
  // Linear backoff base (ms), consistent with installer/http.ts.
  const retryBaseMs = 500;
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const zipPath = await tc.downloadTool(url);
      return await extractZip(zipPath);
    } catch (error) {
      if (
        options.throwOnNotFound &&
        error instanceof tc.HTTPError &&
        error.httpStatusCode === 404
      ) {
        throw new ArchiveNotFoundError(`${url} was not found`);
      }
      lastError = error;
      // Back off between attempts to avoid hammering the server and to give
      // transient failures time to clear (mirrors curl --retry behavior).
      if (attempt < maxRetries) {
        await new Promise((resolve) =>
          setTimeout(resolve, retryBaseMs * attempt),
        );
      }
    }
  }
  const message =
    lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(
    `Failed to download and extract ChromeDriver from ${url} after ${maxRetries} attempts: ${message}`,
  );
}

/**
 * `tc.extractZip` requires the `unzip` command on Linux / macOS, which minimal
 * `container:` images do not ship. Extract with Node when it is missing.
 */
async function extractZip(zipPath: string): Promise<string> {
  if (process.platform === "win32" || (await io.which("unzip", false))) {
    return tc.extractZip(zipPath);
  }
  core.debug("unzip is not available; extracting with Node");
  const dest = path.join(path.dirname(zipPath), randomUUID());
  await io.mkdirP(dest);
  await extractZipWithNode(zipPath, dest);
  return dest;
}
