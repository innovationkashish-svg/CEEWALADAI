import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Download, Megaphone, RefreshCw, Wrench, X } from "lucide-react";
import { useAppSettings } from "@/contexts/AppSettingsContext";
import { isNewer, openOutside, useInstalledVersion } from "@/lib/appVersion";

export function AppControlGate({ children }: { children: ReactNode }) {
  const { settings, isLoading, remoteLoaded } = useAppSettings();
  // "waiting" = plain white cover until the admin's splash settings arrive; "image" = show the uploaded splash.
  const [splashPhase, setSplashPhase] = useState<"waiting" | "image" | "done">("waiting");
  const splashStarted = useRef(false);
  const [waitTimedOut, setWaitTimedOut] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const installed = useInstalledVersion();
  // Google Play forbids apps that update themselves from anywhere else, so its version is built with VITE_STORE=play.
  // Only the Android app, only when the offered version is newer than this phone's, and only with a link that works.
  const offerUpdate = import.meta.env.VITE_STORE !== "play" && settings.updateDialogEnabled && /^https:\/\//i.test(settings.updateUrl) && Boolean(installed) && isNewer(settings.updateVersion, installed);
  const [bannerDismissed, setBannerDismissed] = useState(true);
  const isAdmin = typeof window !== "undefined" && window.location.pathname.startsWith("/admin");

  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const syncViewport = () => setIsDesktopViewport(query.matches);
    syncViewport();
    query.addEventListener("change", syncViewport);
    return () => query.removeEventListener("change", syncViewport);
  }, []);

  // Never wait more than 2.5s for settings.
  useEffect(() => { const t = window.setTimeout(() => setWaitTimedOut(true), 2500); return () => window.clearTimeout(t); }, []);

  // Show the splash once per launch, and only the latest uploaded image (no built-in fallback).
  useEffect(() => {
    if (splashStarted.current) return;
    if (isAdmin || isDesktopViewport) { splashStarted.current = true; setSplashPhase("done"); return; }
    // Only wait for the server when there was a splash last time; otherwise open straight away.
    if (!remoteLoaded && !waitTimedOut && settings.splashEnabled && settings.splashImage?.trim()) return;
    splashStarted.current = true;
    const image = settings.splashImage?.trim();
    if (!settings.splashEnabled || !image) { setSplashPhase("done"); return; }
    const preload = new Image();
    preload.onload = () => setSplashPhase((p) => (p === "waiting" ? "image" : p));
    preload.onerror = () => setSplashPhase("done");
    preload.src = image;
    // Slow network: don't keep a blank screen for long.
    window.setTimeout(() => setSplashPhase((p) => (p === "waiting" ? "done" : p)), 3000);
  }, [remoteLoaded, waitTimedOut, settings.splashEnabled, settings.splashImage, isAdmin, isDesktopViewport]);

  // Hide the splash 1.8s after the image appears.
  useEffect(() => {
    if (splashPhase !== "image") return;
    const t = window.setTimeout(() => setSplashPhase("done"), 1800);
    return () => window.clearTimeout(t);
  }, [splashPhase]);
  const showSplash = splashPhase !== "done";

  useEffect(() => { setUpdateDismissed(false); }, [settings.updateDialogEnabled, settings.updateVersion]);
  const bannerFingerprint = [settings.pushTitle, settings.pushMessage, settings.pushImage, settings.pushActionUrl].join("|");
  const dismissBanner = () => {
    setBannerDismissed(true);
    try { localStorage.setItem("ceewala_dismissed_push_banner", bannerFingerprint); } catch {}
  };
  useEffect(() => {
    if (!settings.pushBannerEnabled || !bannerFingerprint.replace(/\|/g, "")) { setBannerDismissed(true); return; }
    let dismissed = false;
    try { dismissed = localStorage.getItem("ceewala_dismissed_push_banner") === bannerFingerprint; } catch {}
    setBannerDismissed(dismissed);
    if (dismissed) return;
    const timer = window.setTimeout(dismissBanner, 8000);
    return () => window.clearTimeout(timer);
  }, [settings.pushBannerEnabled, bannerFingerprint]);

  useEffect(() => {
    const bridge = (window as any).Android;
    if (bridge?.setSecureMode) bridge.setSecureMode(Boolean(settings.preventScreenshots));
  }, [settings.preventScreenshots]);

  if (isLoading) return null;

  if (settings.maintenanceMode && !isAdmin) {
    return (
      <main className="grid min-h-screen place-items-center bg-gradient-to-br from-brand-50 via-white to-brand-100 p-6">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md rounded-[2rem] border border-brand-100 bg-white p-8 text-center shadow-2xl">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-brand-50 text-brand-600"><Wrench className="h-10 w-10" /></div>
          <p className="mt-6 text-xs font-black uppercase tracking-[0.2em] text-brand-600">Maintenance mode</p>
          <h1 className="mt-2 text-2xl font-black text-slate-900">{settings.maintenanceTitle}</h1>
          <p className="mt-3 text-sm leading-6 text-slate-500">{settings.maintenanceMessage}</p>
          <button onClick={() => window.location.reload()} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white"><RefreshCw className="h-4 w-4" /> Try Again</button>
        </motion.div>
      </main>
    );
  }

  return (
    <>
      {children}
      <AnimatePresence>
        {settings.pushBannerEnabled && !bannerDismissed && !isAdmin && (
          <motion.div initial={{ y: -90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -90, opacity: 0 }} className="fixed inset-x-3 top-3 z-[90] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-brand-100 bg-white p-3 shadow-2xl">
            {settings.pushImage ? <img src={settings.pushImage} alt="" className="h-12 w-12 rounded-xl object-cover" /> : <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-50 text-brand-600"><Megaphone className="h-5 w-5" /></div>}
            <button className="min-w-0 flex-1 text-left" onClick={() => { dismissBanner(); if (settings.pushActionUrl) window.location.href = settings.pushActionUrl; }}>
              <p className="truncate text-sm font-black text-slate-900">{settings.pushTitle || "CEE Wala Dai"}</p>
              <p className="line-clamp-2 text-xs text-slate-500">{settings.pushMessage}</p>
            </button>
            <button onClick={dismissBanner} aria-label="Dismiss notification" className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-500"><X className="h-4 w-4" /></button>
          </motion.div>
        )}
      </AnimatePresence>

      {offerUpdate && !updateDismissed && !isAdmin && (
        <div className="fixed inset-0 z-[95] grid place-items-center bg-slate-950/55 p-5 backdrop-blur-sm">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-sm rounded-[2rem] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between"><div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600"><Download className="h-7 w-7" /></div><button onClick={() => setUpdateDismissed(true)} className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100"><X className="h-4 w-4" /></button></div>
            <p className="mt-5 text-xs font-black uppercase tracking-wider text-brand-600">Version {settings.updateVersion}</p>
            <h2 className="mt-1 text-xl font-black text-slate-900">{settings.updateTitle}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">{settings.updateMessage}</p>
            <div className="mt-6 grid grid-cols-2 gap-3"><button onClick={() => setUpdateDismissed(true)} className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold text-slate-700">Later</button><button onClick={() => openOutside(settings.updateUrl)} className="rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white">Update App</button></div>
          </motion.div>
        </div>
      )}

      <AnimatePresence>
        {showSplash && !isAdmin && (
          <motion.div initial={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] overflow-hidden bg-white">
            {splashPhase === "image" && <motion.img initial={{ scale: 1.025, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.28 }} src={settings.splashImage} alt="CEE Wala Dai" className="h-full w-full object-cover" />}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
