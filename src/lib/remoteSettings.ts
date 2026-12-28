import { apiUrl } from "@/lib/apiClient";
import { onRefresh } from "@/lib/refresh";

/** What the admin controls, as saved on the server. A key is missing until the admin saves it once. */
export interface RemoteSettings {
  app_control?: Record<string, unknown>;
  notification_broadcast?: Record<string, unknown>;
  cee_battle_pool?: Record<string, unknown>;
}

let inflight: Promise<RemoteSettings> | null = null;

/** Latest admin settings. Rejects when the server can't be reached. */
export function fetchRemoteSettings(): Promise<RemoteSettings> {
  inflight ??= fetch(apiUrl("/api/app-settings"), { cache: "no-store" })
    .then(async (r) => {
      const data = await r.json() as { success?: boolean; settings?: RemoteSettings };
      if (!r.ok || !data?.success || !data.settings) throw new Error("Settings unavailable");
      return data.settings;
    })
    .finally(() => { inflight = null; });
  return inflight;
}

/** Runs `refresh` now, every minute while the app is on screen, when the student comes back to it, and on pull to refresh. */
export function keepFresh(refresh: () => unknown, everyMs = 60_000): () => void {
  const run = () => { if (!document.hidden) refresh(); };
  refresh();
  const stopPull = onRefresh(refresh);
  const timer = window.setInterval(run, everyMs);
  document.addEventListener("visibilitychange", run);
  window.addEventListener("online", run);
  return () => {
    stopPull();
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", run);
    window.removeEventListener("online", run);
  };
}
