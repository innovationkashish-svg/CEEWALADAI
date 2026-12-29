import { useEffect, useState, useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import { apiUrl } from "@/lib/apiClient";

/**
 * Sign-in with Google, Facebook and TikTok. The server does the work (lib/social-auth.ts); this side keeps
 * a random secret and sends only its hash, so the ticket that comes back works on this device alone.
 * Google and Facebook refuse to run inside an app's own web view, so the Android app opens the phone's
 * browser and is reopened through the ceewaladai:// link when the student is done.
 */
export type SocialProvider = "google" | "facebook" | "tiktok";
export const SOCIAL_NAMES: Record<SocialProvider, string> = { google: "Google", facebook: "Facebook", tiktok: "TikTok" };

const PENDING_KEY = "ceewala_social_pending";
const PROVIDERS_KEY = "ceewala_social_providers";
const MAX_AGE_MS = 10 * 60 * 1000;

const isProvider = (value: unknown): value is SocialProvider => typeof value === "string" && value in SOCIAL_NAMES;
const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function savedProviders(): SocialProvider[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(PROVIDERS_KEY) || "[]");
    return Array.isArray(list) ? list.filter(isProvider) : [];
  } catch { return []; }
}

/** The providers set up on the server. The last answer is remembered so the buttons don't jump in. */
export function useSocialProviders() {
  const [providers, setProviders] = useState(savedProviders);
  useEffect(() => {
    let active = true;
    fetch(apiUrl("/api/social-providers"), { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { providers?: unknown } | null) => {
        if (!active || !Array.isArray(data?.providers)) return;
        const list = data.providers.filter(isProvider);
        setProviders(list);
        try { localStorage.setItem(PROVIDERS_KEY, JSON.stringify(list)); } catch { /* storage blocked */ }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  return providers;
}

/** Opens the provider's sign-in page. In the app, `onClosed` runs when the student closes the browser. */
export async function startSocialSignIn(provider: SocialProvider, onClosed: () => void) {
  const secret = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))));
  localStorage.setItem(PENDING_KEY, JSON.stringify({ secret, provider, at: Date.now() }));
  const native = Capacitor.isNativePlatform();
  const url = apiUrl(`/api/social-start?${new URLSearchParams({ provider, challenge, ...(native ? { app: "1" } : {}) })}`);
  if (!native) { window.location.assign(url); return; }
  const { Browser } = await import("@capacitor/browser");
  const closed = await Browser.addListener("browserFinished", () => { void closed.remove(); onClosed(); });
  try {
    await Browser.open({ url });
  } catch (error) {
    void closed.remove();
    throw error;
  }
}

/** The sign-in this device started, once. Null if there is none or it is too old. */
export function takePendingSignIn(): { secret: string; provider: SocialProvider } | null {
  try {
    const pending = JSON.parse(localStorage.getItem(PENDING_KEY) || "null") as { secret?: string; provider?: unknown; at?: number } | null;
    localStorage.removeItem(PENDING_KEY);
    if (!pending?.secret || !isProvider(pending.provider) || Date.now() - Number(pending.at) > MAX_AGE_MS) return null;
    return { secret: pending.secret, provider: pending.provider };
  } catch { return null; }
}

// Why the last sign-in didn't work. The sign-in pages show it above the buttons.
let problem = "";
const watchers = new Set<() => void>();
export function setSocialProblem(message: string) {
  problem = message;
  watchers.forEach((watcher) => watcher());
}
const watch = (watcher: () => void) => { watchers.add(watcher); return () => { watchers.delete(watcher); }; };
export const useSocialProblem = () => useSyncExternalStore(watch, () => problem, () => "");

export type SocialResult = { ticket: string; error: string; forApp: boolean };

/** Reads the sign-in result from the address the server sent the student back to. */
export function readSocialResult(url: string): SocialResult | null {
  try {
    const params = new URL(url).searchParams;
    const ticket = params.get("social_ticket") || "";
    const error = params.get("social_error") || "";
    if (!error && !/^[A-Za-z0-9_-]{43}$/.test(ticket)) return null;
    return { ticket, error, forApp: params.get("social_app") === "1" };
  } catch { return null; }
}

/** Link that reopens the Android app with the result. It names our package, so no other app can take it. */
export function openAppLink({ ticket, error }: SocialResult) {
  const query = new URLSearchParams(error ? { social_error: error } : { social_ticket: ticket });
  return `intent://signin?${query}#Intent;scheme=ceewaladai;package=com.ceewaladai.app;end`;
}
