/** Unit tests for src/installer/zip.ts, with archives built in memory. */

import { promises as fs } from "fs";
import * as os from "os";
import * as path from "path";
import { crc32, deflateRawSync } from "zlib";

import { extractZipWithNode } from "../src/installer/zip.js";

interface Entry {
  name: string;
  data?: string;
  mode?: number;
  method?: number;
  flags?: number;
  crc?: number;
  size?: number;
}

function buildZip(entries: Entry[], comment = ""): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name);
    const data = Buffer.from(entry.data ?? "");
    const method = entry.method ?? 8;
    const body = method === 8 ? deflateRawSync(data) : data;
    // An extra field only in the local header, as real archives may have.
    const extra = Buffer.alloc(4);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(extra.length, 28);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(entry.flags ?? 0, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(entry.crc ?? crc32(data), 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(entry.size ?? data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(((entry.mode ?? 0o100644) << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);

    locals.push(local, name, extra, body);
    centrals.push(central, name);
    offset += 30 + name.length + extra.length + body.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(comment.length, 20);
  return Buffer.concat([...locals, directory, end, Buffer.from(comment)]);
}

describe("extractZipWithNode", () => {
  let dir: string;
  let dest: string;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "zip-test-"));
    dest = path.join(dir, "dest");
    await fs.mkdir(dest);
  });
  afterEach(async () => {
    await fs.rm(dir, { recursive: true });
  });

  async function extract(zip: Buffer): Promise<void> {
    const file = path.join(dir, "a.zip");
    await fs.writeFile(file, zip);
    await extractZipWithNode(file, dest);
  }

  it("extracts deflated, stored, nested and empty entries", async () => {
    await extract(
      buildZip(
        [
          { name: "driver/" },
          { name: "driver/chromedriver", data: "x".repeat(5000) },
          { name: "LICENSE", data: "license", method: 0 },
          { name: "empty" },
        ],
        "a comment",
      ),
    );

    const read = (name: string) => fs.readFile(path.join(dest, name), "utf8");
    await expect(read("driver/chromedriver")).resolves.toBe("x".repeat(5000));
    await expect(read("LICENSE")).resolves.toBe("license");
    await expect(read("empty")).resolves.toBe("");
  });

  // Windows has no executable bits.
  (process.platform === "win32" ? it.skip : it)(
    "keeps the executable bits",
    async () => {
      await extract(
        buildZip([
          { name: "chromedriver", data: "a", mode: 0o100755 },
          { name: "LICENSE", data: "b", mode: 0o100644 },
        ]),
      );

      const mode = async (name: string) =>
        (await fs.stat(path.join(dest, name))).mode & 0o111;
      await expect(mode("chromedriver")).resolves.not.toBe(0);
      await expect(mode("LICENSE")).resolves.toBe(0);
    },
  );

  it.each<[string, Entry, RegExp]>([
    ["a CRC mismatch", { name: "a", data: "abc", crc: 1 }, /corrupted/],
    ["a size mismatch", { name: "a", data: "abc", size: 9 }, /corrupted/],
    ["more data than declared", { name: "a", data: "abc", size: 1 }, /./],
    ["path traversal", { name: "../evil", data: "abc" }, /outside/],
    ["an absolute path", { name: "/evil", data: "abc" }, /outside/],
    ["encryption", { name: "a", data: "abc", flags: 1 }, /Unsupported/],
    ["an unknown method", { name: "a", data: "abc", method: 9 }, /Unsupported/],
  ])("rejects %s", async (_name, entry, message) => {
    await expect(extract(buildZip([entry]))).rejects.toThrow(message);
    await expect(fs.readdir(dest)).resolves.toEqual([]);
  });

  it.each([
    ["an empty file", Buffer.alloc(0)],
    ["a file that is not a zip", Buffer.from("<html>".repeat(100))],
    [
      "a truncated archive",
      buildZip([{ name: "a", data: "abc" }]).subarray(0, 60),
    ],
  ])("rejects %s", async (_name, zip) => {
    await expect(extract(zip)).rejects.toThrow(
      "end of central directory not found",
    );
  });
});
