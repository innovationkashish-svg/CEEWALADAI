import { useEffect, useRef, useState } from "react";
import { BellRing, Image, RefreshCw, Save, Send, ShieldAlert } from "lucide-react";
import { useAppSettings, type AppSettings } from "@/contexts/AppSettingsContext";
import { toast } from "sonner";
import { ImageUploader } from "@/components/common/ImageUploader";
import { saveAppSetting, sendBackgroundPush } from "@/lib/adminPush";


type FieldProps = { label: string; value: string; onChange: (value: string) => void; placeholder?: string };

function SettingsField({ label, value, onChange, placeholder = "" }: FieldProps) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-slate-700">{label}</span>
      <input value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100" />
    </label>
  );
}

function SettingsToggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3"><span className="text-sm font-bold text-slate-800">{label}</span><input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} className="h-5 w-5 accent-brand-600" /></label>;
}

export function AdminAppControl() {
  const { settings, saveSettings } = useAppSettings();
  const [form, setForm] = useState(settings);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const dirtyRef = useRef(false);
  const formRef = useRef(form);
  formRef.current = form;
  useEffect(() => { if (!dirtyRef.current) setForm(settings); }, [settings]);

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    dirtyRef.current = true;
    setSaveState("idle");
    setForm(current => ({ ...current, [key]: value }));
  };

  useEffect(() => {
    if (!dirtyRef.current) return;
    const timer = window.setTimeout(async () => {
      setSaveState("saving");
      try {
        await saveSettings(form);
        if (formRef.current !== form) return; // typed more meanwhile: that change saves next
        dirtyRef.current = false;
        setSaveState("saved");
        window.setTimeout(() => setSaveState("idle"), 1500);
      } catch (error) {
        setSaveState("idle");
        toast.error(error instanceof Error ? error.message : "Settings could not be saved");
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [form, saveSettings]);

  const sendPush = async () => {
    if (!form.pushTitle.trim() || !form.pushMessage.trim()) return toast.error("Add notification title and message");
    const activeForm = { ...form, pushBannerEnabled: true };
    setForm(activeForm);
    dirtyRef.current = false;
    try {
      await saveSettings(activeForm);
      const notificationId = `push_${Date.now()}`;
      const event = { id: notificationId, title: form.pushTitle.trim(), message: form.pushMessage.trim(), type: "system", link: form.pushActionUrl || "/", imageUrl: form.pushImage || "", audience: "all", sentAt: new Date().toISOString() };
      await saveAppSetting("notification_broadcast", event);
      const delivery = await sendBackgroundPush({ title: event.title, body: event.message, imageUrl: form.pushImage?.trim() || undefined, audience: "all", screen: form.pushActionUrl || "home", notificationId });
      toast.success(delivery?.message || "Notification sent");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send the notification");
    }
  };



  return (
    <section className="space-y-4 rounded-3xl border border-brand-100 bg-gradient-to-br from-white to-brand-50/60 p-5 shadow-card">
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold text-brand-700">Reaches every student within a minute</p><h2 className="mt-1 text-xl font-black">App settings</h2><p className="mt-1 text-xs text-slate-500">Changes save by themselves after a short pause.</p></div><span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-black ${saveState === "saving" ? "bg-amber-100 text-amber-700" : saveState === "saved" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{saveState === "saving" ? "Saving..." : saveState === "saved" ? "Saved" : "Auto-save"}</span></div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4"><h3 className="mb-3 flex items-center gap-2 font-black"><Image className="h-5 w-5 text-brand-600" /> Splash Screen</h3><div className="space-y-3"><SettingsToggle label="Enable splash screen" value={form.splashEnabled} onChange={v => void update("splashEnabled", v)} /><ImageUploader value={form.splashImage} onChange={url => update("splashImage", url)} folder="splash" label="Full-screen splash image" /><p className="text-[11px] leading-5 text-slate-500">Recommended portrait size: 1080 x 1920 px. The image fills the complete screen on every user device.</p>{form.splashImage && <div className="mx-auto aspect-[9/16] max-h-80 overflow-hidden rounded-2xl border-4 border-slate-900 bg-white shadow-lg"><img src={form.splashImage} alt="Splash preview" className="h-full w-full object-cover" /></div>}</div></div>

      <div className="rounded-2xl border border-brand-200 bg-white p-4"><h3 className="mb-3 flex items-center gap-2 font-black"><ShieldAlert className="h-5 w-5 text-brand-600" /> Content Protection</h3><SettingsToggle label="Block screenshots & screen recording in Android app" value={form.preventScreenshots} onChange={v => void update("preventScreenshots", v)} /><p className="mt-2 text-[11px] leading-5 text-slate-500">Uses Android secure-window protection. Browsers cannot reliably block operating-system screenshots.</p></div>

      <div className="rounded-2xl border border-amber-200 bg-white p-4"><h3 className="mb-3 flex items-center gap-2 font-black"><ShieldAlert className="h-5 w-5 text-amber-600" /> Maintenance</h3><div className="space-y-3"><SettingsToggle label="Maintenance mode" value={form.maintenanceMode} onChange={v => void update("maintenanceMode", v)} /><SettingsField label="Title" value={form.maintenanceTitle} onChange={v => void update("maintenanceTitle", v)} /><SettingsField label="Message" value={form.maintenanceMessage} onChange={v => void update("maintenanceMessage", v)} /></div></div>

      <div className="rounded-2xl border border-brand-200 bg-white p-4"><h3 className="mb-3 flex items-center gap-2 font-black"><RefreshCw className="h-5 w-5 text-brand-600" /> App Update Dialog</h3><div className="space-y-3"><SettingsToggle label="Show update dialog" value={form.updateDialogEnabled} onChange={v => void update("updateDialogEnabled", v)} /><div className="grid gap-3 sm:grid-cols-2"><SettingsField label="Version" value={form.updateVersion} onChange={v => void update("updateVersion", v)} /><SettingsField label="Update URL" value={form.updateUrl} onChange={v => void update("updateUrl", v)} /></div><SettingsField label="Dialog title" value={form.updateTitle} onChange={v => void update("updateTitle", v)} /><SettingsField label="Update message" value={form.updateMessage} onChange={v => void update("updateMessage", v)} /></div></div>

      <div className="rounded-2xl border border-emerald-200 bg-white p-4"><h3 className="mb-1 flex items-center gap-2 font-black"><BellRing className="h-5 w-5 text-emerald-600" /> Push Notification</h3><p className="mb-3 text-xs text-slate-500">Shows an instant in-app banner, browser notification, and Android local notification when permission is granted.</p><div className="space-y-3"><SettingsToggle label="Keep notification banner active" value={form.pushBannerEnabled} onChange={v => void update("pushBannerEnabled", v)} /><SettingsField label="Notification title" value={form.pushTitle} onChange={v => void update("pushTitle", v)} /><SettingsField label="Message" value={form.pushMessage} onChange={v => void update("pushMessage", v)} /><div className="grid gap-3 sm:grid-cols-2"><SettingsField label="Image URL" value={form.pushImage} onChange={v => void update("pushImage", v)} /><SettingsField label="Open URL" value={form.pushActionUrl} onChange={v => void update("pushActionUrl", v)} /></div><button onClick={sendPush} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-black text-white"><Send className="h-4 w-4" /> Send & Activate Push</button></div></div>
    </section>
  );
}
