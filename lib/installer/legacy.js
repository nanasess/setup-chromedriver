/**
 * Download of a legacy (<115) ChromeDriver version, shared by the Unix and
 * Windows installers.
 */
import * as core from "@actions/core";
import { buildLegacyDownloadUrl, parseMajorVersion, } from "../chromedriver-helper.js";
import { ArchiveNotFoundError, downloadAndExtractZip } from "./download.js";
import { HttpStatusError } from "./http.js";
import { resolveLegacyVersion } from "./version.js";
/**
 * Latest release of the same `major.minor.build`, or of the same major when
 * that build was never released. Only a 404 moves on to the major version.
 */
async function resolveFallbackVersion(version) {
    const parts = version.split(".");
    if (parts.length >= 3) {
        try {
            return await resolveLegacyVersion(parts.slice(0, 3).join("."));
        }
        catch (error) {
            if (!(error instanceof HttpStatusError && error.statusCode === 404)) {
                throw error;
            }
        }
    }
    return resolveLegacyVersion(parseMajorVersion(version));
}
/**
 * Download and extract a legacy version.
 *
 * When the archive does not exist (a partial version such as "114", or a patch
 * that was never released for ChromeDriver, e.g. a Chrome version), the latest
 * matching release is used instead. The version is simply tried first rather
 * than judged by its number of parts, because early releases have two-part
 * versions (e.g. "2.46").
 *
 * @returns The version that was actually downloaded, and the directory the
 *   archive was extracted into.
 */
export async function downloadLegacyVersion(version, arch) {
    const url = buildLegacyDownloadUrl(version, arch);
    core.info(`Installing ChromeDriver ${version} for ${arch}`);
    core.info(`Downloading ${url}...`);
    try {
        const extractedDir = await downloadAndExtractZip(url, {
            throwOnNotFound: true,
        });
        return { version, extractedDir };
    }
    catch (error) {
        if (!(error instanceof ArchiveNotFoundError)) {
            throw error;
        }
    }
    const fallback = await resolveFallbackVersion(version);
    const message = `ChromeDriver ${version} was not found for ${arch}. Using ${fallback} instead.`;
    if (version.split(".").length >= 4) {
        // A full version was asked for, so the substitution may be unexpected.
        core.warning(message);
    }
    else {
        core.info(message);
    }
    const fallbackUrl = buildLegacyDownloadUrl(fallback, arch);
    core.info(`Downloading ${fallbackUrl}...`);
    const extractedDir = await downloadAndExtractZip(fallbackUrl);
    return { version: fallback, extractedDir };
}
