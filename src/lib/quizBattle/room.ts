/**
 * Friend Rooms for Quiz Battle: play with 2–7 friends using a 4-digit room code.
 *
 * Runs over Supabase Realtime like the 1v1 engine, on one channel per room (`qb-room-<code>`).
 * The room creator is the host: they pick the topic and number of rounds, and run the
 * questions/timer. Everyone else follows the host's broadcasts, so all screens show the
 * same question and the same scores. If the host leaves, the next player to have joined
 * takes over and the game continues.
 *
 * Players who join while a round is running wait and join from the next round.
 */
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { getQuestion, getTopic, playableQuestions, scoreFor, QUESTIONS_PER_MATCH, SECONDS_PER_QUESTION } from "./questions";
import type { AnswerRec, Player } from "./engine";

export const MAX_ROOM_PLAYERS = 7; // you + 6 friends
export const MIN_ROOM_PLAYERS = 2;
export const MAX_ROUNDS = 4;

const REVEAL_MS = 2400;
const COUNTDOWN_MS = 3200;
const JOIN_TIMEOUT_MS = 6000;

export type RoomPhase =
  | "idle"
  | "connecting"
  | "lobby"
  | "waiting" // joined while a round was running; plays from the next round
  | "countdown"
  | "question"
  | "reveal"
  | "roundEnd"
  | "finished";

export interface RoomState {
  phase: RoomPhase;
  code: string | null;
  me: Player;
  isHost: boolean;
  hostId: string | null;
  /** Everyone in the room right now, in join order. */
  players: Player[];
  /** Players taking part in the current round (fixed when the round starts). */
  roundPlayers: Player[];
  topicId: string | null;
  totalRounds: number;
  round: number;
  questionIds: string[];
  index: number;
  questionStartedAt: number;
  answers: Record<string, (AnswerRec | undefined)[]>;
  /** Points in the current round. */
  roundScores: Record<string, number>;
  /** Points across all rounds so far. */
  totals: Record<string, number>;
  /** Names of everyone who has played, so the leaderboard still shows players who left. */
  names: Record<string, Player>;
  error: string | null;
  online: boolean;
}

type Meta = Player & { joinedAt: number; host?: boolean };

/** What the host sends so newcomers (and everyone after a host change) share one view of the room. */
interface RoomSnapshot {
  status: "lobby" | "playing" | "roundEnd" | "finished";
  topicId: string | null;
  totalRounds: number;
  round: number;
  totals: Record<string, number>;
  names: Record<string, Player>;
}

export const randomRoomCode = () => String(1000 + Math.floor(Math.random() * 9000));

export class RoomEngine {
  private state: RoomState;
  private listeners = new Set<() => void>();
  private ch: RealtimeChannel | null = null;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private questionTimer: ReturnType<typeof setTimeout> | null = null;
  private joinTimer: ReturnType<typeof setTimeout> | null = null;
  private revealed = new Set<string>();
  private usedQuestionIds = new Set<string>();
  private joinedAt = 0;
  private createAttempts = 0;

  constructor(me: Player, defaultTopicId: string) {
    this.state = {
      phase: "idle",
      code: null,
      me,
      isHost: false,
      hostId: null,
      players: [],
      roundPlayers: [],
      topicId: defaultTopicId,
      totalRounds: MAX_ROUNDS,
      round: 0,
      questionIds: [],
      index: -1,
      questionStartedAt: 0,
      answers: {},
      roundScores: {},
      totals: {},
      names: {},
      error: null,
      online: isSupabaseConfigured,
    };
  }

  /* ── store plumbing (useSyncExternalStore) ── */
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = () => this.state;
  private set(patch: Partial<RoomState>) {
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
    this.questionTimer = null;
    this.joinTimer = null;
  }

  /* ── public API ── */

  /** Make a new room with a fresh 4-digit code; this device is the host. */
  createRoom() {
    if (!supabase) {
      this.set({ error: "Live server is not available right now. Please try again later." });
      return;
    }
    this.teardown();
    this.createAttempts = 0;
    this.usedQuestionIds.clear();
    this.set({
      phase: "connecting", isHost: true, hostId: this.state.me.id, error: null,
      round: 0, totals: {}, names: { [this.state.me.id]: this.state.me }, totalRounds: MAX_ROUNDS,
    });
    this.openChannel(randomRoomCode(), true);
  }

  /** Join a friend's room by its 4-digit code. */
  joinRoom(code: string) {
    const clean = code.replace(/\D/g, "").slice(0, 4);
    if (clean.length !== 4) {
      this.set({ error: "Enter the 4-digit room code." });
      return;
    }
    if (!supabase) {
      this.set({ error: "Live server is not available right now. Please try again later." });
      return;
    }
    this.teardown();
    this.usedQuestionIds.clear();
    this.set({ phase: "connecting", isHost: false, hostId: null, error: null, round: 0, totals: {}, names: {} });
    this.openChannel(clean, false);
  }

  /** Host: choose topic / number of rounds in the lobby. */
  setSettings(patch: { topicId?: string; totalRounds?: number }) {
    const s = this.state;
    if (!s.isHost || (s.phase !== "lobby" && s.phase !== "finished")) return;
    const totalRounds = Math.min(MAX_ROUNDS, Math.max(1, patch.totalRounds ?? s.totalRounds));
    const topicId = patch.topicId && getTopic(patch.topicId) ? patch.topicId : s.topicId;
    this.set({ topicId, totalRounds });
    this.broadcastSnapshot();
  }

  /** Host: start round 1 (or the next round after a round ends). */
  startNextRound() {
    const s = this.state;
    if (!s.isHost || !s.topicId) return;
    if (s.players.length < MIN_ROOM_PLAYERS) {
      this.set({ error: "Wait for at least one friend to join." });
      return;
    }
    if (s.phase === "lobby" || s.phase === "finished") {
      // Fresh game: reset the scoreboard.
      this.usedQuestionIds.clear();
      this.set({ round: 0, totals: {}, error: null });
    } else if (s.phase !== "roundEnd") {
      return;
    }
    const round = this.state.round + 1;
    const questionIds = this.pickQuestions(s.topicId);
    const playerIds = this.state.players.map((p) => p.id);
    const payload = { round, questionIds, playerIds, topicId: s.topicId, totalRounds: s.totalRounds };
    this.send("start", payload);
    this.applyStart(payload);
  }

  /** Host: after the final round, go back to the lobby to play again with the same code. */
  backToLobby() {
    if (!this.state.isHost) return;
    this.send("lobby", {});
    this.applyLobby();
  }

  answer(choice: number) {
    const s = this.state;
    if (s.phase !== "question") return;
    if (!s.roundPlayers.some((p) => p.id === s.me.id)) return;
    if (s.answers[s.me.id]?.[s.index]) return;
    const timeMs = Math.round(performance.now() - s.questionStartedAt);
    this.recordAnswer(s.me.id, s.index, choice, timeMs);
    this.send("ans", { round: s.round, index: s.index, playerId: s.me.id, choice, timeMs });
    if (s.isHost) this.hostCheckAll(s.index);
  }

  leave() {
    this.teardown();
    this.set({
      phase: "idle", code: null, isHost: false, hostId: null, players: [], roundPlayers: [],
      questionIds: [], index: -1, answers: {}, roundScores: {}, round: 0, error: null,
    });
  }

  clearError() {
    this.set({ error: null });
  }

  destroy() {
    this.leave();
  }

  /* ── channel ── */

  private openChannel(code: string, creating: boolean) {
    if (!supabase) return;
    const me = this.state.me;
    this.joinedAt = Date.now();
    const ch = supabase.channel(`qb-room-${code}`, {
      config: { presence: { key: me.id }, broadcast: { self: false } },
    });
    this.ch = ch;
    this.set({ code });

    let firstSync = true;
    ch.on("presence", { event: "sync" }, () => {
      if (this.ch !== ch) return;
      if (firstSync && creating) {
        firstSync = false;
        // Someone already hosts this code: pick another one.
        const taken = this.metas().some((m) => m.host && m.id !== me.id);
        if (taken) {
          this.retryCreate();
          return;
        }
      }
      this.onPresence();
    });
    ch.on("broadcast", { event: "snapshot" }, ({ payload }) => this.applySnapshot(payload as RoomSnapshot));
    ch.on("broadcast", { event: "hello" }, () => { if (this.state.isHost) this.broadcastSnapshot(); });
    ch.on("broadcast", { event: "start" }, ({ payload }) => this.applyStart(payload));
    ch.on("broadcast", { event: "q" }, ({ payload }) => {
      if (payload.round === this.state.round) this.applyQuestion(payload.index);
    });
    ch.on("broadcast", { event: "ans" }, ({ payload }) => {
      if (payload.round !== this.state.round) return;
      this.recordAnswer(payload.playerId, payload.index, payload.choice, payload.timeMs);
      if (this.state.isHost) this.hostCheckAll(payload.index);
    });
    ch.on("broadcast", { event: "reveal" }, ({ payload }) => {
      if (payload.round === this.state.round) this.applyReveal(payload.index, payload.answers);
    });
    ch.on("broadcast", { event: "roundEnd" }, ({ payload }) => {
      if (payload.round === this.state.round) this.applyRoundEnd(payload.totals);
    });
    ch.on("broadcast", { event: "lobby" }, () => this.applyLobby());

    ch.subscribe(async (status) => {
      if (this.ch !== ch) return;
      if (status === "SUBSCRIBED") {
        await ch.track({ ...me, joinedAt: this.joinedAt, host: creating } satisfies Meta);
        if (creating) {
          this.set({ phase: "lobby" });
          this.broadcastSnapshot();
        } else {
          void ch.send({ type: "broadcast", event: "hello", payload: {} });
          // No host answered: wrong code or the room has closed.
          this.joinTimer = this.later(JOIN_TIMEOUT_MS, () => {
            if (this.state.phase === "connecting") {
              this.teardown();
              this.set({ phase: "idle", code: null, error: "Room not found. Check the code and try again." });
            }
          });
        }
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        this.teardown();
        this.set({ phase: "idle", code: null, error: "Couldn't connect to the live server. Check your internet and try again." });
      }
    });
  }

  private retryCreate() {
    this.createAttempts += 1;
    this.closeChannel();
    if (this.createAttempts > 6) {
      this.set({ phase: "idle", code: null, error: "Couldn't create a room. Please try again." });
      return;
    }
    this.openChannel(randomRoomCode(), true);
  }

  private metas(): Meta[] {
    if (!this.ch) return [];
    return Object.values(this.ch.presenceState<Meta>())
      .map((list) => list[0])
      .filter((m): m is Meta & { presence_ref: string } => Boolean(m?.id))
      .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
  }

  private onPresence() {
    const s = this.state;
    const metas = this.metas();
    const me = s.me;

    // Room full: the 8th person (by join time) is turned away.
    const myIdx = metas.findIndex((m) => m.id === me.id);
    if (myIdx >= MAX_ROOM_PLAYERS) {
      this.teardown();
      this.set({ phase: "idle", code: null, error: `This room is full (max ${MAX_ROOM_PLAYERS} players).` });
      return;
    }
    const inRoom = metas.slice(0, MAX_ROOM_PLAYERS);
    const players: Player[] = inRoom.map(({ id, name, avatar }) => ({ id, name, avatar: avatar ?? null }));
    const names = { ...s.names };
    players.forEach((p) => { names[p.id] = p; });

    // Who is host? The tracked host flag; if the host left, the earliest remaining player takes over.
    let hostId = inRoom.find((m) => m.host)?.id ?? null;
    if (!hostId && s.phase !== "connecting" && inRoom.length > 0) hostId = inRoom[0].id;
    const becameHost = hostId === me.id && !s.isHost;

    this.set({ players, names, hostId, isHost: hostId === me.id });

    if (becameHost) this.takeOverAsHost();

    // A guest finds the host → enter the room (the host's snapshot tells us the status).
    if (s.phase === "connecting" && !s.isHost && hostId) {
      if (this.joinTimer) { clearTimeout(this.joinTimer); this.timers.delete(this.joinTimer); this.joinTimer = null; }
      // The host's snapshot may already have moved us to "waiting" (a round is running).
      if (this.state.phase === "connecting") this.set({ phase: "lobby" });
      void this.ch?.send({ type: "broadcast", event: "hello", payload: {} });
    }

    if (this.state.isHost) {
      this.broadcastSnapshot();
      // Someone left mid-question: don't keep waiting for their answer.
      if (this.state.phase === "question") this.hostCheckAll(this.state.index);
    }
  }

  /** The previous host left: carry on from wherever the room is. */
  private takeOverAsHost() {
    const me = this.state.me;
    void this.ch?.track({ ...me, joinedAt: this.joinedAt, host: true } satisfies Meta);
    const s = this.state;
    if (s.phase === "countdown") this.later(COUNTDOWN_MS, () => { if (this.state.phase === "countdown") this.hostShowQuestion(0); });
    if (s.phase === "question") {
      const left = Math.max(500, SECONDS_PER_QUESTION * 1000 - (performance.now() - s.questionStartedAt) + 600);
      this.questionTimer = this.later(left, () => this.hostReveal(s.index));
    }
    if (s.phase === "reveal") this.later(REVEAL_MS, () => this.hostAfterReveal(s.index));
    if (s.phase === "waiting") this.set({ phase: "lobby" });
  }

  /* ── host game flow ── */

  private pickQuestions(topicId: string): string[] {
    const all = playableQuestions(topicId);
    let pool = all.filter((q) => !this.usedQuestionIds.has(q.id));
    if (pool.length < QUESTIONS_PER_MATCH) {
      this.usedQuestionIds.clear();
      pool = [...all];
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const ids = pool.slice(0, QUESTIONS_PER_MATCH).map((q) => q.id);
    ids.forEach((id) => this.usedQuestionIds.add(id));
    return ids;
  }

  private hostShowQuestion(index: number) {
    const round = this.state.round;
    this.send("q", { round, index });
    this.applyQuestion(index);
    if (this.questionTimer) clearTimeout(this.questionTimer);
    this.questionTimer = this.later(SECONDS_PER_QUESTION * 1000 + 600, () => this.hostReveal(index));
  }

  /** Reveal early once everyone still in the room has answered. */
  private hostCheckAll(index: number) {
    const s = this.state;
    if (s.index !== index || s.phase !== "question") return;
    const presentIds = new Set(s.players.map((p) => p.id));
    const waitingOn = s.roundPlayers.filter((p) => presentIds.has(p.id) && !s.answers[p.id]?.[index]);
    if (waitingOn.length === 0) this.later(350, () => this.hostReveal(index));
  }

  private hostReveal(index: number) {
    const key = `${this.state.round}:${index}`;
    if (this.revealed.has(key)) return;
    if (this.state.phase !== "question" || this.state.index !== index) return;
    this.revealed.add(key);
    const s = this.state;
    const answers: Record<string, { choice: number | null; timeMs: number } | null> = {};
    for (const p of s.roundPlayers) {
      const a = s.answers[p.id]?.[index];
      answers[p.id] = a ? { choice: a.choice, timeMs: a.timeMs } : null;
    }
    this.send("reveal", { round: s.round, index, answers });
    this.applyReveal(index, answers);
    this.later(REVEAL_MS, () => this.hostAfterReveal(index));
  }

  private hostAfterReveal(index: number) {
    const s = this.state;
    if (s.phase !== "reveal" || s.index !== index || !s.isHost) return;
    if (index + 1 < s.questionIds.length) {
      this.hostShowQuestion(index + 1);
      return;
    }
    const totals = { ...s.totals };
    for (const [id, pts] of Object.entries(s.roundScores)) totals[id] = (totals[id] ?? 0) + pts;
    this.send("roundEnd", { round: s.round, totals });
    this.applyRoundEnd(totals);
  }

  private broadcastSnapshot() {
    const s = this.state;
    if (!s.isHost) return;
    const status: RoomSnapshot["status"] =
      s.phase === "roundEnd" ? "roundEnd" : s.phase === "finished" ? "finished" : s.phase === "lobby" || s.phase === "connecting" ? "lobby" : "playing";
    this.send("snapshot", { status, topicId: s.topicId, totalRounds: s.totalRounds, round: s.round, totals: s.totals, names: s.names } satisfies RoomSnapshot);
  }

  /* ── appliers (every device) ── */

  private applySnapshot(snap: RoomSnapshot) {
    const s = this.state;
    if (s.isHost) return;
    const names = { ...snap.names, ...s.names };
    const patch: Partial<RoomState> = { topicId: snap.topicId, totalRounds: snap.totalRounds, names };
    const inThisRound = s.roundPlayers.some((p) => p.id === s.me.id);
    if (snap.status === "playing" && !inThisRound && (s.phase === "lobby" || s.phase === "connecting")) {
      patch.phase = "waiting";
      patch.round = snap.round;
      patch.totals = snap.totals;
    } else if (snap.status === "roundEnd" && (s.phase === "waiting" || s.phase === "connecting")) {
      patch.phase = "roundEnd";
      patch.round = snap.round;
      patch.totals = snap.totals;
    } else if (snap.status === "finished" && (s.phase === "waiting" || s.phase === "connecting")) {
      patch.phase = "finished";
      patch.round = snap.round;
      patch.totals = snap.totals;
    } else if (snap.status === "lobby" && (s.phase === "waiting" || s.phase === "connecting")) {
      patch.phase = "lobby";
    }
    this.set(patch);
  }

  private applyStart(p: { round: number; questionIds: string[]; playerIds: string[]; topicId: string; totalRounds: number }) {
    const s = this.state;
    if (!p.playerIds.includes(s.me.id)) {
      // We arrived after the round began: watch and join next round.
      this.set({ phase: "waiting", round: p.round, topicId: p.topicId, totalRounds: p.totalRounds });
      return;
    }
    this.revealed.clear();
    const byId = new Map(s.players.map((pl) => [pl.id, pl]));
    const roundPlayers = p.playerIds.map((id) => byId.get(id) ?? s.names[id] ?? { id, name: "Player", avatar: null });
    const totals = p.round === 1 ? {} : s.totals;
    this.set({
      phase: "countdown",
      round: p.round,
      topicId: p.topicId,
      totalRounds: p.totalRounds,
      questionIds: p.questionIds,
      index: -1,
      roundPlayers,
      answers: Object.fromEntries(p.playerIds.map((id) => [id, []])),
      roundScores: Object.fromEntries(p.playerIds.map((id) => [id, 0])),
      totals,
      error: null,
    });
    if (s.isHost) {
      const round = p.round;
      this.later(COUNTDOWN_MS, () => {
        if (this.state.round === round && this.state.phase === "countdown") this.hostShowQuestion(0);
      });
    }
  }

  private applyQuestion(index: number) {
    if (this.state.phase === "waiting") return;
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

  private applyReveal(index: number, final: Record<string, { choice: number | null; timeMs: number } | null>) {
    const s = this.state;
    if (s.phase === "waiting") return;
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
    const roundScores: Record<string, number> = {};
    for (const [id, list] of Object.entries(answers)) roundScores[id] = list.reduce((sum, a) => sum + (a?.points ?? 0), 0);
    this.set({ phase: "reveal", index, answers, roundScores });
  }

  private applyRoundEnd(totals: Record<string, number>) {
    const s = this.state;
    const last = s.round >= s.totalRounds;
    this.set({ phase: last ? "finished" : "roundEnd", totals });
    if (s.isHost) this.broadcastSnapshot();
  }

  private applyLobby() {
    this.usedQuestionIds.clear();
    this.set({ phase: "lobby", round: 0, totals: {}, roundScores: {}, answers: {}, questionIds: [], index: -1, roundPlayers: [] });
  }

  /* ── transport ── */

  private send(event: string, payload: Record<string, unknown>) {
    if (!this.ch) return;
    void this.ch.send({ type: "broadcast", event, payload });
  }

  private closeChannel() {
    if (this.ch && supabase) {
      void this.ch.untrack();
      void supabase.removeChannel(this.ch);
    }
    this.ch = null;
  }

  private teardown() {
    this.clearTimers();
    this.closeChannel();
    this.revealed.clear();
  }
}

/** Players ranked by points (ties: the one who joined first stays ahead). */
export function rankPlayers(ids: string[], points: Record<string, number>) {
  return [...ids].sort((a, b) => (points[b] ?? 0) - (points[a] ?? 0));
}
