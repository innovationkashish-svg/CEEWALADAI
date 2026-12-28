import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Building2, CheckCircle2, Clock, FileDown, ListChecks, PlayCircle, RefreshCw, Search } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCeeStats } from "@/lib/ceeStats";
import { formatHeldOn, instituteKey, instituteSections, isSubjectQuiz, refreshInstituteTests, useInstituteTests, type InstituteTest } from "@/lib/instituteTests";
import { subjectColor } from "./catalog";
import { BackBar, card, Chips, Empty, useCeeNav } from "./ui";

/** Calendar-style date block: month on top, big day number. */
function DateBlock({ date }: { date: string }) {
  const d = date ? new Date(`${date}T00:00:00`) : null;
  const ok = d && !Number.isNaN(d.getTime());
  return (
    <span className="flex h-[60px] w-[54px] shrink-0 flex-col overflow-hidden rounded-2xl border border-brand-100 bg-white text-center shadow-sm">
      <span className="bg-brand-700 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">{ok ? d!.toLocaleDateString(undefined, { month: "short" }) : "Mock"}</span>
      <span className="grid flex-1 place-items-center text-xl font-extrabold leading-none text-slate-900">
        {ok ? d!.getDate() : <Building2 className="h-5 w-5 text-brand-500" />}
      </span>
    </span>
  );
}

function TestCard({ t, bestFor, index }: { t: InstituteTest; bestFor: (key: string) => number | null; index: number }) {
  const { go } = useCeeNav();
  const n = t.questions.length;
  const best = bestFor(instituteKey(t.id));
  const sections = useMemo(() => instituteSections(t), [t]);
  const chip = "inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600";
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index, 8) * 0.04 }} className={`${card} p-4`}>
      <div className="flex gap-3.5">
        <DateBlock date={t.heldOn} />
        <div className="min-w-0 flex-1">
          {t.institute && <p className="flex items-center gap-1 truncate text-[11px] font-bold uppercase tracking-wide text-brand-600"><Building2 className="h-3.5 w-3.5 shrink-0" />{t.institute}</p>}
          <p className="mt-0.5 line-clamp-2 text-[15px] font-extrabold leading-snug text-slate-900">{t.title}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {n > 0 && <span className={chip}><ListChecks className="h-3 w-3" />{n} questions</span>}
            {t.durationMin > 0 && <span className={chip}><Clock className="h-3 w-3" />{t.durationMin} min</span>}
            {t.subject && t.subject !== "Mixed" && <span className={chip}>{t.subject}</span>}
            {t.heldOn && <span className={chip}>{formatHeldOn(t.heldOn)}</span>}
            {best !== null && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700"><CheckCircle2 className="h-3 w-3" />Best {best}%</span>}
          </div>
        </div>
      </div>
      {t.about && <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-slate-500">{t.about}</p>}
      <div className={`mt-3.5 grid gap-2 ${n > 0 && t.pdfUrl ? "grid-cols-2" : "grid-cols-1"}`}>
        {n > 0 && (
          <button onClick={() => go({ test: instituteKey(t.id) })} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-3 py-2.5 text-[13px] font-bold text-white shadow-sm shadow-brand-700/25 active:scale-[0.98]">
            <PlayCircle className="h-4 w-4" /> {sections.length ? (best !== null ? "Full test again" : "Full test (all subjects)") : best !== null ? "Attempt again" : "Attempt online"}
          </button>
        )}
        {t.pdfUrl && (
          <a href={t.pdfUrl} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-2.5 text-[13px] font-bold text-brand-700 active:scale-[0.98]">
            <FileDown className="h-4 w-4" /> Question paper
          </a>
        )}
      </div>

      {sections.length > 0 && (
        <div className="mt-3.5 border-t border-slate-100 pt-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">Or practise one subject</p>
          <div className="grid grid-cols-2 gap-2">
            {sections.map((s) => {
              const color = subjectColor(s.name);
              const sb = bestFor(s.key);
              return (
                <button
                  key={s.key}
                  onClick={() => go({ test: s.key })}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition active:scale-[0.98]"
                  style={{ borderLeft: `4px solid ${color}` }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-extrabold text-slate-900">{s.name}</span>
                    <span className="block text-[11px] font-semibold text-slate-500">
                      {s.questions.length} Qs{sb !== null ? <span className="text-emerald-600"> · Best {sb}%</span> : null}
                    </span>
                  </span>
                  <PlayCircle className="h-5 w-5 shrink-0" style={{ color }} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </motion.div>
  );
}

export function InstituteTestsView() {
  const { back } = useCeeNav();
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const { tests: allTests, loaded, error } = useInstituteTests();
  // Subject quizzes live under Tests → Subject wise, not here.
  const tests = useMemo(() => allTests.filter((t) => !isSubjectQuiz(t)), [allTests]);
  const [institute, setInstitute] = useState("All");
  const [q, setQ] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const institutes = useMemo(() => ["All", ...[...new Set(tests.map((t) => t.institute).filter(Boolean))].sort()], [tests]);
  const needle = q.trim().toLowerCase();
  const list = tests.filter((t) => (institute === "All" || t.institute === institute) && (!needle || `${t.title} ${t.institute} ${t.subject}`.toLowerCase().includes(needle)));

  const bestFor = (key: string) => {
    const mine = stats.attempts.filter((a) => a.key === key);
    return mine.length ? Math.max(...mine.map((a) => (a.total ? Math.round((a.correct / a.total) * 100) : 0))) : null;
  };

  const reload = async () => { setRefreshing(true); await refreshInstituteTests(); setRefreshing(false); };

  return (
    <>
      <BackBar
        title="Institute Tests"
        subtitle="Mock tests held by coaching institutes, on the same date pattern"
        onBack={() => back({ tab: "tests" })}
        right={<button onClick={() => void reload()} aria-label="Refresh" className="grid h-9 w-9 place-items-center rounded-full bg-white text-brand-700 shadow-sm"><RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /></button>}
      />

      {tests.length > 3 && (
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tests or institutes" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100" />
        </div>
      )}
      {institutes.length > 2 && <div className="mb-4"><Chips value={institute} options={institutes} onChange={setInstitute} /></div>}

      {!loaded && tests.length === 0 ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className={`${card} h-32 animate-pulse`} />)}</div>
      ) : list.length === 0 ? (
        <Empty
          title={tests.length ? "No tests match" : "Institute tests are coming soon"}
          text={tests.length ? "Try another search or institute." : error ? "Connect to the internet to load the latest mock tests." : "Mock tests from coaching institutes will appear here with their date."}
        />
      ) : (
        <div className="space-y-3">
          {list.map((t, i) => <TestCard key={t.id} t={t} bestFor={bestFor} index={i} />)}
        </div>
      )}
    </>
  );
}
