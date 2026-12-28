import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Facebook, Link2, MessageCircle, MessagesSquare, Phone, Send, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { useBackHandler } from "@/components/BackButtonManager";
import {
  PLAY_STORE_URL, SHARE_TARGETS, copyShareLink, isPhone, openShareTarget, openSystemShare, type ShareTargetId,
} from "@/lib/shareApp";

const ICONS: Record<ShareTargetId, typeof Send> = {
  whatsapp: MessageCircle, messenger: MessagesSquare, facebook: Facebook, telegram: Send, viber: Phone,
};

/**
 * "Share app" icon button. Opens the phone's own share sheet (WhatsApp, Messenger, …) when there is
 * one; otherwise our own sheet with WhatsApp first, other apps, and Copy link.
 */
export function ShareAppButton({ className = "" }: { className?: string }) {
  const [sheet, setSheet] = useState(false);

  const share = async () => {
    if ((await openSystemShare()) === "unavailable") setSheet(true);
  };

  return (
    <>
      <button type="button" onClick={() => void share()} aria-label="Share app" title="Share app" className={className}>
        <Share2 className="h-[18px] w-[18px]" />
      </button>
      {sheet && <ShareSheet onClose={() => setSheet(false)} />}
    </>
  );
}

function ShareSheet({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  useBackHandler(true, onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const targets = SHARE_TARGETS.filter((t) => !t.phoneOnly || isPhone());

  const copy = async () => {
    if (await copyShareLink()) {
      setCopied(true);
      toast.success("Link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      toast.error("Couldn't copy — press and hold the link to copy it");
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Share CEE Wala Dai"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl bg-white px-5 pt-3 shadow-2xl sm:rounded-3xl sm:pt-5"
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-extrabold text-slate-900">Share CEE Wala Dai</h2>
            <p className="text-[12.5px] text-slate-500">साथीहरूलाई पनि एप पठाउनुहोस्</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-y-4">
          {targets.map((t) => {
            const Icon = ICONS[t.id];
            return (
              <button key={t.id} type="button" onClick={() => { openShareTarget(t.url()); onClose(); }} className="flex flex-col items-center gap-1.5">
                <span className="grid h-14 w-14 place-items-center rounded-full text-white shadow-sm" style={{ background: t.color }}>
                  <Icon className="h-6 w-6" />
                </span>
                <span className="text-[11.5px] font-semibold text-slate-700">{t.label}</span>
              </button>
            );
          })}
          <button type="button" onClick={() => void copy()} className="flex flex-col items-center gap-1.5">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-slate-100 text-slate-700 shadow-sm">
              {copied ? <Check className="h-6 w-6 text-emerald-600" /> : <Link2 className="h-6 w-6" />}
            </span>
            <span className="text-[11.5px] font-semibold text-slate-700">{copied ? "Copied" : "Copy link"}</span>
          </button>
        </div>

        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-1.5">
          <span className="min-w-0 flex-1 select-all truncate text-[12.5px] text-slate-600">{PLAY_STORE_URL}</span>
          <button type="button" onClick={() => void copy()} className="shrink-0 rounded-xl bg-brand-700 px-3 py-1.5 text-[12px] font-bold text-white">
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
