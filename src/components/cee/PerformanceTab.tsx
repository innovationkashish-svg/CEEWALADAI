import { useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { activeDays, lastDays, nepalDay, streaks, summary, useCeeStats } from "@/lib/ceeStats";
import { byId, SUBJECTS } from "./catalog";
import { AttemptRow } from "./HomeTab";
import { BackBar, btnPrimary, card, Empty, List, PageTitle, Section, useCeeNav } from "./ui";

export function PerformanceTab() {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const { go } = useCeeNav();
  const s = summary(stats);
  const metrics = [
    { label: "Tests", value: s.tests },
    { label: "Questions", value: s.solved },
    { label: "Accuracy", value: `${s.accuracy}%` },
    { label: "Avg score", value: `${s.avgScore}%` },
  ];

  return (
    <div className="space-y-8">
      <PageTitle title="Progress" subtitle="See how you're doing and where to focus." />

      <div className={`${card} grid grid-cols-2 divide-slate-100 sm:grid-cols-4 sm:divide-x`}>
        {metrics.map((m, i) => (
          <div key={m.label} className={`p-4 ${i < 2 ? "border-b border-slate-100 sm:border-b-0" : ""} ${i % 2 === 0 ? "border-r border-slate-100 sm:border-r-0" : ""}`}>
            <p className="text-2xl font-semibold tabular-nums tracking-tight text-slate-900">{m.value}</p>
            <p className="mt-0.5 text-xs text-slate-500">{m.label}</p>
          </div>
        ))}
      </div>

      <ProgressChart />
      <SubjectBreakdown />

      <Section title="Recent tests" action={stats.attempts.length > 0 && <button onClick={() => go({ view: "history" })} className="text-[13px] text-slate-500 hover:text-slate-900">See all</button>}>
        {stats.attempts.length === 0
          ? <Empty title="No tests yet" text="Finish a test to start tracking progress." action={<button onClick={() => go({ tab: "tests" })} className={btnPrimary}>Browse tests</button>} />
          : <List>{stats.attempts.slice(0, 5).map((a) => <AttemptRow key={a.id} attempt={a} onOpen={() => go({ result: a.id })} />)}</List>}
      </Section>
    </div>
  );
}

/** Daily score for the latest active days. One series: one neutral hue, no legend, hover/tap for values. */
function ProgressChart() {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const [hover, setHover] = useState<number | null>(null);

  const days = useMemo(() => {
    const map = new Map<string, { c: number; t: number }>();
    for (const a of stats.attempts) {
      const d = nepalDay(a.at);
      const v = map.get(d) ?? { c: 0, t: 0 };
      v.c += a.correct;
      v.t += a.total;
      map.set(d, v);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-14)
      .map(([day, v]) => ({ day, pct: v.t ? Math.round((v.c / v.t) * 100) : 0 }));
  }, [stats.attempts]);

  if (!days.length) return null;
  const label = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const latest = days.at(-1)!.pct;
  const change = days.length > 1 ? latest - days[days.length - 2].pct : 0;
  const shown = hover !== null ? days[hover] : days.at(-1)!;

  return (
    <Section title="Daily score">
      <div className={`${card} p-4`}>
        <div className="flex items-baseline gap-2">
          <p className="text-2xl font-semibold tabular-nums tracking-tight text-slate-900">{shown.pct}%</p>
          <p className="text-sm text-slate-500">{label(shown.day)}</p>
          {hover === null && days.length > 1 && (
            <p className={`ml-auto text-sm tabular-nums ${change >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{change >= 0 ? "+" : ""}{change}% vs previous</p>
          )}
        </div>
        <div className="relative mt-4 h-32">
          <span className="absolute inset-x-0 top-0 border-t border-dashed border-slate-100" />
          <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-100" />
          <div className="absolute inset-0 flex items-end gap-[2px] border-b border-slate-200">
            {days.map((d, i) => (
              <button
                key={d.day} type="button" aria-label={`${label(d.day)}: ${d.pct}%`}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                onClick={() => setHover(hover === i ? null : i)}
                className="flex h-full flex-1 items-end justify-center"
              >
                <span className={`w-full max-w-[22px] rounded-t-[4px] transition-colors ${hover === null || hover === i ? "bg-brand-500" : "bg-brand-200"}`} style={{ height: `${Math.max(d.pct, 2)}%` }} />
              </button>
            ))}
          </div>
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
          <span>{label(days[0].day)}</span>
          {days.length > 1 && <span>{label(days.at(-1)!.day)}</span>}
        </div>
      </div>
    </Section>
  );
}

/** Accuracy per subject, every bar labelled with its value. */
function SubjectBreakdown() {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const rows = useMemo(() => {
    const map = new Map<string, { c: number; t: number }>();
    for (const a of stats.attempts) {
      for (const [qid, pick] of Object.entries(a.picks)) {
        const q = byId.get(qid);
        if (!q || pick < 0) continue;
        const v = map.get(q.subject) ?? { c: 0, t: 0 };
        v.t += 1;
        if (pick === q.answer) v.c += 1;
        map.set(q.subject, v);
      }
    }
    return SUBJECTS.map((s) => ({ s, ...(map.get(s) ?? { c: 0, t: 0 }) }));
  }, [stats.attempts]);
  if (!rows.some((r) => r.t)) return null;

  return (
    <Section title="By subject">
      <div className={`${card} space-y-4 p-4`}>
        {rows.map((r) => {
          const pct = r.t ? Math.round((r.c / r.t) * 100) : 0;
          return (
            <div key={r.s}>
              <div className="mb-1.5 flex justify-between text-sm">
                <span className="text-slate-900">{r.s}</span>
                <span className="tabular-nums text-slate-500">{r.t ? `${pct}%` : "—"}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/* ── streak / activity ── */

export function StreakView() {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const { back, go } = useCeeNav();
  const st = streaks(stats);
  const days = lastDays(35);
  const active = activeDays(stats);
  const activeCount = lastDays(30).filter((d) => active.has(d)).length;
  const today = nepalDay();
  const lead = new Date(`${days[0]}T12:00:00Z`).getUTCDay();
  const metrics = [
    { label: "Current streak", value: st.current },
    { label: "Best streak", value: st.best },
    { label: "Active days (30)", value: activeCount },
  ];

  return (
    <div className="mx-auto max-w-xl">
      <BackBar title="Activity" subtitle="Practise a little every day to build your streak." onBack={() => back({})} />
      <div className={`${card} grid grid-cols-3 divide-x divide-slate-100`}>
        {metrics.map((m) => (
          <div key={m.label} className="p-4">
            <p className="text-2xl font-semibold tabular-nums tracking-tight text-slate-900">{m.value}</p>
            <p className="mt-0.5 text-xs text-slate-500">{m.label}</p>
          </div>
        ))}
      </div>

      <div className={`${card} mt-4 p-4`}>
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="pb-1 text-[11px] text-slate-400">{d}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
          {days.map((d) => (
            <span key={d} title={d}
              className={`grid aspect-square place-items-center rounded-md text-xs tabular-nums ${active.has(d) ? "bg-brand-500 font-semibold text-white" : "bg-slate-50 text-slate-500"} ${d === today ? "ring-2 ring-brand-600 ring-offset-1" : ""}`}>
              {Number(d.slice(8))}
            </span>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> Practised</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-slate-100" /> No practice</span>
          <span className="ml-auto">Nepal time</span>
        </div>
      </div>

      {!active.has(today) && <button onClick={() => go({ test: "quick" })} className={`${btnPrimary} mt-4 w-full`}>Practise today · Quick 30</button>}
    </div>
  );
}

/* ── history ── */

export function HistoryView() {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const { back, go } = useCeeNav();
  return (
    <>
      <BackBar title="Test history" subtitle={`${stats.attempts.length} finished tests`} onBack={() => back({ tab: "performance" })} />
      {stats.attempts.length === 0
        ? <Empty title="No tests yet" action={<button onClick={() => go({ tab: "tests" })} className={btnPrimary}>Browse tests</button>} />
        : <List>{stats.attempts.map((a) => <AttemptRow key={a.id} attempt={a} onOpen={() => go({ result: a.id })} />)}</List>}
    </>
  );
}
