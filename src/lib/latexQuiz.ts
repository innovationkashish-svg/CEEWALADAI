/**
 * Turns a LaTeX (or plain text) question paper into MCQs, keeping all math, derivatives and
 * chemistry (\ce{}) as LaTeX so MathText can render it.
 *
 * Understands, in any mix:
 *  - exam class:   \question … \begin{choices} \choice … \CorrectChoice … \end{choices} \begin{solution} … \end{solution}
 *  - enumerate:    \item question  \begin{enumerate} \item opt … \end{enumerate}   (also tasks / oneparchoice / checkboxes)
 *  - answers:      \CorrectChoice, \item*, \item[*], \answer{b}, \ans{2}, "% ans: c", "Answer: (b)", "Ans. B"
 *  - explanations: solution env, \explanation{}, \solution{}, "Solution: …", "Explanation: …"
 *  - plain text:   "1. Question  (a) … (b) … (c) … (d) …  Ans: b"
 *  - \section{Physics} sets the subject, \subsection{Kinematics} the chapter, \title / \date / \institute the test details.
 *  - images:       \includegraphics[width=0.6\textwidth]{data:image/png;base64,...} (or raw base64, or an https link),
 *                  \img{...}, \begin{base64image}...\end{base64image}, ![](...) and bare data:image/... URIs.
 *                  Each image stays exactly where it was written (question, option or solution) as a
 *                  "![w=60%](src)" token that MathText draws.
 */

export interface ParsedQuestion {
  q: string;
  options: string[];
  /** -1 when the file did not say which option is right. */
  answer: number;
  explanation: string;
  subject: string;
  chapter: string;
}

export interface ParsedQuiz {
  title: string;
  institute: string;
  date: string; // YYYY-MM-DD when it could be read
  questions: ParsedQuestion[];
  warnings: string[];
}

const OPTION_ENVS = new Set(["choices", "oneparchoices", "oneparchoice", "checkboxes", "oneparcheckboxes", "tasks", "options", "mcq"]);
const LIST_ENVS = new Set(["enumerate", "itemize", "questions", "parts", "enumerate*", "compactenum", "asparaenum", "inparaenum"]);
const SOLUTION_ENVS = new Set(["solution", "explanation", "answer", "sol", "solutionorbox", "solutionordottedlines"]);

/* ── helpers ── */

function readGroup(src: string, open: number): { body: string; end: number } | null {
  if (src[open] !== "{") return null;
  let depth = 0;
  for (let j = open; j < src.length; j++) {
    const ch = src[j];
    if (ch === "\\") { j++; continue; }
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return { body: src.slice(open + 1, j), end: j + 1 };
  }
  return null;
}

function command(src: string, name: string): string {
  const m = src.match(new RegExp(`\\\\${name}\\s*(\\[[^\\]]*\\])?\\s*\\{`));
  if (!m || m.index === undefined) return "";
  return readGroup(src, m.index + m[0].length - 1)?.body.trim() ?? "";
}

const MATH = /\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\\begin\{(equation|align|gather|multline|eqnarray|alignat|flalign)(\*?)\}[\s\S]*?\\end\{\1\2\}|\$(?:\\\$|[^$])+?\$|\\(?:ce|pu)\s*\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g;

/** Clean LaTeX text formatting but leave every math segment untouched. */
export function latexToText(input: string, warn?: (w: string) => void): string {
  const keep: string[] = [];
  let s = input.replace(MATH, (m) => `\u0000${keep.push(m) - 1}\u0000`);

  const unwrap = (name: string) => {
    const re = new RegExp(`\\\\${name}\\s*\\{`);
    for (let guard = 0; guard < 500; guard++) {
      const m = s.match(re);
      if (!m || m.index === undefined) break;
      const g = readGroup(s, m.index + m[0].length - 1);
      if (!g) break;
      s = s.slice(0, m.index) + g.body + s.slice(g.end);
    }
  };
  ["textbf", "textit", "emph", "underline", "textrm", "textsf", "texttt", "text", "mbox", "textnormal", "textup", "hl", "uline", "caption"].forEach(unwrap);

  if (/\\includegraphics/.test(s)) warn?.("A figure points to a file name. Only base64 images and https links can be imported; embed the image as base64.");
  if (/\\begin\{tabular/.test(s)) warn?.("A question has a table (tabular). Check how it reads in the preview.");

  s = s
    .replace(/\\includegraphics\s*(\[[^\]]*\])?\s*\{[^}]*\}/g, "[figure]")
    .replace(/\\(?:label|ref|input|include|subfile|graphicspath|vspace\*?|hspace\*?|marks?|points?|addpoints|phantom)\s*\{[^}]*\}/g, "")
    .replace(/\\(?:vskip|hskip)\s*[-\d.]+\s*\w+/g, "")
    .replace(/\\(?:noindent|hfill|centering|par|medskip|bigskip|smallskip|newpage|clearpage|pagebreak|linebreak|raggedright|null|qquad|quad|displaystyle)\b/g, " ")
    .replace(/\\begin\{(?:center|flushleft|flushright|minipage|figure|table)\}(\{[^}]*\})?|\\end\{(?:center|flushleft|flushright|minipage|figure|table)\}/g, "\n")
    .replace(/\\\\(\[[^\]]*\])?|\\newline/g, "\n")
    .replace(/\\([%&#_${}])/g, "$1")
    .replace(/``|''/g, '"')
    .replace(/---/g, "—")
    .replace(/--/g, "–")
    .replace(/~/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n");

  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[Number(i)]).trim();
}

const SUBJECTS: [RegExp, string][] = [
  [/phys/i, "Physics"],
  [/chem/i, "Chemistry"],
  [/bio|zoo|botan/i, "Biology"],
  [/\bmat\b|aptitude|reason|mental ability/i, "MAT"],
  [/math/i, "Mathematics"],
  [/english/i, "English"],
];
export const guessSubject = (title: string) => SUBJECTS.find(([re]) => re.test(title))?.[1] ?? latexToText(title);

function answerIndex(token: string, options: string[]): number {
  const t = latexToText(token).replace(/[()[\].\s]/g, "");
  if (/^[a-h]$/i.test(t)) return t.toLowerCase().charCodeAt(0) - 97;
  if (/^[1-8]$/.test(t)) return Number(t) - 1;
  const clean = latexToText(token).trim().toLowerCase();
  const hit = options.findIndex((o) => o.trim().toLowerCase() === clean);
  return hit;
}

function toISODate(raw: string): string {
  const text = latexToText(raw);
  const iso = text.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  const d = new Date(text);
  return Number.isNaN(d.getTime()) || !/\d{4}/.test(text) ? "" : d.toISOString().slice(0, 10);
}

/* ── answer / explanation lines written as text ── */

const ANSWER_LINE = /(?:^|\n)\s*(?:\\textbf\{)?\s*(?:correct\s+)?(?:ans(?:wer)?|key)\s*[.:=\-–]?\s*\}?\s*[:.\-–]?\s*\(?([a-hA-H1-8])\)?(?=[\s.,;)]|$)[^\n]*/i;
const EXPLAIN_LINE = /(?:^|\n)\s*(?:\\textbf\{)?\s*(?:sol(?:ution)?|explanation|hint|reason)\s*[.:\-–]?\s*\}?\s*[:.\-–]\s*([\s\S]*)$/i;

function pullAnswerAndExplanation(text: string): { text: string; answer?: string; explanation?: string } {
  let rest = text;
  let explanation: string | undefined;
  const ex = rest.match(EXPLAIN_LINE);
  if (ex && ex.index !== undefined) { explanation = ex[1].trim(); rest = rest.slice(0, ex.index); }
  let answer: string | undefined;
  const an = rest.match(ANSWER_LINE);
  if (an && an.index !== undefined) { answer = an[1]; rest = rest.slice(0, an.index) + rest.slice(an.index + an[0].length); }
  return { text: rest, answer, explanation };
}

/** "(a) x (b) y (c) z (d) w" written inline inside the question text. */
function splitInlineOptions(text: string): { stem: string; options: string[] } | null {
  const marks = [...text.matchAll(/(?:^|\s|\n)\(?([a-dA-D])[).]\s+/g)];
  const letters = marks.map((m) => m[1].toLowerCase());
  const start = letters.indexOf("a");
  if (start < 0) return null;
  const seq = marks.slice(start);
  for (let i = 0; i < seq.length; i++) if (seq[i][1].toLowerCase() !== String.fromCharCode(97 + i)) { seq.length = i; break; }
  if (seq.length < 2) return null;
  const stem = text.slice(0, seq[0].index).trim();
  const options = seq.map((m, i) => text.slice(m.index! + m[0].length, i + 1 < seq.length ? seq[i + 1].index : undefined).trim());
  return { stem, options };
}

/* ── images ── */

const BASE64_MIME: [string, string][] = [["iVBOR", "png"], ["/9j/", "jpeg"], ["R0lGOD", "gif"], ["UklGR", "webp"], ["PHN2Zy", "svg+xml"], ["PD94bWwg", "svg+xml"], ["Qk", "bmp"]];

/** A data URI or https link for the image, or "" when it is only a file name. */
export function imageSource(raw: string): string {
  const src = raw.trim();
  if (/^data:image\//i.test(src)) return src.replace(/\s+/g, "");
  if (/^https?:\/\//i.test(src)) return src.replace(/\s+/g, "");
  const b64 = src.replace(/\s+/g, "");
  if (b64.length > 64 && /^[A-Za-z0-9+/]+={0,2}$/.test(b64)) {
    const mime = BASE64_MIME.find(([head]) => b64.startsWith(head))?.[1] ?? "png";
    return `data:image/${mime};base64,${b64}`;
  }
  return "";
}

/** width=0.6\textwidth → "60%", scale=0.5 → "50%", width=4cm → "151px". */
function imageWidth(opts = ""): string {
  const rel = opts.match(/width\s*=\s*([\d.]+)?\s*\\(?:textwidth|linewidth|columnwidth|hsize)/);
  if (rel) return `${Math.round(Math.min(1, Number(rel[1] || 1)) * 100)}%`;
  const pct = opts.match(/width\s*=\s*([\d.]+)%/);
  if (pct) return `${Math.min(100, Number(pct[1]))}%`;
  const scale = opts.match(/scale\s*=\s*([\d.]+)/);
  if (scale) return `${Math.round(Math.min(1, Number(scale[1])) * 100)}%`;
  const abs = opts.match(/width\s*=\s*([\d.]+)\s*(cm|mm|in|pt|px|em)/);
  if (abs) {
    const px = Number(abs[1]) * ({ cm: 37.8, mm: 3.78, in: 96, pt: 1.33, px: 1, em: 16 } as Record<string, number>)[abs[2]];
    return `${Math.round(Math.min(800, px))}px`;
  }
  return "";
}

/** The token MathText turns into an <img>: ![w=60%](src) */
export const imageToken = (src: string, width = "") => `![${width ? `w=${width}` : ""}](${src})`;

/**
 * Swap every image for a \u0001n\u0001 marker the rest of the parser leaves alone,
 * so each one comes back at exactly the place it was written.
 */
const IMAGE_EXTS = ["", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".bmp", ".avif"];
const cleanPath = (p: string) =>
  p.replace(/\\/g, "/").toLowerCase().split("/").reduce<string[]>((out, part) => {
    if (part === "..") out.pop();
    else if (part && part !== ".") out.push(part);
    return out;
  }, []).join("/");

/** Find "fig1", "./img/fig1.png" … among the uploaded image files (zip), trying \graphicspath folders and extensions. */
function findFile(name: string, files: Record<string, string>, folders: string[]): string {
  const raw = name.trim().replace(/^"|"$/g, "");
  for (const folder of ["", ...folders]) {
    for (const ext of IMAGE_EXTS) {
      const hit = files[cleanPath(folder + raw + ext)];
      if (hit) return hit;
    }
  }
  const bare = cleanPath(raw).split("/").pop() ?? "";
  for (const ext of IMAGE_EXTS) if (files[bare + ext]) return files[bare + ext];
  return "";
}

function extractImages(input: string, warn: (w: string) => void, files: Record<string, string> = {}): { src: string; images: string[] } {
  const images: string[] = [];
  const haveFiles = Object.keys(files).length > 0;
  // \graphicspath{{img/}{figures/}}
  const gp = input.match(/\\graphicspath\s*\{((?:\s*\{[^}]*\})*)\s*\}/)?.[1] ?? "";
  const folders = [...gp.matchAll(/\{([^}]*)\}/g)].map((m) => m[1].trim()).filter(Boolean).map((f) => (f.endsWith("/") ? f : `${f}/`));

  const mark = (raw: string, opts?: string) => {
    const source = imageSource(raw) || (haveFiles ? findFile(raw, files, folders) : "");
    if (!source) {
      const name = raw.trim().slice(0, 60);
      warn(haveFiles
        ? `Image "${name}" is not in the zip. Add the file with this exact name, or fix the name in the .tex.`
        : `Image "${name}" is only a file name. Upload a .zip with the .tex and the image files, or embed it as base64.`);
      return " ";
    }
    return `\u0001${images.push(imageToken(source, imageWidth(opts))) - 1}\u0001`;
  };
  // An image inside a % comment is not part of the paper.
  const commented = (at: number) => /(^|[^\\])%/.test(input.slice(input.lastIndexOf("\n", at - 1) + 1, at));

  // \includegraphics[opts]{src}, \img{src}, \image{src}, \base64img{src} …
  const CMD = /\\(includegraphics|img|image|qimage|base64img|imgbase64|base64image)\*?\s*(\[[^\]]*\])?\s*\{/g;
  let src = "";
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = CMD.exec(input))) {
    const g = readGroup(input, m.index + m[0].length - 1);
    if (!g) continue;
    src += input.slice(last, m.index) + (commented(m.index) ? "" : mark(g.body, m[2]));
    last = CMD.lastIndex = g.end;
  }
  src += input.slice(last);

  src = src
    // \begin{base64image}[width=0.5\textwidth] … \end{base64image}
    .replace(/\\begin\{(base64image|base64img|imagebase64|image)\}(\[[^\]]*\])?([\s\S]*?)\\end\{\1\}/g, (_, _env, opts, body) => mark(body, opts))
    // markdown ![w=60%](src)
    .replace(/!\[([^\]]*)\]\(\s*([^)]+?)\s*\)/g, (_, alt: string, s: string) => mark(s, /^w=/.test(alt) ? `width=${alt.slice(2)}` : ""))
    // a bare data URI
    .replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, (s) => mark(s));

  return { src, images };
}

/* ── main parser ── */

interface Draft { q: string; options: string[]; answer: number; answerToken?: string; explanation: string; subject: string; chapter: string; depth: number }

/**
 * @param options.images image files from an uploaded .zip (lower-case path / file name → data URL,
 *                       see readQuizUpload), so \includegraphics{fig1.png} finds them.
 */
export function parseLatexQuiz(source: string, options: { images?: Record<string, string> } = {}): ParsedQuiz {
  const warnings = new Set<string>();
  const warn = (w: string) => warnings.add(w);
  const extracted = extractImages(String(source || "").replace(/\r\n?/g, "\n"), warn, options.images);
  let src = extracted.src;
  // Images sit on their own line, at the spot they were written.
  const putImages = (text: string) =>
    text
      .replace(/\s*\u0001(\d+)\u0001\s*/g, (_, i) => `\n${extracted.images[Number(i)]}\n`)
      .replace(/[ \t]*\n[ \t]*/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

  // Answers written as comments, before comments are removed.
  src = src.replace(/(^|[^\\])%\s*(?:ans(?:wer)?|correct|key)\s*[:=\-]\s*\(?([A-Ha-h1-8])\)?[^\n]*/gim, "$1\\answer{$2}");
  src = src.replace(/(^|[^\\])%[^\n]*/g, "$1");

  const title = latexToText(command(src, "title"));
  const institute = latexToText(command(src, "institute") || command(src, "author"));
  const date = toISODate(command(src, "date"));

  const begin = src.indexOf("\\begin{document}");
  if (begin > -1) src = src.slice(begin + "\\begin{document}".length);
  src = src.replace(/\\end\{document\}[\s\S]*$/, "").replace(/\\maketitle/g, "");

  const out: Draft[] = [];
  const stack: string[] = [];
  let subject = "";
  let chapter = "";
  let cur: Draft | null = null;
  let target: "q" | "opt" | "ex" = "q";
  let solutionDepth = -1;

  const append = (txt: string) => {
    if (!cur) return;
    if (target === "ex") cur.explanation += txt;
    else if (target === "opt" && cur.options.length) cur.options[cur.options.length - 1] += txt;
    else cur.q += txt;
  };
  const startQuestion = () => {
    cur = { q: "", options: [], answer: -1, explanation: "", subject, chapter, depth: stack.length };
    out.push(cur);
    target = "q";
  };
  const addOption = (correct: boolean) => {
    if (!cur) startQuestion();
    cur!.options.push("");
    if (correct) cur!.answer = cur!.options.length - 1;
    target = "opt";
  };

  const TOKEN = /\\begin\{([^}]+)\}(\[[^\]]*\])?(\{[^}]*\})?|\\end\{([^}]+)\}|\\question\b(\[[^\]]*\])?|\\(item|choice|CorrectChoice|correctchoice|task|correctoption)\b(\*)?(\[[^\]]*\])?|\\(section|subsection|chapter|subject|topic)\*?\s*\{|\\(answer|ans|correct|key)\s*\{|\\(explanation|solution|sol|hint)\s*\{/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN.exec(src))) {
    append(src.slice(last, m.index));
    last = TOKEN.lastIndex;

    if (m[1]) { // \begin{env}
      const env = m[1].trim();
      if (SOLUTION_ENVS.has(env) && cur) { target = "ex"; solutionDepth = stack.length; }
      else if (OPTION_ENVS.has(env) && cur) target = "opt";
      else if (!LIST_ENVS.has(env) && !OPTION_ENVS.has(env)) { append(m[0]); stack.push(env); continue; }
      stack.push(env);
      continue;
    }
    if (m[4]) { // \end{env}
      const env = m[4].trim();
      const i = stack.lastIndexOf(env);
      if (i > -1) stack.length = i;
      if (SOLUTION_ENVS.has(env) && solutionDepth >= 0) { solutionDepth = -1; target = "q"; continue; }
      if (!LIST_ENVS.has(env) && !OPTION_ENVS.has(env)) { append(m[0]); continue; }
      if (cur && (OPTION_ENVS.has(env) || stack.length <= (cur as Draft).depth)) target = "q";
      continue;
    }
    if (m[0].startsWith("\\question")) { startQuestion(); continue; }
    if (m[6]) { // item / choice
      if (solutionDepth >= 0) { append(m[0]); continue; } // lists inside a solution stay text
      const kind = m[6];
      const star = Boolean(m[7]) || /\*|\\checkmark|\\ding|correct|✓/i.test(m[8] || "");
      if (kind === "CorrectChoice" || kind === "correctchoice" || kind === "correctoption") { addOption(true); continue; }
      if (kind === "choice" || kind === "task") { addOption(star); continue; }
      // \item: an option when it sits in a list opened inside the current question (or in an options env)
      const inner = stack[stack.length - 1];
      if (cur && (OPTION_ENVS.has(inner) || stack.length > (cur as Draft).depth)) addOption(star);
      else startQuestion();
      continue;
    }
    if (m[9]) { // section-like
      const g = readGroup(src, TOKEN.lastIndex - 1);
      if (g) {
        last = TOKEN.lastIndex = g.end;
        const name = latexToText(g.body);
        if (m[9] === "section" || m[9] === "subject" || m[9] === "chapter") { subject = guessSubject(name); chapter = ""; }
        else chapter = name;
        if (cur && !(cur as Draft).q.trim() && !(cur as Draft).options.length) { (cur as Draft).subject = subject; (cur as Draft).chapter = chapter; }
      }
      continue;
    }
    if (m[10] || m[11]) {
      const g = readGroup(src, TOKEN.lastIndex - 1);
      if (!g) continue;
      last = TOKEN.lastIndex = g.end;
      if (!cur) continue;
      if (m[10]) (cur as Draft).answerToken = g.body;
      else (cur as Draft).explanation += g.body;
    }
  }
  append(src.slice(last));

  let drafts = out.filter((d) => d.q.trim() || d.options.length);

  // Nothing structured: read it as a plain numbered paper.
  if (!drafts.length || drafts.every((d) => !d.options.length && !splitInlineOptions(d.q))) {
    const plain = parsePlain(src, subject, chapter);
    if (plain.length) drafts = plain;
  }

  const questions: ParsedQuestion[] = [];
  drafts.forEach((d, n) => {
    let qText = d.q;
    let options = d.options;
    let explanation = d.explanation;

    // "Answer: (b)" / "Solution: …" written as text after the options or in the stem.
    const lastOpt = options.length ? pullAnswerAndExplanation(options[options.length - 1]) : null;
    if (lastOpt && (lastOpt.answer || lastOpt.explanation)) {
      options = [...options.slice(0, -1), lastOpt.text];
      d.answerToken ??= lastOpt.answer;
      if (lastOpt.explanation) explanation = `${lastOpt.explanation}\n${explanation}`;
    }
    const fromStem = pullAnswerAndExplanation(qText);
    qText = fromStem.text;
    d.answerToken ??= fromStem.answer;
    if (fromStem.explanation) explanation = `${explanation}\n${fromStem.explanation}`;

    if (!options.length) {
      const inline = splitInlineOptions(qText);
      if (inline) { qText = inline.stem; options = inline.options; }
    }

    const cleanOptions = options.map((o) => latexToText(o, warn)).filter((o) => o.length);
    let answer = d.answer;
    if (answer < 0 && d.answerToken) answer = answerIndex(d.answerToken, cleanOptions);
    if (answer >= cleanOptions.length) answer = -1;

    const qClean = latexToText(qText, warn).replace(/^\s*(?:Q\.?\s*)?\d+\s*[.)]\s*/i, "");
    if (!qClean) return;
    if (cleanOptions.length < 2) warn(`Question ${n + 1} has fewer than 2 options. Fix it in the preview.`);
    if (answer < 0) warn(`Question ${n + 1} has no answer marked. Pick the correct option in the preview.`);
    questions.push({
      q: putImages(qClean),
      options: cleanOptions.map(putImages),
      answer,
      explanation: putImages(latexToText(explanation, warn)),
      subject: d.subject,
      chapter: d.chapter,
    });
  });

  if (!questions.length) warn("No questions were found. Use \\question or \\item for questions and \\choice or a nested list for options.");
  return { title, institute, date, questions, warnings: [...warnings] };
}

/** "1. text (a) .. (b) .. Ans: c" papers, one question after another. */
function parsePlain(src: string, subject: string, chapter: string): Draft[] {
  const text = src.replace(/\\(?:begin|end)\{(?:enumerate|itemize|questions|choices)\}/g, "\n");
  const starts = [...text.matchAll(/(?:^|\n)\s*(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[.):]\s+/gi)];
  const drafts: Draft[] = [];
  starts.forEach((m, i) => {
    const body = text.slice(m.index! + m[0].length, i + 1 < starts.length ? starts[i + 1].index : undefined);
    const lines = body.split("\n");
    const opts: string[] = [];
    const stem: string[] = [];
    let tail = "";
    for (const line of lines) {
      const om = line.match(/^\s*\(?([a-hA-H])[).]\s+(.*)$/);
      if (om && om[1].toLowerCase().charCodeAt(0) - 97 === opts.length) { opts.push(om[2]); continue; }
      if (/^\s*(?:ans|answer|key|sol|solution|explanation|hint)\b/i.test(line) || tail) { tail += `${line}\n`; continue; }
      if (opts.length) opts[opts.length - 1] += `\n${line}`;
      else stem.push(line);
    }
    const q = stem.join("\n") + (tail ? `\n${tail}` : "");
    drafts.push({ q: opts.length ? q : body, options: opts, answer: -1, explanation: "", subject, chapter, depth: 0 });
  });
  return drafts;
}

/**
 * The upload format. Give this to ChatGPT ("make my questions in exactly this format") or write it by hand.
 * Images: put the base64 inside \includegraphics{} at the exact spot the image should appear
 * (in the question, in an option, or in the solution).
 */
export const QUIZ_LATEX_TEMPLATE = String.raw`\documentclass{exam}
\usepackage{amsmath,graphicx}
\usepackage[version=4]{mhchem}
\title{Weekly Mock Test 1}
\institute{CEE Wala Dai}
\date{2026-11-26}
\begin{document}

% ── RULES ──────────────────────────────────────────────
% 1 question = \question ... then \begin{choices} ... \end{choices}
% Correct option = \CorrectChoice  (others = \choice)
% Solution (optional) = \begin{solution} ... \end{solution}
% Math = $...$  or  \[ ... \]   Chemistry = \ce{...}
% Image = \includegraphics[width=0.5\textwidth]{data:image/png;base64,....}
%         Put it exactly where it should show: in the question, an option or the solution.
% \section{Physics} = subject,  \subsection{Optics} = chapter
% ───────────────────────────────────────────────────────

\section{Mathematics}
\subsection{Trigonometry}
\begin{questions}

\question In the right triangle shown, the side opposite the right angle is called the
\begin{center}
\includegraphics[width=0.4\textwidth]{data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAAw0lEQVR4nO3YuxUCMQxE0W2GyiibDqAHloSI47UsaT4EfmcKuPEc5591uAG/bVDUBkUNQLf7yyH5NgYZTZcgl2kMejzfLtMlyGWagSymAKQ3xSCxaQmkNK2CZKYESGPKgQSmNIhtqoCopiKIZ6qDSKYWiGHqguAmAAhrwoCAJhgIZUKCICYwqG/Cg5omCqhjYoHKJiKoZuKCCiY6KGtSgFImEWjdpAMtmqSgFZMaFJoMoLnJA5qYZg+aZjHI2wZFbVDUB22BjNLCvcUqAAAAAElFTkSuQmCC}
\end{center}
\begin{choices}
  \choice Base
  \choice Perpendicular
  \CorrectChoice Hypotenuse
  \choice Median
\end{choices}
\begin{solution}
The longest side, opposite $90^\circ$, is the hypotenuse: $h^2 = b^2 + p^2$.
\end{solution}

\question If $y = x^3$, then $\dfrac{dy}{dx}$ at $x = 2$ is
\begin{choices}
  \choice $6$
  \CorrectChoice $12$
  \choice $8$
  \choice $4$
\end{choices}
\begin{solution}
$\dfrac{dy}{dx} = 3x^2 = 3(2)^2 = 12$.
\end{solution}

\question Which figure shows a right-angled triangle?
\begin{choices}
  \CorrectChoice \includegraphics[width=3cm]{data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAAw0lEQVR4nO3YuxUCMQxE0W2GyiibDqAHloSI47UsaT4EfmcKuPEc5591uAG/bVDUBkUNQLf7yyH5NgYZTZcgl2kMejzfLtMlyGWagSymAKQ3xSCxaQmkNK2CZKYESGPKgQSmNIhtqoCopiKIZ6qDSKYWiGHqguAmAAhrwoCAJhgIZUKCICYwqG/Cg5omCqhjYoHKJiKoZuKCCiY6KGtSgFImEWjdpAMtmqSgFZMaFJoMoLnJA5qYZg+aZjHI2wZFbVDUB22BjNLCvcUqAAAAAElFTkSuQmCC}
  \choice A circle
  \choice A square
  \choice None of these
\end{choices}

\section{Chemistry}
\question The products of \ce{CH3COOH + NaOH ->} are
\begin{choices}
  \CorrectChoice \ce{CH3COONa + H2O}
  \choice \ce{CH3OH + CO2}
  \choice \ce{CH4 + NaHCO3}
  \choice No reaction
\end{choices}

\end{questions}
\end{document}
`;
