import { useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Copy, Download, FileUp, ImageIcon, Loader2, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { parseLatexQuiz, QUIZ_LATEX_TEMPLATE, type ParsedQuiz } from "@/lib/latexQuiz";
import { countDataImages, uploadQuizImages } from "@/lib/quizImages";
import { readQuizUpload } from "@/lib/quizBundle";
import { MathText } from "@/components/MathText";

const CHATGPT_PROMPT = `Make my questions in EXACTLY this LaTeX format (exam class). Rules:
- Every question: \\question ... then \\begin{choices} with 4 options; mark the right one with \\CorrectChoice, the rest with \\choice.
- Add \\begin{solution} ... \\end{solution} after each question.
- Write all math in $...$ and chemistry in \\ce{...}.
- Images/diagrams: put \\includegraphics[width=0.5\\textwidth]{data:image/png;base64,....} at the exact place the image belongs (in the question, in an option, or in the solution). Use the base64 of the image, not a file name.
- Use \\section{Subject} and \\subsection{Chapter}.
Reply with only the LaTeX.

`;

/**
 * Drop / paste a LaTeX paper → questions with options, answers, solutions, math and images.
 * Base64 images are uploaded to Cloudinary before `onImport`, so each one is a short link placed
 * at exactly the spot it was written.
 */
export function LatexQuizImport({
  existingCount = 0,
  onImport,
  title = "Auto-create from LaTeX",
}: {
  existingCount?: number;
  onImport: (quiz: ParsedQuiz, mode: "replace" | "append") => void | Promise<void>;
  title?: string;
}) {
  const [source, setSource] = useState("");
  const [fileName, setFileName] = useState("");
  const [files, setFiles] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => (source.trim() ? parseLatexQuiz(source, { images: files }) : null), [source, files]);
  const answered = parsed?.questions.filter((q) => q.answer >= 0).length ?? 0;
  const imageCount = useMemo(() => (parsed ? countDataImages(parsed.questions) : 0), [parsed]);
  const linkedImages = useMemo(
    () => (parsed ? parsed.questions.reduce((n, q) => n + [q.q, q.explanation, ...q.options].join("\n").split("](http").length - 1, 0) : 0),
    [parsed],
  );

  /** A .zip (tex + images), a .tex/.txt, or several files picked together. */
  const readFiles = async (list: File[]) => {
    if (!list.length) return;
    const total = list.reduce((n, f) => n + f.size, 0);
    if (total > 150 * 1024 * 1024) { toast.error("Upload is larger than 150 MB"); return; }
    setReading(true);
    try {
      const bundle = await readQuizUpload(list);
      setFiles(bundle.images);
      setNotes(bundle.notes);
      setFileName(bundle.label);
      setSource(bundle.source);
      setShowAll(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read the file");
    } finally {
      setReading(false);
    }
  };

  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([QUIZ_LATEX_TEMPLATE], { type: "application/x-tex" }));
    a.download = "quiz-template.tex";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(CHATGPT_PROMPT + QUIZ_LATEX_TEMPLATE);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toast.success("Format copied. Paste it into ChatGPT with your questions.");
    } catch {
      toast.error("Could not copy. Use Template to download it instead.");
    }
  };

  const run = async (mode: "replace" | "append") => {
    if (!parsed?.questions.length || busy) return;
    try {
      setBusy(imageCount ? `Uploading images 0/${imageCount}` : "Saving…");
      const questions = await uploadQuizImages(parsed.questions, (done, total) => setBusy(`Uploading images ${done}/${total}`));
      setBusy("Saving…");
      await onImport({ ...parsed, questions }, mode);
      toast.success(`${questions.length} questions ${mode === "replace" ? "imported" : "added"}${imageCount ? ` with ${imageCount} image${imageCount > 1 ? "s" : ""}` : ""}`);
      setSource("");
      setFileName("");
      setFiles({});
      setNotes([]);
      setShowAll(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Import failed");
    } finally {
      setBusy("");
    }
  };

  const list = parsed ? (showAll ? parsed.questions : parsed.questions.slice(0, 3)) : [];

  return (
    <section className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50/60 to-white p-4 shadow-sm sm:p-5">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-black text-slate-900"><Wand2 className="h-4 w-4 text-brand-600" /> {title}</h3>
        <div className="flex items-center gap-3">
          <button type="button" onClick={copyPrompt} className="flex items-center gap-1 text-xs font-black text-brand-600 hover:underline">
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy format for ChatGPT"}
          </button>
          <button type="button" onClick={download} className="flex items-center gap-1 text-xs font-black text-brand-600 hover:underline"><Download className="h-3.5 w-3.5" /> Template</button>
        </div>
      </div>
      <p className="mb-3 text-xs leading-relaxed text-slate-500">
        Drop a <b>.zip</b> (LaTeX + image files) or a <b>.tex</b> file. Images are optional: a paper with only text and math works too. Questions, options, answers (<code>\CorrectChoice</code>, <code>\item*</code>, <code>% ans: b</code>, “Answer: (b)”), solutions, math and <code>\ce{"{}"}</code> are read automatically.
        Images: <code>\includegraphics{"{fig1.png}"}</code> (file in the zip), <code>\includegraphics{"{data:image/png;base64,…}"}</code> or an https link shows up at <b>exactly</b> that spot: in the question, an option or the solution.
      </p>

      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void readFiles([...(e.dataTransfer.files ?? [])]); }}
        onClick={() => ref.current?.click()}
        className={`flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${drag ? "border-brand-500 bg-brand-50" : "border-brand-200 bg-white hover:border-brand-400"}`}
      >
        <FileUp className="h-8 w-8 text-brand-500" />
        <p className="mt-2 text-sm font-black text-slate-800">{reading ? "Reading…" : fileName || "Drop .zip or .tex here, or tap to choose"}</p>
        <p className="text-xs text-slate-400">.zip (LaTeX + images) · .tex with or without base64 images · or pick .tex + image files together</p>
        <input
          ref={ref}
          type="file"
          multiple
          accept=".zip,.tex,.txt,.ltx,text/plain,application/x-tex,application/zip,application/x-zip-compressed,image/*"
          hidden
          onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ""; void readFiles(list); }}
        />
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-black text-slate-500">…or paste LaTeX</summary>
        <textarea
          rows={8}
          value={source}
          onChange={(e) => { setSource(e.target.value); if (!Object.keys(files).length) setFileName(""); }}
          spellCheck={false}
          placeholder={"\\question Find $\\frac{dy}{dx}$ if $y = x^2$\n\\includegraphics[width=0.5\\textwidth]{data:image/png;base64,iVBOR...}\n\\begin{choices}\n\\CorrectChoice $2x$\n\\choice $x$\n\\end{choices}"}
          className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
        />
      </details>

      {parsed && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="flex items-center gap-1.5 font-black text-slate-900"><Sparkles className="h-4 w-4 text-brand-500" /> {parsed.questions.length} questions found</span>
            <span className={`text-xs font-bold ${answered === parsed.questions.length ? "text-emerald-600" : "text-amber-600"}`}>{answered}/{parsed.questions.length} with answers</span>
            {(imageCount > 0 || linkedImages > 0) && (
              <span className="flex items-center gap-1 text-xs font-bold text-sky-700"><ImageIcon className="h-3.5 w-3.5" /> {imageCount + linkedImages} images</span>
            )}
            {parsed.title && <span className="text-xs text-slate-500">Title: {parsed.title}</span>}
          </div>
          {parsed.warnings.length + notes.length > 0 && (
            <ul className="mt-2 max-h-28 space-y-0.5 overflow-y-auto text-xs text-amber-700">
              {[...notes, ...parsed.warnings].slice(0, 15).map((w) => <li key={w} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />{w}</li>)}
            </ul>
          )}

          <ol className="mt-3 space-y-2">
            {list.map((q, n) => (
              <li key={n} className="rounded-xl bg-slate-50 p-3 text-sm text-slate-900">
                <p className="mb-1 text-[11px] font-black uppercase tracking-wide text-slate-400">
                  Q{n + 1}{q.subject ? ` · ${q.subject}` : ""}{q.chapter ? ` · ${q.chapter}` : ""}
                </p>
                <MathText>{q.q}</MathText>
                <ul className="mt-2 grid gap-1">
                  {q.options.map((o, i) => (
                    <li key={i} className={`flex items-start gap-2 rounded-lg px-2 py-1 ${i === q.answer ? "bg-emerald-50 font-bold text-emerald-700" : "text-slate-700"}`}>
                      <span className="shrink-0">{String.fromCharCode(65 + i)}.</span>
                      <span className="min-w-0 flex-1"><MathText>{o}</MathText></span>
                      {i === q.answer && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
                    </li>
                  ))}
                </ul>
                {q.explanation && <div className="mt-2 border-t border-slate-200 pt-2 text-xs text-slate-600"><MathText>{q.explanation}</MathText></div>}
              </li>
            ))}
          </ol>
          {parsed.questions.length > 3 && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-xs font-black text-brand-600 hover:underline">
              {showAll ? "Show less" : `Preview all ${parsed.questions.length} questions`}
            </button>
          )}

          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={!parsed.questions.length || Boolean(busy)}
              onClick={() => void run(existingCount ? "append" : "replace")}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-600 py-2.5 text-sm font-black text-white disabled:opacity-40"
            >
              {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> {busy}</> : existingCount ? `Add to the ${existingCount} questions` : "Use these questions"}
            </button>
            {existingCount > 0 && (
              <button
                type="button"
                disabled={!parsed.questions.length || Boolean(busy)}
                onClick={() => void run("replace")}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-black text-slate-700 disabled:opacity-40"
              >
                Replace all
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
