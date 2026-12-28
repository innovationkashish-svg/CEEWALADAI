import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, FileText, Flame, GraduationCap, Shuffle, Swords } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { activeDays, lastDays, streaks, studySeconds, summary, useCeeStats, type CeeAttempt } from "@/lib/ceeStats";
import { byId, chapters, mockSize } from "./catalog";
import { ChapterArt } from "./ChapterArt";
import { PaperMap } from "./PaperMap";
import { SUBJECT_ART } from "./SubjectTile";
import { btnCoral, card, fmtDuration, Leaderboard, linkBtn, List, relTime, Row, Section, useCeeNav } from "./ui";

const ico = "h-[18px] w-[18px]";

export function HomeTab() {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const navigate = useNavigate();
  const { go } = useCeeNav();
  const first = (user?.fullName || "").split(" ")[0];
  const streak = streaks(stats).current;
  const s = summary(stats);
  const resume = Object.values(stats.sessions).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const done = resume ? Object.keys(resume.picks).length : 0;

  return (
    <div className="space-y-6">
      <section className="rounded-[24px] bg-brand-800 px-5 py-6 text-white md:px-8 md:py-8">
        <p className="text-sm text-brand-200">Namaste{first ? `, ${first}` : ""}</p>
        <h1 className="mt-1 text-[26px] font-extrabold leading-[1.15] tracking-tight md:text-[34px]">
          {resume ? resume.title : "Practise a little for CEE today."}
        </h1>
        {resume ? (
          <div className="mt-4 flex items-center gap-3 text-sm text-brand-100">
            <span className="h-1.5 w-40 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-coral-500" style={{ width: `${(done / resume.questionIds.length) * 100}%` }} /></span>
            {done} of {resume.questionIds.length} answered
          </div>
        ) : (
          <p className="mt-2 text-sm text-brand-100">
            {s.tests ? `${s.solved} questions solved, ${s.accuracy}% correct so far.` : "A short mixed set shows you which subjects need work."}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <button onClick={() => go(resume ? { test: resume.key, play: 1 } : { test: "quick" })} className={btnCoral}>
            {resume ? "Resume test" : "Start quick practice"} <ArrowRight className="h-4 w-4" />
          </button>
          {streak > 0 && <span className="flex items-center gap-1.5 text-sm font-semibold"><Flame className="h-4 w-4 text-coral-300" fill="currentColor" /> {streak} day streak</span>}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2 md:items-start">
        <PaperMap />
        <List>
          <Row tint="brand" icon={<GraduationCap className={ico} />} title="Full mock test" meta={`${mockSize()} questions, CEE marking`} onClick={() => go({ test: "mock" })} />
          {resume && <Row tint="brand" icon={<Shuffle className={ico} />} title="Quick practice" meta="Mixed questions from every subject" onClick={() => go({ test: "quick" })} />}
          <Row tint="brand" icon={<Swords className={ico} />} title="Battle" meta="Race another student, or practise with the bot" onClick={() => navigate({ to: "/battle" })} />
          <Row tint="brand" icon={<FileText className={ico} />} title="Past papers" meta="Previous year questions" onClick={() => go({ view: "papers" })} />
        </List>
      </div>

      <WeekCard onOpen={() => go({ view: "streak" })} />

      <Recommendations />

      <Leaderboard range="week" limit={10} rows={2} title="Weekly leaders" onViewAll={() => go({ view: "leaders" })} />

      {stats.attempts.length > 0 && (
        <Section title="Recent tests" action={stats.attempts.length > 3 && <button onClick={() => go({ view: "history" })} className={linkBtn}>View all</button>}>
          <List>{stats.attempts.slice(0, 3).map((a) => <AttemptRow key={a.id} attempt={a} onOpen={() => go({ result: a.id })} />)}</List>
        </Section>
      )}
    </div>
  );
}

function WeekCard({ onOpen }: { onOpen: () => void }) {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const week = lastDays(7);
  const active = activeDays(stats);
  const dayLetter = (d: string) => "SMTWTFS"[new Date(`${d}T12:00:00Z`).getUTCDay()];
  const done = week.filter((d) => active.has(d)).length;

  return (
    <button onClick={onOpen} className={`${card} block w-full p-4 text-left`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[18px] font-extrabold text-slate-900">Your week</p>
          <p className="text-[13px] text-slate-500">{done} of 7 days practised · {fmtDuration(studySeconds(stats, week))} studied</p>
        </div>
        <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-50 text-brand-700"><ArrowRight className="h-4 w-4" /></span>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-2">
        {week.map((d) => {
          const on = active.has(d);
          return (
            <span key={d} className="flex flex-col items-center gap-1.5">
              <span className={`grid h-9 w-full place-items-center rounded-xl ${on ? "bg-brand-700 text-white" : "bg-brand-50 text-brand-300"}`}>
                {on ? <Flame className="h-4 w-4" fill="currentColor" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
              </span>
              <span className="text-[11px] font-bold text-slate-400">{dayLetter(d)}</span>
            </span>
          );
        })}
      </div>
    </button>
  );
}

export function AttemptRow({ attempt: a, onOpen }: { attempt: CeeAttempt; onOpen: () => void }) {
  const pct = a.total ? Math.round((a.correct / a.total) * 100) : 0;
  const tone = pct >= 70 ? "bg-emerald-100 text-emerald-700" : pct >= 40 ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700";
  return (
    <Row
      title={a.title}
      meta={`${a.correct}/${a.total} correct · ${relTime(a.at)}`}
      right={<span className={`rounded-full px-2.5 py-1 text-xs font-extrabold tabular-nums ${tone}`}>{pct}%</span>}
      onClick={onOpen}
    />
  );
}

/** Weakest chapters first (below 60%), then chapters not tried yet: a horizontal shelf. */
function Recommendations() {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const { go } = useCeeNav();

  const picks = useMemo(() => {
    const score = new Map<string, { c: number; t: number }>();
    for (const a of stats.attempts) {
      for (const [qid, pick] of Object.entries(a.picks)) {
        const q = byId.get(qid);
        if (!q || pick < 0) continue;
        const k = `chapter:${q.subject}|${q.chapter}`;
        const v = score.get(k) ?? { c: 0, t: 0 };
        v.t += 1;
        if (pick === q.answer) v.c += 1;
        score.set(k, v);
      }
    }
    const pct = (k: string) => { const v = score.get(k)!; return v.c / v.t; };
    const weak = chapters.filter((c) => score.has(c.key) && pct(c.key) < 0.6)
      .sort((a, b) => pct(a.key) - pct(b.key))
      .map((c) => ({ ...c, reason: `Improve · ${Math.round(pct(c.key) * 100)}%` }));
    const fresh = chapters.filter((c) => !score.has(c.key)).map((c) => ({ ...c, reason: "New for you" }));
    return [...weak, ...fresh].slice(0, 6);
  }, [stats.attempts]);

  if (!picks.length) return null;
  return (
    <Section title="Recommended chapters" action={<button onClick={() => go({ view: "subjects" })} className={linkBtn}>By subject</button>}>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
        {picks.map((c) => {
          const art = SUBJECT_ART[c.subject ?? ""] ?? SUBJECT_ART.Physics;
          return (
            <button key={c.key} onClick={() => go({ test: c.key })} className={`${card} w-44 shrink-0 snap-start overflow-hidden text-left`}>
              <span className="relative block h-16 overflow-hidden" style={{ background: art.soft }}>
                <span className="absolute -right-4 -top-4 h-16 w-16 rounded-full" style={{ background: art.ring }} />
                <ChapterArt title={c.title} subject={c.subject} size={44} className="absolute bottom-2 right-3 shadow-sm" />
                <span className="absolute left-3 top-3 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold shadow-sm" style={{ color: art.ink }}>{c.subject}</span>
              </span>
              <span className="block p-3">
                <span className="line-clamp-2 block min-h-[2.5rem] text-sm font-bold leading-tight text-slate-900">{c.title}</span>
                <span className="mt-1.5 block text-[11px] font-semibold text-brand-700">{c.reason} · {c.questions.length} Qs</span>
              </span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}
