import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Ban, Camera, Download, FileText, HelpCircle, KeyRound, Loader2, LogOut, Pencil, ShieldCheck, Trash2, UserX } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { BlockedStudents } from "@/components/community/Safety";
import { SignInPrompt } from "@/components/SignInPrompt";
import { Avatar, btnPrimary, btnSecondary, card, Confirm, List, Row, Sheet } from "@/components/cee/ui";
import { useAuth } from "@/contexts/AuthContext";
import { useCeeProgress } from "@/lib/ceeProgress";
import { streaks, summary, useCeeStats } from "@/lib/ceeStats";
import { uploadProfilePhoto } from "@/lib/community";
import { apiUrl } from "@/lib/apiClient";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "Profile — CEE Wala Dai" }] }),
  component: ProfilePage,
});

const ico = "h-[18px] w-[18px]";
const field = "mt-1.5 block h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] text-slate-900";

function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState<"edit" | "password" | "blocked" | null>(null);
  const [leaving, setLeaving] = useState(false);

  return (
    <AppShell>
      <div className="space-y-6">
        {user ? <Identity onEdit={() => setSheet("edit")} /> : (
          <SignInPrompt title="You're practising as a guest" text="Your progress is only on this device. Create an account to join the leaderboard and community. Your guest progress moves into it." />
        )}
        <Numbers />
        <List>
          <Row tint="brand" icon={<Download className={ico} />} title="Downloads" meta="PDFs saved on this device" onClick={() => navigate({ to: "/downloads" })} />
          <Row tint="brand" icon={<HelpCircle className={ico} />} title="Help" meta="WhatsApp, email and study group" onClick={() => navigate({ to: "/", search: { tab: "contact" } })} />
          {user && <Row tint="brand" icon={<KeyRound className={ico} />} title="Change password" onClick={() => setSheet("password")} />}
          {user && <Row tint="brand" icon={<Ban className={ico} />} title="Blocked students" onClick={() => setSheet("blocked")} />}
          <Row tint="brand" icon={<ShieldCheck className={ico} />} title="Privacy policy" href={apiUrl("/privacy.txt")} />
          <Row tint="brand" icon={<FileText className={ico} />} title="Terms" href={apiUrl("/terms.txt")} />
          {user && <Row tint="rose" icon={<LogOut className={ico} />} title="Log out" onClick={() => setLeaving(true)} />}
          {user && <Row tint="rose" icon={<UserX className={ico} />} title="Delete account" onClick={() => navigate({ to: "/delete-account" })} />}
        </List>
      </div>

      {user && <EditSheet key={`${sheet}-edit`} open={sheet === "edit"} onClose={() => setSheet(null)} />}
      {user && <PasswordSheet key={`${sheet}-password`} open={sheet === "password"} onClose={() => setSheet(null)} />}
      {user && <Sheet open={sheet === "blocked"} onClose={() => setSheet(null)} title="Blocked students"><BlockedStudents uid={user.id} /></Sheet>}
      <Confirm open={leaving} title="Log out?" body="Your test history stays on this device for when you sign in again." cancel="Stay" ok="Log out"
        onCancel={() => setLeaving(false)} onOk={() => { logout(); void navigate({ to: "/login", replace: true }); }} />
    </AppShell>
  );
}

function Identity({ onEdit }: { onEdit: () => void }) {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className={`${card} flex items-center gap-4 p-5`}>
      <Avatar name={user.fullName} src={user.avatar} size={68} />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-extrabold text-slate-900">{user.fullName}</h1>
        <p className="truncate text-sm text-slate-500">{user.email || user.phone}</p>
      </div>
      <button onClick={onEdit} aria-label="Edit name and photo" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700 hover:bg-brand-100"><Pencil className="h-4 w-4" /></button>
    </div>
  );
}

function Numbers() {
  const { user } = useAuth();
  const uid = user?.id ?? "guest";
  const stats = useCeeStats(uid);
  const wins = useCeeProgress(uid).wins;
  const s = summary(stats);
  const items = [
    { label: "Solved", value: s.solved },
    { label: "Accuracy", value: `${s.accuracy}%` },
    { label: "Best streak", value: streaks(stats).best },
    { label: "Battles won", value: wins },
  ];
  return (
    <dl className={`${card} grid grid-cols-4 divide-x divide-slate-100 py-4 text-center`}>
      {items.map((i) => (
        <div key={i.label} className="flex flex-col-reverse px-1">
          <dt className="text-xs text-slate-500">{i.label}</dt>
          <dd className="text-xl font-extrabold tabular-nums text-slate-900">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function EditSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user?.fullName ?? "");
  const [busy, setBusy] = useState<"" | "photo" | "name">("");
  const input = useRef<HTMLInputElement>(null);
  if (!user) return null;

  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy("photo");
    try {
      const saved = await updateProfile({ avatar: await uploadProfilePhoto(user.id, file) });
      if (saved.success) toast.success("Photo updated"); else toast.error(saved.message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Photo couldn't be uploaded");
    }
    setBusy("");
  };
  const removePhoto = async () => {
    setBusy("photo");
    const saved = await updateProfile({ avatar: null });
    if (saved.success) toast.success("Photo removed"); else toast.error(saved.message);
    setBusy("");
  };
  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { toast.error("Enter your name"); return; }
    setBusy("name");
    const saved = await updateProfile({ fullName: name.trim() });
    setBusy("");
    if (saved.success) { toast.success("Name updated"); onClose(); } else toast.error(saved.message);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Edit profile">
      <div className="flex items-center gap-4">
        <Avatar name={user.fullName} src={user.avatar} size={64} />
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => void pickPhoto(e)} />
        <button onClick={() => input.current?.click()} disabled={Boolean(busy)} className={`${btnSecondary} px-3.5 py-2.5`}>
          {busy === "photo" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} {user.avatar ? "Change photo" : "Add photo"}
        </button>
        {user.avatar && <button onClick={() => void removePhoto()} disabled={Boolean(busy)} aria-label="Remove photo" className="grid h-11 w-11 place-items-center rounded-xl text-rose-600 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>}
      </div>
      <form onSubmit={(e) => void saveName(e)} className="mt-5">
        <label className="text-sm font-semibold text-slate-700">Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" className={field} />
        </label>
        <button disabled={Boolean(busy)} className={`${btnPrimary} mt-4 w-full`}>{busy === "name" ? "Saving…" : "Save name"}</button>
      </form>
    </Sheet>
  );
}

function PasswordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, changePassword } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await changePassword(current, next);
      if (result.success) { toast.success(result.message); onClose(); } else setError(result.message);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Change password">
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <label className="block text-sm font-semibold text-slate-700">Current password
          <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" className={field} />
        </label>
        <label className="block text-sm font-semibold text-slate-700">New password
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" className={field} />
        </label>
        <p className="text-[13px] text-slate-500">At least 6 characters. {user?.email ? <>Signed up with Google or Facebook? You can <Link to="/forgot-password" className="font-semibold text-brand-700">set a password by email</Link>.</> : "You sign in with TikTok or Facebook, so you don't need a password."}</p>
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <button disabled={busy || !current || !next} className={`${btnPrimary} w-full`}>{busy ? "Saving…" : "Change password"}</button>
      </form>
    </Sheet>
  );
}
