/**
 * Minimal ZIP reader for the Theme Builder download.
 * Supports "stored" and "deflate" entries and uses the native DecompressionStream,
 * so no additional dependency is needed.
 */

export interface ZipEntry {
  name: string;
  read: () => Promise<string>;
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;

export function isZip(buffer: ArrayBuffer) {
  return (
    buffer.byteLength >= 4 &&
    new DataView(buffer).getUint32(0, true) === LOCAL_SIGNATURE
  );
}

function findEndOfCentralDirectory(view: DataView) {
  // The EOCD record is at least 22 bytes and may be followed by a comment (max. 65535 bytes).
  const min = Math.max(0, view.byteLength - 22 - 0xffff);
  for (let i = view.byteLength - 22; i >= min; i--) {
    if (view.getUint32(i, true) === EOCD_SIGNATURE) return i;
  }
  throw new Error("The ZIP file is invalid or damaged.");
}

async function inflateRaw(data: Uint8Array) {
  const stream = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function readZip(buffer: ArrayBuffer): ZipEntry[] {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder();

  const eocd = findEndOfCentralDirectory(view);
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  if (offset === 0xffffffff || count === 0xffff) {
    throw new Error("ZIP64 files are not supported.");
  }

  const entries: ZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (view.getUint32(offset, true) !== CENTRAL_SIGNATURE) {
      throw new Error("The ZIP file is invalid or damaged.");
    }
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(
      bytes.subarray(offset + 46, offset + 46 + nameLength),
    );
    offset += 46 + nameLength + extraLength + commentLength;

    if (name.endsWith("/")) continue; // directory

    entries.push({
      name,
      read: async () => {
        if (view.getUint32(localOffset, true) !== LOCAL_SIGNATURE) {
          throw new Error(`Cannot read "${name}" from the ZIP file.`);
        }
        // The local header has its own name/extra lengths, sizes come from the central directory.
        const start =
          localOffset +
          30 +
          view.getUint16(localOffset + 26, true) +
          view.getUint16(localOffset + 28, true);
        const data = bytes.subarray(start, start + compressedSize);
        if (method === METHOD_STORED) return decoder.decode(data);
        if (method === METHOD_DEFLATE)
          return decoder.decode(await inflateRaw(data));
        throw new Error(
          `"${name}" uses an unsupported compression method (${method}).`,
        );
      },
    });
  }
  return entries;
}

const baseName = (path: string) => path.split("/").pop() ?? path;

/** Picks the token file from a Theme Builder download. */
export function findThemeFile(entries: ZipEntry[]) {
  const files = entries.filter(
    (e) => !e.name.startsWith("__MACOSX/") && !baseName(e.name).startsWith("."),
  );
  return (
    files.find((e) => baseName(e.name) === "theme.tokens.json") ??
    files.find((e) => /\.tokens\.json$/i.test(e.name)) ??
    files.find((e) => /-figma-custom-colors\.json$/i.test(e.name))
  );
}
