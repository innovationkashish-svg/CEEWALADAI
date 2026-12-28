import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { saveAppSetting } from "@/lib/adminPush";

export interface AppSettings {
  maintenanceMode: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  splashEnabled: boolean;
  splashImage: string;
  updateDialogEnabled: boolean;
  updateTitle: string;
  updateMessage: string;
  updateVersion: string;
  updateUrl: string;
  pushBannerEnabled: boolean;
  pushTitle: string;
  pushMessage: string;
  pushImage: string;
  pushActionUrl: string;
  preventScreenshots: boolean;
}

const STORAGE_KEY = "ceewala_app_settings";
const REMOTE_KEY = "app_control";
export const DEFAULT_APP_SETTINGS: AppSettings = {
  maintenanceMode: false,
  splashEnabled: true, splashImage: "",
  maintenanceTitle: "We will be right back", maintenanceMessage: "The app is currently being improved. Please try again shortly.",
  updateDialogEnabled: false, updateTitle: "Update available", updateMessage: "A new version is ready with improvements and fixes.",
  updateVersion: "1.0.0", updateUrl: "",
  pushBannerEnabled: false, pushTitle: "", pushMessage: "", pushImage: "", pushActionUrl: "",
  preventScreenshots: true,
};

interface AppSettingsContextType {
  settings: AppSettings;
  isLoading: boolean;
  /** True once the admin-controlled settings have been fetched (or the fetch gave up). */
  remoteLoaded: boolean;
  saveSettings: (settings: AppSettings) => Promise<void>;
}

const AppSettingsContext = createContext<AppSettingsContextType | undefined>(undefined);

function readLocal(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_APP_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_APP_SETTINGS, ...JSON.parse(raw) } : DEFAULT_APP_SETTINGS;
  } catch { return DEFAULT_APP_SETTINGS; }
}

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [remoteLoaded, setRemoteLoaded] = useState(!isSupabaseConfigured || !supabase);

  useEffect(() => {
    const sync = () => setSettings(readLocal());
    sync();
    setIsLoading(false);
    window.addEventListener("storage", sync);
    window.addEventListener("appSettingsChanged", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("appSettingsChanged", sync);
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    let active = true;
    const loadRemote = async () => {
      const { data, error } = await client.from("app_settings").select("value").eq("key", REMOTE_KEY).maybeSingle();
      if (!active) return;
      if (error || !data?.value) { setRemoteLoaded(true); return; }
      let remoteValue: Partial<AppSettings>;
      try { remoteValue = typeof data.value === "string" ? JSON.parse(data.value) : data.value as Partial<AppSettings>; } catch { return; }
      if (!remoteValue || typeof remoteValue !== "object" || Array.isArray(remoteValue)) return;
      const merged = { ...readLocal(), ...remoteValue };
      setSettings(merged);
      setRemoteLoaded(true);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch {}
    };
    void loadRemote();
    const poll = window.setInterval(loadRemote, 60_000);
    const onVisible = () => { if (!document.hidden) void loadRemote(); };
    document.addEventListener("visibilitychange", onVisible);
    const channel = client.channel("app-control-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "app_settings", filter: `key=eq.${REMOTE_KEY}` }, () => void loadRemote())
      .subscribe();
    return () => { active = false; window.clearInterval(poll); document.removeEventListener("visibilitychange", onVisible); void client.removeChannel(channel); };
  }, []);

  const saveSettings = async (next: AppSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      if (error instanceof DOMException && error.name === "QuotaExceededError") {
        throw new Error("Image is too large. Please upload a smaller image or use an image URL.");
      }
      throw error;
    }
    window.dispatchEvent(new CustomEvent("appSettingsChanged", { detail: next }));
    if (isSupabaseConfigured && supabase) {
      await saveAppSetting(REMOTE_KEY, next).catch((error) => { throw new Error(`Could not sync app control: ${error.message}`); });
    }
  };

  return <AppSettingsContext.Provider value={{ settings, isLoading, remoteLoaded, saveSettings }}>{children}</AppSettingsContext.Provider>;
}

export function useAppSettings() {
  const context = useContext(AppSettingsContext);
  if (!context) throw new Error("useAppSettings must be used within AppSettingsProvider");
  return context;
}
