/**
 * Minimal zip extraction for Linux / macOS environments without `unzip`.
 *
 * Supports what the ChromeDriver archives use: stored / deflated entries
 * without encryption, zip64 or multiple disks. Anything else is rejected.
 */
import { promises as fs } from "fs";
import * as path from "path";
import { crc32, inflateRawSync } from "zlib";
const END_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const END_SIZE = 22;
const MAX_COMMENT_SIZE = 0xffff;
/** Extract `zipPath` into the existing directory `dest`. */
export async function extractZipWithNode(zipPath, dest) {
    const zip = await fs.readFile(zipPath);
    const root = path.resolve(dest);
    const end = findEndRecord(zip);
    const count = zip.readUInt16LE(end + 10);
    let offset = zip.readUInt32LE(end + 16);
    for (let i = 0; i < count; i++) {
        expectSignature(zip, offset, CENTRAL_SIGNATURE);
        const flags = zip.readUInt16LE(offset + 8);
        const method = zip.readUInt16LE(offset + 10);
        const expectedCrc = zip.readUInt32LE(offset + 16);
        const compressedSize = zip.readUInt32LE(offset + 20);
        const size = zip.readUInt32LE(offset + 24);
        const nameLength = zip.readUInt16LE(offset + 28);
        const extraLength = zip.readUInt16LE(offset + 30);
        const commentLength = zip.readUInt16LE(offset + 32);
        // The upper half holds the Unix mode, including the executable bits.
        const mode = (zip.readUInt32LE(offset + 38) >>> 16) & 0o777;
        const localOffset = zip.readUInt32LE(offset + 42);
        const name = zip.toString("utf8", offset + 46, offset + 46 + nameLength);
        offset += 46 + nameLength + extraLength + commentLength;
        const target = path.resolve(root, name);
        if (target !== root && !target.startsWith(root + path.sep)) {
            throw new Error(`Invalid zip: "${name}" is outside of the destination`);
        }
        if (name.endsWith("/")) {
            await fs.mkdir(target, { recursive: true });
            continue;
        }
        if (flags & 1 || (method !== 0 && method !== 8)) {
            throw new Error(`Unsupported zip: "${name}" uses method ${method}`);
        }
        expectSignature(zip, localOffset, LOCAL_SIGNATURE);
        // The local header has its own name / extra lengths.
        const start = localOffset +
            30 +
            zip.readUInt16LE(localOffset + 26) +
            zip.readUInt16LE(localOffset + 28);
        const compressed = zip.subarray(start, start + compressedSize);
        const data = method === 8
            ? inflateRawSync(compressed, { maxOutputLength: Math.max(size, 1) })
            : compressed;
        if (data.length !== size || crc32(data) !== expectedCrc) {
            throw new Error(`Invalid zip: "${name}" is corrupted`);
        }
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, data, { mode: mode || 0o644 });
    }
}
/** Find the end of central directory record, which a comment may follow. */
function findEndRecord(zip) {
    const last = zip.length - END_SIZE;
    const first = Math.max(0, last - MAX_COMMENT_SIZE);
    for (let offset = last; offset >= first; offset--) {
        if (zip.readUInt32LE(offset) === END_SIGNATURE) {
            return offset;
        }
    }
    throw new Error("Invalid zip: end of central directory not found");
}
function expectSignature(zip, offset, signature) {
    if (offset + 4 > zip.length || zip.readUInt32LE(offset) !== signature) {
        throw new Error("Invalid zip: unexpected record");
    }
}
