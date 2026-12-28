import { readZip } from "@/lib/zipReader";

export interface ApkInfo { packageName: string; versionName: string; versionCode: number }

const VERSION_CODE = 0x0101021b;
const VERSION_NAME = 0x0101021c;

/** Reads the app id and version from an APK, so the admin can't publish the wrong file or mistype the version. */
export async function readApkInfo(file: Blob): Promise<ApkInfo> {
  const entry = await readZip(file).then((all) => all.find((e) => e.path === "AndroidManifest.xml")).catch(() => undefined);
  if (!entry) throw new Error("This is not an Android app (APK) file.");
  const info = parseManifest(await entry.read());
  if (!info.packageName || !info.versionName) throw new Error("Could not read the version of this APK.");
  return info;
}

/** The manifest inside an APK is Android's binary XML; only the first <manifest> tag is needed. */
function parseManifest(bytes: Uint8Array): ApkInfo {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (o: number) => v.getUint16(o, true);
  const u32 = (o: number) => v.getUint32(o, true);
  let text: (i: number) => string = () => "";
  let ids: number[] = [];

  for (let at = u16(2); at + 8 <= bytes.length;) {
    const type = u16(at);
    const size = u32(at + 4);
    if (size < 8) break;
    if (type === 0x0001) { // string pool
      const pool = at;
      const utf8 = Boolean(u32(pool + 16) & 0x100);
      const strings = pool + u32(pool + 20);
      const count = u32(pool + 8);
      text = (i) => {
        if (i >= count) return "";
        let p = strings + u32(pool + 28 + i * 4);
        if (utf8) {
          p += bytes[p] & 0x80 ? 2 : 1; // length in characters
          let n = bytes[p++];
          if (n & 0x80) n = ((n & 0x7f) << 8) | bytes[p++];
          return new TextDecoder().decode(bytes.subarray(p, p + n));
        }
        const n = u16(p);
        return new TextDecoder("utf-16le").decode(bytes.subarray(p + 2, p + 2 + n * 2));
      };
    } else if (type === 0x0180) { // attribute ids
      ids = Array.from({ length: (size - 8) / 4 }, (_, i) => u32(at + 8 + i * 4));
    } else if (type === 0x0102) { // first tag: <manifest>
      const info: ApkInfo = { packageName: "", versionName: "", versionCode: 0 };
      const body = at + 16;
      const first = body + u16(body + 8);
      const step = u16(body + 10);
      for (let i = 0; i < u16(body + 12); i++) {
        const a = first + i * step;
        const name = u32(a + 4);
        const data = u32(a + 16);
        if (ids[name] === VERSION_CODE) info.versionCode = data;
        else if (ids[name] === VERSION_NAME) info.versionName = text(data);
        else if (text(name) === "package") info.packageName = text(data);
      }
      return info;
    }
    at += size;
  }
  return { packageName: "", versionName: "", versionCode: 0 };
}
