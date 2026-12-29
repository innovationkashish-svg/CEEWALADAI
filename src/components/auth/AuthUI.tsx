import { forwardRef, useId } from "react";
import { motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";

/* Form primitives and layout for the sign in / sign up screens. */

type TextFieldProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> & {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: React.ReactNode;
  error?: string | false;
  trailing?: React.ReactNode;
  /** Small icon shown inside the field on the left. */
  icon?: React.ReactNode;
  optional?: boolean;
};

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { id, label, value, onChange, hint, error, trailing, icon, optional, className = "", type, autoComplete, ...rest },
  ref,
) {
  // Passwords render as a plain text box masked with CSS, so browsers and Android autofill
  // never recognise it and never offer "Save password".
  const secret = type === "password";
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const noSave = secret || id === "password" || autoComplete === "new-password" || autoComplete === "current-password";
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="flex items-baseline justify-between text-[13px] font-semibold text-slate-700">
        {label}
        {optional && <span className="text-xs font-normal text-slate-400">Optional</span>}
      </label>
      <div className="relative">
        {icon && <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400 [&>svg]:h-4 [&>svg]:w-4">{icon}</span>}
        <input
          ref={ref}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error || undefined}
          className={[
            "auth-input block h-12 w-full rounded-xl px-3.5 text-[15px] text-slate-900 placeholder:text-slate-400 disabled:cursor-not-allowed",
            icon ? "pl-10" : "",
            trailing ? "pr-11" : "",
            secret ? "secret-input" : "",
            className,
          ].join(" ")}
          {...rest}
          type={secret ? "text" : type}
          autoComplete={noSave ? "off" : autoComplete}
          {...(noSave ? {
            name: `f${uid}`,
            autoCorrect: "off", autoCapitalize: "none", spellCheck: false,
            "data-lpignore": "true", "data-1p-ignore": "true", "data-form-type": "other",
          } : {})}
        />
        {trailing && <div className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</div>}
      </div>
      {error ? (
        <p className="text-xs text-red-600">{error}</p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
});

export function PasswordToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? "Hide password" : "Show password"}
      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
    >
      {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );
}

export function PrimaryButton({
  loading, children, className = "", ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={[
        "relative inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-[15px] font-semibold text-white",
        "transition-all hover:bg-brand-800 active:scale-[0.99]",
        "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200",
        "disabled:cursor-not-allowed disabled:opacity-60",
        className,
      ].join(" ")}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

/** "or" line between the social buttons and the email form. */
export function AuthDivider({ text = "or" }: { text?: string }) {
  return (
    <div className="my-5 flex items-center gap-3 text-[12px] font-medium text-slate-400">
      <span className="h-px flex-1 bg-slate-200" />
      {text}
      <span className="h-px flex-1 bg-slate-200" />
    </div>
  );
}

/** Red message box above a form. */
export function AuthError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] leading-snug text-red-700"
    >
      <AlertCircle className="mt-px h-4 w-4 shrink-0" />
      <span>{message}</span>
    </motion.div>
  );
}

/** Sign in / Create account switch at the top of the card. */
function AuthTabs({ active }: { active: "login" | "signup" }) {
  const tab = (to: "/login" | "/signup", label: string, on: boolean) => (
    <Link
      to={to}
      replace
      className={`relative flex-1 rounded-xl py-2 text-center text-[14px] font-semibold transition-colors ${on ? "text-slate-900" : "text-slate-500 hover:text-slate-700"}`}
    >
      {on && <motion.span layoutId="auth-tab" className="absolute inset-0 rounded-xl bg-white shadow-sm ring-1 ring-slate-200/70" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
      <span className="relative">{label}</span>
    </Link>
  );
  return (
    <div className="mb-6 flex rounded-2xl bg-slate-100 p-1">
      {tab("/login", "Sign in", active === "login")}
      {tab("/signup", "Create account", active === "signup")}
    </div>
  );
}

/**
 * Auth layout: violet brand header with the logo, and a white card that holds the form.
 * Phones: the card fills the width under the header. Larger screens: a centered card.
 */
export function AuthShell({
  children,
  footer,
  tab,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Shows the Sign in / Create account switch. */
  tab?: "login" | "signup";
  title: string;
  subtitle?: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen min-h-[100dvh] flex-col bg-[#F8F7FC]">
      {/* brand header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-brand-800 to-brand-600 px-5 pb-20 pt-[max(2.25rem,calc(env(safe-area-inset-top)+1.25rem))] text-white sm:pb-28">
        <a href="/" className="relative mx-auto flex w-full max-w-[420px] items-center gap-3" aria-label="CEE Wala Dai home">
          <img src="/logo.webp" alt="" className="h-14 w-14" />
          <span>
            <span className="block text-[22px] font-extrabold leading-tight tracking-tight">CEE Wala Dai</span>
            <span className="block text-[12.5px] font-medium text-brand-100/90">Nepal medical entrance preparation</span>
          </span>
        </a>
      </div>

      <motion.main
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="relative z-10 mx-auto -mt-14 w-full max-w-[420px] flex-1 px-3 sm:-mt-20 sm:px-0"
      >
        <div className="rounded-[28px] bg-white px-5 pb-6 pt-5 shadow-xl shadow-slate-900/[0.06] ring-1 ring-slate-200/60 sm:px-7 sm:pb-7">
          {tab && <AuthTabs active={tab} />}
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1 text-[14px] text-slate-500">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </div>
        {footer && (
          <footer className="mx-auto mt-5 max-w-[360px] px-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-[12px] leading-relaxed text-slate-400">
            {footer}
          </footer>
        )}
      </motion.main>
    </div>
  );
}
