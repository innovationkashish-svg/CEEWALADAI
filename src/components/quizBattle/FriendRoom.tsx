/**
 * Friend Rooms UI for Quiz Battle: create a room (4-digit code), friends join with the code,
 * up to 7 players play the same questions live, over 1–4 rounds with a running leaderboard.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Clock3, Copy, Crown, DoorOpen, KeyRound, Loader2, Plus, Share2, Users, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { openExternal } from "@/utils/openExternal";
import { getQuestion, getTopic, QUESTIONS_PER_MATCH, SECONDS_PER_QUESTION, type BattleTopic } from "@/lib/quizBattle/questions";
import { MAX_ROOM_PLAYERS, MAX_ROUNDS, MIN_ROOM_PLAYERS, rankPlayers, type RoomEngine, type RoomState } from "@/lib/quizBattle/room";
import type { Player } from "@/lib/quizBattle/engine";
import { TopicIcon } from "@/components/quizBattle/TopicIcon";
import { sfx } from "@/lib/sfx";
import { MathText } from "@/components/MathText";
import { useEnsureBattleQuestion } from "@/lib/quizBattle/extraQuestions";

const PURPLE = "#6D28D9";
const ORANGE = "#FF8A00";
const TEAL = "#6D28D9";
const OPTION_TINTS = ["#EDE9FE", "#DBEAFE", "#FFEDD5", "#DCFCE7"];
const OPTION_COLORS = ["#6D28D9", "#3B82F6", "#FF8A00", "#22C55E"];
const MEDALS = ["🥇", "🥈", "🥉"];

/* ── small pieces ── */

function RoomAvatar({ player, size = 44, ring }: { player: Player | null | undefined; size?: number; ring?: string }) {
  const initials = (player?.name ?? "?").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div
      className="grid flex-shrink-0 place-items-center overflow-hidden rounded-full font-black text-white"
      style={{ width: size, height: size, fontSize: size * 0.36, background: "linear-gradient(135deg,#FFB547,#FF8A00)", boxShadow: ring ? `0 0 0 3px ${ring}` : undefined }}
    >
      {player?.avatar ? <img src={player.avatar} alt="" className="h-full w-full object-cover" /> : initials}
    </div>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      className="relative mx-auto flex min-h-full w-full max-w-md flex-col px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),20px)] text-white"
    >
      <div className="pointer-events-none absolute -right-20 top-10 h-64 w-64 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -left-24 bottom-24 h-56 w-56 rounded-full bg-white/[0.07]" />
      <span className="sr-only">CEE room</span>
      {children}
    </div>
  );
}

export const roomBackground = (`linear-gradient(160deg, #7C3AED, ${TEAL})`);

/* ── entry card on the battle home ── */

export function FriendRoomCard({ onCreate, onJoin }: { onCreate: () => void; onJoin: () => void }) {
  const accent = TEAL;
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-5 rounded-[28px] bg-white p-5 shadow-card">
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-2xl" style={{ background: "#EDE9FE", color: accent }}>
          <Users className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] font-black text-slate-900">Play with friends</h3>
          <p className="text-xs font-semibold text-slate-500">Room code · 2 to {MAX_ROOM_PLAYERS} players · up to {MAX_ROUNDS} rounds</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button onClick={onCreate} className="flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-black text-white shadow-md active:scale-[0.97]" style={{ background: accent }}>
          <Plus className="h-4 w-4" /> Create room
        </button>
        <button onClick={onJoin} className="flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-black active:scale-[0.97]" style={{ background: "#FFEDD5", color: ORANGE }}>
          <KeyRound className="h-4 w-4" /> Join with code
        </button>
      </div>
    </motion.div>
  );
}

/* ── join sheet ── */

export function JoinRoomSheet({ open, onClose, onJoin, busy }: { open: boolean; onClose: () => void; onJoin: (code: string) => void; busy: boolean }) {
  const [code, setCode] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) { setCode(""); setTimeout(() => inputRef.current?.focus(), 250); }
  }, [open]);
  const digits = code.padEnd(4, " ").split("");
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/55 backdrop-blur-[2px] sm:items-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog" aria-modal="true" aria-label="Join a room"
            initial={{ y: 80 }} animate={{ y: 0 }} exit={{ y: 80 }} transition={{ type: "spring", stiffness: 380, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-t-[28px] bg-white px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 text-center sm:rounded-[28px] sm:pb-6"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-orange-100 text-orange-600"><KeyRound className="h-7 w-7" /></div>
            <h3 className="mt-3 text-xl font-black text-slate-900">Join a room</h3>
            <p className="mt-1 text-sm text-slate-500">Enter the 4-digit code your friend shared.</p>

            <label className="relative mt-5 block cursor-text" onClick={() => inputRef.current?.focus()}>
              <input
                ref={inputRef}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
                onKeyDown={(e) => { if (e.key === "Enter" && code.length === 4) onJoin(code); }}
                inputMode="numeric" autoComplete="one-time-code" aria-label="Room code" maxLength={4}
                className="absolute inset-0 h-full w-full opacity-0"
              />
              <div className="flex justify-center gap-3" aria-hidden="true">
                {digits.map((d, i) => (
                  <div key={i}
                    className={`grid h-16 w-14 place-items-center rounded-2xl border-2 text-3xl font-black text-slate-900 transition ${i === code.length ? "border-brand-500 bg-brand-50" : d.trim() ? "border-slate-300 bg-white" : "border-slate-200 bg-slate-50"}`}>
                    {d.trim()}
                  </div>
                ))}
              </div>
            </label>

            <button
              onClick={() => onJoin(code)} disabled={code.length !== 4 || busy}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-base font-black text-white shadow-lg disabled:opacity-50"
              style={{ background: `linear-gradient(135deg, ${ORANGE}, #FF9F2E)` }}
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <DoorOpen className="h-5 w-5" />} {busy ? "Joining…" : "Join room"}
            </button>
            <button onClick={onClose} className="mt-2 w-full rounded-2xl py-3 text-sm font-bold text-slate-500">Cancel</button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ── the room (overlay) ── */

export function RoomScreen({ engine, state, topics, onExit }: { engine: RoomEngine; state: RoomState; topics: BattleTopic[]; onExit: () => void }) {
  const [confirmLeave, setConfirmLeave] = useState(false);
  let body: ReactNode = null;
  switch (state.phase) {
    case "connecting":
      body = <Connecting onCancel={onExit} />;
      break;
    case "lobby":
      body = <Lobby engine={engine} state={state} topics={topics} onLeave={() => setConfirmLeave(true)} />;
      break;
    case "waiting":
      body = <Waiting state={state} onLeave={() => setConfirmLeave(true)} />;
      break;
    case "countdown":
      body = <Countdown state={state} />;
      break;
    case "question":
    case "reveal":
      body = <RoomQuestion engine={engine} state={state} onLeave={() => setConfirmLeave(true)} />;
      break;
    case "roundEnd":
    case "finished":
      body = <Leaderboard engine={engine} state={state} onLeave={() => setConfirmLeave(true)} />;
      break;
  }
  return (
    <>
      {body}
      <AnimatePresence>
        {confirmLeave && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] grid place-items-center bg-black/50 p-6">
            <div className="w-full max-w-xs rounded-3xl bg-white p-6 text-center text-slate-900">
              <p className="text-4xl">🚪</p>
              <h3 className="mt-2 text-lg font-black">Leave the room?</h3>
              <p className="mt-1 text-sm text-slate-500">
                {state.isHost && state.players.length > 1 ? "Another player will become the host." : "You can join again with the same code."}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button onClick={() => setConfirmLeave(false)} className="rounded-full bg-slate-100 py-3 text-sm font-black">Stay</button>
                <button onClick={() => { setConfirmLeave(false); onExit(); }} className="rounded-full py-3 text-sm font-black text-white" style={{ background: "#EF4444" }}>Leave</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function Connecting({ onCancel }: { onCancel: () => void }) {
  return (
    <Frame>
      <div className="relative flex flex-1 flex-col items-center justify-center text-center">
        <Loader2 className="h-12 w-12 animate-spin" />
        <p className="mt-4 text-lg font-black">Connecting to room…</p>
        <button onClick={onCancel} className="mt-8 rounded-full bg-white/20 px-6 py-3 text-sm font-black">Cancel</button>
      </div>
    </Frame>
  );
}

function RoomHeader({ state, onLeave, title }: { state: RoomState; onLeave: () => void; title: string }) {
  return (
    <div className="relative flex items-center justify-between">
      <button onClick={onLeave} className="grid h-10 w-10 place-items-center rounded-full bg-white/20" aria-label="Leave room"><X className="h-5 w-5" /></button>
      <div className="text-center">
        <p className="text-[11px] font-bold uppercase tracking-widest text-white/70">{title}</p>
        <p className="text-lg font-black tracking-[0.3em]">{state.code}</p>
      </div>
      <div className="grid h-10 min-w-10 place-items-center rounded-full bg-white/20 px-3 text-sm font-black">
        <span className="flex items-center gap-1"><Users className="h-4 w-4" /> {state.players.length}</span>
      </div>
    </div>
  );
}

function Lobby({ engine, state, topics, onLeave }: { engine: RoomEngine; state: RoomState; topics: BattleTopic[]; onLeave: () => void }) {
  const enough = state.players.length >= MIN_ROOM_PLAYERS;
  const topic = getTopic(state.topicId ?? "");
  const shareText = `Join my ${"CEE"} Battle room on CEE Wala Dai! 🏆\nRoom code: ${state.code}\nOpen Battle → Play with friends → Join with code.`;

  const copy = async () => {
    try { await navigator.clipboard.writeText(String(state.code)); toast.success("Room code copied"); }
    catch { toast.info(`Room code: ${state.code}`); }
  };
  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ text: shareText }); return; }
    } catch { /* fall back to WhatsApp */ }
    void openExternal(`https://wa.me/?text=${encodeURIComponent(shareText)}`);
  };

  const slots = Array.from({ length: MAX_ROOM_PLAYERS }, (_, i) => state.players[i] ?? null);

  return (
    <Frame>
      <div className="relative flex items-center justify-between">
        <button onClick={onLeave} className="grid h-10 w-10 place-items-center rounded-full bg-white/20" aria-label="Leave room"><X className="h-5 w-5" /></button>
        <p className="text-sm font-black">CEE Room</p>
        <div className="h-10 w-10" />
      </div>

      {/* Code */}
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative mt-5 rounded-[28px] bg-white p-5 text-center text-slate-900 shadow-2xl">
        <p className="text-xs font-black uppercase tracking-widest text-slate-400">Room code</p>
        <div className="mt-2 flex justify-center gap-2">
          {String(state.code).split("").map((d, i) => (
            <span key={i} className="grid h-16 w-14 place-items-center rounded-2xl text-4xl font-black" style={{ background: OPTION_TINTS[i], color: OPTION_COLORS[i] }}>{d}</span>
          ))}
        </div>
        <p className="mt-3 text-xs font-semibold text-slate-500">Friends tap <b>Join with code</b> and enter this code</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={copy} className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 py-3 text-sm font-black text-slate-700 active:scale-[0.97]"><Copy className="h-4 w-4" /> Copy</button>
          <button onClick={share} className="flex items-center justify-center gap-1.5 rounded-2xl bg-green-500 py-3 text-sm font-black text-white active:scale-[0.97]"><Share2 className="h-4 w-4" /> Share</button>
        </div>
      </motion.div>

      {/* Players */}
      <div className="relative mt-5">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-black">Players</p>
          <p className="text-xs font-bold text-white/75">{state.players.length}/{MAX_ROOM_PLAYERS}</p>
        </div>
        <div className="grid grid-cols-4 gap-2.5">
          {slots.map((p, i) => (
            <motion.div key={p?.id ?? `empty-${i}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              className={`flex flex-col items-center rounded-2xl px-1 py-2.5 ${p ? "bg-white/20" : "border-2 border-dashed border-white/25"}`}>
              {p ? (
                <>
                  <div className="relative">
                    <RoomAvatar player={p} size={44} ring={p.id === state.me.id ? "#FFFFFF" : undefined} />
                    {p.id === state.hostId && <Crown className="absolute -top-3 left-1/2 h-5 w-5 -translate-x-1/2 fill-amber-300 text-amber-400" />}
                  </div>
                  <p className="mt-1.5 w-full truncate text-center text-[11px] font-bold">{p.id === state.me.id ? "You" : p.name.split(" ")[0]}</p>
                </>
              ) : (
                <>
                  <div className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white/50"><Plus className="h-5 w-5" /></div>
                  <p className="mt-1.5 text-[11px] font-bold text-white/50">Empty</p>
                </>
              )}
            </motion.div>
          ))}
        </div>
      </div>

      {/* Settings */}
      <div className="relative mt-5 rounded-[24px] bg-white/15 p-4">
        <p className="text-xs font-black uppercase tracking-widest text-white/75">Topic</p>
        {state.isHost ? (
          <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {topics.map((t) => (
              <button key={t.id} onClick={() => engine.setSettings({ topicId: t.id })}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-black transition ${state.topicId === t.id ? "bg-white text-slate-900 shadow" : "bg-white/15 text-white"}`}>
                <TopicIcon id={t.id} size={18} /> {t.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-2 flex items-center gap-2 text-base font-black">{topic && <TopicIcon id={topic.id} size={22} />} {topic?.name ?? "—"}</p>
        )}

        <p className="mt-4 text-xs font-black uppercase tracking-widest text-white/75">Rounds</p>
        {state.isHost ? (
          <div className="mt-2 grid grid-cols-4 gap-2">
            {Array.from({ length: MAX_ROUNDS }, (_, i) => i + 1).map((n) => (
              <button key={n} onClick={() => engine.setSettings({ totalRounds: n })}
                className={`rounded-2xl py-2.5 text-base font-black transition ${state.totalRounds === n ? "bg-white text-slate-900 shadow" : "bg-white/15 text-white"}`}>
                {n}
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-base font-black">{state.totalRounds}</p>
        )}
        <p className="mt-3 text-[11px] font-semibold text-white/70">{QUESTIONS_PER_MATCH} questions per round · {SECONDS_PER_QUESTION}s each · points add up across rounds</p>
      </div>

      <div className="relative mt-auto pt-6">
        {state.isHost ? (
          <button onClick={() => engine.startNextRound()} disabled={!enough}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-base font-black shadow-xl disabled:opacity-60"
            style={{ color: TEAL }}>
            <Zap className="h-5 w-5" /> {enough ? `Start game · ${state.players.length} players` : "Waiting for friends to join…"}
          </button>
        ) : (
          <div className="flex items-center justify-center gap-2 rounded-full bg-white/15 py-4 text-sm font-black">
            <Loader2 className="h-4 w-4 animate-spin" /> Waiting for the host to start…
          </div>
        )}
      </div>
    </Frame>
  );
}

function Waiting({ state, onLeave }: { state: RoomState; onLeave: () => void }) {
  return (
    <Frame>
      <RoomHeader state={state} onLeave={onLeave} title="Room" />
      <div className="relative flex flex-1 flex-col items-center justify-center text-center">
        <p className="text-6xl">⏳</p>
        <p className="mt-4 text-xl font-black">A round is in progress</p>
        <p className="mt-1 max-w-[260px] text-sm font-semibold text-white/80">You're in the room. You'll play from the next round, so hang tight!</p>
        <div className="mt-6 flex -space-x-2">
          {state.players.slice(0, 7).map((p) => <RoomAvatar key={p.id} player={p} size={40} ring="rgba(255,255,255,0.6)" />)}
        </div>
      </div>
    </Frame>
  );
}

function Countdown({ state }: { state: RoomState }) {
  const [n, setN] = useState(3);
  useEffect(() => {
    setN(3);
    sfx.matched();
    const t = setInterval(() => setN((v) => Math.max(1, v - 1)), 1000);
    return () => clearInterval(t);
  }, [state.round]);
  const topic = getTopic(state.topicId ?? "");
  return (
    <Frame>
      <div className="relative flex flex-1 flex-col items-center justify-center text-center">
        <p className="text-sm font-black uppercase tracking-widest text-white/75">Round {state.round} of {state.totalRounds}</p>
        <p className="mt-2 flex items-center gap-2 text-2xl font-black">{topic && <TopicIcon id={topic.id} size={28} />} {topic?.name}</p>
        <motion.p key={n} initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-8 text-[120px] font-black leading-none">{n}</motion.p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          {state.roundPlayers.map((p) => (
            <div key={p.id} className="flex flex-col items-center">
              <RoomAvatar player={p} size={44} ring="rgba(255,255,255,0.7)" />
              <p className="mt-1 max-w-[64px] truncate text-[11px] font-bold">{p.id === state.me.id ? "You" : p.name.split(" ")[0]}</p>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}

function useQuestionClock(state: RoomState) {
  const [now, setNow] = useState(performance.now());
  useEffect(() => {
    if (state.phase !== "question") return;
    const t = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(t);
  }, [state.phase, state.index]);
  return Math.max(0, SECONDS_PER_QUESTION - (now - state.questionStartedAt) / 1000);
}

function RoomQuestion({ engine, state, onLeave }: { engine: RoomEngine; state: RoomState; onLeave: () => void }) {
  const left = useQuestionClock(state);
  useEnsureBattleQuestion(state.topicId ?? "", state.questionIds[state.index] ?? "");
  const topic = getTopic(state.topicId ?? "");
  const q = getQuestion(state.topicId ?? "", state.questionIds[state.index] ?? "");
  const mine = state.answers[state.me.id]?.[state.index];
  const reveal = state.phase === "reveal";
  const timeUp = left <= 0 && !mine;
  const locked = !!mine || reveal || timeUp;
  const pct = reveal ? 0 : (left / SECONDS_PER_QUESTION) * 100;
  const presentIds = new Set(state.players.map((p) => p.id));
  const ranked = rankPlayers(state.roundPlayers.map((p) => p.id), state.roundScores);
  const whole = Math.ceil(left);
  const answeredCount = state.roundPlayers.filter((p) => state.answers[p.id]?.[state.index]).length;

  useEffect(() => { if (state.phase === "question" && !mine && whole > 0 && whole <= 5) sfx.tick(whole <= 2); }, [whole]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (state.phase === "question" && mine) sfx.lock(); }, [!!mine, state.index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (reveal) { if (mine?.correct) sfx.correct(1); else sfx.wrong(); } }, [reveal, state.index]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!q) return null;
  const byId = new Map(state.roundPlayers.map((p) => [p.id, p]));

  return (
    <Frame>
      <div className="relative flex items-center gap-3">
        <button onClick={onLeave} className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-white/20" aria-label="Leave room"><X className="h-5 w-5" /></button>
        {/* live scoreboard */}
        <div className="-my-1 flex flex-1 gap-2 overflow-x-auto py-1 [scrollbar-width:none]">
          {ranked.map((id, i) => {
            const p = byId.get(id);
            const answered = !!state.answers[id]?.[state.index];
            const gone = !presentIds.has(id);
            return (
              <div key={id} className={`flex shrink-0 items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 ${id === state.me.id ? "bg-white/35" : "bg-white/15"} ${gone ? "opacity-40" : ""}`}>
                <div className="relative">
                  <RoomAvatar player={p} size={28} />
                  {answered && !reveal && (
                    <span className="absolute -bottom-0.5 -right-0.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-green-500 ring-2 ring-white"><Check className="h-2 w-2 text-white" strokeWidth={4} /></span>
                  )}
                </div>
                <span className="text-[11px] font-black">{i < 3 ? MEDALS[i] : ""}{state.roundScores[id] ?? 0}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="relative mt-4 flex items-center justify-between text-sm font-black">
        <span>R{state.round}/{state.totalRounds} · Q{state.index + 1}<span className="text-white/60">/{state.questionIds.length}</span></span>
        <span className="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1"><Clock3 className="h-4 w-4" /> {Math.ceil(left)}s</span>
      </div>
      <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-white/20">
        <div className="h-full rounded-full transition-[width] duration-100 ease-linear" style={{ width: `${pct}%`, background: left < 5 ? "#FF5A5A" : ORANGE }} />
      </div>

      <motion.div key={`${state.round}-${state.index}`} initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="relative mt-5 flex flex-1 flex-col">
        <div className="rounded-[28px] bg-white p-6 text-center text-slate-900 shadow-2xl">
          <p className="text-xs font-black uppercase tracking-widest" style={{ color: topic?.color }}>
            <span className="inline-flex items-center gap-1.5 align-middle">{topic && <TopicIcon id={topic.id} size={20} className="rounded-full bg-white p-[2px]" />} {topic?.name}</span>
          </p>
          <h2 className="mt-3 text-[21px] font-black leading-snug"><MathText>{q.q}</MathText></h2>
        </div>

        <div className="mt-4 grid gap-3">
          {q.o.map((opt, i) => {
            const isCorrect = i === q.a;
            const pickedByMe = mine?.choice === i;
            const pickers = reveal ? state.roundPlayers.filter((p) => p.id !== state.me.id && state.answers[p.id]?.[state.index]?.choice === i) : [];
            let bg = "#FFFFFF";
            let border = "transparent";
            if (reveal && isCorrect) { bg = "#DCFCE7"; border = "#22C55E"; }
            else if (reveal && pickedByMe) { bg = "#FEE2E2"; border = "#EF4444"; }
            else if (pickedByMe) { bg = OPTION_TINTS[i]; border = OPTION_COLORS[i]; }
            return (
              <motion.button key={i} whileTap={locked ? undefined : { scale: 0.97 }} disabled={locked} onClick={() => engine.answer(i)}
                className="flex items-center gap-3 rounded-2xl border-[3px] px-4 py-3.5 text-left text-slate-800 shadow-lg disabled:cursor-default"
                style={{ background: bg, borderColor: border, opacity: locked && !pickedByMe && !(reveal && isCorrect) ? 0.75 : 1 }}>
                <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-full text-sm font-black text-white" style={{ background: OPTION_COLORS[i] }}>{String.fromCharCode(65 + i)}</span>
                <span className="min-w-0 flex-1 text-[15px] font-bold"><MathText>{opt}</MathText></span>
                {pickers.length > 0 && (
                  <span className="flex -space-x-2">{pickers.slice(0, 4).map((p) => <RoomAvatar key={p.id} player={p} size={24} ring="#FFFFFF" />)}</span>
                )}
                {reveal && isCorrect && <Check className="h-5 w-5 text-green-600" strokeWidth={3} />}
                {reveal && pickedByMe && !isCorrect && <X className="h-5 w-5 text-red-500" strokeWidth={3} />}
              </motion.button>
            );
          })}
        </div>

        <div className="mt-4 min-h-[44px] text-center">
          {reveal ? (
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 font-black shadow-lg" style={{ color: mine?.correct ? "#16A34A" : "#EF4444" }}>
              {mine?.correct ? <><Zap className="h-4 w-4" /> +{mine.points} pts · {(mine.timeMs / 1000).toFixed(1)}s</> : mine?.choice == null ? "⏰ Time up!" : "Wrong answer"}
            </motion.div>
          ) : (
            <p className="text-sm font-bold text-white/80">
              {mine ? `Answered · waiting for others (${answeredCount}/${state.roundPlayers.length})` : timeUp ? "Time up!" : `${answeredCount}/${state.roundPlayers.length} answered`}
            </p>
          )}
        </div>
      </motion.div>
    </Frame>
  );
}

function Leaderboard({ engine, state, onLeave }: { engine: RoomEngine; state: RoomState; onLeave: () => void }) {
  const final = state.phase === "finished";
  const ids = Array.from(new Set([...Object.keys(state.totals), ...state.players.map((p) => p.id)]));
  const ranked = rankPlayers(ids, state.totals);
  const presentIds = new Set(state.players.map((p) => p.id));
  const who = (id: string) => state.names[id] ?? state.players.find((p) => p.id === id) ?? { id, name: "Player", avatar: null };
  const myRank = ranked.indexOf(state.me.id) + 1;
  const top3 = ranked.slice(0, 3);
  const podiumOrder = [top3[1], top3[0], top3[2]].filter(Boolean) as string[];

  useEffect(() => { if (final) { if (myRank === 1) sfx.win(); else sfx.finish(50); } }, [final]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Frame>
      <RoomHeader state={state} onLeave={onLeave} title={final ? "Final results" : `Round ${state.round} of ${state.totalRounds} done`} />

      {final && (
        <div className="relative mt-6 flex items-end justify-center gap-3">
          {podiumOrder.map((id) => {
            const place = ranked.indexOf(id);
            const h = place === 0 ? 120 : place === 1 ? 92 : 72;
            return (
              <motion.div key={id} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15 * (2 - place) }} className="flex w-24 flex-col items-center">
                <div className="relative">
                  {place === 0 && <Crown className="absolute -top-7 left-1/2 h-8 w-8 -translate-x-1/2 fill-amber-300 text-amber-400" />}
                  <RoomAvatar player={who(id)} size={place === 0 ? 64 : 52} ring={place === 0 ? "#FBBF24" : "rgba(255,255,255,0.7)"} />
                </div>
                <p className="mt-1.5 w-full truncate text-center text-xs font-black">{id === state.me.id ? "You" : who(id).name.split(" ")[0]}</p>
                <div className="mt-1.5 flex w-full flex-col items-center justify-start rounded-t-2xl bg-white/25 pt-2" style={{ height: h }}>
                  <span className="text-2xl">{MEDALS[place]}</span>
                  <span className="text-sm font-black">{state.totals[id] ?? 0}</span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <div className="relative mt-5 rounded-[28px] bg-white p-3 text-slate-900 shadow-2xl">
        {!final && <p className="px-2 pb-2 pt-1 text-xs font-black uppercase tracking-widest text-slate-400">Leaderboard</p>}
        <div className="space-y-2">
          {ranked.map((id, i) => {
            const p = who(id);
            const me = id === state.me.id;
            return (
              <motion.div key={id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}
                className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${me ? "bg-brand-50 ring-2 ring-brand-300" : "bg-slate-50"} ${presentIds.has(id) ? "" : "opacity-50"}`}>
                <span className="w-7 text-center text-lg font-black text-slate-500">{i < 3 ? MEDALS[i] : i + 1}</span>
                <RoomAvatar player={p} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black">{me ? "You" : p.name}{id === state.hostId ? " 👑" : ""}</p>
                  {!final && state.roundScores[id] !== undefined && <p className="text-[11px] font-bold text-slate-500">+{state.roundScores[id]} this round</p>}
                  {!presentIds.has(id) && <p className="text-[11px] font-bold text-slate-400">left the room</p>}
                </div>
                <span className="text-lg font-black" style={{ color: i === 0 ? ORANGE : PURPLE }}>{state.totals[id] ?? 0}</span>
              </motion.div>
            );
          })}
        </div>
      </div>

      <div className="relative mt-auto pt-6">
        {state.isHost ? (
          final ? (
            <button onClick={() => engine.backToLobby()} className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-base font-black text-brand-700 shadow-xl">
              <Users className="h-5 w-5" /> Play again with this room
            </button>
          ) : (
            <button onClick={() => engine.startNextRound()} disabled={state.players.length < MIN_ROOM_PLAYERS}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-base font-black text-brand-700 shadow-xl disabled:opacity-60">
              <Zap className="h-5 w-5" /> {state.players.length < MIN_ROOM_PLAYERS ? "Everyone else left" : `Start round ${state.round + 1}`}
            </button>
          )
        ) : (
          <div className="flex items-center justify-center gap-2 rounded-full bg-white/15 py-4 text-sm font-black">
            <Loader2 className="h-4 w-4 animate-spin" /> {final ? "Waiting for the host…" : `Waiting for the host to start round ${state.round + 1}…`}
          </div>
        )}
      </div>
    </Frame>
  );
}
