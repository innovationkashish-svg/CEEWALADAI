import { useState, type FormEvent, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { apiUrl } from "@/lib/apiClient";
import { rememberAdminPin } from "@/lib/adminPush";

/** Admin lock: a password checked by the server (/api/admin/login), so it never ships in the app bundle. */
export function AdminPasswordLock({ title, children }: { title: string; children: ReactNode }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(apiUrl("/api/admin/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "ceeadmin", password }),
      });
      if (res.ok) {
        rememberAdminPin(password);
        setUnlocked(true);
      } else {
        const data = await res.json().catch(() => null);
        setError(
          res.status === 401 ? "Wrong password. Please try again."
          : res.status === 429 ? "Too many attempts. Wait 15 minutes and try again."
          : data?.message || "Could not sign in. Try again.",
        );
        setPassword("");
      }
    } catch {
      setError("Server not reachable. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  if (unlocked) return <>{children}</>;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8F7FC] px-4">
      <motion.form
        onSubmit={submit}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm rounded-md bg-white px-6 pb-6 pt-14 shadow-[0_1px_4px_rgba(0,0,0,0.14)] relative"
      >
        <div
          className="absolute -top-9 left-1/2 grid h-[72px] w-[72px] -translate-x-1/2 place-items-center overflow-hidden rounded-md bg-white p-1.5"
          style={{ boxShadow: "0 4px 20px rgba(0,0,0,.14), 0 7px 10px -5px rgba(109,40,217,.4)" }}
        >
          <img src="/logo.webp" alt="CEE Wala Dai" className="h-full w-full object-contain" />
        </div>
        <h2 className="text-center text-lg font-bold text-slate-900">{title}</h2>

        <div className="relative mt-6">
          <input
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError(""); }}
            placeholder="Password"
            autoFocus
            autoComplete="current-password"
            className="w-full border-0 border-b border-[#d2d2d2] bg-transparent py-2 pr-10 text-[15px] text-[#3c4858] shadow-none outline-none ring-0 transition focus:shadow-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 placeholder:text-[#aaa] focus:border-b-2 focus:border-[#6D28D9]"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-0 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center text-[#999] hover:text-[#3c4858]"
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        <AnimatePresence>
          {error && (
            <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 text-sm text-[#e53935]">
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <button
          type="submit"
          disabled={!password || busy}
          className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded text-sm font-medium uppercase tracking-wide text-white transition disabled:opacity-60"
          style={{ background: "#6D28D9", boxShadow: "0 2px 2px rgba(109,40,217,.14), 0 3px 1px -2px rgba(109,40,217,.2), 0 1px 5px rgba(109,40,217,.12)" }}
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Unlock
        </button>
      </motion.form>
    </div>
  );
}

