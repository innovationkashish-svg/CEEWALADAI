import { Link } from "@tanstack/react-router";
import { btnPrimary, btnSecondary, card } from "@/components/cee/ui";

/** Shown to guests on screens that need an account. */
export function SignInPrompt({ title, text }: { title: string; text: string }) {
  return (
    <div className={`${card} px-6 py-10 text-center`}>
      <img src="/logo.webp" alt="" className="mx-auto h-14 w-14" />
      <h1 className="mt-4 text-xl font-extrabold text-slate-900">{title}</h1>
      <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-500">{text}</p>
      <div className="mx-auto mt-6 grid max-w-xs gap-2">
        <Link to="/signup" className={btnPrimary}>Create an account</Link>
        <Link to="/login" className={btnSecondary}>Sign in</Link>
      </div>
    </div>
  );
}
