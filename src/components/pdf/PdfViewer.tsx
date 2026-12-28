import { useEffect, useRef, useState } from "react";
// Legacy build: also runs on older Android WebViews (the modern build needs very new JS features).
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

// Fonts, character maps and image decoders shipped in public/pdfjs. Without them, PDFs that
// use built-in fonts lose their text and scanned pages (JPEG2000/JBIG2) come out blank.
const assetBase = typeof window === "undefined" ? "/pdfjs/" : new URL(`${import.meta.env.BASE_URL}pdfjs/`, window.location.href).href;
const PDF_ASSETS = {
  cMapUrl: `${assetBase}cmaps/`,
  cMapPacked: true,
  standardFontDataUrl: `${assetBase}standard_fonts/`,
  wasmUrl: `${assetBase}wasm/`,
};
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, Loader2, Minus, Plus, RotateCcw, WifiOff } from "lucide-react";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfViewerProps {
  title: string;
  /** Returns the PDF bytes (from offline storage or the internet). */
  load: (onProgress: (fraction: number) => void) => Promise<Blob>;
  onClose: () => void;
  /** Shows a "Save offline" button when provided. */
  onSaveOffline?: () => Promise<void>;
  savedOffline?: boolean;
  offlineCopy?: boolean;
}

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 3;

/** Full-screen in-app PDF reader built on pdf.js (works the same in the browser and the Android app). */
export default function PdfViewer({ title, load, onClose, onSaveOffline, savedOffline, offlineCopy }: PdfViewerProps) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [progress, setProgress] = useState(-1);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);
  const [current, setCurrent] = useState(1);
  const [baseSize, setBaseSize] = useState<{ w: number; h: number } | null>(null);
  const [width, setWidth] = useState(0);
  const [saving, setSaving] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);

  // Load the document.
  useEffect(() => {
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;
    setError(""); setDoc(null); setProgress(-1);
    (async () => {
      try {
        const blob = await load((f) => !cancelled && setProgress(f));
        const data = new Uint8Array(await blob.arrayBuffer());
        loaded = await pdfjs.getDocument({ data, ...PDF_ASSETS }).promise;
        if (cancelled) { void loaded.destroy(); return; }
        const first = await loaded.getPage(1);
        const vp = first.getViewport({ scale: 1 });
        setBaseSize({ w: vp.width, h: vp.height });
        setDoc(loaded);
      } catch (e) {
        if (cancelled) return;
        const name = (e as { name?: string })?.name;
        setError(
          name === "InvalidPDFException" ? "This file is damaged or is not a PDF."
          : name === "PasswordException" ? "This PDF is password protected."
          : e instanceof Error ? e.message : "Could not open this PDF",
        );
      }
    })();
    return () => { cancelled = true; void loaded?.destroy(); };
  }, [load, attempt]);

  // Track the reading width (pages fit the screen width at 100%).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let frame = 0;
    // Whole pixels only, and at most once per frame, so pages aren't re-drawn for tiny changes.
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setWidth((w) => {
        const next = Math.floor(Math.min(el.clientWidth - 16, 1000));
        return Math.abs(next - w) >= 2 ? next : w;
      }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { cancelAnimationFrame(frame); ro.disconnect(); };
  }, []);

  // Close with the Android back button / browser back (one history entry for the viewer).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    history.pushState({ ...(history.state || {}), pdfViewer: true }, "");
    const onPop = () => onCloseRef.current();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const close = () => { if (history.state?.pdfViewer) history.back(); else onClose(); };

  const pageWidth = Math.max(200, width * zoom);
  const pageHeight = baseSize ? (pageWidth * baseSize.h) / baseSize.w : pageWidth * 1.414;

  const save = async () => {
    if (!onSaveOffline || saving) return;
    setSaving(true);
    try { await onSaveOffline(); } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-slate-800">
      {/* Top bar */}
      <div className="flex items-center gap-2 bg-slate-900 px-2 py-2 text-white shadow-lg" style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}>
        <button onClick={close} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{title}</p>
          <p className="flex items-center gap-1 text-[11px] text-white/60">
            {doc ? `Page ${current} of ${doc.numPages}` : "Loading…"}
            {offlineCopy && <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 px-1.5 text-emerald-300"><WifiOff className="h-3 w-3" /> offline copy</span>}
          </p>
        </div>
        <button onClick={() => setZoom((z) => Math.max(MIN_ZOOM, +(z - 0.2).toFixed(2)))} aria-label="Zoom out" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"><Minus className="h-4 w-4" /></button>
        <button onClick={() => setZoom(1)} className="min-w-[46px] rounded-full px-1 text-xs font-bold hover:bg-white/10">{Math.round(zoom * 100)}%</button>
        <button onClick={() => setZoom((z) => Math.min(MAX_ZOOM, +(z + 0.2).toFixed(2)))} aria-label="Zoom in" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"><Plus className="h-4 w-4" /></button>
        {onSaveOffline && (
          <button onClick={save} disabled={saving || savedOffline} aria-label="Save offline"
            className={`ml-1 flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold ${savedOffline ? "bg-emerald-500/20 text-emerald-300" : "bg-white text-slate-900"}`}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : savedOffline ? <CheckCircle2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            <span className="hidden sm:inline">{savedOffline ? "Saved offline" : "Save offline"}</span>
          </button>
        )}
      </div>

      {/* Pages */}
      <div ref={scrollRef} className="relative flex-1 overflow-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
        {error ? (
          <div className="mx-auto mt-24 max-w-sm px-6 text-center text-white">
            <p className="text-base font-bold">Couldn't open the PDF</p>
            <p className="mt-2 text-sm text-white/70">{error}</p>
            <button onClick={() => setAttempt((a) => a + 1)} className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-slate-900"><RotateCcw className="h-4 w-4" /> Try again</button>
          </div>
        ) : !doc ? (
          <div className="mt-32 flex flex-col items-center gap-3 text-white">
            <Loader2 className="h-8 w-8 animate-spin" />
            <p className="text-sm font-semibold">{progress >= 0 ? `Downloading ${Math.round(progress * 100)}%` : "Opening PDF…"}</p>
            {progress >= 0 && <div className="h-1.5 w-48 overflow-hidden rounded-full bg-white/20"><div className="h-full bg-white transition-all" style={{ width: `${progress * 100}%` }} /></div>}
          </div>
        ) : width > 0 ? (
          <div className="flex flex-col items-center gap-3 py-3" style={{ minWidth: pageWidth + 16 }}>
            {Array.from({ length: doc.numPages }, (_, i) => (
              <PdfPage key={i} doc={doc} pageNumber={i + 1} width={pageWidth} estHeight={pageHeight} root={scrollRef} onVisible={setCurrent} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function PdfPage({ doc, pageNumber, width, estHeight, root, onVisible }: {
  doc: PDFDocumentProxy; pageNumber: number; width: number; estHeight: number;
  root: React.RefObject<HTMLDivElement | null>; onVisible: (n: number) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(pageNumber <= 2);
  const [height, setHeight] = useState(estHeight);
  const [rendered, setRendered] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  // Render only pages near the screen; free pages far away (keeps memory low on phones).
  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root: root.current, rootMargin: "1500px 0px" });
    const current = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) onVisible(pageNumber); }, { root: root.current, threshold: 0.5 });
    io.observe(el); current.observe(el);
    return () => { io.disconnect(); current.disconnect(); };
  }, [root, pageNumber, onVisible]);

  useEffect(() => {
    const box = surface.current;
    if (!near) {
      // Free the bitmap of pages far from the screen.
      box?.replaceChildren();
      setRendered(false);
      return;
    }
    let task: RenderTask | null = null;
    let cancelled = false;
    setFailed(false);
    (async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        // A fresh canvas per render: two renders never share a canvas (pdf.js refuses that),
        // and the old picture stays on screen until the new one is ready.
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        canvas.style.display = "block";
        task = page.render({ canvas, viewport, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined });
        await task.promise;
        if (cancelled) return;
        box?.replaceChildren(canvas);
        setHeight(viewport.height);
        setRendered(true);
      } catch (e) {
        if (cancelled || (e as { name?: string })?.name === "RenderingCancelledException") return;
        console.warn(`PDF page ${pageNumber} failed to render`, e);
        setFailed(true);
      }
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [near, doc, pageNumber, width, retry]);

  return (
    <div ref={holder} className="relative bg-white shadow-md" style={{ width, height }}>
      <div ref={surface} />
      {!rendered && !failed && <div className="absolute inset-0 animate-pulse bg-slate-100" aria-hidden="true" />}
      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-50 p-4 text-center">
          <AlertTriangle className="h-6 w-6 text-amber-500" />
          <p className="text-sm font-semibold text-slate-700">Page {pageNumber} couldn't be shown</p>
          <button onClick={() => setRetry((r) => r + 1)} className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white">
            <RotateCcw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}
    </div>
  );
}

/** Downloads the pdf.js worker so it's in the offline cache (called while online). */
export function warmPdfWorker() {
  void fetch(workerUrl).catch(() => {});
}
