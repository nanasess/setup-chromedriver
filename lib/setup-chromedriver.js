import * as core from "@actions/core";
import * as os from "os";
import { installOnUnix } from "./installer/unix.js";
import { installOnWindows } from "./installer/windows.js";
const REPLACEMENT = "uses: nanasess/setup-chromedriver@v4.0.0";
const MIGRATION_URL = "https://github.com/nanasess/setup-chromedriver#-migrating-from-an-older-version";
/** Ask users of the frozen `master` branch to move to a release. */
async function warnDeprecatedBranch() {
    core.warning("nanasess/setup-chromedriver@master is deprecated and receives no updates, including security fixes. " +
        `Please change the step to "${REPLACEMENT}" or pin a full commit SHA. ` +
        `See ${MIGRATION_URL}`);
    try {
        await core.summary
            .addRaw("### ⚠️ `nanasess/setup-chromedriver@master` is deprecated\n\n")
            .addRaw("The `master` branch receives no updates, including security fixes. " +
            "Please move to a release:\n\n")
            .addRaw("```diff\n" +
            "-- uses: nanasess/setup-chromedriver@master\n" +
            `+- ${REPLACEMENT}\n` +
            "```\n\n")
            .addRaw(`[What to check when migrating](${MIGRATION_URL})\n`)
            .write();
    }
    catch (error) {
        // The notice must never break a workflow, e.g. when the summary file is
        // missing or not writable.
        core.debug(`Could not write the job summary: ${error}`);
    }
}
async function run() {
    try {
        console.log(`##setup chromedriver`);
        await warnDeprecatedBranch();
        const version = core.getInput("chromedriver-version", { required: false });
        const chromeapp = core.getInput("chromeapp", { required: false });
        const plat = process.platform;
        let arch = "linux";
        switch (plat) {
            case "win32":
                arch = plat;
                break;
            case "darwin":
                // Check if running on ARM64 macOS (Apple Silicon)
                if (os.arch() === "arm64") {
                    arch = "mac-arm64";
                }
                else {
                    arch = "mac64";
                }
                break;
            default:
            case "linux":
                arch = "linux64";
        }
        if (arch == "win32") {
            await installOnWindows({ version, chromeapp });
        }
        else {
            await installOnUnix({ version, arch, chromeapp });
        }
    }
    catch (error) {
        if (error instanceof Error) {
            core.setFailed(error.message);
        }
        else {
            throw error;
        }
    }
}
run();
