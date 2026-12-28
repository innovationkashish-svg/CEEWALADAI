/**
 * Minimal .zip reader for the browser (no dependency): stored and deflated entries,
 * unpacked with the built-in DecompressionStream. Enough for "quiz.tex + images" bundles
 * made by Windows "Send to → Compressed folder", macOS "Compress", 7-Zip, WinRAR (zip) or Overleaf.
 */

export interface ZipEntry {
  /** Path inside the zip, with forward slashes. */
  path: string;
  size: number;
  read: () => Promise<Uint8Array>;
}

const u16 = (v: DataView, o: number) => v.getUint16(o, true);
const u32 = (v: DataView, o: number) => v.getUint32(o, true);

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot open .zip files. Update Chrome/Edge or upload the .tex file instead.");
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function readZip(file: Blob): Promise<ZipEntry[]> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

  // End of central directory: last 22 bytes + up to 64 KB comment.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (u32(view, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("This is not a valid .zip file.");

  const count = u16(view, eocd + 10);
  let p = u32(view, eocd + 16);
  if (p === 0xffffffff || count === 0xffff) throw new Error("This .zip is too large (ZIP64). Make a smaller zip.");

  const names = new TextDecoder("utf-8");
  const entries: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (u32(view, p) !== 0x02014b50) throw new Error("The .zip file is damaged.");
    const flags = u16(view, p + 8);
    const method = u16(view, p + 10);
    const compressed = u32(view, p + 20);
    const size = u32(view, p + 24);
    const nameLen = u16(view, p + 28);
    const extraLen = u16(view, p + 30);
    const commentLen = u16(view, p + 32);
    const local = u32(view, p + 42);
    const path = names.decode(buf.subarray(p + 46, p + 46 + nameLen)).replace(/\\/g, "/");
    p += 46 + nameLen + extraLen + commentLen;

    if (path.endsWith("/")) continue; // folder
    entries.push({
      path,
      size,
      read: async () => {
        if (flags & 1) throw new Error(`"${path}" is password-protected. Zip it without a password.`);
        if (u32(view, local) !== 0x04034b50) throw new Error("The .zip file is damaged.");
        const start = local + 30 + u16(view, local + 26) + u16(view, local + 28);
        const data = buf.subarray(start, start + compressed);
        if (method === 0) return data;
        if (method === 8) return inflateRaw(data);
        throw new Error(`"${path}" uses an unsupported zip compression. Re-zip with normal (Deflate) compression.`);
      },
    });
  }
  return entries;
}
