import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, BookOpen, Building2, CalendarDays, CheckCircle2, ChevronDown, ChevronUp, Download, Eye, EyeOff,
  FileDown, FileText, FileUp, Loader2, Pencil, Plus, Sparkles, Trash2, Upload, Wand2, X,
} from "lucide-react";
import { toast } from "sonner";
import { adminApiRequest } from "@/lib/adminPush";
import { uploadPdfToStorage } from "@/lib/pdfUpload";
import { formatHeldOn, isSubjectQuiz, refreshInstituteTests, type InstituteQuestion, type InstituteTest } from "@/lib/instituteTests";
import { MathText } from "@/components/MathText";
import { LatexQuizImport } from "@/components/admin/LatexQuizImport";
import { classifyQuestion } from "@/components/cee/classify";
import { moduleOf, SYLLABUS } from "@/components/cee/syllabus";

type Q = InstituteQuestion & { answer: number }; // answer -1 = not marked yet
type Draft = Omit<InstituteTest, "questions" | "updatedAt" | "id"> & { id?: string; questions: Q[] };

const SUBJECTS = ["Mixed", "Physics", "Chemistry", "Biology", "MAT"];
/** Subjects a subject-wise quiz can belong to (same tiles as the CEE app). */
const QUIZ_SUBJECTS = SUBJECTS.slice(1);

type Kind = "institute" | "subject";
const COPY: Record<Kind, { title: string; intro: string; add: string; empty: string; edit: string; create: string; noun: string; titleHint: string }> = {
  institute: {
    title: "Institute Tests",
    intro: "Upload mock tests held by institutes. Import questions from a LaTeX file, attach the paper PDF, then publish to the CEE app.",
    add: "New institute test", empty: "No institute tests yet", edit: "Edit institute test", create: "New institute test",
    noun: "test", titleHint: "e.g. CEE Full Mock Test 12",
  },
  subject: {
    title: "Subject Quizzes",
    intro: "Subject-wise CEE quizzes. Pick a subject, import questions from LaTeX (or type them), then publish. Students find them under Tests, Subject wise.",
    add: "New subject quiz", empty: "No subject quizzes yet", edit: "Edit subject quiz", create: "New subject quiz",
    noun: "quiz", titleHint: "e.g. Physics: Rotational Motion Set 1",
  },
};
const input = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100";
const label = "mb-1 block text-xs font-bold text-slate-500";
const panel = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";

const blank = (kind: Kind, subject?: string): Draft => ({
  title: "", institute: "", heldOn: kind === "subject" ? "" : new Date().toISOString().slice(0, 10),
  subject: kind === "subject" ? (subject && subject !== "All" ? subject : QUIZ_SUBJECTS[0]) : "Mixed",
  durationMin: 0, about: "", pdfUrl: "", questions: [], status: "draft", kind,
});
const blankQuestion = (subject = ""): Q => ({ q: "", options: ["", "", "", ""], answer: -1, explanation: "", subject, chapter: "" });


export function AdminInstituteTests({ kind = "institute" }: { kind?: Kind } = {}) {
  const copy = COPY[kind];
  const [allTests, setTests] = useState<InstituteTest[]>([]);
  const [subjectFilter, setSubjectFilter] = useState("All");
  const ofKind = allTests.filter((t) => (kind === "subject") === isSubjectQuiz(t));
  const tests = kind === "subject" && subjectFilter !== "All" ? ofKind.filter((t) => t.subject === subjectFilter) : ofKind;
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await adminApiRequest("/api/institute-tests-admin-list", {}) as { tests: InstituteTest[] };
      setTests(data.tests || []);
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const save = async (d: Draft) => {
    await adminApiRequest("/api/institute-tests-admin", { test: d });
    toast.success(d.status === "published" ? "Test published" : "Draft saved");
    void refreshInstituteTests();
    await load();
  };

  const remove = async (t: InstituteTest) => {
    if (!window.confirm(`Delete "${t.title}"? Students will no longer see it.`)) return;
    try {
      await adminApiRequest("/api/institute-tests-admin-delete", { id: t.id });
      toast.success(kind === "subject" ? "Quiz deleted" : "Test deleted");
      void refreshInstituteTests();
      await load();
    } catch (e) { toast.error((e as Error).message); }
  };

  const togglePublish = async (t: InstituteTest) => {
    try { await save({ ...t, status: t.status === "published" ? "draft" : "published" }); }
    catch (e) { toast.error((e as Error).message); }
  };

  if (draft) return <Editor kind={kind} initial={draft} onClose={() => setDraft(null)} onSave={save} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-black">{kind === "subject" ? <BookOpen className="h-5 w-5 text-brand-600" /> : <Building2 className="h-5 w-5 text-brand-600" />} {copy.title}</h2>
          <p className="text-sm text-slate-500">{copy.intro}</p>
        </div>
        <button onClick={() => setDraft(blank(kind, subjectFilter))} className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-black text-white shadow-md">
          <Plus className="h-4 w-4" /> {copy.add}
        </button>
      </div>

      {kind === "subject" && (
        <div className="flex flex-wrap gap-2">
          {["All", ...QUIZ_SUBJECTS].map((s) => {
            const count = s === "All" ? ofKind.length : ofKind.filter((t) => t.subject === s).length;
            return (
              <button key={s} onClick={() => setSubjectFilter(s)} className={`rounded-full px-3.5 py-1.5 text-xs font-black ${subjectFilter === s ? "bg-brand-600 text-white" : "border border-slate-200 bg-white text-slate-600"}`}>
                {s} <span className="opacity-70">({count})</span>
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
      ) : tests.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-white px-6 py-14 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">{kind === "subject" ? <BookOpen className="h-7 w-7" /> : <Building2 className="h-7 w-7" />}</span>
          <p className="mt-4 font-black text-slate-900">{copy.empty}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">Create one, drop in a .tex file and the questions, answers and solutions are read for you.</p>
          <button onClick={() => setDraft(blank(kind, subjectFilter))} className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-black text-white"><Plus className="h-4 w-4" /> {copy.add}</button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {tests.map((t) => (
            <div key={t.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-black uppercase ${t.status === "published" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{t.status}</span>
                {t.heldOn && <span className="flex items-center gap-1 text-xs font-bold text-slate-400"><CalendarDays className="h-3.5 w-3.5" />{formatHeldOn(t.heldOn)}</span>}
              </div>
              <p className="mt-2 line-clamp-2 font-black text-slate-900">{t.title}</p>
              {t.institute && <p className="truncate text-xs font-bold text-brand-600">{t.institute}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold text-slate-500">
                <span className="rounded-full bg-slate-100 px-2 py-0.5">{t.questions.length} questions</span>
                {t.durationMin > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5">{t.durationMin} min</span>}
                <span className="rounded-full bg-slate-100 px-2 py-0.5">{t.subject}</span>
                {t.pdfUrl && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-600">PDF</span>}
              </div>
              <div className="mt-auto flex gap-2 pt-4">
                <button onClick={() => setDraft({ ...t, questions: t.questions.map((q) => ({ ...q })) })} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-50 py-2 text-xs font-black text-brand-700"><Pencil className="h-3.5 w-3.5" /> Edit</button>
                <button onClick={() => void togglePublish(t)} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-black text-slate-700">
                  {t.status === "published" ? <><EyeOff className="h-3.5 w-3.5" /> Unpublish</> : <><Eye className="h-3.5 w-3.5" /> Publish</>}
                </button>
                <button onClick={() => void remove(t)} aria-label="Delete" className="grid w-9 place-items-center rounded-xl border border-slate-200 text-rose-500"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── editor ── */

function Editor({ kind, initial, onClose, onSave }: { kind: Kind; initial: Draft; onClose: () => void; onSave: (d: Draft) => Promise<void> }) {
  const copy = COPY[kind];
  const quiz = kind === "subject";
  const [d, setD] = useState<Draft>(initial);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const patch = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const setQ = (i: number, p: Partial<Q>) => setD((x) => ({ ...x, questions: x.questions.map((q, n) => (n === i ? { ...q, ...p } : q)) }));

  const issues = (q: Q) => [
    !q.q.trim() && "Question text is empty",
    q.options.filter((o) => o.trim()).length < 2 && "Needs at least 2 options",
    (q.answer < 0 || !q.options[q.answer]?.trim()) && "Correct answer not selected",
  ].filter(Boolean) as string[];
  const problemCount = d.questions.filter((q) => issues(q).length).length;

  /** Put each question in its Subject → Module → Chapter from the file's \section / \subsection and its own words. */
  const place = (q: Q, quizSubject: string): Q => {
    const subjectHint = quiz ? quizSubject : q.subject || (quizSubject !== "Mixed" ? quizSubject : "");
    const p = classifyQuestion({ q: q.q, options: q.options, subjectHint, chapterHint: q.chapter });
    return { ...q, subject: quiz ? quizSubject : p.subject || subjectHint, chapter: p.chapter };
  };
  const autoSort = () => {
    setD((x) => ({ ...x, questions: x.questions.map((q) => place(q, x.subject)) }));
    toast.success("Questions sorted into subject, module and chapter");
  };

  const submit = async (status: "draft" | "published") => {
    if (!d.title.trim()) { toast.error(`Give the ${copy.noun} a title`); return; }
    if (status === "published") {
      if (!d.questions.length && !d.pdfUrl) { toast.error("Add questions or a PDF before publishing"); return; }
      if (problemCount) { toast.error(`${problemCount} question${problemCount > 1 ? "s need" : " needs"} fixing before publishing`); setOnlyIssues(true); return; }
    }
    setSaving(true);
    try {
      const questions = d.questions.map((q) => {
        const options = q.options.map((o) => o.trim());
        const keep = options.map((o, i) => [o, i] as const).filter(([o]) => o);
        return { ...q, options: keep.map(([o]) => o), answer: Math.max(0, keep.findIndex(([, i]) => i === q.answer)) };
      }).filter((q) => q.q.trim());
      await onSave({ ...d, kind, questions, status });
      onClose();
    } catch (e) { toast.error((e as Error).message); }
    finally { setSaving(false); }
  };

  const shown = d.questions.map((q, i) => ({ q, i })).filter(({ q }) => !onlyIssues || issues(q).length);

  return (
    <div className="space-y-5 pb-24">
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-black">{initial.id ? copy.edit : copy.create}</h2>
          <p className="text-sm text-slate-500">{d.questions.length} questions{problemCount ? ` · ${problemCount} need attention` : ""}</p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-5">
          {/* details */}
          <section className={panel}>
            <h3 className="mb-4 flex items-center gap-2 font-black"><FileText className="h-4 w-4 text-brand-600" /> {quiz ? "Quiz details" : "Test details"}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="sm:col-span-2"><span className={label}>Title *</span><input className={input} value={d.title} onChange={(e) => patch({ title: e.target.value })} placeholder={copy.titleHint} /></label>
              {!quiz && <label><span className={label}>Institute</span><input className={input} value={d.institute} onChange={(e) => patch({ institute: e.target.value })} placeholder="e.g. Sanjeevani Academy" /></label>}
              {!quiz && <label><span className={label}>Held on</span><input type="date" className={input} value={d.heldOn} onChange={(e) => patch({ heldOn: e.target.value })} /></label>}
              <label><span className={label}>Subject{quiz ? " *" : ""}</span>
                <select className={input} value={d.subject} onChange={(e) => {
                  const subject = e.target.value;
                  // A subject quiz keeps every question in its subject.
                  setD((x) => ({ ...x, subject, questions: quiz ? x.questions.map((q) => ({ ...q, subject })) : x.questions }));
                }}>{(quiz ? QUIZ_SUBJECTS : SUBJECTS).map((s) => <option key={s}>{s}</option>)}</select>
              </label>
              <label><span className={label}>Duration (minutes, 0 = auto)</span><input type="number" min={0} max={600} className={input} value={d.durationMin || ""} onChange={(e) => patch({ durationMin: Math.max(0, Math.min(600, Number(e.target.value) || 0)) })} placeholder="e.g. 180" /></label>
              <label className="sm:col-span-2"><span className={label}>Note for students</span><textarea rows={2} className={input} value={d.about} onChange={(e) => patch({ about: e.target.value })} placeholder="e.g. Same pattern as CEE 2082. Negative marking not applied." /></label>
            </div>
          </section>

          {!quiz && <PdfPanel url={d.pdfUrl} onChange={(pdfUrl) => patch({ pdfUrl })} />}
          <LatexQuizImport existingCount={d.questions.length} onImport={(parsed, mode) => {
            const qs: Q[] = parsed.questions.map((q) => place(q, d.subject));
            const sorted = new Set(qs.map((q) => `${q.subject}|${q.chapter}`)).size;
            toast.success(`Auto-sorted into ${sorted} chapter${sorted === 1 ? "" : "s"}`);
            setD((x) => ({
              ...x,
              title: x.title || parsed.title,
              institute: quiz ? x.institute : x.institute || parsed.institute,
              heldOn: quiz ? x.heldOn : parsed.date && (!x.heldOn || !initial.id) ? parsed.date : x.heldOn,
              questions: mode === "replace" ? qs : [...x.questions, ...qs],
            }));
            setOpen(null);
          }} />
        </div>

        {/* questions */}
        <section className={`${panel} self-start`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-black"><CheckCircle2 className="h-4 w-4 text-brand-600" /> Questions <span className="text-slate-400">({d.questions.length})</span></h3>
            <div className="flex gap-2">
              {problemCount > 0 && (
                <button onClick={() => setOnlyIssues((v) => !v)} className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black ${onlyIssues ? "bg-amber-500 text-white" : "bg-amber-50 text-amber-700"}`}>
                  <AlertTriangle className="h-3.5 w-3.5" /> {problemCount} to fix
                </button>
              )}
              {d.questions.length > 0 && (
                <button onClick={autoSort} title="Sort every question into subject, module and chapter" className="flex items-center gap-1 rounded-xl bg-brand-50 px-3 py-1.5 text-xs font-black text-brand-700"><Wand2 className="h-3.5 w-3.5" /> Auto-sort</button>
              )}
              <button onClick={() => { setD((x) => ({ ...x, questions: [...x.questions, blankQuestion(x.subject !== "Mixed" ? x.subject : "")] })); setOpen(d.questions.length); setOnlyIssues(false); }} className="flex items-center gap-1 rounded-xl bg-brand-50 px-3 py-1.5 text-xs font-black text-brand-700"><Plus className="h-3.5 w-3.5" /> Add</button>
            </div>
          </div>

          {d.questions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-400">No questions yet. Import a LaTeX file or add them one by one.{!quiz && <><br />A PDF-only test is fine too.</>}</p>
          ) : (
            <div className="max-h-[75vh] space-y-2 overflow-y-auto pr-1">
              {shown.map(({ q, i }) => (
                <QuestionCard key={i} n={i} q={q} issues={issues(q)} open={open === i} onToggle={() => setOpen(open === i ? null : i)}
                  onChange={(p) => setQ(i, p)}
                  onRemove={() => { setD((x) => ({ ...x, questions: x.questions.filter((_, n) => n !== i) })); setOpen(null); }}
                  onMove={(dir) => setD((x) => {
                    const j = i + dir;
                    if (j < 0 || j >= x.questions.length) return x;
                    const list = [...x.questions];
                    [list[i], list[j]] = [list[j], list[i]];
                    return { ...x, questions: list };
                  })} />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* sticky actions */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-2 px-4 py-3">
          <span className="mr-auto hidden text-xs text-slate-500 sm:block">{d.status === "published" ? "Live for students" : "Not visible to students yet"}</span>
          <button disabled={saving} onClick={() => void submit("draft")} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-black text-slate-700 disabled:opacity-50">Save draft</button>
          <button disabled={saving} onClick={() => void submit("published")} className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-black text-white shadow-md disabled:opacity-50">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Publish
          </button>
        </div>
      </div>
    </div>
  );
}

function PdfPanel({ url, onChange }: { url: string; onChange: (url: string) => void }) {
  const [progress, setProgress] = useState<number | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const upload = async (file: File) => {
    if (file.type && file.type !== "application/pdf") { toast.error("Choose a PDF file"); return; }
    setProgress(0);
    try { onChange(await uploadPdfToStorage(file, setProgress)); toast.success("PDF uploaded"); }
    catch (e) { toast.error((e as Error).message); }
    finally { setProgress(null); }
  };
  return (
    <section className={panel}>
      <h3 className="mb-1 flex items-center gap-2 font-black"><FileDown className="h-4 w-4 text-rose-500" /> Question paper PDF <span className="text-xs font-bold text-slate-400">optional</span></h3>
      <p className="mb-3 text-xs text-slate-500">Students can open the original paper. Upload it or paste a link.</p>
      {url ? (
        <div className="flex items-center gap-3 rounded-xl bg-rose-50 p-3">
          <FileText className="h-5 w-5 shrink-0 text-rose-500" />
          <a href={url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm font-bold text-rose-700 underline">{decodeURIComponent(url.split("/").pop() || "paper.pdf")}</a>
          <button onClick={() => onChange("")} aria-label="Remove PDF" className="grid h-8 w-8 place-items-center rounded-lg text-rose-500 hover:bg-rose-100"><X className="h-4 w-4" /></button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button onClick={() => ref.current?.click()} disabled={progress !== null} className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-black text-white disabled:opacity-60">
            {progress !== null ? <><Loader2 className="h-4 w-4 animate-spin" /> {Math.round(progress * 100)}%</> : <><Upload className="h-4 w-4" /> Upload PDF</>}
          </button>
          <input className={input} placeholder="or paste https://… link" onBlur={(e) => { const v = e.target.value.trim(); if (v) onChange(v); }} />
          <input ref={ref} type="file" accept="application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
        </div>
      )}
    </section>
  );
}

function QuestionCard({ n, q, issues, open, onToggle, onChange, onRemove, onMove }: {
  n: number; q: Q; issues: string[]; open: boolean; onToggle: () => void;
  onChange: (p: Partial<Q>) => void; onRemove: () => void; onMove: (dir: -1 | 1) => void;
}) {
  const setOption = (i: number, v: string) => onChange({ options: q.options.map((o, k) => (k === i ? v : o)) });
  return (
    <div className={`rounded-2xl border ${issues.length ? "border-amber-300 bg-amber-50/30" : "border-slate-200 bg-white"}`}>
      <button onClick={onToggle} className="flex w-full items-start gap-3 p-3 text-left">
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-black ${issues.length ? "bg-amber-400 text-white" : "bg-brand-600 text-white"}`}>{n + 1}</span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 block text-sm text-slate-900">{q.q ? <MathText>{q.q}</MathText> : <i className="text-slate-400">Empty question</i>}</span>
          <span className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-bold text-slate-400">
            {q.subject && <span>{q.subject}</span>}
            {q.subject && q.chapter && SYLLABUS[q.subject] && <span>› {moduleOf(q.subject, q.chapter)}</span>}
            {q.chapter && <span>› {q.chapter}</span>}
            {q.answer >= 0 && q.options[q.answer] && <span className="text-emerald-600">· Ans {String.fromCharCode(65 + q.answer)}</span>}
            {issues.map((x) => <span key={x} className="text-amber-700">· {x}</span>)}
          </span>
        </span>
        {open ? <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />}
      </button>

      {open && (
        <div className="space-y-3 border-t border-slate-100 p-3">
          <label className="block"><span className={label}>Question (LaTeX allowed: $x^2$, \frac{"{"}dy{"}"}{"{"}dx{"}"}, \ce{"{"}H2O{"}"})</span>
            <textarea rows={3} className={`${input} font-mono text-xs`} value={q.q} onChange={(e) => onChange({ q: e.target.value })} />
          </label>
          {q.q && <div className="rounded-xl bg-slate-50 p-3 text-[15px]"><MathText>{q.q}</MathText></div>}

          <div>
            <span className={label}>Options · tap the circle to mark the correct one</span>
            <div className="space-y-2">
              {q.options.map((o, i) => (
                <div key={i} className={`flex items-start gap-2 rounded-xl border p-2 ${q.answer === i ? "border-emerald-400 bg-emerald-50" : "border-slate-200"}`}>
                  <button onClick={() => onChange({ answer: i })} aria-label={`Mark option ${String.fromCharCode(65 + i)} correct`} className={`mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 text-[11px] font-black ${q.answer === i ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-slate-500"}`}>
                    {q.answer === i ? <CheckCircle2 className="h-4 w-4" /> : String.fromCharCode(65 + i)}
                  </button>
                  <div className="min-w-0 flex-1">
                    <input className={`${input} py-1.5 font-mono text-xs`} value={o} onChange={(e) => setOption(i, e.target.value)} placeholder={`Option ${String.fromCharCode(65 + i)}`} />
                    {o && /[$\\]/.test(o) && <div className="mt-1 px-1 text-sm"><MathText>{o}</MathText></div>}
                  </div>
                  {q.options.length > 2 && (
                    <button onClick={() => onChange({ options: q.options.filter((_, k) => k !== i), answer: q.answer === i ? -1 : q.answer > i ? q.answer - 1 : q.answer })} aria-label="Remove option" className="mt-1 grid h-6 w-6 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><X className="h-3.5 w-3.5" /></button>
                  )}
                </div>
              ))}
              {q.options.length < 6 && <button onClick={() => onChange({ options: [...q.options, ""] })} className="text-xs font-black text-brand-600">+ Add option</button>}
            </div>
          </div>

          <label className="block"><span className={label}>Explanation / solution</span>
            <textarea rows={2} className={`${input} font-mono text-xs`} value={q.explanation} onChange={(e) => onChange({ explanation: e.target.value })} />
          </label>
          {q.explanation && <div className="rounded-xl border border-amber-200/70 bg-amber-50/60 p-3 text-sm text-slate-700"><MathText>{q.explanation}</MathText></div>}

          <div className="grid grid-cols-2 gap-2">
            <label><span className={label}>Subject</span>
              <select className={input} value={q.subject} onChange={(e) => onChange({ subject: e.target.value })}>
                <option value="">—</option>{SUBJECTS.slice(1).map((s) => <option key={s}>{s}</option>)}
                {q.subject && !SUBJECTS.includes(q.subject) && <option>{q.subject}</option>}
              </select>
            </label>
            <label><span className={label}>Chapter</span>
              <input className={input} list={`chapters-${n}`} value={q.chapter} onChange={(e) => onChange({ chapter: e.target.value })} />
              <datalist id={`chapters-${n}`}>{(SYLLABUS[q.subject] ?? []).flatMap((m) => m.chapters).map((c) => <option key={c} value={c} />)}</datalist>
            </label>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex gap-1">
              <button onClick={() => onMove(-1)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600"><ChevronUp className="h-3.5 w-3.5" /></button>
              <button onClick={() => onMove(1)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600"><ChevronDown className="h-3.5 w-3.5" /></button>
            </div>
            <button onClick={onRemove} className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-black text-rose-600 hover:bg-rose-50"><Trash2 className="h-3.5 w-3.5" /> Delete question</button>
          </div>
        </div>
      )}
    </div>
  );
}

