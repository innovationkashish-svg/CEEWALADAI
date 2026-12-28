import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, Loader2, RotateCcw, Save, Search, Swords } from "lucide-react";
import { toast } from "sonner";
import { saveAppSetting } from "@/lib/adminPush";
import { MathText } from "@/components/MathText";
import {
  BATTLE_SOURCE_LABELS, CEE_BATTLE_TOPICS, QUESTIONS_PER_MATCH, isCeeQuestionOn, type BattleQuestion,
} from "@/lib/quizBattle/questions";
import {
  applyCeeBattlePool, currentCeeBattlePool, refreshBattleQuestions, useBattleQuestionPools,
} from "@/lib/quizBattle/extraQuestions";

const panel = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";
const srcKey = (src: string) => `src:${src}`;

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label}
      onClick={(e) => { e.stopPropagation(); onChange(!on); }}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-emerald-500" : "bg-slate-300"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

/** Admin → CEE Prep → Battle Questions: choose which questions CEE Battle matches use. */
export function AdminCeeBattle() {
  const version = useBattleQuestionPools();
  const [loading, setLoading] = useState(true);
  const [off, setOff] = useState<Set<string>>(() => new Set(currentCeeBattlePool().off));
  const [saved, setSaved] = useState<string>(() => JSON.stringify([...currentCeeBattlePool().off].sort()));
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void refreshBattleQuestions().finally(() => {
      const cur = currentCeeBattlePool().off;
      setOff(new Set(cur));
      setSaved(JSON.stringify([...cur].sort()));
      setLoading(false);
    });
  }, []);

  // Every question any CEE battle topic can use, grouped by where it comes from.
  const groups = useMemo(() => {
    const seen = new Set<string>();
    const bySrc = new Map<string, BattleQuestion[]>();
    for (const t of CEE_BATTLE_TOPICS) {
      for (const q of t.questions) {
        if (seen.has(q.id)) continue;
        seen.add(q.id);
        const src = q.src ?? "other";
        bySrc.set(src, [...(bySrc.get(src) ?? []), q]);
      }
    }
    return [...bySrc.entries()].map(([src, questions]) => ({ src, label: BATTLE_SOURCE_LABELS.get(src) ?? src, questions }));
  }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = JSON.stringify([...off].sort()) !== saved;
  const update = (fn: (next: Set<string>) => void) => setOff((prev) => { const next = new Set(prev); fn(next); return next; });
  const setSource = (src: string, on: boolean) => update((n) => { if (on) n.delete(srcKey(src)); else n.add(srcKey(src)); });
  const setQuestion = (id: string, on: boolean) => update((n) => { if (on) n.delete(id); else n.add(id); });
  const setAll = (on: boolean) => setOff(on ? new Set() : new Set(groups.map((g) => srcKey(g.src))));

  const topicCounts = CEE_BATTLE_TOPICS.map((t) => ({ name: t.name, on: t.questions.filter((q) => isCeeQuestionOn(q, off)).length, total: t.questions.length }));

  const save = async () => {
    setSaving(true);
    try {
      // Keep only entries that still point at something, so the setting does not grow forever.
      const valid = new Set(groups.flatMap((g) => [srcKey(g.src), ...g.questions.map((q) => q.id)]));
      const list = [...off].filter((k) => valid.has(k)).sort();
      await saveAppSetting("cee_battle_pool", { off: list });
      applyCeeBattlePool({ off: list });
      setOff(new Set(list));
      setSaved(JSON.stringify(list));
      toast.success("CEE Battle questions saved");
    } catch (e) { toast.error((e as Error).message); }
    finally { setSaving(false); }
  };

  const q = query.trim().toLowerCase();

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className={panel}>
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-rose-500 to-orange-500 text-white"><Swords className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-slate-800">CEE Battle Questions</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Choose which questions can come in CEE Battle (1v1 and friend rooms). Turn a whole source off, or open it and pick single questions.
              New quizzes and tests you publish are on by default.
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {topicCounts.map((t) => (
            <div key={t.name} className={`rounded-xl border px-3 py-2 ${t.on < QUESTIONS_PER_MATCH ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-slate-50"}`}>
              <p className="text-xs font-bold text-slate-500">{t.name}</p>
              <p className="text-lg font-bold text-slate-800">{t.on}<span className="text-xs font-medium text-slate-400"> / {t.total}</span></p>
            </div>
          ))}
        </div>
        {topicCounts.some((t) => t.on < QUESTIONS_PER_MATCH) && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            A match has {QUESTIONS_PER_MATCH} questions. A topic with fewer than that plays a shorter match, and a topic with none on uses all its questions.
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setAll(true)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Turn all on</button>
          <button type="button" onClick={() => setAll(false)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Turn all off</button>
          {dirty && (
            <button type="button" onClick={() => setOff(new Set(JSON.parse(saved) as string[]))} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
              <RotateCcw className="h-4 w-4" /> Undo changes
            </button>
          )}
          <button
            type="button" onClick={save} disabled={!dirty || saving}
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
          </button>
        </div>
      </div>

      {loading ? (
        <p className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading questions…</p>
      ) : (
        <>
          <label className="relative block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search questions…"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            />
          </label>
          {groups.map((g) => {
            const sourceOn = !off.has(srcKey(g.src));
            const onCount = sourceOn ? g.questions.filter((x) => !off.has(x.id)).length : 0;
            const shown = q ? g.questions.filter((x) => x.q.toLowerCase().includes(q) || x.o.some((o) => o.toLowerCase().includes(q))) : g.questions;
            if (q && !shown.length) return null;
            const expanded = open === g.src || Boolean(q);
            return (
              <div key={g.src} className={`${panel} !p-0 overflow-hidden ${sourceOn ? "" : "opacity-70"}`}>
                <div role="button" tabIndex={0} onClick={() => setOpen(open === g.src ? null : g.src)} onKeyDown={(e) => { if (e.key === "Enter") setOpen(open === g.src ? null : g.src); }} className="flex cursor-pointer items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-800">{g.label}</p>
                    <p className="text-xs text-slate-500">{onCount} of {g.questions.length} questions on</p>
                  </div>
                  <Toggle on={sourceOn} onChange={(v) => setSource(g.src, v)} label={`${g.label} on`} />
                  {expanded ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                </div>
                {expanded && (
                  <ul className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto border-t border-slate-100">
                    {shown.map((x) => {
                      const on = !off.has(x.id);
                      return (
                        <li key={x.id} className="flex items-start gap-3 px-4 py-3">
                          <input
                            type="checkbox" checked={on} disabled={!sourceOn} onChange={(e) => setQuestion(x.id, e.target.checked)}
                            className="mt-1 h-4 w-4 shrink-0 accent-brand-600" aria-label="Use this question"
                          />
                          <div className={`min-w-0 flex-1 text-sm ${on && sourceOn ? "text-slate-800" : "text-slate-400 line-through"}`}>
                            <MathText>{x.q}</MathText>
                            <p className="mt-1 text-xs text-emerald-700 no-underline">✓ <MathText>{x.o[x.a]}</MathText></p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
