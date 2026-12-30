import { useState } from "react";
import { ExternalLink, LayoutDashboard } from "lucide-react";
import { AdminPasswordLock } from "@/components/AdminPasswordLock";
import { adminPasswordIsWeak } from "@/lib/adminPush";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Toaster } from "@/components/ui/sonner";
import { AdminAppControl } from "@/components/admin/AdminAppControl";
import { AdminCeeBattle } from "@/components/admin/AdminCeeBattle";
import { AdminCommunity } from "@/components/admin/AdminCommunity";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { AdminInstituteTests } from "@/components/admin/AdminInstituteTests";
import { AdminPapers } from "@/components/admin/AdminPapers";
import { AdminUsers } from "@/components/admin/AdminUsers";
import { SECTIONS, type ToolId } from "@/components/admin/adminSections";

const TOOLS = SECTIONS.flatMap((s) => s.tools);

function ToolView({ tool }: { tool: ToolId }) {
  switch (tool) {
    case "subject-quizzes": return <AdminInstituteTests key="subject" kind="subject" />;
    case "institute-tests": return <AdminInstituteTests key="institute" />;
    case "papers": return <AdminPapers />;
    case "battle": return <AdminCeeBattle />;
    case "community": return <AdminCommunity />;
    case "users": return <AdminUsers />;
    case "app-control": return <AdminAppControl />;
  }
}

/** The whole admin panel, loaded only by its own page (src/routes/p1c10.tsx). */
export default function AdminPage() {
  const [tool, setTool] = useState<ToolId | null>(null);
  const open = (next: ToolId | null) => { setTool(next); window.scrollTo({ top: 0 }); };
  const current = TOOLS.find((t) => t.id === tool);
  const nav = [{ id: null, label: "Dashboard", icon: LayoutDashboard }, ...TOOLS];

  return (
    <AdminPasswordLock title="CEE Wala Dai admin">
      <div className="min-h-screen bg-[#F8F7FC] lg:pl-[240px]">
        <aside className="fixed inset-y-0 left-0 hidden w-[240px] flex-col bg-brand-900 px-3 py-5 text-brand-100 lg:flex">
          <p className="mb-6 flex items-center gap-2.5 px-2 text-[16px] font-extrabold text-white"><img src="/logo.webp" alt="" className="h-9 w-9" /> Admin</p>
          <nav aria-label="Admin" className="space-y-1">
            {nav.map((t) => (
              <button key={t.label} onClick={() => open(t.id)} aria-current={t.id === tool ? "page" : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${t.id === tool ? "bg-white font-bold text-brand-900" : "hover:bg-white/10"}`}>
                <t.icon className="h-[18px] w-[18px]" /> {t.label}
              </button>
            ))}
          </nav>
        </aside>

        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
          <div className="flex h-14 items-center gap-3 px-4 lg:px-8">
            <h1 className="flex-1 truncate text-lg font-extrabold text-slate-900">{current?.label ?? "Dashboard"}</h1>
            <a href="/" className="flex items-center gap-1.5 text-sm font-semibold text-brand-700">Student app <ExternalLink className="h-4 w-4" /></a>
          </div>
          <nav aria-label="Admin" className="flex gap-2 overflow-x-auto px-4 pb-3 lg:hidden">
            {nav.map((t) => <button key={t.label} onClick={() => open(t.id)} aria-current={t.id === tool ? "page" : undefined} className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${t.id === tool ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-700"}`}>{t.label}</button>)}
          </nav>
        </header>

        <main className="mx-auto max-w-6xl p-4 lg:p-8">
          {adminPasswordIsWeak() && (
            <p role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <b>Your admin password is easy to guess.</b> Anyone who guesses it can see your students and message them. Set a longer one with letters and numbers in ADMIN_PASSWORD on Vercel, then redeploy.
            </p>
          )}
          <ErrorBoundary key={tool ?? "home"}>
            {tool ? <div className="rounded-2xl bg-white p-4 sm:p-6"><ToolView tool={tool} /></div> : <AdminDashboard onOpen={(_, t) => open(t)} />}
          </ErrorBoundary>
        </main>
      </div>
      <Toaster position="top-center" richColors />
    </AdminPasswordLock>
  );
}
