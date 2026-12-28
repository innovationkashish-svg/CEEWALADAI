import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, KeyRound, Mail, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { apiUrl } from "@/lib/apiClient";
import { useAuth } from "@/contexts/AuthContext";
import { AuthError, AuthShell, PrimaryButton, TextField } from "@/components/auth/AuthUI";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({ meta: [{ title: "Reset password - CEE Wala Dai" }] }),
  component: ForgotPasswordPage,
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_AFTER = 45; // seconds

async function post(path: string, body: Record<string, string>) {
  const r = await fetch(apiUrl(path), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data?.success) throw new Error(data?.message || "Something went wrong. Please try again.");
  return data as { message?: string };
}

/**
 * Password reset in three steps, using the server's OTP flow:
 * email → 6-digit code from the email → a temporary password is emailed (change it later in Profile).
 */
function ForgotPasswordPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => { if (step === "code") codeRef.current?.focus(); }, [step]);

  if (isAuthenticated) return <Navigate to="/" replace />;

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) { setError("Please enter a valid email"); return; }
    setBusy(true); setError("");
    try {
      await post("/api/request-password-reset-otp", { email: clean });
      setEmail(clean);
      setStep("code");
      setWait(RESEND_AFTER);
      toast.success("Code sent to your email");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send the code");
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) { setError("Enter the 6-digit code from the email"); return; }
    setBusy(true); setError("");
    try {
      await post("/api/verify-password-reset-otp", { email, otp: code });
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That code didn't work");
    } finally {
      setBusy(false);
    }
  };

  const back = (
    <Link to="/login" replace className="mt-6 flex items-center justify-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
      <ArrowLeft className="h-4 w-4" /> Back to sign in
    </Link>
  );

  if (step === "done") {
    return (
      <AuthShell title="Check your email" subtitle={<>We sent a temporary password to <b className="text-slate-700">{email}</b>.</>}>
        <div className="flex flex-col items-center rounded-2xl bg-emerald-50 px-4 py-6 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600"><MailCheck className="h-7 w-7" /></span>
          <p className="mt-3 text-[14px] leading-relaxed text-emerald-800">
            Sign in with the temporary password, then change it from <b>Profile → Profile Information</b>.
          </p>
        </div>
        <PrimaryButton type="button" className="mt-5" onClick={() => navigate({ to: "/login", replace: true })}>
          Go to sign in
        </PrimaryButton>
      </AuthShell>
    );
  }

  if (step === "code") {
    return (
      <AuthShell title="Enter the code" subtitle={<>We emailed a 6-digit code to <b className="text-slate-700">{email}</b>. It expires in 10 minutes.</>}>
        <AuthError message={error} />
        <form onSubmit={verify} className="space-y-4" noValidate>
          <TextField
            ref={codeRef}
            id="otp"
            label="6-digit code"
            placeholder="••••••"
            icon={<KeyRound />}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="text-center text-[20px] font-semibold tracking-[0.5em]"
            value={code}
            disabled={busy}
            onChange={(v) => { setCode(v.replace(/\D/g, "").slice(0, 6)); setError(""); }}
          />
          <PrimaryButton type="submit" loading={busy}>{busy ? "Checking…" : "Reset password"}</PrimaryButton>
        </form>
        <div className="mt-4 flex items-center justify-between text-[13px]">
          <button type="button" onClick={() => { setStep("email"); setCode(""); setError(""); }} className="font-semibold text-slate-500 hover:text-slate-700">
            Change email
          </button>
          <button type="button" disabled={wait > 0 || busy} onClick={() => void sendCode()} className="font-semibold text-brand-700 hover:underline disabled:cursor-default disabled:text-slate-400 disabled:no-underline">
            {wait > 0 ? `Resend in ${wait}s` : "Resend code"}
          </button>
        </div>
        {back}
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Forgot password?" subtitle="Enter your account email and we'll send you a code to reset it.">
      <AuthError message={error} />
      <form onSubmit={sendCode} className="space-y-4" noValidate>
        <TextField
          id="email"
          label="Email"
          placeholder="you@example.com"
          type="email"
          inputMode="email"
          autoComplete="email"
          icon={<Mail />}
          value={email}
          disabled={busy}
          onChange={(v) => { setEmail(v); setError(""); }}
        />
        <PrimaryButton type="submit" loading={busy}>{busy ? "Sending code…" : "Send code"}</PrimaryButton>
      </form>
      <p className="mt-4 text-center text-[12.5px] text-slate-400">Signed up with Google? Just use "Continue with Google" instead.</p>
      {back}
    </AuthShell>
  );
}
