import { memo, useMemo } from "react";
import katex from "katex";
import "katex/contrib/mhchem"; // \ce{} and \pu{} for chemistry
import "katex/dist/katex.min.css";

/**
 * Renders text that may contain LaTeX:
 *  - inline math:  $...$  or  \(...\)
 *  - display math: $$...$$  or  \[...\]  or  \begin{equation|align|gather|...}...\end{...}
 *  - chemistry:    \ce{H2SO4 -> ...} and \pu{} work inside math or on their own
 *  - images:       ![](https://...) or ![w=60%](data:image/png;base64,...) drawn at that exact spot
 * Plain text keeps its line breaks. Bad LaTeX shows the source in red instead of crashing.
 */

type Part = { kind: "text" | "inline" | "display" | "image"; value: string; width?: string };

const IMAGE = /^!\[([^\]]*)\]\(\s*((?:https?:\/\/|data:image\/|\/)[^)\s]+)\s*\)/i;

const ENV = /^\\begin\{(equation|align|gather|multline|eqnarray|alignat|flalign)(\*?)\}([\s\S]*?)\\end\{\1\2\}/;

/** Read a {...} group starting at `i` (which must be "{"); returns the end index (exclusive). */
function braceEnd(src: string, i: number) {
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const ch = src[j];
    if (ch === "\\") { j++; continue; }
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return j + 1;
  }
  return -1;
}

export function splitMath(input: string): Part[] {
  const src = String(input ?? "");
  const parts: Part[] = [];
  let text = "";
  const flush = () => { if (text) { parts.push({ kind: "text", value: text }); text = ""; } };
  const push = (kind: Part["kind"], value: string) => { flush(); parts.push({ kind, value }); };

  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);
    const ch = src[i];

    if (ch === "\\") {
      const next = src[i + 1];
      if (next === "$" || next === "%" || next === "&" || next === "#" || next === "_") { text += next; i += 2; continue; }
      if (next === "[" || next === "(") {
        const close = next === "[" ? "\\]" : "\\)";
        const end = src.indexOf(close, i + 2);
        if (end > -1) { push(next === "[" ? "display" : "inline", src.slice(i + 2, end)); i = end + 2; continue; }
      }
      const env = rest.match(ENV);
      if (env) {
        const body = env[3];
        const aligned = env[1] === "equation" || env[1] === "multline" ? body : `\\begin{aligned}${body}\\end{aligned}`;
        push("display", aligned.replace(/\\label\{[^}]*\}|\\nonumber|\\notag/g, ""));
        i += env[0].length;
        continue;
      }
      // Chemistry / units written outside $...$
      const chem = rest.match(/^\\(ce|pu)\s*\{/);
      if (chem) {
        const open = i + chem[0].length - 1;
        const end = braceEnd(src, open);
        if (end > -1) { push("inline", src.slice(i, end)); i = end; continue; }
      }
    }

    if (ch === "!" && src[i + 1] === "[") {
      const img = rest.match(IMAGE);
      if (img) {
        text = text.replace(/\n$/, ""); // the <img> is a block already
        flush();
        const width = img[1].match(/^w=(\d+(?:\.\d+)?(?:%|px))$/)?.[1];
        parts.push({ kind: "image", value: img[2], width });
        i += img[0].length;
        if (src[i] === "\n") i++; // the image is its own block; drop the line break after it
        continue;
      }
    }

    if (ch === "$") {
      if (src[i + 1] === "$") {
        const end = src.indexOf("$$", i + 2);
        if (end > -1) { push("display", src.slice(i + 2, end)); i = end + 2; continue; }
      } else {
        let end = i + 1;
        while (end < src.length && (src[end] !== "$" || src[end - 1] === "\\")) end++;
        if (end < src.length && end > i + 1) { push("inline", src.slice(i + 1, end)); i = end + 1; continue; }
      }
    }

    text += ch;
    i++;
  }
  flush();
  return parts;
}

const cache = new Map<string, string>();
function render(tex: string, displayMode: boolean) {
  const key = `${displayMode ? "D" : "I"}${tex}`;
  let html = cache.get(key);
  if (html === undefined) {
    try {
      html = katex.renderToString(tex.trim(), { displayMode, throwOnError: false, errorColor: "#dc2626", strict: "ignore", trust: false, output: "html" });
    } catch {
      html = `<span style="color:#dc2626">${tex.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</span>`;
    }
    if (cache.size > 2000) cache.clear();
    cache.set(key, html);
  }
  return html;
}

/** True when the text has anything MathText would render as math. */
export const hasMath = (s: string) => /\$|\\\(|\\\[|\\begin\{|\\ce\{|\\pu\{|!\[[^\]]*\]\(/.test(s || "");

/** The text with image tokens swapped for a small marker (one-line previews, search, notifications). */
export const stripImages = (s: string) => String(s || "").replace(/!\[[^\]]*\]\([^)]*\)/g, " 🖼 ").replace(/[ \t]+/g, " ").trim();

export const MathText = memo(function MathText({ children, className = "" }: { children: string | null | undefined; className?: string }) {
  const parts = useMemo(() => splitMath(String(children ?? "")), [children]);
  return (
    <span className={`math-text ${className}`}>
      {parts.map((p, n) =>
        p.kind === "image"
          ? (
            <img
              key={n}
              src={p.value}
              alt=""
              loading="lazy"
              draggable={false}
              className="my-2 block h-auto max-h-80 max-w-full rounded-lg bg-white object-contain"
              style={p.width ? { width: p.width } : undefined}
            />
          )
          : p.kind === "text"
          ? <span key={n}>{p.value}</span>
          : <span key={n} className={p.kind === "display" ? "block" : undefined} dangerouslySetInnerHTML={{ __html: render(p.value, p.kind === "display") }} />,
      )}
    </span>
  );
});
