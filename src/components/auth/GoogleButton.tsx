import { useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { apiUrl } from "@/lib/apiClient";
import { deviceId } from "@/lib/deviceId";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";

/**
 * "Continue with Google" for sign in and sign up.
 * Web: Supabase Auth runs the Google OAuth redirect (Google only needs Supabase's own
 * https://<project>.supabase.co/auth/v1/callback, so no own domain is required). Back on this page,
 * the Supabase access token goes to /api/google-auth, which checks it with Supabase and logs the
 * student in (or creates the account on first use).
 * Android app: Google refuses to sign in inside a WebView, so the app opens /login?google_app=<code> in
 * the phone's browser. That page runs the same Supabase Google sign-in and hands the result to the server
 * under the one-time code (/api/google-app-handoff); the app polls /api/google-app-poll with the code and
 * logs in. No deep link or native Google setup is needed.
 * Without Supabase: native Google sign-in in the app, Google Identity Services popup on the web.
 */

const CLIENT_ID = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
const OAUTH_PENDING_KEY = "ceewala_google_oauth_pending";
/** One-time code of an app sign-in that this browser tab is completing. */
const APP_HANDOFF_KEY = "ceewala_google_app_code";
const APP_HANDOFF_PARAM = "google_app";
/** Opens the installed app again from the browser once sign-in is handed over. */
const OPEN_APP_URL = "intent://open#Intent;package=com.ceewaladai.app;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;end";

function newHandoffCode() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const deviceLabel = () => (/Android/i.test(navigator.userAgent) ? "Android device" : "Web browser");

/** Shown when Supabase (web) or a Google OAuth Web client id (Android / popup fallback) is configured. */
export const GOOGLE_SIGN_IN_ENABLED = Boolean(supabase) || CLIENT_ID.length > 0;
/** Guards against React StrictMode running the return-from-Google effect twice. */
let oauthReturnHandled = false;
const GSI_SRC = "https://accounts.google.com/gsi/client";

/** Native Google sign-in in the Android app (see android/.../GoogleAuthPlugin.java). */
const NativeGoogle = registerPlugin<{ signIn: (o: { serverClientId: string }) => Promise<{ idToken: string }> }>("GoogleAuth");
const inNativeApp = () => Capacitor.isNativePlatform();

type TokenResponse = { access_token?: string; error?: string; error_description?: string };
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void };
declare global {
  interface Window {
    google?: { accounts?: { oauth2?: { initTokenClient: (cfg: Record<string, unknown>) => TokenClient } } };
  }
}

let gsiPromise: Promise<void> | null = null;
function loadGsi() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gsiPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GSI_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gsiPromise = null; reject(new Error("Couldn't reach Google. Check your connection.")); };
    document.head.appendChild(s);
  });
  return gsiPromise;
}

/** Google "G" logo in its four colours. */
export function GoogleLogo({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function GoogleButton({ label = "Continue with Google", onSignedIn }: { label?: string; onSignedIn?: (created: boolean) => void }) {
  const { startVerifiedSession } = useAuth();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  /** Browser tab that finished an app sign-in: tell the student to go back to the app. */
  const [handedOff, setHandedOff] = useState(false);
  const client = useRef<TokenClient | null>(null);
  /** Stops the app's wait for a browser sign-in. */
  const stopWaiting = useRef<(() => void) | null>(null);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => () => stopWaiting.current?.(), []);

  // Browser tab opened by the app (/login?google_app=<code>): start the Supabase Google sign-in right away.
  useEffect(() => {
    if (!supabase || inNativeApp()) return;
    const code = new URLSearchParams(window.location.search).get(APP_HANDOFF_PARAM) || "";
    if (!/^[A-Za-z0-9_-]{32,128}$/.test(code)) return;
    try {
      sessionStorage.setItem(APP_HANDOFF_KEY, code);
      sessionStorage.setItem(OAUTH_PENDING_KEY, "1");
    } catch { /* ignore */ }
    setState("loading");
    void supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}${window.location.pathname}`, queryParams: { prompt: "select_account" } },
    }).then(({ error }) => { if (error) { setState("idle"); toast.error(error.message); } });
  }, []);

  // Warm the Google script so the popup opens straight from the tap (popup blockers need that).
  useEffect(() => { if (CLIENT_ID && !supabase && !inNativeApp()) void loadGsi().catch(() => {}); }, []);

  // Back from Google via Supabase: swap the Supabase session for our own student session.
  useEffect(() => {
    if (!supabase || inNativeApp() || oauthReturnHandled) return;
    let pending = false;
    try { pending = sessionStorage.getItem(OAUTH_PENDING_KEY) === "1"; } catch { /* ignore */ }
    if (!pending) return;
    oauthReturnHandled = true;
    try { sessionStorage.removeItem(OAUTH_PENDING_KEY); } catch { /* ignore */ }
    const params = new URLSearchParams(`${window.location.search.slice(1)}&${window.location.hash.slice(1)}`);
    if (params.get("error")) {
      toast.error(params.get("error_description") || "Google sign-in was cancelled");
      window.history.replaceState(null, "", window.location.pathname);
      return;
    }
    setState("loading");
    void (async () => {
      const { data } = await supabase!.auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setState("idle"); toast.error("Google sign-in failed. Please try again."); return; }
      let appCode = "";
      try { appCode = sessionStorage.getItem(APP_HANDOFF_KEY) || ""; sessionStorage.removeItem(APP_HANDOFF_KEY); } catch { /* ignore */ }
      try {
        if (appCode) await handOffToApp(appCode, token);
        else await sendToServer({ supabaseToken: token });
      } finally {
        // The app uses its own session; drop the Supabase one so it isn't kept in this browser.
        await supabase!.auth.signOut({ scope: "local" }).catch(() => undefined);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = async (resp: TokenResponse) => {
    if (!resp.access_token) {
      setState("idle");
      if (resp.error && resp.error !== "popup_closed" && resp.error !== "access_denied") toast.error("Google sign-in was cancelled");
      return;
    }
    await sendToServer({ accessToken: resp.access_token });
  };

  /** Starts our own session from a successful /api/google-auth or /api/google-app-poll reply. */
  const completeSignIn = (data: { success?: boolean; user?: unknown; token?: string; created?: boolean; message?: string }) => {
    if (!data?.success || !data.user) throw new Error(data?.message || "Google sign-in failed. Please try again.");
    if (!startVerifiedSession(data.user as Parameters<typeof startVerifiedSession>[0], data.token)) throw new Error("Google sign-in failed. Please try again.");
    setState("done");
    toast.success(data.created ? "Account created with Google" : "Signed in with Google");
    setTimeout(() => onSignedIn?.(Boolean(data.created)), 650);
  };

  /** Server checks the Google token, then logs in or creates the account. */
  const sendToServer = async (token: { accessToken?: string; idToken?: string; supabaseToken?: string }) => {
    try {
      const r = await fetch(apiUrl("/api/google-auth"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...token, deviceId: deviceId(), deviceLabel: deviceLabel() }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data?.message || "Google sign-in failed. Please try again.");
      completeSignIn(data);
    } catch (e) {
      setState("idle");
      toast.error(e instanceof Error ? e.message : "Google sign-in failed");
    }
  };

  /** Browser tab: give the verified Google sign-in to the app waiting on this code. */
  const handOffToApp = async (code: string, supabaseToken: string) => {
    try {
      const r = await fetch(apiUrl("/api/google-app-handoff"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, supabaseToken }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data?.success) throw new Error(data?.message || "Google sign-in failed. Please try again.");
      setState("done");
      setHandedOff(true);
      window.history.replaceState(null, "", window.location.pathname);
    } catch (e) {
      setState("idle");
      toast.error(e instanceof Error ? e.message : "Google sign-in failed");
    }
  };

  /** App: open Google sign-in in the phone's browser and wait for it to hand the result back. */
  const signInViaBrowser = async () => {
    const code = newHandoffCode();
    const { Browser } = await import("@capacitor/browser");
    const { App } = await import("@capacitor/app");
    let stopped = false;
    let busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handles: PluginListenerHandle[] = [];
    const stop = () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      handles.forEach((h) => void h.remove());
      stopWaiting.current = null;
      setWaiting(false);
    };
    stopWaiting.current = stop;
    setWaiting(true);
    const deadline = Date.now() + 10 * 60 * 1000;
    let closedAt = 0;

    const poll = async () => {
      if (stopped || busy) return;
      busy = true;
      try {
        const r = await fetch(apiUrl("/api/google-app-poll"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, deviceId: deviceId(), deviceLabel: deviceLabel() }),
        });
        const data = await r.json().catch(() => ({}));
        if (r.ok && data?.pending) {
          // Browser closed and nothing arrived shortly after: the student gave up.
          if ((closedAt && Date.now() - closedAt > 8000) || Date.now() > deadline) {
            stop();
            setState("idle");
          }
          return;
        }
        stop();
        if (!r.ok) throw new Error(data?.message || "Google sign-in failed. Please try again.");
        void Browser.close().catch(() => undefined);
        completeSignIn(data);
      } catch (e) {
        if (stopped) {
          setState("idle");
          toast.error(e instanceof Error ? e.message : "Google sign-in failed");
        }
      } finally {
        busy = false;
        if (!stopped) timer = setTimeout(() => void poll(), 2000);
      }
    };

    handles.push(await App.addListener("resume", () => void poll()));
    handles.push(await Browser.addListener("browserFinished", () => { closedAt = Date.now(); void poll(); }));
    await Browser.open({ url: `${window.location.origin}/login?${APP_HANDOFF_PARAM}=${code}` });
    timer = setTimeout(() => void poll(), 2000);
  };

  const start = async () => {
    if (state !== "idle") return;
    if (!CLIENT_ID && !supabase) { toast.info("Google sign-in is being set up. Please use email for now."); return; }
    setState("loading");

    // App with Supabase: sign in through the phone's browser (Google blocks WebViews).
    if (supabase && inNativeApp() && Capacitor.isPluginAvailable("Browser")) {
      try {
        await signInViaBrowser();
      } catch (e) {
        stopWaiting.current?.();
        setState("idle");
        toast.error(e instanceof Error ? e.message : "Google sign-in failed");
      }
      return;
    }

    // Web: Supabase sends the student to Google and back to this same page.
    if (supabase && !inNativeApp()) {
      try {
        try { sessionStorage.setItem(OAUTH_PENDING_KEY, "1"); } catch { /* ignore */ }
        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: `${window.location.origin}${window.location.pathname}`, queryParams: { prompt: "select_account" } },
        });
        if (error) throw error;
      } catch (e) {
        try { sessionStorage.removeItem(OAUTH_PENDING_KEY); } catch { /* ignore */ }
        setState("idle");
        toast.error(e instanceof Error ? e.message : "Google sign-in failed");
      }
      return;
    }

    // Android app: Google blocks its web popup in WebViews, so use the phone's own Google account sheet.
    if (inNativeApp()) {
      if (!Capacitor.isPluginAvailable("GoogleAuth")) {
        setState("idle");
        toast.info("Please update the CEE Wala Dai app to sign in with Google.");
        return;
      }
      try {
        const { idToken } = await NativeGoogle.signIn({ serverClientId: CLIENT_ID });
        if (!idToken) throw new Error("Google sign-in failed. Please try again.");
        await sendToServer({ idToken });
      } catch (e) {
        setState("idle");
        const code = (e as { code?: string })?.code;
        if (code !== "CANCELLED") toast.error(e instanceof Error ? e.message : "Google sign-in failed");
      }
      return;
    }

    try {
      await loadGsi();
      client.current ??= window.google!.accounts!.oauth2!.initTokenClient({
        client_id: CLIENT_ID,
        scope: "openid email profile",
        callback: (resp: TokenResponse) => void finish(resp),
        error_callback: (err: { type?: string }) => { setState("idle"); if (err?.type !== "popup_closed") toast.error("Google sign-in popup was blocked or closed"); },
      });
      client.current.requestAccessToken({ prompt: "select_account" });
    } catch (e) {
      setState("idle");
      toast.error(e instanceof Error ? e.message : "Google sign-in failed");
    }
  };

  if (handedOff) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
        <p className="flex items-center justify-center gap-2 text-[15px] font-bold text-emerald-800">
          <Check className="h-[18px] w-[18px]" strokeWidth={3} /> Google sign-in complete
        </p>
        <p className="mt-1 text-sm text-emerald-700">Go back to the CEE Wala Dai app — you're signed in there.</p>
        <a
          href={OPEN_APP_URL}
          className="mt-3 inline-flex h-11 items-center justify-center rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white"
        >
          Open CEE Wala Dai app
        </a>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        // Waiting for the browser: a second tap cancels it.
        if (stopWaiting.current) { stopWaiting.current(); setState("idle"); return; }
        void start();
      }}
      disabled={state === "done" || (state === "loading" && !waiting)}
      aria-label={label}
      className="flex h-12 w-full items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 text-[15px] font-semibold text-slate-800 shadow-sm shadow-slate-900/[0.04] transition-all hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-100 disabled:cursor-default disabled:active:scale-100"
    >
      {state === "loading" ? (
        <Loader2 className="h-[18px] w-[18px] animate-spin text-slate-400" />
      ) : state === "done" ? (
        <Check className="h-[18px] w-[18px] text-emerald-600" strokeWidth={3} />
      ) : (
        <GoogleLogo size={20} />
      )}
      <span>{state === "loading" ? (waiting ? "Finish in browser… (tap to cancel)" : "Connecting to Google…") : state === "done" ? "Signed in" : label}</span>
    </button>
  );
}
