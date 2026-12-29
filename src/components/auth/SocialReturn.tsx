import { useCallback, useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Capacitor } from "@capacitor/core";
import { useAuth } from "@/contexts/AuthContext";
import { apiUrl } from "@/lib/apiClient";
import { deviceId, deviceLabel } from "@/lib/deviceId";
import { openAppLink, readSocialResult, setSocialProblem, SOCIAL_NAMES, takePendingSignIn, type SocialResult } from "@/lib/socialSignIn";

const native = Capacitor.isNativePlatform();
// Read once, before the router can move on from the address the server sent us back to.
let landed = native ? null : readSocialResult(window.location.href);
if (landed) window.history.replaceState(window.history.state, "", window.location.pathname);

const ERRORS: Record<string, string> = {
  cancelled: "Sign-in was cancelled.",
  expired: "This sign-in has expired. Please try again.",
  not_ready: "This sign-in isn't available yet. Please use your email.",
};
const FAILED = "Sign-in didn't work. Please try again.";

/** Finishes a Google, Facebook or TikTok sign-in, on the website and in the Android app. */
export function SocialReturn() {
  const { startVerifiedSession } = useAuth();
  const [working, setWorking] = useState("");
  const [backToApp, setBackToApp] = useState<SocialResult | null>(null);

  const finish = useCallback(async (result: SocialResult) => {
    const pending = takePendingSignIn();
    // The phone repeats the link that opened the app; without a sign-in in progress there is nothing to do.
    if (!pending && native) return;
    if (result.error || !pending) { setSocialProblem(ERRORS[result.error || "expired"] ?? FAILED); return; }
    setWorking(SOCIAL_NAMES[pending.provider]);
    try {
      const response = await fetch(apiUrl("/api/social-finish"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket: result.ticket, secret: pending.secret, deviceId: deviceId(), deviceLabel: deviceLabel() }),
      });
      const data = await response.json().catch(() => ({})) as Record<string, any>;
      if (!response.ok || !data.user || !startVerifiedSession(data.user, data.token)) { setSocialProblem(data.message || FAILED); return; }
      // Home shows the message, so give it a moment to open.
      window.setTimeout(() => toast.success(data.created ? "Welcome to CEE Wala Dai!" : "Welcome back!"), 600);
    } catch {
      setSocialProblem("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setWorking("");
    }
  }, [startVerifiedSession]);

  // Website: the student is back from the provider. If the app sent them, pass the result on to it.
  useEffect(() => {
    const result = landed;
    landed = null;
    if (!result) return;
    if (result.forApp) { setBackToApp(result); window.location.href = openAppLink(result); }
    else void finish(result);
  }, [finish]);

  // App: reopened by the browser, or started by it if Android had closed the app meanwhile.
  useEffect(() => {
    if (!native) return;
    let remove = () => {};
    let gone = false;
    const open = (url?: string) => { const result = url ? readSocialResult(url) : null; if (result) void finish(result); };
    void import("@capacitor/app").then(async ({ App }) => {
      const listener = await App.addListener("appUrlOpen", ({ url }) => open(url));
      if (gone) { void listener.remove(); return; }
      remove = () => void listener.remove();
      open((await App.getLaunchUrl())?.url);
    }).catch((error) => console.error("App links aren't available:", error));
    return () => { gone = true; remove(); };
  }, [finish]);

  if (!working && !backToApp) return null;
  return (
    <div role="status" className="fixed inset-0 z-[300] grid place-items-center bg-white px-6 text-center">
      {backToApp ? (
        <div className="max-w-xs">
          <img src="/logo.webp" alt="" className="mx-auto h-20 w-20" />
          <h1 className="mt-5 flex items-center justify-center gap-2 text-xl font-extrabold text-slate-900">
            {backToApp.error ? ERRORS[backToApp.error] ?? FAILED : <><Check className="h-5 w-5 text-emerald-600" strokeWidth={3} /> Almost done</>}
          </h1>
          <p className="mt-2 text-sm text-slate-500">Go back to the CEE Wala Dai app to {backToApp.error ? "try again" : "finish signing in"}.</p>
          <a href={openAppLink(backToApp)} className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-xl bg-brand-700 px-5 text-[15px] font-semibold text-white">Open the app</a>
        </div>
      ) : (
        <div>
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-brand-700" />
          <p className="mt-4 text-[15px] font-semibold text-slate-700">Signing in with {working}…</p>
        </div>
      )}
    </div>
  );
}
