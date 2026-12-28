import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { adminApiRequest } from "@/lib/adminPush";

interface Student { id: string; name: string; email: string; phone: string; status: string; deviceId?: string | null; webDeviceId?: string | null; createdAt?: string | null }

const btn = "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";

export function AdminUsers() {
  const [students, setStudents] = useState<Student[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    try {
      const data = await adminApiRequest("/api/admin-users", {});
      setStudents(data.users ?? []);
      setState("ready");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load students");
      setState("error");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? students.filter((s) => `${s.name} ${s.email} ${s.phone}`.toLowerCase().includes(q)) : students;
  }, [students, query]);

  const act = async (s: Student, path: string, done: string, ask?: string) => {
    if (ask && !window.confirm(ask)) return;
    setBusy(s.id);
    try {
      await adminApiRequest(path, { userId: s.id });
      toast.success(done);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That didn't work");
    }
    setBusy("");
  };

  return (
    <div>
      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Search students</span>
          <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, email or phone" className="h-11 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm" />
        </label>
        <button onClick={() => void load()} aria-label="Refresh" className="grid h-11 w-11 place-items-center rounded-xl border border-slate-200 text-slate-600"><RefreshCw className="h-4 w-4" /></button>
      </div>
      {state === "loading" ? <Loader2 className="mx-auto my-16 h-6 w-6 animate-spin text-slate-400" />
        : state === "error" ? <p className="py-12 text-center text-sm text-rose-600">{message}</p>
        : shown.length === 0 ? <p className="py-12 text-center text-sm text-slate-500">{students.length ? "No student matches that search." : "No students yet."}</p>
        : (
          <ul className="mt-4 divide-y divide-slate-100">
            {shown.slice(0, 200).map((s) => {
              const blocked = s.status === "blocked";
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="truncate font-bold text-slate-900">{s.name}{blocked && <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">Blocked</span>}</p>
                    <p className="truncate text-sm text-slate-500">{[s.email, s.phone].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div className="flex gap-2">
                    <button disabled={busy === s.id} className={btn} onClick={() => void act(s, "/api/resetStudentDevice", "Device reset. They can sign in on a new device.")}>Reset device</button>
                    <button disabled={busy === s.id} className={btn} onClick={() => void act(s, blocked ? "/api/unblockUser" : "/api/blockUser", blocked ? "Student unblocked" : "Student blocked")}>{blocked ? "Unblock" : "Block"}</button>
                    <button disabled={busy === s.id} className={`${btn} text-rose-600`} onClick={() => void act(s, "/api/deleteUser", "Account deleted", `Delete ${s.name}'s account? This can't be undone.`)}>Delete</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      {shown.length > 200 && <p className="pt-3 text-center text-sm text-slate-500">Showing 200 of {shown.length}. Search to narrow it down.</p>}
    </div>
  );
}
