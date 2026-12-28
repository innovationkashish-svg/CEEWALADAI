import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { fetchRemoteSettings, keepFresh } from "@/lib/remoteSettings";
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
  const [settings, setSettings] = useState<AppSettings>(readLocal);
  const [isLoading, setIsLoading] = useState(true);
  const [remoteLoaded, setRemoteLoaded] = useState(false);
  // Counts saves, so a slow read that started before a save can't undo it on screen.
  const saves = useRef(0);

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

  // The server's copy is the truth: a setting the admin never saved uses its default.
  useEffect(() => {
    let active = true;
    const load = async () => {
      const savesAtStart = saves.current;
      try {
        const remote = (await fetchRemoteSettings()).app_control;
        if (!active || saves.current !== savesAtStart) return;
        const next: AppSettings = { ...DEFAULT_APP_SETTINGS, ...(remote as Partial<AppSettings> | undefined) };
        setSettings((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage full */ }
      } catch { /* offline: keep the last known settings */ }
      if (active) setRemoteLoaded(true);
    };
    const stop = keepFresh(load);
    return () => { active = false; stop(); };
  }, []);

  /** Saves for every student. Throws, and changes nothing here, when the server did not accept it. */
  const saveSettings = useCallback(async (next: AppSettings) => {
    saves.current += 1;
    try {
      await saveAppSetting(REMOTE_KEY, next);
    } catch (error) {
      throw new Error(`Not saved: ${error instanceof Error ? error.message : "the server could not be reached"}`);
    } finally {
      saves.current += 1;
    }
    setSettings(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage full */ }
  }, []);

  return <AppSettingsContext.Provider value={{ settings, isLoading, remoteLoaded, saveSettings }}>{children}</AppSettingsContext.Provider>;
}

export function useAppSettings() {
  const context = useContext(AppSettingsContext);
  if (!context) throw new Error("useAppSettings must be used within AppSettingsProvider");
  return context;
}
