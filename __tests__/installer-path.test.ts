/**
 * Unit tests for the PATH handling (`src/installer/path.ts`).
 */

import { jest } from "@jest/globals";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

jest.unstable_mockModule("@actions/core", () => ({
  addPath: jest.fn(),
  info: jest.fn(),
  warning: jest.fn(),
}));
jest.unstable_mockModule("@actions/io", () => ({ which: jest.fn() }));

const core = jest.mocked(await import("@actions/core"));
const io = jest.mocked(await import("@actions/io"));
const { ensureOnPath } = await import("../src/installer/path.js");

const UNIX_BINARY = "/usr/local/bin/chromedriver";
const WINDOWS_DIR = "C:\\SeleniumWebDrivers\\ChromeDriver";
const WINDOWS_BINARY = `${WINDOWS_DIR}\\chromedriver.exe`;

const originalPath = process.env.PATH;

beforeEach(() => {
  jest.clearAllMocks();
});
afterEach(() => {
  process.env.PATH = originalPath;
});

describe("ensureOnPath (Linux / macOS)", () => {
  it.each(["linux", "darwin"] as const)(
    "does nothing on %s when chromedriver is the installed one",
    async (platform) => {
      io.which.mockResolvedValue(UNIX_BINARY);
      await ensureOnPath(UNIX_BINARY, platform);
      expect(core.warning).not.toHaveBeenCalled();
      expect(core.addPath).not.toHaveBeenCalled();
    },
  );

  it("warns, without changing PATH, when chromedriver is not found", async () => {
    process.env.PATH = "/usr/bin";
    io.which.mockResolvedValue("");
    await ensureOnPath(UNIX_BINARY, "linux");
    expect(core.warning).toHaveBeenCalledTimes(1);
    expect(core.warning).toHaveBeenCalledWith(
      expect.stringMatching(/not on PATH.*`chromedriver-path` output/),
    );
    expect(core.addPath).not.toHaveBeenCalled();
  });

  it("warns, without changing PATH, when another chromedriver comes first", async () => {
    io.which.mockResolvedValue("/opt/other/chromedriver");
    await ensureOnPath(UNIX_BINARY, "linux");
    expect(core.warning).toHaveBeenCalledTimes(1);
    expect(core.warning).toHaveBeenCalledWith(
      expect.stringContaining("runs /opt/other/chromedriver"),
    );
    expect(core.addPath).not.toHaveBeenCalled();
  });

  it("accepts a symlink to the installed binary", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "path-test-"));
    try {
      const binary = path.join(dir, "installed");
      const link = path.join(dir, "link");
      fs.writeFileSync(binary, "");
      try {
        fs.symlinkSync(binary, link);
      } catch (error) {
        // Creating symlinks can require a privilege on Windows.
        if ((error as NodeJS.ErrnoException).code === "EPERM") return;
        throw error;
      }
      io.which.mockResolvedValue(link);
      await ensureOnPath(binary, "linux");
      expect(core.warning).not.toHaveBeenCalled();
    } finally {
      fs.rmSync(dir, { recursive: true });
    }
  });
});

describe("ensureOnPath (Windows)", () => {
  it.each([
    WINDOWS_DIR,
    `${WINDOWS_DIR}\\`,
    WINDOWS_DIR.toLowerCase(),
    "C:/SeleniumWebDrivers/ChromeDriver",
  ])("keeps PATH as it is when it contains %s", async (entry) => {
    process.env.PATH = `C:\\Windows;;${entry};C:\\Tools`;
    io.which.mockResolvedValue(WINDOWS_BINARY.toLowerCase());
    await ensureOnPath(WINDOWS_BINARY, "win32");
    expect(core.addPath).not.toHaveBeenCalled();
    expect(core.warning).not.toHaveBeenCalled();
  });

  it.each(["C:\\Windows", `${WINDOWS_DIR}\\old`, ""])(
    "adds the install directory when PATH is '%s'",
    async (value) => {
      process.env.PATH = value;
      io.which.mockResolvedValue(WINDOWS_BINARY);
      await ensureOnPath(WINDOWS_BINARY, "win32");
      expect(core.addPath).toHaveBeenCalledTimes(1);
      expect(core.addPath).toHaveBeenCalledWith(WINDOWS_DIR);
      expect(core.warning).not.toHaveBeenCalled();
      // `which` has to see the updated PATH.
      expect(core.addPath.mock.invocationCallOrder[0]).toBeLessThan(
        io.which.mock.invocationCallOrder[0],
      );
    },
  );

  it("warns when another chromedriver comes first", async () => {
    process.env.PATH = `C:\\Tools;${WINDOWS_DIR}`;
    io.which.mockResolvedValue("C:\\Tools\\chromedriver.exe");
    await ensureOnPath(WINDOWS_BINARY, "win32");
    expect(core.addPath).not.toHaveBeenCalled();
    expect(core.warning).toHaveBeenCalledWith(
      expect.stringContaining("runs C:\\Tools\\chromedriver.exe"),
    );
  });
});
