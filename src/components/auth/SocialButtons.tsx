import { useEffect, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { AuthDivider, AuthError } from "@/components/auth/AuthUI";
import { isProviderReady, SOCIAL_NAMES, SOCIAL_PROVIDERS, setSocialProblem, startSocialSignIn, useSocialProblem, type SocialProvider } from "@/lib/socialSignIn";

const LOGOS: Record<SocialProvider, ReactNode> = {
  google: (
    <svg viewBox="0 0 48 48" width={20} height={20} aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  ),
  facebook: (
    <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true">
      <path fill="#0866FF" d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  ),
  tiktok: (
    <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true">
      <path fill="#000" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
    </svg>
  ),
};

/** "Continue with Google / Facebook / TikTok", above the email form. One without keys yet says it's coming soon. */
export function SocialButtons({ verb, divider }: { verb: string; divider: string }) {
  const problem = useSocialProblem();
  const [soon, setSoon] = useState<SocialProvider | null>(null);
  const [opening, setOpening] = useState<SocialProvider | null>(null);

  // The browser's Back button can bring this page back exactly as it was left.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => { if (event.persisted) setOpening(null); };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const start = async (provider: SocialProvider) => {
    if (navigator.onLine === false) { setSocialProblem("You're offline. Connect to the internet to sign in."); return; }
    setSocialProblem("");
    setSoon(null);
    setOpening(provider);
    try {
      if (!(await isProviderReady(provider))) { setSoon(provider); setOpening(null); return; }
      await startSocialSignIn(provider, () => setOpening(null));
    } catch (error) {
      console.error("Social sign-in didn't open:", error);
      setOpening(null);
      setSocialProblem(`${SOCIAL_NAMES[provider]} couldn't be opened. Please try again.`);
    }
  };

  return (
    <>
      <AuthError message={problem} />
      <div className="space-y-2.5">
        {SOCIAL_PROVIDERS.map((provider) => (
          <button
            key={provider}
            type="button"
            onClick={() => void start(provider)}
            disabled={opening !== null}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 text-[15px] font-semibold text-slate-800 transition-all hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-100 disabled:opacity-60"
          >
            {opening === provider ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : LOGOS[provider]}
            {opening === provider ? `Opening ${SOCIAL_NAMES[provider]}…` : `${verb} with ${SOCIAL_NAMES[provider]}`}
          </button>
        ))}
      </div>
      <p role="status" className={soon ? "mt-3 rounded-xl bg-brand-50 px-3 py-2.5 text-center text-[13px] font-medium text-brand-800" : ""}>
        {soon && `${SOCIAL_NAMES[soon]} sign-in is coming soon. Please use your email for now.`}
      </p>
      <AuthDivider text={divider} />
    </>
  );
}
