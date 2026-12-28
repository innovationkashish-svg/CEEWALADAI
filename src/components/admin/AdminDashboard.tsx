import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { SECTIONS, type SectionId, type ToolId } from "./adminSections";
import { adminApiRequest } from "@/lib/adminPush";
import { bankSize } from "@/components/cee/catalog";
import { refreshInstituteTests, useInstituteTests } from "@/lib/instituteTests";
import { usePapers } from "@/lib/papers";

/** Start page: how much content there is, then every tool. */
export function AdminDashboard({ onOpen }: { onOpen: (section: SectionId, tool: ToolId) => void }) {
  const { tests } = useInstituteTests();
  const { papers } = usePapers();
  const [students, setStudents] = useState<number | null>(null);
  useEffect(() => {
    void refreshInstituteTests();
    adminApiRequest("/api/admin-users", {}).then((d) => setStudents(Array.isArray(d.users) ? d.users.length : null)).catch(() => setStudents(null));
  }, []);
  const numbers = [
    { label: "Questions", value: bankSize() },
    { label: "Quizzes and mocks", value: tests.length },
    { label: "Past papers", value: papers.length },
    { label: "Students", value: students ?? "–" },
  ];
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-slate-200 sm:grid-cols-4">
        {numbers.map((n) => (
          <div key={n.label} className="flex flex-col-reverse bg-white p-4">
            <dt className="text-sm text-slate-500">{n.label}</dt>
            <dd className="text-3xl font-extrabold tabular-nums text-slate-900">{n.value}</dd>
          </div>
        ))}
      </dl>
      {SECTIONS.map((s) => (
        <section key={s.id}>
          <h2 className="text-lg font-extrabold text-slate-900">{s.title}</h2>
          <p className="mb-3 text-sm text-slate-500">{s.tagline}</p>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white">
            {s.tools.map((t) => (
              <button key={t.id} onClick={() => onOpen(s.id, t.id)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-brand-50">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-100 text-brand-700"><t.icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1"><span className="block font-bold text-slate-900">{t.label}</span><span className="block truncate text-sm text-slate-500">{t.hint}</span></span>
                <ChevronRight className="h-5 w-5 text-slate-300" />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
