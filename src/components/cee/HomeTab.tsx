import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, FileText, Flame, GraduationCap, Play, Swords, Zap } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { activeDays, lastDays, streaks, studySeconds, summary, useCeeStats, type CeeAttempt } from "@/lib/ceeStats";
import { QUESTIONS_PER_MATCH, SECONDS_PER_QUESTION as BATTLE_SECONDS } from "@/lib/quizBattle/questions";
import { bankSize, byId, chapters, mockSize, SECONDS_PER_QUESTION } from "./catalog";
import { ChapterArt } from "./ChapterArt";
import { PaperMap } from "./PaperMap";
import { SUBJECT_ART } from "./SubjectTile";
import { card, fmtDuration, Leaderboard, linkBtn, List, pill, relTime, Row, Section, useCeeNav } from "./ui";

export function HomeTab() {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const navigate = useNavigate();
  const { go } = useCeeNav();
  const first = (user?.fullName || "").split(" ")[0] || "Student";
  const s = summary(stats);
  const resume = Object.values(stats.sessions).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const done = resume ? Object.keys(resume.picks).length : 0;
  const quick = Math.min(30, bankSize());

  return (
    <div className="space-y-7">
      {/* the lavender band continues from the header; the leaderboard overlaps it */}
      <div>
        <div className="relative -mx-4 -mt-5 overflow-hidden bg-gradient-to-b from-brand-200/80 to-brand-100/60 px-5 pb-20 pt-6 md:mx-0 md:mt-0 md:rounded-[24px] md:px-7">
          <span aria-hidden="true" className="absolute -right-12 -top-16 h-44 w-44 rounded-full bg-white/45" />
          <h1 className="relative text-[26px] font-extrabold tracking-tight text-slate-900">Namaste, <span className="text-brand-700">{first}</span></h1>
          <div className="relative mt-3 flex flex-wrap gap-2 text-[13px] font-semibold text-slate-700">
            <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 shadow-sm"><Flame className="h-4 w-4 text-orange-500" fill="currentColor" /> {streaks(stats).current} day streak</span>
            <span className="rounded-full bg-white px-3 py-1.5 shadow-sm">{s.solved} solved</span>
            <span className="rounded-full bg-white px-3 py-1.5 shadow-sm">{s.accuracy}% accuracy</span>
          </div>
        </div>
        <div className="relative -mt-14 md:mx-5">
          <Leaderboard range="week" limit={10} rows={2} title="Weekly Leaders" onViewAll={() => go({ view: "leaders" })} />
        </div>
      </div>

      {resume ? (
        <button onClick={() => go({ test: resume.key, play: 1 })} className="relative flex w-full items-center gap-4 overflow-hidden rounded-[20px] border border-orange-100 bg-orange-50 p-4 text-left transition active:scale-[0.99]">
          <span aria-hidden="true" className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-orange-100/60" />
          <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-orange-500 shadow-sm"><Play className="h-5 w-5" fill="currentColor" /></span>
          <span className="relative min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-orange-700">Continue your test</span>
            <span className="block truncate text-base font-extrabold text-slate-900">{resume.title}</span>
            <span className="mt-1.5 flex items-center gap-2">
              <span className="h-1.5 w-28 overflow-hidden rounded-full bg-orange-200/70"><span className="block h-full rounded-full bg-orange-500" style={{ width: `${(done / resume.questionIds.length) * 100}%` }} /></span>
              <span className="text-xs font-bold tabular-nums text-orange-700">{done}/{resume.questionIds.length}</span>
            </span>
          </span>
          <span className="relative shrink-0 rounded-full bg-orange-600 px-4 py-2.5 text-sm font-bold text-white">Resume</span>
        </button>
      ) : (
        <button onClick={() => go({ test: "quick" })} className="relative flex w-full items-center gap-4 overflow-hidden rounded-[20px] border border-brand-100 bg-brand-50 p-4 text-left transition active:scale-[0.99]">
          <span aria-hidden="true" className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-brand-100/70" />
          <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-amber-500 shadow-sm"><Zap className="h-5 w-5" fill="currentColor" /></span>
          <span className="relative min-w-0 flex-1">
            <span className="block text-base font-extrabold text-slate-900">Daily Quick {quick}</span>
            <span className="block text-[13px] text-slate-500">Mixed questions · {Math.round((quick * SECONDS_PER_QUESTION) / 60)} min</span>
          </span>
          <span className={`relative ${pill}`}>Start</span>
        </button>
      )}

      <Section title="Quiz Battle" action={<span className="flex items-center gap-1.5 text-[13px] font-bold text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Live 1v1</span>}>
        <button onClick={() => navigate({ to: "/battle" })} className={`${card} flex w-full items-center gap-4 p-4 text-left transition active:scale-[0.99]`}>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Swords className="h-6 w-6" strokeWidth={2.2} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-extrabold text-slate-900">Beat a CEE student</span>
            <span className="block text-[13px] text-slate-500">{QUESTIONS_PER_MATCH} questions · {BATTLE_SECONDS}s each</span>
          </span>
          <span className={pill}>Play</span>
        </button>
      </Section>

      <div className="grid grid-cols-2 gap-3">
        {[
          { title: "Full mock test", sub: `${mockSize()} questions, CEE marking`, icon: GraduationCap, tint: "bg-brand-100 text-brand-700", open: () => go({ test: "mock" }) },
          { title: "Past papers", sub: "Previous year questions", icon: FileText, tint: "bg-amber-100 text-amber-700", open: () => go({ view: "papers" }) },
        ].map((t) => (
          <button key={t.title} onClick={t.open} className={`${card} p-4 text-left transition active:scale-[0.98]`}>
            <span className={`grid h-11 w-11 place-items-center rounded-2xl ${t.tint}`}><t.icon className="h-5 w-5" /></span>
            <span className="mt-3 block text-[15px] font-extrabold text-slate-900">{t.title}</span>
            <span className="block text-[13px] leading-snug text-slate-500">{t.sub}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-7 md:grid-cols-2 md:items-start">
        <PaperMap />
        <WeekCard onOpen={() => go({ view: "streak" })} />
      </div>

      <Recommendations />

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
