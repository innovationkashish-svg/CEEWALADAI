import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { FileUp, Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { adminApiRequest } from "@/lib/adminPush";
import { refreshPapers, type Paper } from "@/lib/papers";
import { uploadPdfToStorage } from "@/lib/pdfUpload";

const EMPTY: Paper = { id: "", title: "", category: "CEE past paper", pageCount: 0, pdfUrl: "", status: "published" };
const field = "mt-1.5 block h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900";
const label = "block text-sm font-semibold text-slate-700";

export function AdminPapers() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Paper>(EMPTY);
  const [progress, setProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try { setPapers((await adminApiRequest("/api/notes-admin-list", {})).notes ?? []); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not load papers"); }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const upload = async (pdf?: File) => {
    if (!pdf) return;
    setProgress(0);
    try {
      const url = await uploadPdfToStorage(pdf, setProgress);
      setForm((f) => ({ ...f, pdfUrl: url, title: f.title || pdf.name.replace(/\.pdf$/i, "") }));
      toast.success("PDF uploaded. Save to publish it.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Upload failed"); }
    setProgress(null);
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApiRequest("/api/notes-admin", { ...form });
      toast.success(form.id ? "Paper updated" : "Paper added");
      setForm(EMPTY);
      await load();
      void refreshPapers();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save the paper"); }
    setSaving(false);
  };
  const remove = async (p: Paper) => {
    if (!window.confirm(`Delete "${p.title}"? Students will no longer see it.`)) return;
    try { await adminApiRequest("/api/notes-admin-delete", { id: p.id }); toast.success("Paper deleted"); await load(); void refreshPapers(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not delete the paper"); }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[360px_1fr]">
      <form onSubmit={(e) => void save(e)} className="space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900">{form.id ? "Edit paper" : "Add a paper"}</h2>
        <input ref={file} type="file" accept="application/pdf" className="hidden" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" onClick={() => file.current?.click()} disabled={progress !== null} className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-brand-300 bg-brand-50 py-5 text-sm font-bold text-brand-700">
          {progress !== null ? <><Loader2 className="h-4 w-4 animate-spin" /> Uploading {Math.round(progress * 100)}%</> : <><FileUp className="h-4 w-4" /> {form.pdfUrl ? "Replace the PDF" : "Upload a PDF (up to 50 MB)"}</>}
        </button>
        <label className={label}>Or paste a PDF link<input value={form.pdfUrl} onChange={(e) => setForm({ ...form, pdfUrl: e.target.value })} placeholder="https://…" className={field} /></label>
        <label className={label}>Title<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="CEE 2081 question paper" className={field} /></label>
        <label className={label}>Label<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={field} /></label>
        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.status === "published"} onChange={(e) => setForm({ ...form, status: e.target.checked ? "published" : "draft" })} className="h-4 w-4 accent-brand-700" /> Show to students</label>
        <div className="flex gap-2">
          <button disabled={saving || progress !== null || !form.title.trim() || !form.pdfUrl.trim()} className="flex-1 rounded-xl bg-brand-700 py-3 text-sm font-bold text-white disabled:opacity-40">{saving ? "Saving…" : "Save paper"}</button>
          {form.id && <button type="button" onClick={() => setForm(EMPTY)} className="rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-700">Cancel</button>}
        </div>
      </form>
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Papers</h2>
        {loading ? <Loader2 className="my-10 h-5 w-5 animate-spin text-slate-400" /> : papers.length === 0 ? <p className="mt-2 text-sm text-slate-500">No papers yet. The first one you save appears here.</p> : (
          <ul className="mt-2 divide-y divide-slate-100">
            {papers.map((p) => (
              <li key={p.id} className="flex items-center gap-2 py-3">
                <span className="min-w-0 flex-1"><span className="block truncate font-bold text-slate-900">{p.title}</span><span className="block text-sm text-slate-500">{p.category}{p.status === "draft" && " · hidden from students"}</span></span>
                <button onClick={() => setForm(p)} aria-label={`Edit ${p.title}`} className="grid h-10 w-10 place-items-center rounded-lg text-slate-600 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
                <button onClick={() => void remove(p)} aria-label={`Delete ${p.title}`} className="grid h-10 w-10 place-items-center rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
