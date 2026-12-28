import { createFileRoute, useNavigate, Link, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { Lock, Mail, Phone, User } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { TextField, PasswordToggle, PrimaryButton, AuthShell, AuthDivider, AuthError } from "@/components/auth/AuthUI";
import { GoogleButton, GOOGLE_SIGN_IN_ENABLED } from "@/components/auth/GoogleButton";

export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: "Create account — CEE Wala Dai" },
    ],
  }),
  component: SignupPage,
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Short signup: name, email, password (phone optional). The account is ready at once. */
function SignupPage() {
  const navigate = useNavigate();
  const { signup, isAuthenticated } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  if (isAuthenticated) return <Navigate to="/" replace />;

  const validate = (): string | null => {
    if (!fullName.trim()) return "Please enter your name";
    if (!/^[A-Za-z][A-Za-z\s.'-]*$/.test(fullName.trim())) return "Name must contain letters only";
    if (!EMAIL_RE.test(email.trim())) return "Please enter a valid email";
    if (phone && phone.length !== 10) return "Phone must be 10 digits";
    if (password.length < 6) return "Password must be at least 6 characters";
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validate();
    if (problem) { setErrorMsg(problem); return; }
    setErrorMsg("");
    setIsLoading(true);
    try {
      const result = await signup({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone || undefined,
        password,
      });
      if (!result.success) { setErrorMsg(result.message || "Signup failed. Please try again."); return; }
      toast.success("Welcome to CEE Wala Dai!");
      navigate({ to: "/", replace: true });
    } catch {
      setErrorMsg("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const clear = <T,>(set: (v: T) => void) => (v: T) => { set(v); if (errorMsg) setErrorMsg(""); };

  return (
    <AuthShell
      tab="signup"
      title="Create your account"
      subtitle="Save your progress and join the leaderboard."
      footer={<>By creating an account you agree to our <a href="/privacy.txt" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">Privacy Policy</a>.</>}
    >
      {GOOGLE_SIGN_IN_ENABLED && (
        <>
          <GoogleButton label="Sign up with Google" onSignedIn={() => navigate({ to: "/", replace: true })} />
          <AuthDivider text="or sign up with email" />
        </>
      )}

      <AuthError message={errorMsg} />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <TextField id="fullName" label="Full name" placeholder="Ram Sharma" autoComplete="name" icon={<User />}
          value={fullName} disabled={isLoading} onChange={clear(setFullName)} />
        <TextField id="email" label="Email" placeholder="you@example.com" type="email" autoComplete="email" icon={<Mail />}
          value={email} disabled={isLoading} onChange={clear(setEmail)} />
        <TextField
          id="phone" label="Phone" optional placeholder="98XXXXXXXX" type="tel" inputMode="numeric" autoComplete="tel" icon={<Phone />}
          maxLength={10} value={phone} disabled={isLoading}
          onChange={clear((v: string) => setPhone(v.replace(/\D/g, "").slice(0, 10)))}
        />
        <TextField
          id="password" label="Password" placeholder="Create a password" icon={<Lock />}
          type={showPassword ? "text" : "password"} autoComplete="new-password"
          value={password} disabled={isLoading} onChange={clear(setPassword)}
          hint={password.length > 0 && password.length < 6 ? `${6 - password.length} more character${6 - password.length > 1 ? "s" : ""} needed` : "At least 6 characters"}
          trailing={<PasswordToggle shown={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
        />

        <PrimaryButton type="submit" loading={isLoading} className="!mt-5">
          {isLoading ? "Creating account…" : "Create account"}
        </PrimaryButton>
      </form>

    </AuthShell>
  );
}
