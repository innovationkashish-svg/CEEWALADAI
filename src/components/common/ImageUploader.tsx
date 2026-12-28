import { useRef, useState, type ChangeEvent } from "react";
import { Loader2, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { uploadAdminImage } from "@/lib/uploads";

/** Admin: upload a picture, or paste a link to one. */
export function ImageUploader({ value, onChange, folder, label }: { value: string; onChange: (url: string) => void; folder: "community" | "splash"; label: string }) {
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      onChange(await uploadAdminImage(file, folder));
      toast.success("Picture uploaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Picture could not be uploaded");
    }
    setBusy(false);
  };

  return (
    <div className="space-y-2">
      <span className="block text-xs font-bold text-slate-700">{label}</span>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => void pick(e)} />
      <div className="flex gap-2">
        <button type="button" onClick={() => input.current?.click()} disabled={busy}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand-200 bg-brand-50/50 text-sm font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-60">
          {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Uploading…</> : <><UploadCloud className="h-4 w-4" /> {value ? "Replace picture" : "Upload picture"}</>}
        </button>
        {value && <button type="button" onClick={() => onChange("")} aria-label="Remove picture" className="grid h-11 w-11 place-items-center rounded-xl bg-rose-50 text-rose-600"><X className="h-4 w-4" /></button>}
      </div>
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Or paste a picture link: https://…" className="h-9 text-xs" />
    </div>
  );
}
