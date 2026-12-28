import { lazy, Suspense, useCallback, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { fetchPdfBlob } from "@/lib/pdfSource";
import { getOfflinePdf, saveOfflinePdf, type OfflinePdf } from "@/lib/offlinePdfs";
import type { PdfViewerProps } from "./PdfViewer";

const loadViewer = () => import("./PdfViewer");

/** While online, fetch the reader (and its worker) so saved PDFs open with no internet later. */
export function prefetchPdfReader() {
  void loadViewer().then((m) => m.warmPdfWorker()).catch(() => {});
}
const PdfViewer = lazy(loadViewer);

export interface PdfItem {
  id: string;
  title: string;
  url: string;
  category?: string;
  thumbnailUrl?: string;
}

/** Downloads a PDF and keeps it on the device for offline reading. */
export async function savePdfOffline(item: PdfItem, onProgress?: (f: number) => void): Promise<OfflinePdf> {
  // Also fetch the reader itself, so it's cached for offline use.
  prefetchPdfReader();
  const blob = await fetchPdfBlob(item.url, onProgress);
  return saveOfflinePdf({ id: item.id, title: item.title, category: item.category, thumbnailUrl: item.thumbnailUrl, sourceUrl: item.url }, blob);
}

/** Opens PDFs in the in-app reader: the offline copy if there is one, otherwise from the internet. */
export function usePdfReader() {
  const [viewer, setViewer] = useState<Omit<PdfViewerProps, "onClose"> | null>(null);

  const open = useCallback(async (item: PdfItem, opts: { allowSave?: boolean } = {}) => {
    // If offline storage can't be read (private mode, storage blocked), just use the internet copy.
    const offline = await getOfflinePdf(item.id).catch(() => null);
    if (!offline && !item.url) {
      toast.info("No PDF attached to this note yet.");
      return;
    }
    const state = { saved: Boolean(offline) };
    const props: Omit<PdfViewerProps, "onClose"> = {
      title: item.title,
      offlineCopy: Boolean(offline),
      savedOffline: Boolean(offline),
      load: offline ? async () => offline.blob : (onProgress) => fetchPdfBlob(item.url, onProgress),
    };
    if (opts.allowSave !== false && item.url) {
      props.onSaveOffline = async () => {
        if (state.saved) return;
        try {
          await savePdfOffline(item);
          state.saved = true;
          setViewer((v) => (v ? { ...v, savedOffline: true } : v));
          toast.success("Saved for offline reading");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not save offline");
        }
      };
    }
    setViewer(props);
  }, []);

  const element = viewer ? (
    <Suspense fallback={<div className="fixed inset-0 z-[90] grid place-items-center bg-slate-800 text-white"><Loader2 className="h-8 w-8 animate-spin" /></div>}>
      <PdfViewer {...viewer} onClose={() => setViewer(null)} />
    </Suspense>
  ) : null;

  return { open, element };
}
