import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Ban, Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { btnPrimary, btnSecondary, Confirm, Sheet } from "@/components/cee/ui";
import { apiUrl } from "@/lib/apiClient";
import {
  acceptCommunityRules, blockAuthor, fetchBlocks, REPORT_REASONS, reportContent, unblock,
  type BlockedStudent, type CommunityAuthor, type ReportReason,
} from "@/lib/community";

/* Reporting, blocking and the community rules. Google Play asks for all three in apps where people post. */

export type SafetyTarget = { postId?: string; commentId?: string; author: CommunityAuthor };
type Safety = {
  report: (target: SafetyTarget) => void;
  block: (target: SafetyTarget) => void;
  /** Resolves to true once the student has accepted the rules; asks them the first time. */
  acceptRules: () => Promise<boolean>;
};
const SafetyContext = createContext<Safety | null>(null);
export const useSafety = () => {
  const safety = useContext(SafetyContext);
  if (!safety) throw new Error("useSafety needs SafetyProvider");
  return safety;
};

export function SafetyProvider({ uid, accepted, onAccepted, onChanged, children }: {
  uid: string; accepted: boolean; onAccepted: () => void; onChanged: () => void; children: ReactNode;
}) {
  const [reporting, setReporting] = useState<SafetyTarget | null>(null);
  const [blocking, setBlocking] = useState<SafetyTarget | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const answer = useRef<((ok: boolean) => void) | null>(null);

  const acceptRules = useCallback(() => {
    if (accepted) return Promise.resolve(true);
    setRulesOpen(true);
    return new Promise<boolean>((resolve) => { answer.current?.(false); answer.current = resolve; });
  }, [accepted]);
  const closeRules = (ok: boolean) => { setRulesOpen(false); answer.current?.(ok); answer.current = null; };

  const confirmBlock = async () => {
    const target = blocking;
    setBlocking(null);
    if (!target) return;
    try { await blockAuthor(uid, target); toast.success("Blocked. You won't see their posts."); onChanged(); } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <SafetyContext.Provider value={{ report: setReporting, block: setBlocking, acceptRules }}>
      {children}
      <Sheet open={Boolean(reporting)} onClose={() => setReporting(null)} title={reporting?.commentId ? "Report comment" : "Report post"}>
        {reporting && <ReportForm uid={uid} target={reporting} onSent={() => { setReporting(null); onChanged(); }} />}
      </Sheet>
      <Confirm open={Boolean(blocking)} danger cancel="Cancel" ok="Block"
        title={blocking?.author.isAnonymous ? "Block this anonymous student?" : `Block ${blocking?.author.name ?? ""}?`}
        body={blocking?.author.isAnonymous
          ? "You won't see their anonymous posts and comments. They aren't told, and you won't find out who they are."
          : "You won't see their posts and comments. They aren't told. You can undo this in your profile."}
        onCancel={() => setBlocking(null)} onOk={() => void confirmBlock()} />
      <Sheet open={rulesOpen} onClose={() => closeRules(false)} title="Community rules">
        <Rules uid={uid} onDone={() => { onAccepted(); closeRules(true); }} />
      </Sheet>
    </SafetyContext.Provider>
  );
}

function ReportForm({ uid, target, onSent }: { uid: string; target: SafetyTarget; onSent: () => void }) {
  const [reason, setReason] = useState<ReportReason | "">("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async () => {
    if (!reason) return;
    setBusy(true);
    setError("");
    try {
      await reportContent(uid, target, reason, details.trim());
      toast.success("Report sent. We've hidden this for you.");
      onSent();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <fieldset>
        <legend className="text-sm text-slate-500">What's wrong with it? They won't know who reported them.</legend>
        <div className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200">
          {Object.entries(REPORT_REASONS).map(([key, label]) => (
            <label key={key} className="flex min-h-12 cursor-pointer items-center gap-3 px-4 text-[15px] text-slate-800">
              <input type="radio" name="reason" checked={reason === key} onChange={() => setReason(key as ReportReason)} className="h-4 w-4 accent-brand-700" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="mt-4 block text-sm font-semibold text-slate-700">Anything else? <span className="font-normal text-slate-400">Optional</span>
        <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} rows={2} className="mt-1.5 block w-full rounded-xl border border-slate-300 p-3 text-[15px] font-normal text-slate-900" />
      </label>
      {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
      <button disabled={!reason || busy} className={`${btnPrimary} mt-4 w-full disabled:opacity-50`}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flag className="h-4 w-4" />} Send report
      </button>
    </form>
  );
}

function Rules({ uid, onDone }: { uid: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const accept = async () => {
    setBusy(true);
    setError("");
    try { await acceptCommunityRules(uid); onDone(); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <div>
      <p className="text-[15px] text-slate-600">Please agree to these before you post or comment.</p>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-slate-700">
        <li>No bullying, threats, hate or harassment.</li>
        <li>No sexual or violent content.</li>
        <li>No spam, scams or false exam news.</li>
        <li>Don't share anyone's private information or photos.</li>
        <li>Don't share leaked papers or material you have no right to share.</li>
      </ul>
      <p className="mt-3 text-sm text-slate-500">We remove posts and accounts that break the rules. Use the menu on any post to report it. Full <a href={apiUrl("/terms.txt")} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">Terms</a>.</p>
      {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
      <button onClick={() => void accept()} disabled={busy} className={`${btnPrimary} mt-5 w-full`}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} I agree</button>
    </div>
  );
}

/** Profile → Blocked students. */
export function BlockedStudents({ uid }: { uid: string }) {
  const [list, setList] = useState<BlockedStudent[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetchBlocks(uid).then((data) => { if (active) setList(data.blocks); }).catch((e: Error) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [uid]);
  const remove = async (id: string) => {
    try { await unblock(uid, id); setList((l) => l?.filter((b) => b.id !== id) ?? null); toast.success("Unblocked"); } catch (e) { toast.error((e as Error).message); }
  };
  if (error) return <p role="alert" className="text-sm text-rose-600">{error}</p>;
  if (!list) return <Loader2 className="mx-auto my-6 h-5 w-5 animate-spin text-slate-400" />;
  if (!list.length) return <p className="pb-2 text-[15px] text-slate-500">You haven't blocked anyone. To block someone, open the menu on their post in Community.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {list.map((b) => (
        <li key={b.id} className="flex items-center gap-3 py-2.5">
          <Ban className="h-4 w-4 shrink-0 text-slate-400" />
          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-slate-800">{b.name}</span>
          <button onClick={() => void remove(b.id)} className={`${btnSecondary} px-3.5 py-2`}>Unblock</button>
        </li>
      ))}
    </ul>
  );
}
