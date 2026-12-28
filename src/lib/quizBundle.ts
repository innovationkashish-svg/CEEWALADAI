/**
 * Turns whatever the admin uploads into LaTeX source + the images it refers to:
 *  - a single .tex / .txt file (math only, or with base64 images inside)
 *  - a .zip with a .tex file and its image files (any folders), and/or base64 inside the .tex
 *  - several files picked together (.tex + .png/.jpg …)
 * \input{} / \include{} files from the zip are pulled in, so multi-file Overleaf projects work.
 */
import { readZip } from "@/lib/zipReader";

export interface QuizBundle {
  source: string;
  /** Image files by lower-case path (relative to the main .tex) and by bare file name → data URL. */
  images: Record<string, string>;
  /** "quiz.zip · paper.tex · 6 images" */
  label: string;
  notes: string[];
}

const TEXT = /\.(tex|ltx|txt)$/i;
const IMAGE_MIME: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  svg: "image/svg+xml", bmp: "image/bmp", avif: "image/avif",
};
const NOT_WEB = /\.(pdf|eps|ps|tif|tiff|heic)$/i;
const JUNK = /(^|\/)(__MACOSX\/|\._|\.DS_Store$|Thumbs\.db$)/i;

const ext = (p: string) => p.split(".").pop()?.toLowerCase() ?? "";
const base = (p: string) => p.split("/").pop() ?? p;
const dir = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/") + 1) : "");

function toDataUrl(bytes: Uint8Array, mime: string): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}

function decodeText(bytes: Uint8Array): string {
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  // Old Windows editors save as Windows-1252; fall back when UTF-8 shows replacement marks.
  return utf8.includes("�") ? new TextDecoder("windows-1252").decode(bytes) : utf8;
}

/** Normalise "./img/../fig.png" → "fig.png" (lower-case, forward slashes). */
export function normalizePath(p: string): string {
  const out: string[] = [];
  for (const part of p.replace(/\\/g, "/").toLowerCase().split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

export async function readQuizUpload(picked: File[]): Promise<QuizBundle> {
  const texts = new Map<string, string>();
  const imageFiles = new Map<string, string>(); // path → data URL
  const notes: string[] = [];
  const labels: string[] = [];

  const take = async (path: string, size: number, read: () => Promise<Uint8Array>) => {
    if (JUNK.test(path)) return;
    const e = ext(path);
    if (TEXT.test(path)) {
      texts.set(path, decodeText(await read()));
    } else if (IMAGE_MIME[e]) {
      if (size > 15 * 1024 * 1024) { notes.push(`${base(path)} is over 15 MB and was skipped. Make it smaller.`); return; }
      imageFiles.set(path, toDataUrl(await read(), IMAGE_MIME[e]));
    } else if (NOT_WEB.test(path)) {
      notes.push(`${base(path)}: ${e.toUpperCase()} images can't be shown in the app. Save it as PNG or JPG with the same name.`);
    }
  };

  for (const file of picked) {
    if (/\.zip$/i.test(file.name) || file.type === "application/zip" || file.type === "application/x-zip-compressed") {
      const entries = await readZip(file);
      for (const entry of entries) await take(entry.path, entry.size, entry.read);
      labels.push(file.name);
    } else {
      await take(file.name, file.size, async () => new Uint8Array(await file.arrayBuffer()));
    }
  }

  if (!texts.size) throw new Error("No .tex file found. Put the LaTeX (.tex) file in the zip, or choose it with the images.");

  // The main file: the one with \begin{document} (largest if several); else every .tex file in name order.
  const all = [...texts.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const mains = all.filter((p) => /\\begin\{document\}/.test(texts.get(p)!)).sort((a, b) => texts.get(b)!.length - texts.get(a)!.length);
  const main = mains[0];
  const used = new Set<string>();

  // Pull \input{} / \include{} / \subfile{} files in place.
  const findText = (from: string, name: string) => {
    const want = [name, `${name}.tex`].map((n) => normalizePath(dir(from) + n));
    return all.find((p) => want.includes(normalizePath(p))) ?? all.find((p) => [name, `${name}.tex`].map((n) => base(normalizePath(n))).includes(base(p).toLowerCase()));
  };
  const expand = (path: string, depth: number): string => {
    used.add(path);
    return texts.get(path)!.replace(/\\(?:input|include|subfile)\s*\{([^}]+)\}/g, (whole, name: string) => {
      const hit = depth < 6 ? findText(path, name.trim()) : undefined;
      return hit && !used.has(hit) ? `\n${expand(hit, depth + 1)}\n` : whole;
    });
  };
  const source = main ? expand(main, 0) : all.map((p) => expand(p, 0)).join("\n\n");
  if (main && mains.length > 1) notes.push(`Several .tex files have \\begin{document}; using ${base(main)}.`);

  // Image keys: path relative to the main .tex, full path and bare file name (if unique).
  const root = main ? dir(main) : "";
  const images: Record<string, string> = {};
  const byName = new Map<string, number>();
  for (const p of imageFiles.keys()) byName.set(base(p).toLowerCase(), (byName.get(base(p).toLowerCase()) ?? 0) + 1);
  for (const [p, data] of imageFiles) {
    images[normalizePath(p)] = data;
    if (root && normalizePath(p).startsWith(normalizePath(root) + "/")) images[normalizePath(p).slice(normalizePath(root).length + 1)] = data;
    if (byName.get(base(p).toLowerCase()) === 1) images[base(p).toLowerCase()] = data;
  }

  const tex = main ? base(main) : `${texts.size} .tex file${texts.size > 1 ? "s" : ""}`;
  labels.push(tex);
  if (imageFiles.size) labels.push(`${imageFiles.size} image${imageFiles.size > 1 ? "s" : ""}`);
  return { source, images, label: labels.join(" · "), notes };
}
