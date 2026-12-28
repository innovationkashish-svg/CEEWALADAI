import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bookmark, Check, Flag, LayoutGrid, Volume2, VolumeX, X } from "lucide-react";
import { ExamTimerIcon, InstantAnswerIcon } from "@/components/quiz/QuizModeIcons";
import { useAuth } from "@/contexts/AuthContext";
import { recordCeeAnswer } from "@/lib/ceeProgress";
import { setSoundOn, sfx, useSoundOn } from "@/lib/sfx";
import {
  addStudySeconds, clearSession, finishAttempt, recordDayAnswer, saveSession, toggleBookmark, useCeeStats,
  type CeeAttempt, type CeeSession,
} from "@/lib/ceeStats";
import { NEGATIVE_MARK } from "./syllabus";
import { byId, resolveTest, SECONDS_PER_QUESTION, type CeeQuestion } from "./catalog";
import { BackBar, btnPrimary, btnSecondary, card, Confirm, Empty, fmtClock, fmtDuration, Segmented, Sheet, SUBJECT_TINT, TINT, useCeeNav } from "./ui";
import { useBackHandler } from "@/components/BackButtonManager";
import { MathText } from "@/components/MathText";
import { useInstituteTests } from "@/lib/instituteTests";

/* ── start screen ── */

function Switch({ on }: { on: boolean }) {
  return (
    <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${on ? "bg-brand-700" : "bg-slate-200"}`}>
      <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 35 }} className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow ${on ? "right-0.5" : "left-0.5"}`} />
    </span>
  );
}

export function StartView({ testKey }: { testKey: string }) {
  const { user } = useAuth();
  const uid = user?.id ?? "guest";
  const stats = useCeeStats(uid);
  const { go, back } = useCeeNav();
  const { tests: instituteTests } = useInstituteTests();
  const test = useMemo(() => resolveTest(testKey, stats.bookmarks), [testKey, stats.bookmarks, instituteTests]); // eslint-disable-line react-hooks/exhaustive-deps
  const saved = stats.sessions[testKey];
  const [flash, setFlash] = useState(true);
  const [timer, setTimer] = useState(false);

  if (!test || test.questions.length === 0) {
    return (<><BackBar title="Test not found" onBack={() => back({ tab: "tests" })} /><Empty title="This test has no questions yet" /></>);
  }

  const n = test.questions.length;
  const examSec = test.durationSec ?? n * SECONDS_PER_QUESTION;
  const begin = () => {
    saveSession(uid, {
      key: test.key, title: test.title, questionIds: test.questions.map((q) => q.id), picks: {}, index: 0,
      flash, timer, remainingSec: timer ? examSec : null, elapsedSec: 0, updatedAt: Date.now(),
    });
    go({ test: test.key, play: 1 }, true);
  };

  const options = [
    { on: flash, toggle: () => { setFlash(!flash); if (!flash) setTimer(false); }, icon: InstantAnswerIcon, tint: "bg-emerald-50", title: "Instant feedback", sub: "See the answer and explanation after each question" },
    { on: timer, toggle: () => { setTimer(!timer); if (!timer) setFlash(false); }, icon: ExamTimerIcon, tint: "bg-brand-50", title: "Exam timer", sub: `${fmtDuration(examSec)} total · submits when time is up` },
  ];

  return (
    <div className="mx-auto max-w-xl">
      <BackBar title={test.title} subtitle={`${n} questions · ${test.durationSec ? "" : "about "}${fmtDuration(examSec)}`} onBack={() => back({ tab: "tests" })} />
      <p className="-mt-2 mb-6 text-sm leading-relaxed text-slate-600">{test.about}</p>

      <div className={`${card} divide-y divide-slate-100`}>
        {options.map((o) => (
          <button key={o.title} onClick={o.toggle} className="flex w-full items-center gap-4 px-4 py-4 text-left">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${o.tint}`}><o.icon size={26} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium text-slate-900">{o.title}</span>
              <span className="block text-[13px] text-slate-500">{o.sub}</span>
            </span>
            <Switch on={o.on} />
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-2">
        {saved && (
          <button onClick={() => go({ test: test.key, play: 1 })} className={`${btnPrimary} w-full py-3.5`}>
            Resume · {Object.keys(saved.picks).length} of {saved.questionIds.length} done
          </button>
        )}
        <button onClick={begin} className={`${saved ? btnSecondary : btnPrimary} w-full py-3.5`}>{saved ? "Start over" : "Start test"}</button>
      </div>
      <p className="mt-4 text-center text-xs text-slate-400">You can leave anytime. Progress is saved on this device.</p>
    </div>
  );
}

/* ── player ── */

export function PlayerView({ testKey }: { testKey: string }) {
  const { user } = useAuth();
  const uid = user?.id ?? "guest";
  const stats = useCeeStats(uid);
  const { go } = useCeeNav();
  const initial = stats.sessions[testKey];
  const [session, setSession] = useState<CeeSession | null>(initial ?? null);
  const [palette, setPalette] = useState(false);
  const [quit, setQuit] = useState(false);
  useBackHandler(true, () => setQuit(true)); // phone back asks "Leave this test?"
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  // No saved session (e.g. opened from a link): send the user to the start screen.
  const finished = useRef(false);
  useEffect(() => { if (!initial && !session && !finished.current) go({ test: testKey }, true); }, [initial, session, testKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const { tests: instituteTests } = useInstituteTests();
  const questions = useMemo(() => (session?.questionIds.map((id) => byId.get(id)).filter(Boolean) ?? []) as CeeQuestion[], [session?.questionIds, instituteTests]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clock: count time, run the exam timer, save progress every 10 seconds.
  const unsaved = useRef(0);
  useEffect(() => {
    if (!session) return;
    const t = window.setInterval(() => {
      setSession((s) => (s ? { ...s, elapsedSec: s.elapsedSec + 1, remainingSec: s.remainingSec === null ? null : Math.max(0, s.remainingSec - 1) } : s));
      unsaved.current += 1;
      if (unsaved.current >= 10) {
        addStudySeconds(uid, unsaved.current);
        unsaved.current = 0;
        if (sessionRef.current) saveSession(uid, sessionRef.current);
      }
    }, 1000);
    return () => {
      window.clearInterval(t);
      addStudySeconds(uid, unsaved.current);
      unsaved.current = 0;
    };
  }, [uid, !!session]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => {
    const s = sessionRef.current;
    if (!s) return;
    let correct = 0, wrong = 0;
    const picks: Record<string, number> = {};
    for (const q of questions) {
      const p = s.picks[q.id];
      picks[q.id] = p ?? -1;
      if (p === undefined) continue;
      if (p === q.answer) correct += 1; else wrong += 1;
      if (!s.flash) { recordCeeAnswer(uid, p === q.answer); recordDayAnswer(uid, p === q.answer); }
    }
    const attempt: CeeAttempt = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      key: s.key, title: s.title, correct, wrong, skipped: questions.length - correct - wrong, total: questions.length,
      durationSec: s.elapsedSec, at: Date.now(), picks,
    };
    finished.current = true;
    sfx.finish(questions.length ? Math.round((correct / questions.length) * 100) : 0);
    finishAttempt(uid, attempt);
    setSession(null);
    go({ result: attempt.id }, true);
  };

  useEffect(() => {
    const r = session?.remainingSec;
    if (r === 0) submit();
    else if (r !== null && r !== undefined && r <= 10) sfx.tick(r <= 5);
  }, [session?.remainingSec]); // eslint-disable-line react-hooks/exhaustive-deps

  // Correct answers in a row (flash mode) make the chime climb.
  const combo = useRef(0);
  const soundOn = useSoundOn();

  if (!session || !questions.length) return null;
  const q = questions[Math.min(session.index, questions.length - 1)];
  const picked = session.picks[q.id];
  const revealed = session.flash && picked !== undefined;
  const answeredCount = Object.keys(session.picks).length;
  const bookmarked = stats.bookmarks.includes(q.id);
  const last = session.index >= questions.length - 1;
  const lowTime = session.remainingSec !== null && session.remainingSec < 60;

  const update = (patch: Partial<CeeSession>) => {
    const next = { ...session, ...patch };
    setSession(next);
    saveSession(uid, next);
  };
  const choose = (i: number) => {
    if (revealed) return;
    if (session.flash) {
      if (i === q.answer) { combo.current += 1; sfx.correct(combo.current); }
      else { combo.current = 0; sfx.wrong(); }
    } else sfx.tap();
    update({ picks: { ...session.picks, [q.id]: i } });
    if (session.flash) { recordCeeAnswer(uid, i === q.answer); recordDayAnswer(uid, i === q.answer); }
  };
  const goTo = (i: number) => {
    const to = Math.max(0, Math.min(questions.length - 1, i));
    if (to !== session.index) sfx.next();
    update({ index: to });
  };
  const leave = () => { saveSession(uid, session); go({ test: session.key }, true); };
  const report = `https://wa.me/9779823415625?text=${encodeURIComponent(`Report CEE question ${q.id}: "${q.q.slice(0, 80)}"`)}`;
  const iconBtn = "grid h-9 w-9 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900";

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-white">
      {/* top bar */}
      <div style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-3">
          <button onClick={() => setQuit(true)} aria-label="Leave test" className={iconBtn}><X className="h-5 w-5" /></button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{session.title}</p>
            <p className="text-xs tabular-nums text-slate-500">Question {session.index + 1} of {questions.length}</p>
          </div>
          {session.remainingSec !== null && (
            <span className={`rounded-lg px-2 py-1 text-sm font-medium tabular-nums ${lowTime ? "bg-rose-50 text-rose-600" : "bg-slate-100 text-slate-700"}`}>{fmtClock(session.remainingSec)}</span>
          )}
          <button onClick={() => setSoundOn(!soundOn)} aria-label={soundOn ? "Mute sounds" : "Turn sounds on"} className={`${iconBtn} ${soundOn ? "" : "text-rose-500"}`}>
            {soundOn ? <Volume2 className="h-[18px] w-[18px]" /> : <VolumeX className="h-[18px] w-[18px]" />}
          </button>
          <button onClick={() => setPalette(true)} aria-label="All questions" className={iconBtn}><LayoutGrid className="h-[18px] w-[18px]" /></button>
          <button onClick={() => setConfirmSubmit(true)} className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100">Submit</button>
        </div>
        <div className="h-0.5 bg-slate-100">
          <motion.div className="h-full bg-brand-700" animate={{ width: `${(answeredCount / questions.length) * 100}%` }} />
        </div>
      </div>

      {/* question */}
      <div className="flex-1 overflow-y-auto">
        <AnimatePresence mode="wait">
          <motion.div key={q.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }} className="mx-auto max-w-2xl px-5 pb-10 pt-6">
            <div className="flex items-center gap-1">
              <p className="flex-1 text-sm font-semibold text-brand-600">Q{session.index + 1}<span className="ml-2 font-normal text-slate-400">{q.chapter}</span></p>
              <button onClick={() => toggleBookmark(uid, q.id)} aria-label={bookmarked ? "Remove bookmark" : "Bookmark"} className={`${iconBtn} ${bookmarked ? "bg-brand-50 text-brand-600" : ""}`}>
                <Bookmark className="h-[18px] w-[18px]" fill={bookmarked ? "currentColor" : "none"} />
              </button>
              <a href={report} target="_blank" rel="noreferrer" aria-label="Report a problem with this question" className={iconBtn}><Flag className="h-[18px] w-[18px]" /></a>
            </div>
            <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${TINT[SUBJECT_TINT[q.subject] ?? "brand"]}`}>{q.subject}</span>
            <p className="mt-3 text-lg leading-relaxed text-slate-900"><MathText>{q.q}</MathText></p>

            <div className="mt-6 space-y-2.5">
              {q.options.map((opt, i) => {
                const isPicked = picked === i;
                const right = revealed && i === q.answer;
                const wrong = revealed && isPicked && i !== q.answer;
                const state = right ? "border-emerald-500 bg-emerald-50" : wrong ? "border-rose-400 bg-rose-50" : isPicked ? "border-brand-500 bg-brand-50" : revealed ? "border-slate-200 opacity-60" : "border-slate-200 hover:border-slate-400";
                const badge = right ? "border-emerald-600 bg-emerald-600 text-white" : wrong ? "border-rose-500 bg-rose-500 text-white" : isPicked ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white text-slate-600";
                return (
                  <button key={i} onClick={() => choose(i)} disabled={revealed} className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition ${state}`}>
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[13px] font-semibold ${badge}`}>
                      {right ? <Check className="h-4 w-4" strokeWidth={2.5} /> : wrong ? <X className="h-4 w-4" strokeWidth={2.5} /> : String.fromCharCode(65 + i)}
                    </span>
                    <span className="min-w-0 flex-1 text-[15px] text-slate-900"><MathText>{opt}</MathText></span>
                  </button>
                );
              })}
            </div>

            {revealed && q.explanation && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-5 rounded-xl border border-amber-200/70 bg-amber-50/60 p-4">
                <p className={`text-sm font-medium ${picked === q.answer ? "text-emerald-700" : "text-rose-600"}`}>{picked === q.answer ? "Correct" : `Answer: ${String.fromCharCode(65 + q.answer)}`}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600"><MathText>{q.explanation}</MathText></p>
              </motion.div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* bottom */}
      <div className="border-t border-slate-100" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="mx-auto grid max-w-2xl grid-cols-[1fr_2fr] gap-2 px-4 py-3">
          <button onClick={() => goTo(session.index - 1)} disabled={session.index === 0} className={btnSecondary}>Previous</button>
          <button onClick={() => (last ? setConfirmSubmit(true) : goTo(session.index + 1))} className={btnPrimary}>{last ? "Finish" : "Next"}</button>
        </div>
      </div>

      <Sheet open={palette} onClose={() => setPalette(false)} title={`${answeredCount} of ${questions.length} answered`}>
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
          {questions.map((x, i) => {
            const p = session.picks[x.id];
            const tone = p === undefined ? "bg-slate-100 text-slate-600" : !session.flash ? "bg-brand-700 text-white" : p === x.answer ? "bg-emerald-600 text-white" : "bg-rose-500 text-white";
            return (
              <button key={x.id} onClick={() => { goTo(i); setPalette(false); }} className={`relative aspect-square rounded-full text-[13px] font-medium tabular-nums ${tone} ${i === session.index ? "ring-2 ring-brand-600 ring-offset-2" : ""}`}>
                {i + 1}
                {stats.bookmarks.includes(x.id) && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-400" />}
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-slate-200" /> Not answered</span>
          {session.flash ? <>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" /> Correct</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Wrong</span>
          </> : <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-700" /> Answered</span>}
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> Bookmarked</span>
        </div>
      </Sheet>

      <Confirm open={quit} title="Leave this test?" body="Your progress is saved. Continue anytime from Tests." cancel="Stay" ok="Leave" onCancel={() => setQuit(false)} onOk={leave} />
      <Confirm open={confirmSubmit} title="Submit test?"
        body={answeredCount < questions.length ? `${questions.length - answeredCount} question${questions.length - answeredCount === 1 ? " is" : "s are"} unanswered and will count as skipped.` : "All questions answered. See your result?"}
        cancel="Keep going" ok="Submit" onCancel={() => setConfirmSubmit(false)} onOk={() => { setConfirmSubmit(false); submit(); }} />
    </div>
  );
}

/* ── result & review ── */

export function ResultView({ attemptId }: { attemptId: string }) {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const { go, back } = useCeeNav();
  const a = stats.attempts.find((x) => x.id === attemptId);
  const [filter, setFilter] = useState<"all" | "wrong" | "skipped">("all");

  if (!a) return (<><BackBar title="Result" onBack={() => back({ tab: "performance" })} /><Empty title="This result isn't on this device" /></>);

  const pct = a.total ? Math.round((a.correct / a.total) * 100) : 0;
  const marks = Math.round((a.correct - a.wrong * NEGATIVE_MARK) * 100) / 100;
  const list = Object.entries(a.picks).map(([id, pick], i) => ({ q: byId.get(id), pick, n: i + 1 })).filter((x) => x.q)
    .filter((x) => filter === "all" || (filter === "wrong" ? x.pick >= 0 && x.pick !== x.q!.answer : x.pick < 0));

  return (
    <div className="mx-auto max-w-2xl">
      <BackBar title="Result" subtitle={a.title} onBack={() => go({ tab: "tests" }, true)} />

      <div className={`${card} p-5`}>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-500">CEE score</p>
            <p className="text-5xl font-extrabold tabular-nums tracking-tight text-slate-900">{marks}<span className="text-2xl font-semibold text-slate-400"> / {a.total}</span></p>
            <p className="mt-1 text-sm text-slate-500">{a.correct} right, minus {NEGATIVE_MARK} for each of {a.wrong} wrong · {fmtDuration(a.durationSec)}</p>
          </div>
          <p className="shrink-0 text-right text-2xl font-bold tabular-nums text-slate-900">{pct}%<span className="block text-xs font-normal text-slate-500">correct</span></p>
        </div>
        <div className="mt-4 flex h-1.5 overflow-hidden rounded-full bg-slate-100">
          <span className="bg-emerald-500" style={{ width: `${(a.correct / a.total) * 100}%` }} />
          <span className="bg-rose-400" style={{ width: `${(a.wrong / a.total) * 100}%` }} />
        </div>
        <div className="mt-3 flex gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" />{a.correct} correct</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-400" />{a.wrong} wrong</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-slate-200" />{a.skipped} skipped</span>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button onClick={() => { clearSession(user?.id ?? "guest", a.key); go({ test: a.key }); }} className={btnSecondary}>Try again</button>
          <button onClick={() => go({}, true)} className={btnPrimary}>Done</button>
        </div>
      </div>

      <div className="mb-3 mt-8 flex items-center justify-between">
        <h2 className="text-[13px] font-medium uppercase tracking-wider text-slate-500">Review</h2>
        <Segmented value={filter} onChange={setFilter} options={[{ id: "all", label: "All" }, { id: "wrong", label: "Wrong" }, { id: "skipped", label: "Skipped" }]} />
      </div>
      <div className="space-y-3">
        {list.length === 0 && <div className={`${card} p-6 text-center text-sm text-slate-500`}>Nothing to show.</div>}
        {list.map(({ q, pick, n }) => {
          const ok = pick === q!.answer;
          return (
            <div key={q!.id} className={`${card} p-4`}>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Q{n} · {q!.subject}</span>
                <span className={ok ? "text-emerald-700" : pick < 0 ? "text-slate-400" : "text-rose-600"}>{ok ? "Correct" : pick < 0 ? "Skipped" : "Wrong"}</span>
              </div>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-900"><MathText>{q!.q}</MathText></p>
              <div className="mt-3 space-y-1 text-sm">
                {pick >= 0 && !ok && <p className="text-rose-600">Your answer: <MathText>{q!.options[pick]}</MathText></p>}
                <p className="text-emerald-700">Correct: <MathText>{q!.options[q!.answer]}</MathText></p>
              </div>
              {q!.explanation && <p className="mt-3 border-t border-slate-100 pt-3 text-sm leading-relaxed text-slate-600"><MathText>{q!.explanation}</MathText></p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
