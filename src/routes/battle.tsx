import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { recordCeeBattle } from "@/lib/ceeProgress";
import { setSoundOn, sfx, useSoundOn } from "@/lib/sfx";
import {
  Bot,
  Check,
  ChevronLeft,
  Clock3,
  Crown,
  Home as HomeIcon,
  RotateCcw,
  Shuffle,
  Swords,
  Timer,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/contexts/AuthContext";
import {
  CEE_BATTLE_TOPICS,
  getQuestion,
  getTopic,
  QUESTIONS_PER_MATCH,
  SECONDS_PER_QUESTION,
  type BattleTopic,
} from "@/lib/quizBattle/questions";
import { TopicIcon } from "@/components/quizBattle/TopicIcon";
import { FriendRoomCard, JoinRoomSheet, RoomScreen, roomBackground } from "@/components/quizBattle/FriendRoom";
import { RoomEngine } from "@/lib/quizBattle/room";
import { PageTitle } from "@/components/cee/ui";
import { useBackHandler } from "@/components/BackButtonManager";
import { toast } from "sonner";
import { MathText } from "@/components/MathText";
import { useBattleQuestionPools, useEnsureBattleQuestion } from "@/lib/quizBattle/extraQuestions";
import {
  BattleEngine,
  readHistory,
  type BattleHistoryItem,
  type BattleState,
  type Player,
} from "@/lib/quizBattle/engine";

export const Route = createFileRoute("/battle")({
  head: () => ({
    meta: [
      { title: "Quiz Battle — CEE Wala Dai" },
    ],
  }),
  component: QuizBattlePage,
});

const VIOLET = "#6D28D9";

const PURPLE = "#6D28D9";
const ORANGE = "#EA580C";
const OPTION_TINTS = ["#EDE9FE", "#EDE9FE", "#EDE9FE", "#EDE9FE"];
const OPTION_COLORS = ["#6D28D9", "#6D28D9", "#6D28D9", "#6D28D9"];

/* ── engine hook ───────────────────────────────────────────── */

function useBattle() {
  const { user } = useAuth();
  const engine = useMemo(() => {
    const tabId = Math.random().toString(36).slice(2, 7);
    const me: Player = {
      id: `${user?.id ?? "guest"}-${tabId}`,
      name: user?.fullName || user?.name || user?.username || "Player",
      avatar: user?.avatar ?? null,
    };
    return new BattleEngine(me, user?.id ?? "guest");
  }, [user?.id, user?.fullName, user?.name, user?.username, user?.avatar]);

  useEffect(() => () => engine.destroy(), [engine]);
  const state = useSyncExternalStore(engine.subscribe, engine.getState, engine.getState);
  return { engine, state, userId: user?.id ?? "guest", me: engine.getState().me };
}

/** Friend room (4-digit code, 2–7 players). Separate from the random 1v1 engine. */
function useRoom(me: Player, defaultTopicId: string) {
  const room = useMemo(() => new RoomEngine(me, defaultTopicId), [me.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => room.destroy(), [room]);
  const roomState = useSyncExternalStore(room.subscribe, room.getState, room.getState);
  return { room, roomState };
}

/* ── page ──────────────────────────────────────────────────── */

function QuizBattlePage() {
  const { engine, state, userId, me } = useBattle();
  useBattleQuestionPools(); // admin quizzes + institute tests join the topic pools
  const topics = CEE_BATTLE_TOPICS;
  const { room, roomState } = useRoom(me, topics[0].id);
  const [joinOpen, setJoinOpen] = useState(false);
  const inRoom = roomState.phase !== "idle";

  // Room errors (wrong code, room full, no connection) show as a toast.
  useEffect(() => {
    if (!roomState.error) return;
    toast.error(roomState.error);
    room.clearError();
  }, [roomState.error, room]);
  // Joined successfully → close the code sheet.
  useEffect(() => { if (roomState.phase !== "idle" && roomState.phase !== "connecting") setJoinOpen(false); }, [roomState.phase]);
  // CEE coins for each finished room round.
  const roomRewarded = useRef("");
  useEffect(() => {
    if (roomState.phase !== "roundEnd" && roomState.phase !== "finished") return;
    const key = `${roomState.code}:${roomState.round}:${Object.keys(roomState.totals).length}`;
    if (!roomState.topicId || roomRewarded.current === key) return;
    if (!roomState.roundPlayers.some((p) => p.id === roomState.me.id)) return;
    roomRewarded.current = key;
    const correct = (roomState.answers[roomState.me.id] ?? []).filter((a) => a?.correct).length;
    const best = Math.max(0, ...Object.values(roomState.roundScores));
    recordCeeBattle(userId, correct, best > 0 && (roomState.roundScores[roomState.me.id] ?? 0) === best);
  }, [roomState.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useBackHandler(joinOpen, () => setJoinOpen(false));
  useBackHandler(inRoom, () => room.leave());
  const [view, setView] = useState<"home" | "topics">("home");
  const [history, setHistory] = useState<BattleHistoryItem[]>([]);

  // Award CEE coins once per finished CEE battle.
  const rewarded = useRef<number | null>(null);
  useEffect(() => {
    if (state.phase !== "finished") return;
    const last = readHistory(userId)[0];
    if (last && rewarded.current !== last.at && Date.now() - last.at < 5000) {
      rewarded.current = last.at;
      recordCeeBattle(userId, last.correct, last.result === "win");
    }
  }, [state.phase, userId]);

  useEffect(() => {
    if (state.phase === "idle" || state.phase === "finished")
      setHistory(readHistory(userId));
  }, [state.phase, userId]);

  useBattleSounds(state);
  const inGame = state.phase !== "idle";

  return (
    <>
      <AppShell>
        {view === "home" ? (
          <BattleHome
           
            topics={topics}
            history={history}
            onPlay={() => setView("topics")}
            onTopic={(id) => engine.findMatch(id)}
            friendRoom={<FriendRoomCard onCreate={() => room.createRoom()} onJoin={() => setJoinOpen(true)} />}
          />
        ) : (
          <TopicPicker topics={topics} onBack={() => setView("home")} onPick={(id) => engine.findMatch(id)} />
        )}
      </AppShell>

      <JoinRoomSheet open={joinOpen && !inRoom} busy={roomState.phase === "connecting"} onClose={() => setJoinOpen(false)} onJoin={(code) => room.joinRoom(code)} />

      <AnimatePresence>
        {inRoom && (
          <motion.div key="room" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] overflow-y-auto" style={{ background: roomBackground }}>
            <RoomScreen engine={room} state={roomState} topics={topics} onExit={() => room.leave()} />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {inGame && (
          <motion.div
            key="game"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] overflow-y-auto"
            style={{
              background:
                state.phase === "finished" ? "#F8F7FC" : VIOLET,
            }}
          >
            <GameScreen
              engine={engine}
              state={state}
              onExit={() => {
                engine.leave();
                setView("home");
              }}
              onChangeTopic={() => {
                engine.leave();
                setView("topics");
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/* ── sounds ─────────────────────────────────────────────────── */

/** Plays battle sounds as the match moves along (matched, lock-in, opponent ping, reveal, result). */
function useBattleSounds(state: BattleState) {
  const prevPhase = useRef(state.phase);
  const combo = useRef(0);
  const mine = state.answers[state.me.id]?.[state.index];
  const theirs = state.opponent ? state.answers[state.opponent.id]?.[state.index] : undefined;

  useEffect(() => {
    const prev = prevPhase.current;
    prevPhase.current = state.phase;
    if (prev === state.phase) return;
    if (state.phase === "searching" || state.phase === "idle") combo.current = 0;
    if (state.phase === "matched" || (state.phase === "countdown" && prev !== "matched")) sfx.matched();
    if (state.phase === "reveal") {
      const a = state.answers[state.me.id]?.[state.index];
      if (a?.correct) { combo.current += 1; sfx.correct(combo.current); }
      else { combo.current = 0; sfx.wrong(); }
    }
    if (state.phase === "finished" && state.opponent) {
      const my = state.scores[state.me.id] ?? 0;
      const their = state.scores[state.opponent.id] ?? 0;
      if (state.opponentLeft || my > their) sfx.win();
      else if (my < their) sfx.lose();
      else sfx.finish(50);
    }
  }, [state.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (state.phase === "question" && mine) sfx.lock(); }, [!!mine, state.index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (state.phase === "question" && theirs && !mine) sfx.ping(); }, [!!theirs, state.index]); // eslint-disable-line react-hooks/exhaustive-deps
}

function SoundToggle() {
  const on = useSoundOn();
  return (
    <button onClick={() => setSoundOn(!on)} aria-label={on ? "Mute sounds" : "Turn sounds on"} className="grid h-10 w-10 place-items-center rounded-full bg-white/20">
      {on ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
    </button>
  );
}

/* ── shared bits ───────────────────────────────────────────── */

function Avatar({ player, size = 56, ring }: { player: Player | null; size?: number; ring?: string }) {
  const initials = (player?.name ?? "?")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div
      className="grid flex-shrink-0 place-items-center overflow-hidden rounded-full font-black text-white"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: player?.isBot
          ? "#7C3AED"
          : "#EA580C",
        boxShadow: ring ? `0 0 0 4px ${ring}` : undefined,
      }}
    >
      {player?.avatar ? (
        <img src={player.avatar} alt="" className="h-full w-full object-cover" />
      ) : player?.isBot ? (
        <Bot style={{ width: size * 0.5, height: size * 0.5 }} />
      ) : (
        initials
      )}
    </div>
  );
}

function NumberBadge({ n, color }: { n: number; color: string }) {
  return (
    <div
      className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-full text-lg font-black text-white shadow-md"
      style={{ background: color }}
    >
      {n}
    </div>
  );
}

/* ── home ──────────────────────────────────────────────────── */

function BattleHome({
  topics,
  history,
  onPlay,
  onTopic,
  friendRoom,
}: {
 
  topics: BattleTopic[];
  history: BattleHistoryItem[];
  onPlay: () => void;
  onTopic: (id: string) => void;
  friendRoom?: ReactNode;
}) {
  const wins = history.filter((h) => h.result === "win").length;
  const best = history.reduce((m, h) => Math.max(m, h.myScore), 0);

  return (
    <div>
      <PageTitle title="Battle" subtitle="Ten questions against another student. Faster correct answers score more." />

      <div className="flex items-center gap-4 rounded-[24px] bg-gradient-to-br from-brand-800 to-brand-600 p-6 text-white">
        <div className="flex-1">
          <h2 className="text-2xl font-extrabold leading-tight">Find an opponent</h2>
          <p className="mt-1 text-sm text-brand-100">If nobody is online, play the practice bot.</p>
          <button onClick={onPlay} className="mt-4 rounded-full bg-white px-6 py-3 text-sm font-bold text-brand-700 transition hover:bg-brand-50 active:scale-[0.99]">Play now</button>
        </div>
        <Swords className="h-20 w-20 shrink-0 text-brand-300" strokeWidth={1.2} />
      </div>

      {friendRoom}

      {/* Stats */}
      <div className="mt-5 grid grid-cols-3 gap-3">
        {[
          { label: "Played", value: history.length, color: PURPLE, tint: "#EDE9FE" },
          { label: "Wins", value: wins, color: ORANGE, tint: "#FFEDD5" },
          { label: "Best", value: best, color: "#22C55E", tint: "#DCFCE7" },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl p-3 text-center" style={{ background: s.tint }}>
            <p className="text-2xl font-black" style={{ color: s.color }}>
              {s.value}
            </p>
            <p className="text-[11px] font-bold text-slate-500">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Categories */}
      <h3 className="mb-3 mt-7 text-lg font-black text-slate-900">Pick a subject</h3>
      <div className="grid grid-cols-4 gap-3">
        {topics.map((t, i) => (
          <motion.button
            key={t.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => onTopic(t.id)}
            className="flex flex-col items-center gap-2"
          >
            <div
              className="grid h-[72px] w-[72px] place-items-center rounded-full shadow-card"
              style={{ background: t.tint }}
            >
              <TopicIcon id={t.id} size={42} />
            </div>
            <span className="text-xs font-bold text-slate-600">{t.name}</span>
          </motion.button>
        ))}
      </div>

      {/* Recent results */}
      <div className="mb-3 mt-7 flex items-center justify-between">
        <h3 className="text-lg font-black text-slate-900">Recent results</h3>
        {history.length > 0 && (
          <span className="text-xs font-bold" style={{ color: PURPLE }}>
            Last {Math.min(history.length, 5)}
          </span>
        )}
      </div>
      {history.length === 0 ? (
        <div className="rounded-3xl bg-white p-6 text-center">
          <p className="mt-2 font-black text-slate-800">No battles yet</p>
          <p className="text-sm text-slate-500">Your results will appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {history.slice(0, 5).map((h, i) => {
            const t = getTopic(h.topicId);
            const pct = h.total ? (h.correct / h.total) * 100 : 0;
            return (
              <div
                key={h.at}
                className="flex items-center gap-3 rounded-3xl p-3.5"
                style={{ background: t?.tint ?? "#EDE9FE" }}
              >
                <NumberBadge n={i + 1} color={t?.color ?? PURPLE} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-black text-slate-800">
                      {t?.name} · vs {h.opponentName}
                    </p>
                    <p className="text-sm font-black text-slate-800">
                      {h.correct}/{h.total}
                    </p>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/80">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: t?.color }} />
                  </div>
                  <p className="mt-1.5 text-[11px] font-bold text-slate-500">
                    {h.result === "win" ? "Won" : h.result === "lose" ? "Lost" : "Draw"} · {h.myScore} – 
                    {h.opponentScore} pts
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── topic picker ──────────────────────────────────────────── */

function TopicPicker({
  topics,
  onBack,
  onPick,
}: {
 
  topics: BattleTopic[];
  onBack: () => void;
  onPick: (id: string) => void;
}) {
  return (
    <div className="-mt-5 pb-10 md:mt-0">
      <div
        className="relative -mx-4 overflow-hidden rounded-b-[36px] px-5 pb-16 pt-5 text-white md:mx-0 md:rounded-[32px]"
        style={{ background: `linear-gradient(160deg, #7C3AED, ${VIOLET})` }}
      >
        <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10" />
        <button
          onClick={onBack}
          className="relative grid h-10 w-10 place-items-center rounded-full bg-white"
          style={{ color: VIOLET }}
          aria-label="Back"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h1 className="relative mt-4 text-3xl font-black">Choose a Topic</h1>
        <p className="relative mt-1 text-sm font-semibold text-white/80">
          {QUESTIONS_PER_MATCH} questions · {SECONDS_PER_QUESTION}s each · live opponent
        </p>
      </div>

      <div className="relative -mt-10 space-y-3 rounded-[28px] bg-white p-3 shadow-elegant">
        {topics.map((t: BattleTopic, i) => (
          <motion.button
            key={t.id}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onPick(t.id)}
            className="flex w-full items-center gap-3 rounded-3xl p-3.5 text-left"
            style={{ background: t.tint }}
          >
            <NumberBadge n={i + 1} color={t.color} />
            <div className="min-w-0 flex-1">
              <p className="text-base font-extrabold text-slate-800">
                <span className="inline-flex items-center gap-1.5"><TopicIcon id={t.id} size={18} /> {t.name}</span>
              </p>
              <p className="text-xs text-slate-500">{QUESTIONS_PER_MATCH} questions</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <Timer className="h-5 w-5" style={{ color: t.color }} />
              <span className="text-sm font-black text-slate-800">{SECONDS_PER_QUESTION}s</span>
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

/* ── game screens ──────────────────────────────────────────── */

function GameScreen({
  engine,
  state,
  onExit,
  onChangeTopic,
}: {
  engine: BattleEngine;
  state: BattleState;
  onExit: () => void;
  onChangeTopic: () => void;
}) {
  switch (state.phase) {
    case "searching":
      return <Searching state={state} onCancel={onExit} onBot={() => engine.playBot()} />;
    case "matched":
    case "countdown":
      return <VersusIntro state={state} onCancel={onExit} />;
    case "question":
    case "reveal":
      return <QuestionView engine={engine} state={state} onExit={onExit} />;
    case "finished":
      return (
        <ResultView
          state={state}
          onRematch={() => engine.requestRematch()}
          onNewOpponent={() => state.topicId && engine.findMatch(state.topicId)}
          onChangeTopic={onChangeTopic}
          onHome={onExit}
        />
      );
    default:
      return null;
  }
}

function GameFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),20px)] text-white">
      <div className="pointer-events-none absolute -right-20 top-10 h-64 w-64 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -left-24 bottom-24 h-56 w-56 rounded-full bg-white/[0.07]" />
      {children}
    </div>
  );
}

function useSecondsSince(start: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, Math.floor((now - start) / 1000));
}

function Searching({ state, onCancel, onBot }: { state: BattleState; onCancel: () => void; onBot: () => void }) {
  const secs = useSecondsSince(state.searchStartedAt);
  const topic = getTopic(state.topicId ?? "");
  const showBot = !state.online || !!state.error || secs >= 8;

  return (
    <GameFrame>
      <div className="relative flex items-center justify-between">
        <button onClick={onCancel} className="grid h-10 w-10 place-items-center rounded-full bg-white/20" aria-label="Cancel">
          <X className="h-5 w-5" />
        </button>
        <span className="rounded-full bg-white/20 px-4 py-1.5 text-sm font-black">
          <span className="inline-flex items-center gap-1.5 align-middle">{topic && <TopicIcon id={topic.id} size={20} className="rounded-full bg-white p-[2px]" />} {topic?.name}</span>
        </span>
        <SoundToggle />
      </div>

      <div className="relative flex flex-1 flex-col items-center justify-center text-center">
        <div className="relative grid place-items-center">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="absolute h-28 w-28 rounded-full border-4 border-white/40"
              animate={{ scale: [1, 2.3], opacity: [0.7, 0] }}
              transition={{ duration: 2, repeat: Infinity, delay: i * 0.66, ease: "easeOut" }}
            />
          ))}
          <Avatar player={state.me} size={112} ring="rgba(255,255,255,0.35)" />
        </div>
        <h2 className="mt-14 text-2xl font-black">
          {state.online && !state.error ? "Finding an opponent…" : "Live mode unavailable"}
        </h2>
        <p className="mt-2 text-sm font-semibold text-white/75">
          {state.error ??
            (state.online
              ? `Looking for players in ${topic?.name} · ${secs}s`
              : "Live battles aren't switched on yet. You can play the bot.")}
        </p>
        {state.online && !state.error && (
          <p className="mt-6 flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-xs font-bold">
            <Users className="h-4 w-4" /> Tip: open the app on another phone to challenge a friend
          </p>
        )}
      </div>

      <div className="relative space-y-3">
        <AnimatePresence>
          {showBot && (
            <motion.button
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={onBot}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-base font-black shadow-xl"
              style={{ color: PURPLE }}
            >
              <Bot className="h-5 w-5" /> Play with Quiz Bot
            </motion.button>
          )}
        </AnimatePresence>
        <button onClick={onCancel} className="w-full rounded-full bg-white/15 py-3.5 text-sm font-black">
          Cancel
        </button>
      </div>
    </GameFrame>
  );
}

function VersusIntro({ state, onCancel }: { state: BattleState; onCancel: () => void }) {
  const [count, setCount] = useState(3);
  useEffect(() => {
    if (state.phase !== "countdown") return;
    setCount(3);
    const t = setInterval(() => setCount((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [state.phase, state.questionIds]);
  useEffect(() => {
    if (state.phase !== "countdown") return;
    if (count > 0) sfx.count();
    else sfx.go();
  }, [count, state.phase]);
  const topic = getTopic(state.topicId ?? "");

  return (
    <GameFrame>
      <div className="relative flex items-center justify-between">
        <button onClick={onCancel} className="grid h-10 w-10 place-items-center rounded-full bg-white/20" aria-label="Leave">
          <X className="h-5 w-5" />
        </button>
        <span className="rounded-full bg-white/20 px-4 py-1.5 text-sm font-black">
          <span className="inline-flex items-center gap-1.5 align-middle">{topic && <TopicIcon id={topic.id} size={20} className="rounded-full bg-white p-[2px]" />} {topic?.name}</span>
        </span>
        <SoundToggle />
      </div>

      <div className="relative flex flex-1 flex-col items-center justify-center">
        <p className="mb-8 text-sm font-black uppercase tracking-[0.3em] text-white/70">Opponent found!</p>
        <div className="flex w-full items-center justify-between">
          <motion.div initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="flex w-32 flex-col items-center">
            <Avatar player={state.me} size={92} ring="#FFFFFF" />
            <p className="mt-3 max-w-full truncate font-black">{state.me.name}</p>
            <p className="text-xs font-bold text-white/70">You</p>
          </motion.div>
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.25, type: "spring" }}
            className="grid h-16 w-16 place-items-center rounded-full text-xl font-black shadow-xl"
            style={{ background: ORANGE }}
          >
            VS
          </motion.div>
          <motion.div initial={{ x: 80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="flex w-32 flex-col items-center">
            <Avatar player={state.opponent} size={92} ring="#FFFFFF" />
            <p className="mt-3 max-w-full truncate font-black">{state.opponent?.name}</p>
            <p className="text-xs font-bold text-white/70">{state.opponent?.isBot ? "Bot" : "Opponent"}</p>
          </motion.div>
        </div>

        <div className="mt-14 h-28">
          {state.phase === "countdown" ? (
            <AnimatePresence mode="popLayout">
              <motion.p
                key={count}
                initial={{ scale: 2, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                className="text-8xl font-black"
              >
                {count === 0 ? "GO!" : count}
              </motion.p>
            </AnimatePresence>
          ) : (
            <p className="text-sm font-bold text-white/75">Connecting…</p>
          )}
        </div>
      </div>
    </GameFrame>
  );
}

function useQuestionClock(state: BattleState) {
  const [left, setLeft] = useState(SECONDS_PER_QUESTION);
  useEffect(() => {
    if (state.phase !== "question") return;
    const tick = () => {
      const elapsed = (performance.now() - state.questionStartedAt) / 1000;
      setLeft(Math.max(0, SECONDS_PER_QUESTION - elapsed));
    };
    tick();
    const t = setInterval(tick, 100);
    return () => clearInterval(t);
  }, [state.phase, state.questionStartedAt]);
  return left;
}

function QuestionView({ engine, state, onExit }: { engine: BattleEngine; state: BattleState; onExit: () => void }) {
  const left = useQuestionClock(state);
  useEnsureBattleQuestion(state.topicId ?? "", state.questionIds[state.index] ?? "");
  const topic = getTopic(state.topicId ?? "");
  const q = getQuestion(state.topicId ?? "", state.questionIds[state.index] ?? "");
  const opp = state.opponent;
  const mine = state.answers[state.me.id]?.[state.index];
  const theirs = opp ? state.answers[opp.id]?.[state.index] : undefined;
  const reveal = state.phase === "reveal";
  const timeUp = left <= 0 && !mine;
  const locked = !!mine || reveal || timeUp;
  const pct = reveal ? 0 : (left / SECONDS_PER_QUESTION) * 100;
  const [confirmExit, setConfirmExit] = useState(false);
  const whole = Math.ceil(left);
  useEffect(() => {
    if (state.phase === "question" && !mine && whole > 0 && whole <= 5) sfx.tick(whole <= 2);
  }, [whole]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!q || !opp) return null;

  return (
    <GameFrame>
      {/* Scoreboard */}
      <div className="relative flex items-center gap-3">
        <button onClick={() => setConfirmExit(true)} className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-white/20" aria-label="Quit">
          <X className="h-5 w-5" />
        </button>
        <div className="flex flex-1 items-center justify-between rounded-full bg-white/15 p-1.5">
          <PlayerChip player={state.me} score={state.scores[state.me.id] ?? 0} answered={!!mine} />
          <span className="text-xs font-black text-white/70">VS</span>
          <PlayerChip player={opp} score={state.scores[opp.id] ?? 0} answered={!!theirs} right />
        </div>
      </div>

      {/* Progress */}
      <div className="relative mt-5 flex items-center justify-between text-sm font-black">
        <span>
          Question {state.index + 1}
          <span className="text-white/60">/{state.questionIds.length}</span>
        </span>
        <span className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1">
            <Clock3 className="h-4 w-4" /> {Math.ceil(left)}s
          </span>
          <SoundToggle />
        </span>
      </div>
      <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-white/20">
        <div
          className="h-full rounded-full transition-[width] duration-100 ease-linear"
          style={{ width: `${pct}%`, background: left < 5 ? "#FF5A5A" : ORANGE }}
        />
      </div>

      {/* Question card (no exit animation, so a throttled/background tab never gets stuck) */}
        <motion.div
          key={state.index}
          initial={{ opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="relative mt-6 flex flex-1 flex-col"
        >
          <div className="rounded-[28px] bg-white p-6 text-center text-slate-900 shadow-2xl">
            <p className="text-xs font-black uppercase tracking-widest" style={{ color: topic?.color }}>
              <span className="inline-flex items-center gap-1.5 align-middle">{topic && <TopicIcon id={topic.id} size={20} className="rounded-full bg-white p-[2px]" />} {topic?.name}</span>
            </p>
            <h2 className="mt-3 text-[22px] font-black leading-snug"><MathText>{q.q}</MathText></h2>
          </div>

          <div className="mt-5 grid gap-3">
            {q.o.map((opt, i) => {
              const isCorrect = i === q.a;
              const pickedByMe = mine?.choice === i;
              const pickedByOpp = reveal && theirs?.choice === i;
              let bg = "#FFFFFF";
              let border = "transparent";
              if (reveal && isCorrect) {
                bg = "#DCFCE7";
                border = "#22C55E";
              } else if (reveal && pickedByMe) {
                bg = "#FEE2E2";
                border = "#EF4444";
              } else if (pickedByMe) {
                bg = OPTION_TINTS[i];
                border = OPTION_COLORS[i];
              }
              return (
                <motion.button
                  key={i}
                  whileTap={locked ? undefined : { scale: 0.97 }}
                  disabled={locked}
                  onClick={() => engine.answer(i)}
                  className="flex items-center gap-3 rounded-2xl border-[3px] px-4 py-3.5 text-left text-slate-800 shadow-lg disabled:cursor-default"
                  style={{ background: bg, borderColor: border, opacity: locked && !pickedByMe && !(reveal && isCorrect) ? 0.75 : 1 }}
                >
                  <span
                    className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-full text-sm font-black text-white"
                    style={{ background: OPTION_COLORS[i] }}
                  >
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="min-w-0 flex-1 text-[15px] font-bold"><MathText>{opt}</MathText></span>
                  {reveal && isCorrect && <Check className="h-5 w-5 text-green-600" strokeWidth={3} />}
                  {reveal && pickedByMe && !isCorrect && <X className="h-5 w-5 text-red-500" strokeWidth={3} />}
                  {pickedByOpp && <Avatar player={opp} size={26} />}
                </motion.button>
              );
            })}
          </div>

          {/* Status line */}
          <div className="mt-5 min-h-[44px] text-center">
            {reveal ? (
              <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 font-black shadow-lg" style={{ color: mine?.correct ? "#16A34A" : "#EF4444" }}>
                {mine?.correct ? (
                  <>
                    <Zap className="h-4 w-4" /> +{mine.points} pts · {(mine.timeMs / 1000).toFixed(1)}s
                  </>
                ) : mine?.choice == null ? (
                  "Time up"
                ) : (
                  "Wrong answer"
                )}
              </motion.div>
            ) : mine ? (
              <p className="text-sm font-bold text-white/80">
                {theirs ? "Both answered!" : `Waiting for ${opp.name}…`}
              </p>
            ) : timeUp ? (
              <p className="text-sm font-bold text-white/80">Time up!</p>
            ) : theirs ? (
              <p className="text-sm font-bold text-white">{opp.name} has answered</p>
            ) : null}
          </div>
        </motion.div>

      <AnimatePresence>
        {confirmExit && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-10 grid place-items-center bg-black/50 p-6">
            <div className="w-full max-w-xs rounded-3xl bg-white p-6 text-center text-slate-900">
              <h3 className="mt-2 text-lg font-black">Leave the battle?</h3>
              <p className="mt-1 text-sm text-slate-500">Your opponent will win this match.</p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button onClick={() => setConfirmExit(false)} className="rounded-full bg-slate-100 py-3 text-sm font-black">
                  Stay
                </button>
                <button onClick={onExit} className="rounded-full py-3 text-sm font-black text-white" style={{ background: "#EF4444" }}>
                  Leave
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </GameFrame>
  );
}

function PlayerChip({ player, score, answered, right }: { player: Player; score: number; answered: boolean; right?: boolean }) {
  return (
    <div className={`flex min-w-0 items-center gap-2 ${right ? "flex-row-reverse text-right" : ""}`}>
      <div className="relative">
        <Avatar player={player} size={38} />
        {answered && (
          <span className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full bg-green-500 ring-2 ring-white">
            <Check className="h-2.5 w-2.5 text-white" strokeWidth={4} />
          </span>
        )}
      </div>
      <div className="min-w-0">
        <p className="max-w-[80px] truncate text-[11px] font-bold text-white/80">{player.name}</p>
        <motion.p key={score} initial={{ scale: 1.4 }} animate={{ scale: 1 }} className="text-base font-black leading-none">
          {score}
        </motion.p>
      </div>
    </div>
  );
}

function ResultView({
  state,
  onRematch,
  onNewOpponent,
  onChangeTopic,
  onHome,
}: {
  state: BattleState;
  onRematch: () => void;
  onNewOpponent: () => void;
  onChangeTopic: () => void;
  onHome: () => void;
}) {
  const opp = state.opponent!;
  const my = state.scores[state.me.id] ?? 0;
  const their = state.scores[opp.id] ?? 0;
  const myCorrect = (state.answers[state.me.id] ?? []).filter((a) => a?.correct).length;
  const oppCorrect = (state.answers[opp.id] ?? []).filter((a) => a?.correct).length;
  const total = state.questionIds.length;
  const result = state.opponentLeft || my > their ? "win" : my < their ? "lose" : "draw";
  const title = result === "win" ? "You won" : result === "lose" ? "You lost" : "It's a draw";
  const [showReview, setShowReview] = useState(false);

  const rematchLabel = state.rematch.me
    ? `Waiting for ${opp.name}…`
    : state.rematch.opponent
      ? `${opp.name} wants a rematch!`
      : "Rematch";

  return (
    <div className="mx-auto min-h-full w-full max-w-md pb-[max(env(safe-area-inset-bottom),24px)]">
      {/* Hero */}
      <div
        className="relative overflow-hidden rounded-b-[40px] px-6 pb-24 pt-[max(env(safe-area-inset-top),28px)] text-center text-white"
        style={{
          background:
            result === "win"
              ? `${ORANGE}`
              : result === "lose"
                ? VIOLET
                : "#7C3AED",
        }}
      >
        <p className="relative text-sm font-bold text-white/80">Result</p>
        <motion.h1
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 14 }}
          className="relative mt-1 text-[36px] font-extrabold tracking-tight"
        >
          {title}
        </motion.h1>
        {state.opponentLeft && <p className="relative text-sm font-bold text-white/85">{opp.name} left the battle</p>}
        <motion.div
          initial={{ rotate: -30, scale: 0 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ delay: 0.2, type: "spring" }}
          className="relative mx-auto mt-6 grid h-28 w-28 place-items-center rounded-full bg-white/25 text-[64px]"
        >
          {result === "win" ? "🏅" : result === "lose" ? "💪" : "🤝"}
        </motion.div>
      </div>

      {/* VS card */}
      <div className="relative -mt-16 px-5">
        <div className="rounded-[32px] bg-white p-5 shadow-elegant">
          <div className="flex items-start justify-between">
            <ResultPlayer player={state.me} label="You" score={my} correct={myCorrect} total={total} crowned={result === "win"} />
            <span className="mt-9 text-lg font-black text-slate-400">VS</span>
            <ResultPlayer player={opp} label={opp.isBot ? "Bot" : "Opponent"} score={their} correct={oppCorrect} total={total} crowned={result === "lose"} />
          </div>
        </div>

        {/* Actions */}
        <div className="mt-5 space-y-3">
          {!state.opponentLeft && (
            <button
              onClick={onRematch}
              disabled={state.rematch.me}
              className="flex w-full items-center justify-center gap-2 rounded-full py-4 text-base font-black text-white shadow-glow disabled:opacity-80"
              style={{ background: `linear-gradient(135deg, ${PURPLE}, #8B5CF6)` }}
            >
              <RotateCcw className={`h-5 w-5 ${state.rematch.me ? "animate-spin" : ""}`} /> {rematchLabel}
            </button>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button onClick={onNewOpponent} className="flex items-center justify-center gap-2 rounded-full py-3.5 text-sm font-black text-white" style={{ background: ORANGE }}>
              <Shuffle className="h-4 w-4" /> New opponent
            </button>
            <button onClick={onChangeTopic} className="flex items-center justify-center gap-2 rounded-full bg-brand-100 py-3.5 text-sm font-black" style={{ color: PURPLE }}>
              <Trophy className="h-4 w-4" /> Change topic
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => setShowReview((v) => !v)} className="rounded-full bg-white py-3.5 text-sm font-black text-slate-700 shadow-card">
              {showReview ? "Hide answers" : "Review answers"}
            </button>
            <button onClick={onHome} className="flex items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-black text-slate-700 shadow-card">
              <HomeIcon className="h-4 w-4" /> Home
            </button>
          </div>
        </div>

        <AnimatePresence>
          {showReview && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-5 space-y-3 overflow-hidden">
              {state.questionIds.map((qid, i) => {
                const q = getQuestion(state.topicId ?? "", qid);
                const a = state.answers[state.me.id]?.[i];
                if (!q) return null;
                return (
                  <div key={qid} className="flex gap-3 rounded-3xl p-3.5" style={{ background: a?.correct ? "#DCFCE7" : "#FEE2E2" }}>
                    <NumberBadge n={i + 1} color={a?.correct ? "#22C55E" : "#EF4444"} />
                    <div className="min-w-0 flex-1 text-slate-800">
                      <div className="text-sm font-black"><MathText>{q.q}</MathText></div>
                      <p className="mt-1 text-xs font-bold text-slate-600">
                        ✅ <MathText>{q.o[q.a]}</MathText>
                        {a && !a.correct && <> · You: {a.choice == null ? "no answer" : <MathText>{q.o[a.choice]}</MathText>}</>}
                      </p>
                    </div>
                    <span className="text-sm font-black text-slate-700">+{a?.points ?? 0}</span>
                  </div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function ResultPlayer({
  player,
  label,
  score,
  correct,
  total,
  crowned,
}: {
  player: Player;
  label: string;
  score: number;
  correct: number;
  total: number;
  crowned: boolean;
}) {
  return (
    <div className="flex w-[42%] flex-col items-center text-center text-slate-900">
      <div className="relative">
        {crowned && (
          <Crown className="absolute -top-6 left-1/2 h-8 w-8 -translate-x-1/2 fill-amber-400 text-amber-500" />
        )}
        <Avatar player={player} size={76} ring={crowned ? "#FBBF24" : "#EDE9FE"} />
      </div>
      <p className="mt-3 max-w-full truncate text-sm font-black">{player.name}</p>
      <p className="text-[11px] font-bold text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-black" style={{ color: crowned ? ORANGE : PURPLE }}>
        {score}
      </p>
      <p className="text-xs font-bold text-slate-500">
        {correct}/{total} correct
      </p>
    </div>
  );
}
