import { createFileRoute, useNavigate, Link, Navigate } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { Lock, Mail } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { TextField, PasswordToggle, PrimaryButton, AuthShell, AuthDivider, AuthError } from "@/components/auth/AuthUI";
import { GoogleButton, GOOGLE_SIGN_IN_ENABLED } from "@/components/auth/GoogleButton";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Login — CEE Wala Dai" },
    ],
  }),
  component: LoginPage,
});

const SAVED_KEY = "ceewala_saved_identifiers";

function getSaved(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function LoginPage() {
  const navigate = useNavigate();
  const { login, isAuthenticated, continueAsGuest } = useAuth();

  const [identifier,   setIdentifier]   = useState("");
  const [password,     setPassword]     = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading,    setIsLoading]    = useState(false);
  const [errorMsg,     setErrorMsg]     = useState("");
  const [suggestions,  setSuggestions]  = useState<string[]>([]);
  const [showSuggest,  setShowSuggest]  = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = getSaved();
    if (identifier.trim().length > 0) {
      const filtered = saved.filter(s => s.toLowerCase().includes(identifier.toLowerCase()));
      setSuggestions(filtered);
      setShowSuggest(filtered.length > 0);
    } else {
      setSuggestions(saved);
    }
  }, [identifier]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setShowSuggest(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  if (isAuthenticated) return <Navigate to="/" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!identifier.trim()) {
      setErrorMsg("Please enter your email or phone");
      return;
    }
    if (!password.trim()) {
      setErrorMsg("Please enter your password");
      return;
    }

    setIsLoading(true);
    try {
      const result = await login(identifier.trim(), password);
      if (result.success) {
        toast.success(result.message || "Login successful");
        setIsLoading(false);
        setTimeout(() => navigate({ to: "/" }), 100);
      } else {
        setErrorMsg(result.message || "Login failed. Please try again.");
        setIsLoading(false);
      }
    } catch {
      setErrorMsg("Couldn't reach the server. Check your connection and try again.");
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      tab="login"
      title="Welcome back"
      subtitle="Sign in to keep your CEE progress safe."
    >
      {GOOGLE_SIGN_IN_ENABLED && (
        <>
          <GoogleButton label="Continue with Google" onSignedIn={() => navigate({ to: "/", replace: true })} />
          <AuthDivider text="or sign in with email" />
        </>
      )}

      <AuthError message={errorMsg} />

      <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off" noValidate>
        <div className="relative" ref={wrapRef}>
          <TextField
            id="identifier"
            label="Email or phone"
            placeholder="you@example.com"
            icon={<Mail />}
            inputMode="email"
            value={identifier}
            disabled={isLoading}
            onChange={(v) => { setIdentifier(v); setErrorMsg(""); }}
            onFocus={() => {
              const saved = getSaved();
              if (saved.length > 0) { setSuggestions(saved); setShowSuggest(true); }
            }}
          />
          {showSuggest && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-zinc-200 bg-white py-1 shadow-lg shadow-zinc-900/5">
              {suggestions.map(s => (
                <button
                  key={s}
                  type="button"
                  onMouseDown={() => { setIdentifier(s); setShowSuggest(false); }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[11px] font-medium text-zinc-600">
                    {s[0].toUpperCase()}
                  </span>
                  <span className="truncate">{s}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <TextField
            id="password"
            label="Password"
            placeholder="Your password"
            icon={<Lock />}
            type={showPassword ? "text" : "password"}
            value={password}
            disabled={isLoading}
            onChange={(v) => { setPassword(v); setErrorMsg(""); }}
            trailing={<PasswordToggle shown={showPassword} onToggle={() => setShowPassword(v => !v)} />}
          />
          <div className="mt-2 flex justify-end">
            <Link to="/forgot-password" className="text-[13px] font-semibold text-brand-700 hover:underline">
              Forgot password?
            </Link>
          </div>
        </div>

        <PrimaryButton type="submit" loading={isLoading} className="!mt-5">
          {isLoading ? "Signing in…" : "Sign in"}
        </PrimaryButton>
      </form>

      <button type="button" onClick={() => { continueAsGuest(); void navigate({ to: "/", replace: true }); }}
        className="mt-3 h-12 w-full rounded-xl border border-brand-200 bg-white text-[15px] font-semibold text-brand-700 hover:bg-brand-50">
        Practise without an account
      </button>
    </AuthShell>
  );
}
