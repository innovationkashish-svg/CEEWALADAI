import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, FileText, HardDrive, Loader2, Trash2, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { usePdfReader } from "@/components/pdf/usePdfReader";
import { deleteOfflinePdf, useOfflinePdfs, useOnline, type OfflinePdf } from "@/lib/offlinePdfs";
import { formatBytes } from "@/lib/pdfSource";

export const Route = createFileRoute("/downloads")({
  head: () => ({ meta: [{ title: "Downloads — CEE Wala Dai" }] }),
  component: DownloadsPage,
});

function DownloadsPage() {
  const { items, loaded } = useOfflinePdfs();
  const online = useOnline();
  const navigate = useNavigate();
  const router = useRouter();
  /** To the screen they came from (Profile or Past papers). Opening papers here would loop between the two. */
  const goBack = () => { if (router.history.canGoBack()) router.history.back(); else void navigate({ to: "/profile", replace: true }); };
  const reader = usePdfReader();
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);

  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => setUsage({ used: e.usage || 0, quota: e.quota || 0 })).catch(() => {});
  }, [items.length]);

  const total = items.reduce((sum, i) => sum + i.size, 0);

  const remove = async (item: OfflinePdf) => {
    if (!window.confirm(`Remove "${item.title}" from this device?`)) return;
    await deleteOfflinePdf(item.id);
    toast.success("Removed");
  };

  return (
    <AppShell>
      <div>
        <div className="mb-5 flex items-center gap-3">
          <button onClick={goBack} aria-label="Back" className="grid h-10 w-10 place-items-center rounded-full border border-border/60 bg-card shadow-sm"><ArrowLeft className="h-4 w-4" /></button>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-extrabold text-foreground md:text-2xl">Downloads</h1>
            <p className="text-xs text-muted-foreground">PDFs saved on this device. They open without internet.</p>
          </div>
        </div>

        {!online && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            <WifiOff className="h-4 w-4 shrink-0" /> You're offline. Your downloaded PDFs still open.
          </div>
        )}

        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600"><HardDrive className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-foreground">{items.length} PDF{items.length === 1 ? "" : "s"} · {formatBytes(total || 0)}</p>
            {usage && usage.quota > 0 && <p className="text-xs text-muted-foreground">Free space for the app: about {formatBytes(Math.max(usage.quota - usage.used, 0))}</p>}
          </div>
        </div>

        {!loaded ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
            <FileText className="mx-auto h-10 w-10 text-muted-foreground/50" />
            <p className="mt-3 text-sm font-bold text-foreground">No downloads yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Open a paper and tap “Download offline” to read it without internet.</p>
            {online && <Link to="/" search={{ view: "papers" }} replace className="mt-4 inline-block rounded-2xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white">Browse past papers</Link>}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {items.map((item) => (
              <motion.div key={item.id} layout className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card p-3 shadow-sm">
                <button onClick={() => void reader.open({ id: item.id, title: item.title, url: item.sourceUrl, category: item.category }, { allowSave: false })}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className="grid h-14 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-red-50 text-red-500">
                    {item.thumbnailUrl && online ? <img src={item.thumbnailUrl} alt="" className="h-full w-full object-cover" /> : <FileText className="h-6 w-6" />}
                  </span>
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm font-bold text-foreground">{item.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {[item.category, formatBytes(item.size), new Date(item.savedAt).toLocaleDateString()].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
                <button onClick={() => void remove(item)} aria-label="Remove" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600"><Trash2 className="h-4 w-4" /></button>
              </motion.div>
            ))}
          </div>
        )}
      </div>
      {reader.element}
    </AppShell>
  );
}
