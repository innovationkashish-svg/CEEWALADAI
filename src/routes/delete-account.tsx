import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { btnPrimary, btnSecondary, card } from "@/components/cee/ui";
import { clearAfterSignIn, returnAfterSignIn } from "@/lib/afterSignIn";

/** Public page: Google Play links to it, so it has to work without the app and before signing in. */
export const Route = createFileRoute("/delete-account")({
  head: () => ({ meta: [{ title: "Delete your account — CEE Wala Dai" }] }),
  component: DeleteAccountPage,
});

const EMAIL = "contact.pranamsoftware@gmail.com";

function DeleteAccountPage() {
  const { user, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");
  useEffect(clearAfterSignIn, []);

  const goBack = () => { if (router.history.canGoBack()) router.history.back(); else void navigate({ to: "/", replace: true }); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (typed.trim().toUpperCase() !== "DELETE") return;
    setState("busy");
    setError("");
    const result = await deleteAccount();
    if (result.success) { setState("done"); window.scrollTo({ top: 0 }); } else { setState("idle"); setError(result.message); }
  };

  if (state === "done") {
    return (
      <main className="grid min-h-screen place-items-center px-6 text-center">
        <div className="max-w-sm" role="status">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Your account is deleted</h1>
          <p className="mt-2 text-[15px] text-slate-500">Your data has been removed from CEE Wala Dai. Good luck with your exam.</p>
          <button onClick={() => void navigate({ to: "/login", replace: true })} className={`${btnPrimary} mt-6`}>Done</button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-lg px-5 pb-12 pt-[calc(1.25rem+env(safe-area-inset-top))]">
      <div className="flex items-center gap-3">
        <button onClick={goBack} aria-label="Back" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-slate-700 shadow-sm"><ArrowLeft className="h-4 w-4" /></button>
        <h1 className="text-xl font-extrabold text-slate-900">Delete your CEE Wala Dai account</h1>
      </div>

      <section className={`${card} mt-5 p-5 text-[15px] leading-relaxed text-slate-600`}>
        <h2 className="font-bold text-slate-900">What gets deleted</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Your name, email, phone number, photo and sign-in details</li>
          <li>Your test results and place on the leaderboard</li>
          <li>Your community posts, photos, comments and likes</li>
          <li>Your device and notification details</li>
        </ul>
        <p className="mt-3">This happens straight away and can't be undone. Copies in our providers' backups and logs expire later.</p>
      </section>

      {user ? (
        <form onSubmit={(e) => void submit(e)} className={`${card} mt-4 p-5`}>
          <p className="text-[15px] text-slate-600">You're signed in as <b className="text-slate-900">{user.fullName}</b>{user.email ? ` (${user.email})` : ""}.</p>
          <label className="mt-4 block text-sm font-semibold text-slate-700">Type DELETE to confirm
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false}
              className="mt-1.5 block h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] text-slate-900" />
          </label>
          {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
          <button disabled={state === "busy" || typed.trim().toUpperCase() !== "DELETE"}
            className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-[15px] font-bold text-white hover:bg-rose-700 disabled:opacity-50">
            {state === "busy" && <Loader2 className="h-4 w-4 animate-spin" />} Delete my account
          </button>
        </form>
      ) : (
        <section className={`${card} mt-4 p-5`}>
          <h2 className="font-bold text-slate-900">Sign in to delete it</h2>
          <p className="mt-1 text-[15px] text-slate-600">We need to know the account is yours. You'll come back to this page.</p>
          <Link to="/login" onClick={() => returnAfterSignIn("/delete-account")} className={`${btnPrimary} mt-4 w-full`}>Sign in</Link>
        </section>
      )}

      <section className={`${card} mt-4 p-5`}>
        <h2 className="font-bold text-slate-900">Can't sign in?</h2>
        <p className="mt-1 text-[15px] leading-relaxed text-slate-600">Email us from the address on your account, or tell us your name in the app if you signed up with TikTok. We delete it within 30 days. You can also ask us to remove only some of your data.</p>
        <a href={`mailto:${EMAIL}?subject=${encodeURIComponent("Delete my CEE Wala Dai account")}`} className={`${btnSecondary} mt-4 w-full`}>Email us</a>
        <p className="mt-2 break-all text-center text-sm text-slate-500">{EMAIL}</p>
      </section>
    </main>
  );
}
