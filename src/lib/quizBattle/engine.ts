/**
 * Quiz Battle engine — real-time 1v1 quiz over Supabase Realtime.
 *
 * Matchmaking: every searching player tracks presence in a per-topic lobby
 * channel. Players are sorted by join time and paired (0-1, 2-3 …); the first
 * player of a pair is the host. Both then join a private match channel.
 *
 * Gameplay is host-authoritative: the host sends each question, collects both
 * answers (or waits for the timer), then broadcasts the reveal with the final
 * answers so both screens always show identical scores.
 *
 * When no opponent is around the player can battle a clearly-labelled bot.
 */
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  getQuestion,
  pickQuestionIds,
  scoreFor,
  QUESTIONS_PER_MATCH,
  SECONDS_PER_QUESTION,
} from "./questions";

export interface Player {
  id: string;
  name: string;
  avatar: string | null;
  isBot?: boolean;
}

export interface AnswerRec {
  choice: number | null;
  timeMs: number;
  correct: boolean;
  points: number;
}

export type Phase =
  | "idle"
  | "searching"
  | "matched"
  | "countdown"
  | "question"
  | "reveal"
  | "finished";

export interface BattleState {
  phase: Phase;
  topicId: string | null;
  me: Player;
  opponent: Player | null;
  isHost: boolean;
  vsBot: boolean;
  questionIds: string[];
  index: number;
  /** performance.now() when the current question appeared on this device */
  questionStartedAt: number;
  answers: Record<string, (AnswerRec | undefined)[]>;
  scores: Record<string, number>;
  opponentLeft: boolean;
  rematch: { me: boolean; opponent: boolean };
  searchStartedAt: number;
  online: boolean;
  error: string | null;
}

export interface BattleHistoryItem {
  topicId: string;
  opponentName: string;
  vsBot: boolean;
  myScore: number;
  opponentScore: number;
  correct: number;
  total: number;
  result: "win" | "lose" | "draw";
  at: number;
}

const REVEAL_MS = 2200;
const COUNTDOWN_MS = 3200;
const HANDSHAKE_TIMEOUT_MS = 8000;

const historyKey = (userId: string) => `qb_history:${userId}`;

export function readHistory(userId: string): BattleHistoryItem[] {
  try {
    return JSON.parse(localStorage.getItem(historyKey(userId)) ?? "[]");
  } catch {
    return [];
  }
}

function pushHistory(userId: string, item: BattleHistoryItem) {
  const list = [item, ...readHistory(userId)].slice(0, 30);
  localStorage.setItem(historyKey(userId), JSON.stringify(list));
}

type PresenceMeta = Player & { joinedAt: number };

export class BattleEngine {
  private state: BattleState;
  private listeners = new Set<() => void>();
  private lobby: RealtimeChannel | null = null;
  private match: RealtimeChannel | null = null;
  private matchId: string | null = null;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private handshakeTimer: ReturnType<typeof setTimeout> | null = null;
  private questionTimer: ReturnType<typeof setTimeout> | null = null;
  private revealed = new Set<number>();
  private joinedAt = 0;
  private round = 0;

  constructor(me: Player, private historyOwner: string) {
    this.state = {
      phase: "idle",
      topicId: null,
      me,
      opponent: null,
      isHost: false,
      vsBot: false,
      questionIds: [],
      index: -1,
      questionStartedAt: 0,
      answers: {},
      scores: {},
      opponentLeft: false,
      rematch: { me: false, opponent: false },
      searchStartedAt: 0,
      online: isSupabaseConfigured,
      error: null,
    };
  }

  /* ── store plumbing (useSyncExternalStore) ───────────────── */
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = () => this.state;
  private set(patch: Partial<BattleState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }
  private later(ms: number, fn: () => void) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    this.timers.add(t);
    return t;
  }
  private clearTimers() {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.handshakeTimer = null;
    this.questionTimer = null;
  }

  /* ── public API ──────────────────────────────────────────── */

  findMatch(topicId: string) {
    this.teardown();
    this.set({
      phase: "searching",
      topicId,
      opponent: null,
      vsBot: false,
      opponentLeft: false,
      error: null,
      searchStartedAt: Date.now(),
      rematch: { me: false, opponent: false },
    });
    if (!supabase) return; // UI offers the bot
    this.joinLobby(topicId);
  }

  playBot(topicId?: string) {
    const topic = topicId ?? this.state.topicId;
    if (!topic) return;
    this.teardown();
    const bot: Player = { id: "bot", name: "Quiz Bot", avatar: null, isBot: true };
    this.set({
      phase: "matched",
      topicId: topic,
      opponent: bot,
      isHost: true,
      vsBot: true,
      opponentLeft: false,
      error: null,
      rematch: { me: false, opponent: false },
    });
    this.later(900, () => this.hostStartRound());
  }

  answer(choice: number) {
    const s = this.state;
    if (s.phase !== "question") return;
    if (s.answers[s.me.id]?.[s.index]) return;
    const timeMs = Math.round(performance.now() - s.questionStartedAt);
    this.recordAnswer(s.me.id, s.index, choice, timeMs);
    this.send("ans", { index: s.index, playerId: s.me.id, choice, timeMs });
    if (s.isHost) this.hostCheckBoth(s.index);
  }

  requestRematch() {
    const s = this.state;
    if (s.phase !== "finished" || s.opponentLeft) return;
    if (s.vsBot) {
      this.set({ rematch: { me: true, opponent: true } });
      this.later(500, () => this.hostStartRound());
      return;
    }
    this.set({ rematch: { ...s.rematch, me: true } });
    this.send("rematch", { playerId: s.me.id });
    this.maybeStartRematch();
  }

  leave() {
    this.send("bye", { playerId: this.state.me.id });
    this.teardown();
    this.set({ phase: "idle", opponent: null, vsBot: false, questionIds: [], index: -1 });
  }

  destroy() {
    this.leave();
  }

  /* ── matchmaking ─────────────────────────────────────────── */

  private joinLobby(topicId: string) {
    if (!supabase) return;
    const me = this.state.me;
    this.joinedAt = Date.now();
    const ch = supabase.channel(`qb-lobby-${topicId}`, {
      config: { presence: { key: me.id }, broadcast: { self: false } },
    });
    ch.on("presence", { event: "sync" }, () => this.onLobbySync(ch));
    ch.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await ch.track({ ...me, joinedAt: this.joinedAt } satisfies PresenceMeta);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        this.set({ error: "Live server se connect nahi ho paaya. Bot ke saath khelein." });
      }
    });
    this.lobby = ch;
  }

  private onLobbySync(ch: RealtimeChannel) {
    if (this.matchId || this.state.phase !== "searching") return;
    const state = ch.presenceState<PresenceMeta>();
    const players = Object.values(state)
      .map((metas) => metas[0])
      .filter((p): p is PresenceMeta & { presence_ref: string } => Boolean(p?.id))
      .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));

    const myIdx = players.findIndex((p) => p.id === this.state.me.id);
    if (myIdx < 0) return;
    const pairStart = myIdx - (myIdx % 2);
    const pair = players.slice(pairStart, pairStart + 2);
    if (pair.length < 2) return;

    const [host, guest] = pair;
    const isHost = host.id === this.state.me.id;
    const opp = isHost ? guest : host;
    this.joinMatch(`${host.id}_${guest.id}`, isHost, {
      id: opp.id,
      name: opp.name,
      avatar: opp.avatar ?? null,
    });
  }

  private joinMatch(matchId: string, isHost: boolean, opponent: Player) {
    if (!supabase) return;
    this.matchId = matchId;
    this.set({ phase: "matched", isHost, opponent });
    const me = this.state.me;
    const ch = supabase.channel(`qb-match-${matchId}`, {
      config: { presence: { key: me.id }, broadcast: { self: false } },
    });

    ch.on("presence", { event: "sync" }, () => {
      const ids = Object.keys(ch.presenceState());
      if (
        this.state.isHost &&
        this.state.phase === "matched" &&
        ids.includes(me.id) &&
        ids.includes(opponent.id)
      ) {
        this.later(300, () => {
          if (this.state.phase === "matched" && this.matchId === matchId) this.hostStartRound();
        });
      }
    });
    ch.on("presence", { event: "leave" }, ({ key }) => {
      if (key === this.state.opponent?.id) this.onOpponentLeft();
    });
    ch.on("broadcast", { event: "start" }, ({ payload }) => this.applyStart(payload.questionIds));
    ch.on("broadcast", { event: "q" }, ({ payload }) => this.applyQuestion(payload.index));
    ch.on("broadcast", { event: "ans" }, ({ payload }) => {
      this.recordAnswer(payload.playerId, payload.index, payload.choice, payload.timeMs);
      if (this.state.isHost) this.hostCheckBoth(payload.index);
    });
    ch.on("broadcast", { event: "reveal" }, ({ payload }) =>
      this.applyReveal(payload.index, payload.answers),
    );
    ch.on("broadcast", { event: "end" }, () => this.applyEnd());
    ch.on("broadcast", { event: "rematch" }, () => {
      this.set({ rematch: { ...this.state.rematch, opponent: true } });
      this.maybeStartRematch();
    });
    ch.on("broadcast", { event: "bye" }, () => this.onOpponentLeft());

    ch.subscribe(async (status) => {
      if (status === "SUBSCRIBED") await ch.track({ ...me, joinedAt: Date.now() });
    });
    this.match = ch;

    // If the other side never shows up, drop the match and keep searching.
    this.handshakeTimer = this.later(HANDSHAKE_TIMEOUT_MS, () => {
      if (this.state.phase !== "matched" || this.matchId !== matchId) return;
      this.leaveMatchChannel();
      this.set({ phase: "searching", opponent: null });
      if (this.lobby) this.onLobbySync(this.lobby);
    });
  }

  private onOpponentLeft() {
    const s = this.state;
    if (s.vsBot || s.opponentLeft || s.phase === "idle" || s.phase === "searching") return;
    if (s.phase === "matched") {
      // Opponent vanished before the game began: back to searching.
      this.leaveMatchChannel();
      this.set({ phase: "searching", opponent: null });
      if (this.lobby) this.onLobbySync(this.lobby);
      return;
    }
    this.set({ opponentLeft: true });
    if (s.phase !== "finished") {
      this.clearTimers();
      this.applyEnd();
    }
  }

  /* ── host-side game flow ─────────────────────────────────── */

  private hostStartRound() {
    const topicId = this.state.topicId;
    if (!topicId) return;
    const questionIds = pickQuestionIds(topicId, QUESTIONS_PER_MATCH);
    this.send("start", { questionIds });
    this.applyStart(questionIds);
  }

  private hostShowQuestion(index: number) {
    this.send("q", { index });
    this.applyQuestion(index);
    if (this.questionTimer) clearTimeout(this.questionTimer);
    this.questionTimer = this.later(SECONDS_PER_QUESTION * 1000 + 600, () => this.hostReveal(index));
    if (this.state.vsBot) this.scheduleBotAnswer(index);
  }

  private hostCheckBoth(index: number) {
    const s = this.state;
    if (s.index !== index || s.phase !== "question" || !s.opponent) return;
    if (s.answers[s.me.id]?.[index] && s.answers[s.opponent.id]?.[index]) {
      this.later(350, () => this.hostReveal(index));
    }
  }

  private hostReveal(index: number) {
    if (this.revealed.has(index)) return;
    this.revealed.add(index);
    const s = this.state;
    if (!s.opponent) return;
    const answers: Record<string, { choice: number | null; timeMs: number } | null> = {};
    for (const id of [s.me.id, s.opponent.id]) {
      const a = s.answers[id]?.[index];
      answers[id] = a ? { choice: a.choice, timeMs: a.timeMs } : null;
    }
    this.send("reveal", { index, answers });
    this.applyReveal(index, answers);
    this.later(REVEAL_MS, () => {
      if (this.state.phase !== "reveal" || this.state.index !== index) return;
      if (index + 1 < this.state.questionIds.length) this.hostShowQuestion(index + 1);
      else {
        this.send("end", {});
        this.applyEnd();
      }
    });
  }

  private maybeStartRematch() {
    const s = this.state;
    if (s.isHost && s.rematch.me && s.rematch.opponent && s.phase === "finished") {
      this.later(400, () => this.hostStartRound());
    }
  }

  private scheduleBotAnswer(index: number) {
    const qid = this.state.questionIds[index];
    const q = this.state.topicId ? getQuestion(this.state.topicId, qid) : undefined;
    if (!q) return;
    const delay = 2500 + Math.random() * 8500;
    const correct = Math.random() < 0.65;
    const wrong = [0, 1, 2, 3].filter((i) => i !== q.a);
    const choice = correct ? q.a : wrong[Math.floor(Math.random() * wrong.length)];
    this.later(delay, () => {
      if (this.state.index !== index || this.state.phase !== "question") return;
      this.recordAnswer("bot", index, choice, Math.round(delay));
      this.hostCheckBoth(index);
    });
  }

  /* ── state appliers (run on both devices) ────────────────── */

  private applyStart(questionIds: string[]) {
    if (this.handshakeTimer) {
      clearTimeout(this.handshakeTimer);
      this.timers.delete(this.handshakeTimer);
      this.handshakeTimer = null;
    }
    this.leaveLobbyChannel();
    this.revealed.clear();
    this.round += 1;
    const s = this.state;
    const ids = [s.me.id, s.opponent?.id ?? "opponent"];
    this.set({
      phase: "countdown",
      questionIds,
      index: -1,
      answers: Object.fromEntries(ids.map((id) => [id, []])),
      scores: Object.fromEntries(ids.map((id) => [id, 0])),
      rematch: { me: false, opponent: false },
    });
    if (s.isHost) {
      const round = this.round;
      this.later(COUNTDOWN_MS, () => {
        if (this.round === round && this.state.phase === "countdown") this.hostShowQuestion(0);
      });
    }
  }

  private applyQuestion(index: number) {
    this.set({ phase: "question", index, questionStartedAt: performance.now() });
  }

  private recordAnswer(playerId: string, index: number, choice: number | null, timeMs: number) {
    const s = this.state;
    if (s.answers[playerId]?.[index]) return;
    const q = s.topicId ? getQuestion(s.topicId, s.questionIds[index]) : undefined;
    const correct = choice !== null && q?.a === choice;
    const rec: AnswerRec = { choice, timeMs, correct, points: scoreFor(correct, timeMs) };
    const list = [...(s.answers[playerId] ?? [])];
    list[index] = rec;
    this.set({ answers: { ...s.answers, [playerId]: list } });
  }

  private applyReveal(
    index: number,
    final: Record<string, { choice: number | null; timeMs: number } | null>,
  ) {
    const s = this.state;
    const q = s.topicId ? getQuestion(s.topicId, s.questionIds[index]) : undefined;
    const answers = { ...s.answers };
    for (const [id, a] of Object.entries(final)) {
      const choice = a?.choice ?? null;
      const timeMs = a?.timeMs ?? SECONDS_PER_QUESTION * 1000;
      const correct = choice !== null && q?.a === choice;
      const list = [...(answers[id] ?? [])];
      list[index] = { choice, timeMs, correct, points: scoreFor(correct, timeMs) };
      answers[id] = list;
    }
    const scores: Record<string, number> = {};
    for (const [id, list] of Object.entries(answers)) {
      scores[id] = list.reduce((sum, a) => sum + (a?.points ?? 0), 0);
    }
    this.set({ phase: "reveal", index, answers, scores });
  }

  private applyEnd() {
    if (this.state.phase === "finished") return;
    const s = this.state;
    this.set({ phase: "finished" });
    if (!s.topicId || !s.opponent) return;
    const my = s.scores[s.me.id] ?? 0;
    const opp = s.scores[s.opponent.id] ?? 0;
    const result: BattleHistoryItem["result"] = s.opponentLeft
      ? "win"
      : my > opp
        ? "win"
        : my < opp
          ? "lose"
          : "draw";
    pushHistory(this.historyOwner, {
      topicId: s.topicId,
      opponentName: s.opponent.name,
      vsBot: s.vsBot,
      myScore: my,
      opponentScore: opp,
      correct: (s.answers[s.me.id] ?? []).filter((a) => a?.correct).length,
      total: s.questionIds.length,
      result,
      at: Date.now(),
    });
  }

  /* ── transport helpers ───────────────────────────────────── */

  private send(event: string, payload: Record<string, unknown>) {
    if (this.state.vsBot || !this.match) return;
    void this.match.send({ type: "broadcast", event, payload });
  }

  private leaveLobbyChannel() {
    if (this.lobby && supabase) {
      void this.lobby.untrack();
      void supabase.removeChannel(this.lobby);
    }
    this.lobby = null;
  }

  private leaveMatchChannel() {
    if (this.match && supabase) {
      void this.match.untrack();
      void supabase.removeChannel(this.match);
    }
    this.match = null;
    this.matchId = null;
  }

  private teardown() {
    this.clearTimers();
    this.leaveLobbyChannel();
    this.leaveMatchChannel();
    this.revealed.clear();
  }
}
