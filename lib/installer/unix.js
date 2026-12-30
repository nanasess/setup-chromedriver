/**
 * Linux / macOS installer for setup-chromedriver.
 *
 * This module implements the install flow originally provided by the
 * (now-removed) setup-chromedriver.sh reference script, with a few deliberate
 * modernizations in the linux64 apt path (see `installLinuxDependencies`):
 *
 *   - apt dependency installation on linux64 (signing key / google.list /
 *     apt-get) via `@actions/exec`. `curl` and `jq` are no longer installed
 *     (the native code uses Node HTTP + `JSON.parse`), and the broken
 *     `apt-key adv` step is replaced by a native key download + a `signed-by`
 *     keyring (no `gnupg` needed).
 *   - Chrome major-version detection and the legacy (<115) vs modern (>=115)
 *     download / install split.
 *   - Installation to `/usr/local/bin/chromedriver` via `mv` (with `sudo` when
 *     available). We deliberately do NOT add `core.addPath` here, preserving
 *     the implicit PATH resolution via the well-known install directory.
 *
 * The pure parsing / URL / JSON logic lives in `../chromedriver-helper` and is
 * reused here rather than reimplemented. HTTP, download/extract and version
 * resolution live in the sibling installer modules.
 */
import * as core from "@actions/core";
import * as exec from "@actions/exec";
import * as io from "@actions/io";
import * as path from "path";
import { convertArchForApt, convertArchForLegacyAPI, convertArchForModernAPI, getDefaultChromePath, getInstallPath, isLinuxArch, isSupportedLinuxArm64Version, LINUX_ARM64_MIN_MAJOR_VERSION, parseMajorVersion, isLegacyVersion, } from "../chromedriver-helper.js";
import { downloadAndExtractZip } from "./download.js";
import { fetchText } from "./http.js";
import { downloadLegacyVersion } from "./legacy.js";
import { detectFullChromeVersion, resolveLegacyVersion, resolveModernDownload, } from "./version.js";
// Google's Linux package signing key, and the `signed-by` keyring path it is
// installed to. This replaces the original `apt-key adv ... --recv-keys` step,
// which is broken on Debian 12+ / recent apt where `apt-key` has been removed
// (the root cause of container failures such as #243). apt reads ASCII-armored
// keyrings directly, so the downloaded `.pub` is written verbatim — no
// `gpg --dearmor`, and therefore no `gnupg` dependency.
const GOOGLE_SIGNING_KEY_URL = "https://dl.google.com/linux/linux_signing_key.pub";
const GOOGLE_KEYRING_PATH = "/usr/share/keyrings/google-chrome.asc";
/**
 * Resolve the `sudo` executable path, mirroring `sudo=$(command -v sudo)`.
 *
 * Returns the absolute path to `sudo` or an empty string when not present.
 */
async function resolveSudo() {
    // `which("sudo", false)` returns "" when not found instead of throwing,
    // matching `command -v sudo` producing an empty string.
    return io.which("sudo", false);
}
/**
 * Run `mv <source> <dest>`, prefixing with `sudo` when available.
 *
 * Mirrors `${sudo} mv ... /usr/local/bin/chromedriver`. We use `@actions/exec`
 * rather than `@actions/io.mv` because `io.mv` cannot run under `sudo`.
 */
async function sudoMove(sudo, source, dest) {
    if (sudo) {
        await exec.exec(sudo, ["mv", source, dest]);
    }
    else {
        await exec.exec("mv", [source, dest]);
    }
}
/**
 * Check whether a command exists on PATH, mirroring `type -a <cmd>` /
 * `command -v <cmd>`. Returns true when found.
 */
async function commandExists(command) {
    const found = await io.which(command, false);
    return found !== "";
}
/**
 * Install the apt dependencies required for the Linux arches (linux64 /
 * linux-arm64): the Chrome package itself (via the Google apt repository) plus
 * `unzip` and, when missing, `sudo`.
 *
 * Resolves to `void`. The `chromeapp` default (`google-chrome-stable`) is
 * applied by the caller (`installOnUnix`) so that it propagates to version
 * detection as well; this helper only consumes the resolved value.
 */
async function installLinuxDependencies(sudo, chromeapp, arch) {
    // `if [[ -z "${CHROMEAPP}" ]]; then CHROMEAPP=google-chrome-stable; fi`
    const chromeApp = chromeapp || "google-chrome-stable";
    // `APP="${CHROMEAPP}"`
    let app = chromeApp;
    // `if command -v dpkg &>/dev/null; then`
    if (!(await commandExists("dpkg"))) {
        return;
    }
    // `if ! dpkg -s "${APP}" >/dev/null; then`
    // dpkg -s exits non-zero when the package is not installed.
    const dpkgStatus = await exec.exec("dpkg", ["-s", app], {
        ignoreReturnCode: true,
        silent: true,
    });
    if (dpkgStatus !== 0) {
        // Set up the Google Chrome apt repository using the modern `signed-by`
        // keyring scheme. The shell script used `apt-key adv --recv-keys`, which no
        // longer works on Debian 12+ / recent apt (apt-key was removed) — see
        // GOOGLE_SIGNING_KEY_URL above. Download the signing key natively over HTTP
        // and install it as an ASCII-armored keyring.
        const signingKey = await fetchText(GOOGLE_SIGNING_KEY_URL);
        // `fetchText` already throws on non-2xx / network errors, but a 200 response
        // with unexpected content (e.g. a redirect or error page) would otherwise be
        // written as-is and surface only later as a cryptic `apt-get update` failure.
        // Validate the armored key up front so the error points at the real cause.
        if (!signingKey || !signingKey.includes("BEGIN PGP PUBLIC KEY BLOCK")) {
            throw new Error(`Downloaded Google signing key from ${GOOGLE_SIGNING_KEY_URL} is not a valid PGP public key block.`);
        }
        // Write the keyring with `tee` (under sudo when available), feeding the key
        // to stdin via @actions/exec's `input` option. Using stdin avoids `sh -c`
        // and keeps the key material out of the process arguments.
        await runWithSudo(sudo, "tee", [GOOGLE_KEYRING_PATH], {
            input: Buffer.from(signingKey),
            // Suppress tee echoing stdin back to stdout (the key is not secret, but
            // there is no value in logging it).
            silent: true,
        });
        // `echo "deb [arch=amd64 signed-by=...] ..." | ${sudo} tee google.list >/dev/null`
        // Same piped-tee-via-stdin pattern; the repo line now pins the keyring.
        // The Google repository serves both amd64 and arm64 packages, so the
        // source line follows the host arch (amd64 for linux64, arm64 for
        // linux-arm64) instead of the original hard-coded `arch=amd64`.
        const aptArch = convertArchForApt(arch);
        await runWithSudo(sudo, "tee", ["/etc/apt/sources.list.d/google.list"], {
            input: Buffer.from(`deb [arch=${aptArch} signed-by=${GOOGLE_KEYRING_PATH}] https://dl.google.com/linux/chrome/deb/ stable main\n`),
            // Mirror the original `>/dev/null` (suppress tee echoing stdin to stdout).
            silent: true,
        });
        // `APP=google-chrome-stable`
        app = "google-chrome-stable";
    }
    // Build the `apps[]` array of packages to apt-install. This diverges
    // intentionally from setup-chromedriver.sh, which also added `curl` and `jq`.
    // The native implementation performs HTTP via Node (@actions/tool-cache /
    // typed-rest-client) and parses JSON with `JSON.parse`, so neither binary is
    // used anymore — installing them would be dead weight and adds friction to
    // minimal `container:` images. `unzip` is still required because
    // `@actions/tool-cache.extractZip` shells out to it on Unix.
    const apps = [];
    // `test -z "${sudo}" && apps+=(sudo)`
    if (!sudo) {
        apps.push("sudo");
    }
    // `type -a "${CHROMEAPP}" > /dev/null 2>&1 || apps+=("${APP}")`
    if (!(await commandExists(chromeApp))) {
        apps.push(app);
    }
    // `type -a unzip > /dev/null 2>&1 || apps+=(unzip)`
    if (!(await commandExists("unzip"))) {
        apps.push("unzip");
    }
    // `if (("${#apps[@]}")); then`
    if (apps.length > 0) {
        core.info(`Installing ${apps.join(" ")}...`);
        // `export DEBIAN_FRONTEND=noninteractive`
        const env = { ...process.env, DEBIAN_FRONTEND: "noninteractive" };
        // `${sudo} apt-get update`
        await runWithSudo(sudo, "apt-get", ["update"], { env });
        // `${sudo} apt-get install -y --no-install-recommends "${apps[@]}"`
        await runWithSudo(sudo, "apt-get", ["install", "-y", "--no-install-recommends", ...apps], { env });
    }
}
/**
 * Run a command, prefixing with `sudo` when available, mirroring `${sudo} cmd`.
 */
async function runWithSudo(sudo, command, args, options) {
    if (sudo) {
        await exec.exec(sudo, [command, ...args], options);
    }
    else {
        await exec.exec(command, args, options);
    }
}
/**
 * Install ChromeDriver on Linux / macOS.
 */
export async function installOnUnix(opts) {
    const platform = process.platform;
    let { version, arch, chromeapp } = opts;
    // `sudo=$(command -v sudo)`
    const sudo = await resolveSudo();
    // `if [[ "${ARCH}" =~ ^linux64 ]]; then` ... apt dependency installation.
    // Extended to linux-arm64, which uses the same Google apt repository.
    if (isLinuxArch(arch)) {
        // `if [[ -z "${CHROMEAPP}" ]]; then CHROMEAPP=google-chrome-stable; fi`
        // The shell assigns this default to CHROMEAPP at the top of the linux64
        // block, and it persists for the rest of the script (version detection and
        // the final `command -v` check). Apply it in this scope so it propagates,
        // not just inside the dependency-install helper.
        if (!chromeapp) {
            chromeapp = "google-chrome-stable";
        }
        await installLinuxDependencies(sudo, chromeapp, arch);
    }
    // `if [[ "${ARCH}" =~ ^mac && -z "${CHROMEAPP}" ]]; then CHROMEAPP=...; fi`
    if (arch.startsWith("mac") && !chromeapp) {
        chromeapp = getDefaultChromePath("darwin");
    }
    // CHROME_VERSION (major): from VERSION when provided, else from the app.
    // When detected from the app, cache the full version string so the modern
    // (>=115) path below can reuse it instead of probing `--version` again.
    let majorVersion;
    let detectedFullVersion;
    if (version) {
        majorVersion = parseMajorVersion(version);
    }
    else {
        detectedFullVersion = await detectFullChromeVersion(platform, chromeapp);
        majorVersion = parseMajorVersion(detectedFullVersion);
    }
    core.info(`CHROME_VERSION=${majorVersion}`);
    // Linux arm64 ChromeDriver builds only exist from Chrome for Testing 153
    // onward: there is none in the legacy (<115) API nor in Chrome for Testing
    // 115-152. Fail with an explicit message instead of a generic "could not
    // resolve a download URL" (or a 404 from the legacy storage).
    if (arch === "linux-arm64" && !isSupportedLinuxArm64Version(majorVersion)) {
        throw new Error(`ChromeDriver ${version || detectedFullVersion} is not available for linux-arm64. ` +
            `Linux arm64 builds are only published for Chrome ${LINUX_ARM64_MIN_MAJOR_VERSION} and later.`);
    }
    const installPath = getInstallPath(platform);
    // -------------------------------------------------------------------------
    // Legacy (<115)
    // -------------------------------------------------------------------------
    if (isLegacyVersion(majorVersion)) {
        // `if [[ "${ARCH}" == "mac-arm64" ]]; then ARCH="mac64"; fi`
        const legacyArch = convertArchForLegacyAPI(arch);
        // `if [[ -z "${VERSION}" ]]; then VERSION=$(curl .../LATEST_RELEASE_$major); fi`
        if (!version) {
            version = await resolveLegacyVersion(majorVersion);
            core.info(`VERSION=${version}`);
        }
        // Download + unzip. Legacy zip has the `chromedriver` binary at the root.
        const downloaded = await downloadLegacyVersion(version, legacyArch);
        const source = path.join(downloaded.extractedDir, "chromedriver");
        // `${sudo} mv chromedriver /usr/local/bin/chromedriver`
        await sudoMove(sudo, source, installPath);
        // `exit` -- legacy path terminates without printing versions.
        return {
            chromedriverVersion: downloaded.version,
            chromedriverPath: installPath,
            chromeVersion: detectedFullVersion ?? "",
        };
    }
    // -------------------------------------------------------------------------
    // Modern (>=115)
    // -------------------------------------------------------------------------
    // Reuse the full version detected above rather than probing
    // `<chromeapp> --version` again. Reaching this branch with an empty `version`
    // means the detection branch ran earlier, so `detectedFullVersion` is set.
    if (!version) {
        version = detectedFullVersion;
        core.info(`VERSION=${version}`);
    }
    // `if [[ "${ARCH}" == "mac64" ]]; then ARCH="mac-x64"; fi`
    const modernArch = convertArchForModernAPI(arch);
    // Fetch JSON, extract URL, with version3 fallback (handled in version.ts).
    const resolved = await resolveModernDownload(version, modernArch);
    version = resolved.version;
    const url = resolved.url;
    core.info(`Installing ChromeDriver ${version} for ${modernArch}`);
    core.info(`Downloading ${url}...`);
    // Download + unzip. Modern Unix zip nests the binary under
    // `chromedriver-${arch}/chromedriver`.
    const extractedDir = await downloadAndExtractZip(url);
    core.info("Installing chromedriver to /usr/local/bin");
    const source = path.join(extractedDir, `chromedriver-${modernArch}`, "chromedriver");
    // `${sudo} mv "chromedriver-${ARCH}/chromedriver" /usr/local/bin/chromedriver`
    await sudoMove(sudo, source, installPath);
    // `if command -v "${CHROMEAPP}" >/dev/null; then echo Chrome version:; "${CHROMEAPP}" --version; fi`
    if (await commandExists(chromeapp)) {
        core.info("Chrome version:");
        // Quote the path: @actions/exec splits the command line on spaces (see
        // version.ts), so a chromeapp path containing spaces must be quoted.
        await exec.exec(`"${chromeapp}"`, ["--version"]);
    }
    // `echo Chromedriver version:; /usr/local/bin/chromedriver --version`
    core.info("Chromedriver version:");
    await exec.exec(installPath, ["--version"]);
    return {
        chromedriverVersion: version,
        chromedriverPath: installPath,
        chromeVersion: detectedFullVersion ?? "",
    };
}
