import { useRef, useState, type ChangeEvent } from "react";
import { CheckCircle2, FileUp, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import type { AppSettings } from "@/contexts/AppSettingsContext";
import { adminApiRequest } from "@/lib/adminPush";
import { readApkInfo } from "@/lib/apkInfo";
import { putFile, type UploadLink } from "@/lib/uploads";

const PACKAGE = "com.ceewaladai.app";
const MAX_BYTES = 50 * 1024 * 1024;
const field = "mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const label = "block text-xs font-bold text-slate-700";

/** Admin → App control: upload a new APK and offer it to phones that have an older version. */
export function AppUpdatePanel({ form, onChange }: { form: AppSettings; onChange: (change: Partial<AppSettings>) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const ready = /^\d+(\.\d+)*$/.test(form.updateVersion.trim()) && /^https:\/\//i.test(form.updateUrl.trim());

  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setProgress(0);
    try {
      if (file.size > MAX_BYTES) throw new Error("The APK is larger than 50 MB.");
      const info = await readApkInfo(file);
      if (info.packageName !== PACKAGE) throw new Error(`This APK is a different app (${info.packageName}).`);
      const { uploadUrl, publicUrl } = await adminApiRequest("/api/apk-upload-url", { version: info.versionName }) as UploadLink;
      await putFile(uploadUrl, file, "application/vnd.android.package-archive", setProgress);
      // Off until the admin turns it on, so nobody gets an update by accident.
      onChange({ updateVersion: info.versionName, updateUrl: `${publicUrl}?download=CEE-Wala-Dai-${info.versionName}.apk`, updateDialogEnabled: false });
      toast.success(`Version ${info.versionName} uploaded. Turn on “Offer this update” to send it.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The APK could not be uploaded");
    }
    setProgress(null);
  };

  return (
    <div className="rounded-2xl border border-brand-200 bg-white p-4">
      <h3 className="flex items-center gap-2 font-black"><RefreshCw className="h-5 w-5 text-brand-600" /> App update</h3>
      <p className="mb-3 mt-1 text-xs text-slate-500">Upload a new APK, then offer it. Only phones with an older version see the message. The website updates by itself.</p>
      <div className="space-y-3">
        <input ref={input} type="file" accept=".apk,application/vnd.android.package-archive" className="hidden" onChange={(e) => void upload(e)} />
        <button type="button" onClick={() => input.current?.click()} disabled={progress !== null}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand-200 bg-brand-50/50 text-sm font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-60">
          {progress !== null ? <><Loader2 className="h-4 w-4 animate-spin" /> Uploading {Math.round(progress * 100)}%</> : <><FileUp className="h-4 w-4" /> Upload APK</>}
        </button>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>Version<input value={form.updateVersion} onChange={(e) => onChange({ updateVersion: e.target.value })} className={field} /></label>
          <label className={label}>Download link<input value={form.updateUrl} onChange={(e) => onChange({ updateUrl: e.target.value })} placeholder="Filled in when you upload" className={field} /></label>
        </div>
        <label className={label}>Title<input value={form.updateTitle} onChange={(e) => onChange({ updateTitle: e.target.value })} className={field} /></label>
        <label className={label}>Message<input value={form.updateMessage} onChange={(e) => onChange({ updateMessage: e.target.value })} className={field} /></label>
        <label className={`flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3 ${ready || form.updateDialogEnabled ? "" : "opacity-60"}`}>
          <span className="text-sm font-bold text-slate-800">Offer this update</span>
          <input type="checkbox" checked={form.updateDialogEnabled} disabled={!ready && !form.updateDialogEnabled} onChange={(e) => onChange({ updateDialogEnabled: e.target.checked })} className="h-5 w-5 accent-brand-600" />
        </label>
        {form.updateDialogEnabled && ready && <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Phones older than {form.updateVersion.trim()} are offered this update.</p>}
        {!ready && <p className="text-xs text-slate-500">Upload an APK first. The version must look like 1.0.4.</p>}
      </div>
    </div>
  );
}
