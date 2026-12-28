import { useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useCeeStats } from "@/lib/ceeStats";
import { sectionOf } from "@/lib/instituteTests";
import { byId, subjectColor } from "./catalog";
import { CEE_PAPER } from "./syllabus";
import { card, useCeeNav } from "./ui";

const MARKS_PER_BUBBLE = 5;

/**
 * The CEE paper drawn as an OMR sheet: each bubble is 5 marks, so a subject's row is as long as
 * its share of the exam. Bubbles fill with the student's accuracy in that subject.
 */
export function PaperMap() {
  const { user } = useAuth();
  const stats = useCeeStats(user?.id ?? "guest");
  const { go } = useCeeNav();

  const score = useMemo(() => {
    const map = new Map<string, { right: number; tried: number }>();
    for (const a of stats.attempts) {
      for (const [id, pick] of Object.entries(a.picks)) {
        const q = byId.get(id);
        if (!q || pick < 0) continue;
        const name = sectionOf(q);
        const v = map.get(name) ?? { right: 0, tried: 0 };
        v.tried += 1;
        if (pick === q.answer) v.right += 1;
        map.set(name, v);
      }
    }
    return map;
  }, [stats.attempts]);

  const open = (name: string) => name === "Zoology" || name === "Botany"
    ? go({ view: "module", subject: "Biology", module: name })
    : go({ view: "subject", subject: name });

  return (
    <section className={`${card} overflow-hidden`} aria-labelledby="paper-map">
      <div className="px-4 pt-4">
        <h2 id="paper-map" className="text-lg font-extrabold tracking-tight text-slate-900">Your CEE paper</h2>
        <p className="text-[13px] text-slate-500">200 marks. Bubbles fill with your accuracy.</p>
      </div>
      <ul className="mt-2 pb-2">
        {CEE_PAPER.map(({ name, marks }) => {
          const s = score.get(name);
          const pct = s ? Math.round((s.right / s.tried) * 100) : null;
          const bubbles = marks / MARKS_PER_BUBBLE;
          const filled = pct === null ? 0 : (pct / 100) * bubbles;
          const color = subjectColor(name);
          return (
            <li key={name}>
              <button onClick={() => open(name)} className="grid w-full grid-cols-[76px_minmax(0,1fr)_auto] items-center gap-2 px-4 py-2 text-left hover:bg-slate-50"
                aria-label={`${name}, ${marks} marks, ${pct === null ? "not tried yet" : `${pct}% accuracy`}`}>
                <span className="leading-tight">
                  <span className="block text-sm font-bold text-slate-900">{name}</span>
                  <span className="block text-[11px] text-slate-500">{marks} marks</span>
                </span>
                <span className="grid max-w-60 grid-cols-10 gap-1 sm:gap-1.5" aria-hidden="true">
                  {Array.from({ length: bubbles }, (_, i) => {
                    const part = Math.max(0, Math.min(1, filled - i));
                    return (
                      <span key={i} className="aspect-square w-full rounded-full border-[1.5px]"
                        style={{ borderColor: color, background: `linear-gradient(to right, ${color} ${part * 100}%, transparent ${part * 100}%)` }} />
                    );
                  })}
                </span>
                <span className={`w-11 text-right text-sm tabular-nums ${pct === null ? "text-slate-500" : "font-bold text-slate-900"}`}>{pct === null ? "Start" : `${pct}%`}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
