import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Bell, ChevronRight, Crown, Info, Trophy, X } from "lucide-react";
import { ShareAppButton } from "@/components/ShareAppButton";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications } from "@/contexts/NotificationContext";
import { NotificationDropdown } from "@/components/NotificationDropdown";
import { fetchLeaderboard, type Leader, type Leaderboard as LeaderboardData } from "@/lib/ceeStats";
import { useBackHandler } from "@/components/BackButtonManager";
import { useOnRefresh } from "@/lib/refresh";

export type CeeTab = "home" | "tests" | "performance" | "contact";
export interface CeeSearch {
  tab?: CeeTab;
  view?: "institutes" | "papers" | "subjects" | "subject" | "module" | "bookmarks" | "streak" | "history" | "leaders";
  /** For view "subject" / "module": which subject, and which module inside it. */
  subject?: string;
  module?: string;
  test?: string;
  play?: 1;
  result?: string;
}

export const TABS: CeeTab[] = ["home", "tests", "performance", "contact"];

/** Navigate inside the CEE app. */
export function useCeeNav() {
  const navigate = useNavigate();
  const router = useRouter();
  const go = (search: CeeSearch, replace = false) => navigate({ to: "/", search: search as never, replace });
  const back = (fallback: CeeSearch) => {
    if (router.history.canGoBack()) router.history.back();
    else go(fallback, true);
  };
  return { go, back };
}

/* ── design tokens: violet brand, lavender-white page, white cards ── */
export const BRAND = "#6D28D9";
export const card = "rounded-[20px] bg-white shadow-[0_1px_2px_rgba(46,16,101,0.06),0_4px_16px_rgba(46,16,101,0.05)]";
export const btnPrimary = "inline-flex items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-sm font-bold text-white shadow-sm shadow-brand-700/25 transition hover:bg-brand-800 active:scale-[0.99] disabled:opacity-40";
/** Rounded action label at the right of a home card. */
export const pill = "shrink-0 rounded-full bg-brand-700 px-5 py-2.5 text-sm font-bold text-white";
export const btnSecondary = "inline-flex items-center justify-center gap-2 rounded-xl border border-brand-200 bg-white px-5 py-3 text-sm font-bold text-brand-700 transition hover:bg-brand-50 disabled:opacity-40";

/** Soft icon-chip colours. */
export const TINT = {
  brand: "bg-brand-100 text-brand-700",
  emerald: "bg-emerald-100 text-emerald-700",
  amber: "bg-amber-100 text-amber-700",
  sky: "bg-sky-100 text-sky-700",
  rose: "bg-rose-100 text-rose-700",
  orange: "bg-orange-100 text-orange-700",
  slate: "bg-slate-100 text-slate-600",
} as const;
export type Tint = keyof typeof TINT;

export const SUBJECT_TINT: Record<string, Tint> = { Physics: "sky", Chemistry: "orange", Biology: "emerald", MAT: "rose" };

/* ── header ── */

export function CeeHeader() {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);
  const iconBtn = "relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700 hover:bg-brand-100";

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 border-b border-brand-100 bg-white/95 backdrop-blur-xl md:left-[232px]" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2.5 px-4 md:max-w-4xl md:px-8">
          <Link to="/profile" aria-label="Profile" className="flex min-w-0 flex-1 items-center gap-3 md:hidden">
            <Avatar name={user?.fullName || "Guest"} src={user?.avatar} size={38} className="ring-2 ring-brand-200" />
            <span className="min-w-0 leading-tight">
              <span className="block text-[11px] font-medium text-slate-500">Preparing for</span>
              <span className="block truncate text-[15px] font-bold text-slate-900">CEE · <span className="text-brand-700">Medical Entrance</span></span>
            </span>
          </Link>
          <p className="mr-auto hidden text-[15px] font-bold text-slate-900 md:block"><span className="font-medium text-slate-500">Preparing for</span> CEE · <span className="text-brand-700">Medical Entrance</span></p>
          <ShareAppButton className={iconBtn} />
          <button onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }} aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"} className={iconBtn}>
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && <span className="absolute right-0 top-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">{unreadCount > 9 ? "9+" : unreadCount}</span>}
          </button>
        </div>
      </header>
      <NotificationDropdown open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/* ── page building blocks ── */

export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function BackBar({ title, subtitle, onBack, right }: { title: string; subtitle?: string; onBack: () => void; right?: ReactNode }) {
  return (
    <div className="mb-6">
      <button onClick={onBack} className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-brand-700 shadow-sm hover:bg-brand-50">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>
      <PageTitle title={title} subtitle={subtitle} right={right} />
    </div>
  );
}

export function Section({ title, action, children, className = "" }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[18px] font-extrabold tracking-tight text-slate-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export const linkBtn = "text-[13px] font-bold text-brand-700 hover:text-brand-800";

/** A tappable list row with a soft coloured icon chip. */
export function Row({ icon, image, tint = "slate", title, meta, right, onClick, href }: { icon?: ReactNode; image?: ReactNode; tint?: Tint; title: ReactNode; meta?: ReactNode; right?: ReactNode; onClick?: () => void; href?: string }) {
  const inner = (
    <>
      {image}
      {!image && icon && <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${TINT[tint]}`}>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold text-slate-900">{title}</span>
        {meta && <span className="block truncate text-[13px] text-slate-500">{meta}</span>}
      </span>
      {right ?? <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" />}
    </>
  );
  const cls = "flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-brand-50/50";
  return href
    ? <a href={href} target="_blank" rel="noreferrer" className={cls}>{inner}</a>
    : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

export function List({ children }: { children: ReactNode }) {
  return <div className={`${card} divide-y divide-slate-100 overflow-hidden`}>{children}</div>;
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className={`${card} flex flex-col items-center px-6 py-10 text-center`}>
      <p className="text-[15px] font-bold text-slate-900">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Chips<T extends string>({ value, options, onChange }: { value: T; options: T[]; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
      {options.map((o) => (
        <button key={o} onClick={() => onChange(o)} className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-bold transition ${value === o ? "bg-brand-700 text-white" : "bg-white text-slate-600 shadow-sm hover:text-brand-700"}`}>{o}</button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-xl bg-brand-50 p-0.5">
      {options.map((o) => (
        <button key={o.id} onClick={() => onChange(o.id)} className={`rounded-[10px] px-3 py-1.5 text-[13px] font-bold transition ${value === o.id ? "bg-brand-700 text-white shadow-sm" : "text-brand-700/70 hover:text-brand-800"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const AVATAR_TONES = ["bg-brand-100 text-brand-700", "bg-emerald-100 text-emerald-700", "bg-amber-100 text-amber-700", "bg-sky-100 text-sky-700", "bg-rose-100 text-rose-700", "bg-orange-100 text-orange-700"];
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

export function Avatar({ name, src, size = 36, className = "" }: { name: string; src?: string | null; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  const tone = AVATAR_TONES[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_TONES.length];
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full font-bold ${tone} ${className}`} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {src && !broken ? <img src={src} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} /> : initials(name)}
    </span>
  );
}

/* ── leaderboard: podium with coloured pedestals for the top 3, list for the rest ── */

export function useLeaderboard(range: "week" | "all", limit: number) {
  const { user } = useAuth();
  const [state, setState] = useState<{ data: LeaderboardData | null; error: boolean; loading: boolean }>({ data: null, error: false, loading: true });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    fetchLeaderboard(user?.id ?? "guest", range, limit)
      .then((data) => alive && setState({ data, error: false, loading: false }))
      .catch(() => alive && setState({ data: null, error: true, loading: false }));
    return () => { alive = false; };
  }, [user?.id, range, limit]);
  // Pull to refresh: a failed reload keeps the board that is already showing.
  useOnRefresh(() => fetchLeaderboard(user?.id ?? "guest", range, limit).then((data) => setState({ data, error: false, loading: false })));
  return state;
}

const PODIUM = {
  1: { h: "h-[84px]", bg: "from-amber-200 to-amber-50", num: "text-amber-600", ring: "#FBBF24", size: 64 },
  2: { h: "h-[60px]", bg: "from-slate-200 to-slate-50", num: "text-slate-500", ring: "#CBD5E1", size: 52 },
  3: { h: "h-[44px]", bg: "from-orange-200 to-orange-50", num: "text-orange-600", ring: "#FDBA74", size: 52 },
} as const;

function PodiumSpot({ leader, place }: { leader?: Leader; place: 1 | 2 | 3 }) {
  const p = PODIUM[place];
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center">
      <div className="relative">
        {place === 1 && <Crown className="absolute -top-5 left-1/2 h-5 w-5 -translate-x-1/2 text-amber-400 drop-shadow-sm" fill="currentColor" />}
        {place === 1 && leader && <span className="absolute inset-0 -m-1.5 rounded-full bg-amber-300/40 blur-md" />}
        {leader
          ? <span className="relative block rounded-full p-[3px]" style={{ background: p.ring }}><Avatar name={leader.name} src={leader.avatar} size={p.size} className="ring-2 ring-white" /></span>
          : <span className="relative block rounded-full border-2 border-dashed border-brand-200 bg-white/60" style={{ width: p.size + 6, height: p.size + 6 }} />}
      </div>
      <p className="mt-2 w-full truncate px-1 text-center text-[13px] font-bold text-slate-900">{leader ? (leader.isMe ? "You" : leader.name.split(" ")[0]) : "Open spot"}</p>
      <p className="text-[11px] text-slate-500">{leader ? `${leader.tests} test${leader.tests === 1 ? "" : "s"}` : "Be here"}</p>
      <div className={`mt-2 flex w-full flex-col items-center rounded-t-2xl bg-gradient-to-b pt-1.5 ${p.h} ${p.bg}`}>
        <span className={`text-xl font-black leading-none ${p.num}`}>{place}</span>
        {leader && <span className="mt-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-extrabold text-brand-700">{leader.points}</span>}
      </div>
    </div>
  );
}

function LeaderLine({ leader: l, top }: { leader: Leader; top: number }) {
  const pct = top ? Math.max(6, Math.round((l.points / top) * 100)) : 0;
  return (
    <div className={`flex items-center gap-3 px-4 py-3 ${l.isMe ? "bg-brand-50" : ""}`}>
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold tabular-nums ${l.isMe ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-500"}`}>{l.rank || "–"}</span>
      <Avatar name={l.name} src={l.avatar} size={38} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold text-slate-900">{l.isMe ? "You" : l.name}</span>
        <span className="mt-1 flex items-center gap-2">
          <span className="h-1.5 w-full max-w-[120px] overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-brand-400" style={{ width: `${pct}%` }} /></span>
          <span className="shrink-0 text-[11px] text-slate-400">{l.tests} test{l.tests === 1 ? "" : "s"}</span>
        </span>
      </span>
      <span className="text-right leading-tight">
        <span className="block text-[15px] font-extrabold tabular-nums text-slate-900">{l.points}</span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">pts</span>
      </span>
    </div>
  );
}

/** Your position: rank, points and how far the next rank is. */
function MyRank({ leaders, me, name, avatar }: { leaders: Leader[]; me: LeaderboardData["me"]; name: string; avatar: string | null }) {
  const rank = me?.rank ?? 0;
  const points = me?.points ?? 0;
  const ahead = rank > 1 ? [...leaders].reverse().find((l) => l.rank < rank) : undefined;
  const gap = ahead ? ahead.points - points + 1 : 0;
  return (
    <div className="mx-4 mb-4 flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-3">
      <span className="grid h-10 min-w-10 place-items-center rounded-xl bg-brand-700 px-1 text-sm font-black text-white">{rank ? `#${rank}` : "–"}</span>
      <Avatar name={name} src={avatar} size={36} className="ring-2 ring-white" />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-sm font-bold text-slate-900">Your rank</span>
        <span className="block truncate text-xs text-slate-500">
          {!rank ? "Finish a test to get ranked" : rank === 1 ? "You're on top. Keep it up!" : ahead ? `${gap} pts to reach #${ahead.rank}` : "Keep practising to climb"}
        </span>
      </span>
      <span className="text-right leading-tight"><span className="block text-lg font-black text-brand-700">{points}</span><span className="text-[10px] uppercase text-slate-400">pts</span></span>
    </div>
  );
}

export function Leaderboard({ range, limit, title, subtitle, action, rows, onViewAll }: {
  range: "week" | "all"; limit: number; title: string; subtitle?: string; action?: ReactNode;
  /** how many rows after the podium to show (default: all fetched) */ rows?: number;
  onViewAll?: () => void;
}) {
  const { user } = useAuth();
  const { data, error, loading } = useLeaderboard(range, limit);
  const [how, setHow] = useState(false);
  const leaders = data?.leaders ?? [];
  const rest = leaders.slice(3, rows === undefined ? undefined : 3 + rows);
  const top = leaders[0]?.points ?? 0;
  const meInShown = [...leaders.slice(0, 3), ...rest].some((l) => l.isMe);

  return (
    <section className={`${card} overflow-hidden`}>
      <div className="flex items-center gap-3 px-4 pb-3 pt-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 shadow-sm shadow-amber-500/30"><Trophy className="h-5 w-5 text-white" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-extrabold leading-tight text-slate-900">{title}</h2>
          <button onClick={() => setHow(true)} className="flex items-center gap-1 text-xs text-slate-500 hover:text-brand-700">
            {subtitle ?? (range === "week" ? "Last 7 days" : "All time")} <Info className="h-3.5 w-3.5" />
          </button>
        </div>
        {action ?? (onViewAll && <button onClick={onViewAll} className="flex shrink-0 items-center gap-0.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700 hover:bg-brand-100">View all <ChevronRight className="h-3.5 w-3.5" /></button>)}
      </div>

      {loading && !data ? (
        <div className="flex items-end gap-3 bg-gradient-to-b from-brand-50/80 to-white px-6 pt-6">{["h-[60px]", "h-[84px]", "h-[44px]"].map((h, i) => <div key={i} className="flex flex-1 flex-col items-center gap-2"><span className="h-12 w-12 animate-pulse rounded-full bg-brand-100" /><span className={`w-full animate-pulse rounded-t-2xl bg-brand-100/60 ${h}`} /></div>)}</div>
      ) : error || leaders.length === 0 ? (
        <div className="mx-4 mb-4 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-brand-50 to-brand-50 p-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-amber-500 shadow-sm"><Crown className="h-6 w-6" fill="currentColor" /></span>
          <span>
            <span className="block text-[15px] font-bold text-brand-900">{error ? "Leaderboard is taking a break" : "The #1 spot is open!"}</span>
            <span className="block text-sm text-brand-700/80">{error ? "Your tests are still saved. Check back soon." : "Finish any test this week to get on the board."}</span>
          </span>
        </div>
      ) : (
        <div className="flex items-end gap-2 bg-gradient-to-b from-brand-50/80 to-white px-4 pt-7">
          <PodiumSpot leader={leaders[1]} place={2} />
          <PodiumSpot leader={leaders[0]} place={1} />
          <PodiumSpot leader={leaders[2]} place={3} />
        </div>
      )}

      {rest.length > 0 && <div className="divide-y divide-slate-100 border-t border-slate-100">{rest.map((l) => <LeaderLine key={`${l.rank}-${l.name}`} leader={l} top={top} />)}</div>}

      {data && user && !meInShown && <MyRank leaders={leaders} me={data.me} name={user.fullName || "You"} avatar={user.avatar ?? null} />}
      {onViewAll && leaders.length > 3 + (rows ?? 0) && (
        <button onClick={onViewAll} className="block w-full border-t border-slate-100 py-3 text-center text-sm font-bold text-brand-700 hover:bg-brand-50/60">See full leaderboard</button>
      )}

      <Sheet open={how} onClose={() => setHow(false)} title="How points work">
        <ul className="space-y-3 text-sm leading-relaxed text-slate-600">
          {[
            ["bg-emerald-100 text-emerald-700", "1 point for every correct answer in a finished test."],
            ["bg-brand-100 text-brand-700", "The weekly board counts the last 7 days, so everyone gets a fresh chance."],
            ["bg-amber-100 text-amber-700", "Tests left halfway count once you submit them."],
            ["bg-rose-100 text-rose-700", "Up to 40 tests a day count."],
          ].map(([tone, text], i) => (
            <li key={i} className="flex gap-3"><span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${tone}`}>{i + 1}</span>{text}</li>
          ))}
        </ul>
      </Sheet>
    </section>
  );
}

/* ── sheet / dialog ── */

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useBackHandler(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/40 md:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:rounded-3xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">{title}</h3>
              <button onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"><X className="h-4 w-4" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Confirm({ open, title, body, cancel, ok, danger, onCancel, onOk }: { open: boolean; title: string; body: string; cancel: string; ok: string; danger?: boolean; onCancel: () => void; onOk: () => void }) {
  useBackHandler(open, onCancel);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] grid place-items-center bg-slate-900/40 p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onCancel}>
          <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-extrabold text-slate-900">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{body}</p>
            <div className="mt-6 grid grid-cols-2 gap-2">
              <button onClick={onCancel} className={btnSecondary}>{cancel}</button>
              <button onClick={onOk} className={danger ? "inline-flex items-center justify-center rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white hover:bg-rose-700" : btnPrimary}>{ok}</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ── formatting ── */

export const fmtDuration = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h}h ${m}m`;
  if (m) return `${m} min`;
  return s ? `${s} sec` : "0 min";
};

export const fmtClock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

export function relTime(t: number) {
  const d = Math.round((Date.now() - t) / 60000);
  if (d < 1) return "just now";
  if (d < 60) return `${d} min ago`;
  const h = Math.round(d / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}
