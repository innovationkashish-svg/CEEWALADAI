import { useState } from "react";
import { Bookmark, BookOpen, Building2, FileDown, FileText, GraduationCap, Play, Shuffle, Trash2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/contexts/AuthContext";
import { usePapers } from "@/lib/papers";
import { usePdfReader } from "@/components/pdf/usePdfReader";
import { clearSession, useCeeStats } from "@/lib/ceeStats";
import { bankSize, byId, chapters, mockSize, modules, papers, SUBJECTS, subjects } from "./catalog";
import { SUBJECT_ART } from "./SubjectTile";
import { BackBar, btnPrimary, card, Chips, Empty, linkBtn, List, PageTitle, Row, Section, SUBJECT_TINT, useCeeNav } from "./ui";
import { SubjectTile } from "./SubjectTile";
import { ChapterArt } from "./ChapterArt";
import { MathText } from "@/components/MathText";
import { instituteKey, isSubjectQuiz, useInstituteTests } from "@/lib/instituteTests";

const ico = "h-[18px] w-[18px]";

export function TestsTab() {
  const { user } = useAuth();
  const uid = user?.id ?? "guest";
  const stats = useCeeStats(uid);
  const { go } = useCeeNav();
  const saved = Object.values(stats.sessions).sort((a, b) => b.updatedAt - a.updatedAt);
  const pdfCount = usePapers().papers.length;
  const instituteCount = useInstituteTests().tests.filter((t) => !isSubjectQuiz(t)).length;

  return (
    <div className="space-y-8">
      <PageTitle title="Tests" subtitle={`${bankSize()} questions across ${chapters.length} chapters`} />

      {saved.length > 0 && (
        <Section title="In progress">
          <List>
            {saved.map((s) => {
              const done = Object.keys(s.picks).length;
              return (
                <div key={s.key} className="flex items-center gap-3 px-4 py-3.5">
                  <button onClick={() => go({ test: s.key, play: 1 })} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-[15px] font-medium text-slate-900">{s.title}</span>
                    <span className="mt-2 flex items-center gap-2">
                      <span className="h-1 w-24 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-orange-500" style={{ width: `${(done / s.questionIds.length) * 100}%` }} /></span>
                      <span className="text-xs tabular-nums text-slate-500">{done}/{s.questionIds.length}</span>
                    </span>
                  </button>
                  <button onClick={() => clearSession(uid, s.key)} aria-label="Discard" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Trash2 className="h-4 w-4" /></button>
                  <button onClick={() => go({ test: s.key, play: 1 })} className="rounded-lg bg-orange-500 px-3 py-1.5 text-[13px] font-semibold text-white">Resume</button>
                </div>
              );
            })}
          </List>
        </Section>
      )}

      <button onClick={() => go({ test: "mock" })} className="flex w-full items-center gap-4 rounded-[20px] bg-gradient-to-br from-brand-800 to-brand-600 p-5 text-left text-white transition active:scale-[0.99]">
        <span className="min-w-0 flex-1">
          <span className="block text-xl font-extrabold">Full mock test</span>
          <span className="mt-0.5 block text-[13px] text-brand-100">{mockSize()} questions in CEE proportions, −0.25 for a wrong answer</span>
        </span>
        <GraduationCap className="h-12 w-12 shrink-0 text-brand-300" strokeWidth={1.4} />
      </button>

      {/* institute mocks uploaded by the admin */}
      <button onClick={() => go({ view: "institutes" })} className={`${card} relative flex w-full items-center gap-4 overflow-hidden p-4 text-left transition active:scale-[0.99]`}>
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-100 text-brand-700"><Building2 className="h-6 w-6" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-extrabold text-slate-900">Institute Tests</span>
          <span className="block truncate text-[13px] text-slate-500">{instituteCount ? `${instituteCount} mock tests from coaching institutes` : "Mock tests held by coaching institutes"}</span>
        </span>
        {instituteCount > 0 && <span className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-extrabold text-brand-700">{instituteCount}</span>}
      </button>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          { title: `Daily Quick ${Math.min(30, bankSize())}`, sub: "Mixed questions", icon: Shuffle, tint: "bg-brand-100 text-brand-700", to: { test: "quick" } },
          { title: "Past Papers", sub: pdfCount ? `${pdfCount} PDF${pdfCount === 1 ? "" : "s"} · ${papers.length} sets` : `${papers.length} papers`, icon: FileText, tint: "bg-amber-100 text-amber-700", to: { view: "papers" as const } },
          { title: "Bookmarks", sub: stats.bookmarks.length ? `${stats.bookmarks.length} saved` : "Save tricky ones", icon: Bookmark, tint: "bg-rose-100 text-rose-700", to: { view: "bookmarks" as const } },
        ].map((t) => (
          <button key={t.title} onClick={() => go(t.to)} className={`${card} p-4 text-left transition active:scale-[0.98] last:col-span-2 sm:last:col-span-1`}>
            <span className={`grid h-11 w-11 place-items-center rounded-2xl ${t.tint}`}><t.icon className="h-5 w-5" /></span>
            <span className="mt-3 block text-[15px] font-extrabold text-slate-900">{t.title}</span>
            <span className="block text-[13px] text-slate-500">{t.sub}</span>
          </button>
        ))}
      </div>

      <Section title="Subject wise">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {subjects.map((sub) => (
            <SubjectTile key={sub.key} subject={sub.title} questions={sub.questions.length} modules={modules.filter((m) => m.subject === sub.title).length} onClick={() => go({ view: "subject", subject: sub.title })} />
          ))}
        </div>
      </Section>

      <SubjectQuizzes />
    </div>
  );
}

/* ── Subject quizzes made in Admin → Subject Quizzes ── */

export function SubjectQuizzes() {
  const { go } = useCeeNav();
  const { tests } = useInstituteTests();
  const quizzes = tests.filter((t) => isSubjectQuiz(t) && t.questions.length);
  const [subject, setSubject] = useState<string>("All");
  if (!quizzes.length) return null;
  const present = SUBJECTS.filter((s) => quizzes.some((t) => t.subject === s));
  const others = [...new Set(quizzes.map((t) => t.subject))].filter((s) => !SUBJECTS.includes(s as never));
  const options = ["All", ...present, ...others];
  const list = quizzes.filter((t) => subject === "All" || t.subject === subject);
  return (
    <Section title="Subject quizzes">
      {options.length > 2 && <div className="mb-3"><Chips value={subject} options={options} onChange={setSubject} /></div>}
      <List>
        {list.map((t) => (
          <Row
            key={t.id}
            tint={SUBJECT_TINT[t.subject] ?? "slate"}
            icon={<BookOpen className={ico} />}
            title={t.title}
            meta={`${t.subject} · ${t.questions.length} questions${t.durationMin > 0 ? ` · ${t.durationMin} min` : ""}`}
            onClick={() => go({ test: instituteKey(t.id) })}
          />
        ))}
      </List>
    </Section>
  );
}

/* ── Past papers ── */

export function PapersView() {
  const { go, back } = useCeeNav();
  const years = [...new Set(papers.map((p) => p.year).filter(Boolean) as string[])].sort().reverse();
  const [year, setYear] = useState("All");
  const list = papers.filter((p) => year === "All" || p.year === year);
  const { papers: pdfs } = usePapers();
  const reader = usePdfReader();

  return (
    <>
      <BackBar title="Past papers" subtitle="Previous year question papers and practice sets" onBack={() => back({ tab: "tests" })} />

      <Section title="Question papers (PDF)" className="mb-7" action={<Link to="/downloads" className={linkBtn}>Downloads</Link>}>
        {pdfs.length === 0 ? (
          <Empty title="PDF papers are coming soon" text="Previous year CEE question papers will appear here to read and download." />
        ) : (
          <List>
            {pdfs.map((n) => (
              <Row key={n.id} tint="rose" icon={<FileDown className={ico} />} title={n.title}
                meta={[n.category, n.pageCount ? `${n.pageCount} pages` : ""].filter(Boolean).join(" · ")}
                onClick={() => void reader.open({ id: n.id, title: n.title, url: n.pdfUrl, category: n.category })} />
            ))}
          </List>
        )}
      </Section>

      <Section title="Practice papers">
        {years.length > 1 && <div className="mb-4"><Chips value={year} options={["All", ...years]} onChange={setYear} /></div>}
        {list.length === 0 ? <Empty title="No papers yet" text="New papers will appear here." /> : (
          <List>
            {list.map((p) => <Row key={p.key} tint="amber" icon={<FileText className={ico} />} title={p.title} meta={`${p.questions.length} questions · attempt online`} onClick={() => go({ test: p.key })} />)}
          </List>
        )}
      </Section>
      {reader.element}
    </>
  );
}

/* ── Subjects ── */

export function SubjectsView() {
  const { go, back } = useCeeNav();
  return (
    <>
      <BackBar title="By subject" subtitle="Subject → module → chapter" onBack={() => back({ tab: "tests" })} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {subjects.map((s) => <SubjectTile key={s.key} subject={s.title} questions={s.questions.length} modules={modules.filter((m) => m.subject === s.title).length} onClick={() => go({ view: "subject", subject: s.title })} />)}
      </div>
      <div className="mt-8"><SubjectQuizzes /></div>
    </>
  );
}

/* ── Subject → modules ── */

function PractiseAll({ count, onClick, ink }: { count: number; onClick: () => void; ink: string }) {
  if (!count) return null;
  return (
    <button onClick={onClick} className={`${card} mb-5 flex w-full items-center gap-3 p-4 text-left transition active:scale-[0.99]`}>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white" style={{ background: ink }}><Play className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold text-slate-900">Practise all</span>
        <span className="block text-[13px] text-slate-500">{count} questions</span>
      </span>
    </button>
  );
}

export function SubjectView({ subject }: { subject: string }) {
  const { go, back } = useCeeNav();
  const list = modules.filter((m) => m.subject === subject);
  const all = subjects.find((s) => s.title === subject);
  const art = SUBJECT_ART[subject] ?? SUBJECT_ART.Physics;
  return (
    <>
      <BackBar title={subject || "Subject"} subtitle={`${list.length} modules`} onBack={() => back({ tab: "tests" })} />
      <PractiseAll count={all?.questions.length ?? 0} ink={art.ink} onClick={() => all && go({ test: all.key })} />
      {list.length === 0 ? <Empty title="No modules yet" /> : (
        <List>
          {list.map((m) => (
            <Row
              key={m.key}
              image={<ChapterArt title={m.title} subject={subject} size={52} />}
              title={m.title}
              meta={`${m.chapterNames.length || "—"} chapters · ${m.questions.length} questions`}
              onClick={() => go({ view: "module", subject, module: m.title })}
            />
          ))}
        </List>
      )}
    </>
  );
}

/* ── Module → chapters ── */

export function ModuleView({ subject, module }: { subject: string; module: string }) {
  const { go, back } = useCeeNav();
  const mod = modules.find((m) => m.subject === subject && m.title === module);
  const art = SUBJECT_ART[subject] ?? SUBJECT_ART.Physics;
  const names = mod ? (mod.chapterNames.length ? mod.chapterNames : [...new Set(mod.questions.map((q) => q.chapter))]) : [];
  const rows = names.map((name) => ({ name, group: chapters.find((c) => c.subject === subject && c.title === name) }));
  return (
    <>
      <BackBar title={module || "Module"} subtitle={subject} onBack={() => back({ view: "subject", subject })} />
      <PractiseAll count={mod?.questions.length ?? 0} ink={art.ink} onClick={() => mod && go({ test: mod.key })} />
      {rows.length === 0 ? <Empty title="No chapters yet" /> : (
        <List>
          {rows.map(({ name, group }) => group ? (
            <Row key={name} image={<ChapterArt title={name} subject={subject} size={52} />} title={name} meta={`${group.questions.length} questions`} onClick={() => go({ test: group.key })} />
          ) : (
            <div key={name} className="flex items-center gap-3 px-4 py-3.5 opacity-55">
              <ChapterArt title={name} subject={subject} size={52} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-slate-900">{name}</span>
                <span className="block text-[13px] text-slate-500">Questions coming soon</span>
              </span>
            </div>
          ))}
        </List>
      )}
    </>
  );
}

/* ── Bookmarks ── */

export function BookmarksView() {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const { go, back } = useCeeNav();
  const list = stats.bookmarks.map((id) => byId.get(id)).filter(Boolean);

  return (
    <>
      <BackBar title="Bookmarks" subtitle={list.length ? `${list.length} saved questions` : undefined} onBack={() => back({ tab: "tests" })} />
      {list.length === 0 ? (
        <Empty title="No bookmarks yet" text="Tap the bookmark icon on any question to save it here." action={<button onClick={() => go({ tab: "tests" })} className={btnPrimary}>Browse tests</button>} />
      ) : (
        <>
          <button onClick={() => go({ test: "bookmarks" })} className={`${btnPrimary} mb-4 w-full`}>Practise all {list.length}</button>
          <div className="space-y-3">
            {list.map((q) => (
              <div key={q!.id} className={`${card} p-4`}>
                <p className="text-xs text-slate-500">{q!.subject} · {q!.chapter}</p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-slate-900"><MathText>{q!.q}</MathText></p>
                <p className="mt-2 text-sm text-emerald-700">Answer: <MathText>{q!.options[q!.answer]}</MathText></p>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
