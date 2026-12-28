import { Link, useRouterState } from "@tanstack/react-router";
import { WifiOff } from "lucide-react";
import { useEffect } from "react";
import { listOfflinePdfs, useOnline } from "@/lib/offlinePdfs";
import { prefetchPdfReader } from "@/components/pdf/usePdfReader";

/** Small bar shown while offline, pointing to the PDFs saved on the device. */
export function OfflineBanner() {
  const online = useOnline();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // If the user has saved PDFs, keep the reader cached for offline use (after each app update too).
  useEffect(() => {
    if (!online) return;
    const timer = window.setTimeout(() => {
      void listOfflinePdfs().then((items) => { if (items.length) prefetchPdfReader(); });
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [online]);
  if (online || pathname === "/downloads" || pathname.startsWith("/admin")) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-[80] flex justify-center px-3" style={{ paddingTop: "max(6px, env(safe-area-inset-top))" }}>
      <Link to={"/downloads" as never} className="flex items-center gap-2 rounded-full bg-slate-900/90 px-4 py-2 text-xs font-bold text-white shadow-lg backdrop-blur">
        <WifiOff className="h-3.5 w-3.5" /> You're offline — open Downloads
      </Link>
    </div>
  );
}
