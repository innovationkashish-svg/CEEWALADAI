import { Atom, Brain, Dna, FlaskConical, type LucideIcon } from "lucide-react";

/** Soft pastel surface + one deeper tone for text and illustration, per subject. */
export const SUBJECT_ART: Record<string, { soft: string; ring: string; ink: string; icon: LucideIcon; tag: string }> = {
  Physics: { soft: "#EFF6FF", ring: "#DBEAFE", ink: "#1D4ED8", icon: Atom, tag: "Mechanics · Optics" },
  Chemistry: { soft: "#FFF7ED", ring: "#FFEDD5", ink: "#C2410C", icon: FlaskConical, tag: "Physical · Organic · Inorganic" },
  Biology: { soft: "#ECFDF5", ring: "#D1FAE5", ink: "#047857", icon: Dna, tag: "Botany · Zoology" },
  MAT: { soft: "#FDF2F8", ring: "#FCE7F3", ink: "#BE185D", icon: Brain, tag: "Reasoning · Aptitude" },
};

export function SubjectTile({ subject, questions, modules, onClick }: { subject: string; questions: number; modules: number; onClick: () => void }) {
  const art = SUBJECT_ART[subject] ?? SUBJECT_ART.Physics;
  const Icon = art.icon;
  return (
    <button
      onClick={onClick}
      className="group relative h-40 overflow-hidden rounded-[20px] border p-4 text-left transition hover:shadow-sm active:scale-[0.98] disabled:opacity-60"
      style={{ background: art.soft, borderColor: art.ring }}
    >
      <span className="pointer-events-none absolute -bottom-8 -right-8 h-28 w-28 rounded-full" style={{ background: art.ring }} />
      <Icon className="pointer-events-none absolute bottom-3 right-3 h-12 w-12 opacity-70 transition-transform duration-300 group-hover:rotate-6" style={{ color: art.ink }} strokeWidth={1.5} />
      <span className="relative block text-lg font-extrabold leading-tight" style={{ color: art.ink }}>{subject}</span>
      <span className="relative mt-1 line-clamp-2 block max-w-[68%] text-[11px] font-medium leading-snug text-slate-500">{art.tag}</span>
      <span className="absolute bottom-4 left-4 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold shadow-sm" style={{ color: art.ink }}>
        {modules} modules · {questions} Qs
      </span>
    </button>
  );
}
