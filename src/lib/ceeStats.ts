/**
 * CEE Mini App: finished tests, saved (resumable) tests, bookmarks and daily study time.
 * Stored per user in localStorage; finished tests are also sent to the server for the leaderboard.
 */
import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/apiClient";
import { deviceId } from "@/lib/deviceId";

export interface CeeAttempt {
  id: string;
  key: string;            // test key, e.g. "subject:Physics"
  title: string;
  correct: number;
  wrong: number;
  skipped: number;
  total: number;
  durationSec: number;
  at: number;             // finished at (ms)
  /** per-question result: question id → picked option (-1 = skipped) */
  picks: Record<string, number>;
}

export interface CeeSession {
  key: string;
  title: string;
  questionIds: string[];
  picks: Record<string, number>;
  index: number;
  flash: boolean;
  timer: boolean;
  remainingSec: number | null;
  elapsedSec: number;
  updatedAt: number;
}

export interface CeeDay { answered: number; correct: number; seconds: number }

interface Store {
  attempts: CeeAttempt[];
  sessions: Record<string, CeeSession>;
  bookmarks: string[];
  days: Record<string, CeeDay>;
}

const EMPTY: Store = { attempts: [], sessions: {}, bookmarks: [], days: {} };
const EVENT = "cee-stats-changed";
const storeKey = (userId: string) => `cee-stats:${userId}`;

/** Calendar day in Nepal time, YYYY-MM-DD. */
const NEPAL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu", year: "numeric", month: "2-digit", day: "2-digit" });
export const nepalDay = (t: number | Date = Date.now()) => NEPAL_DAY.format(typeof t === "number" ? new Date(t) : t);

function read(userId: string): Store {
  try {
    const raw = localStorage.getItem(storeKey(userId));
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : { ...EMPTY, sessions: {}, days: {} };
  } catch {
    return { ...EMPTY, sessions: {}, days: {} };
  }
}

function write(userId: string, fn: (s: Store) => void) {
  const s = read(userId);
  fn(s);
  try {
    localStorage.setItem(storeKey(userId), JSON.stringify(s));
  } catch { /* storage full: keep going */ }
  window.dispatchEvent(new Event(EVENT));
}

/** First sign-in on this device: the guest's tests, bookmarks and streak move into the account. */
export function adoptGuestProgress(userId: string) {
  try {
    for (const prefix of ["cee-stats", "cee-progress"]) {
      const guest = localStorage.getItem(`${prefix}:guest`);
      if (!guest || localStorage.getItem(`${prefix}:${userId}`)) continue;
      localStorage.setItem(`${prefix}:${userId}`, guest);
      localStorage.removeItem(`${prefix}:guest`);
    }
  } catch { /* storage blocked */ }
}

export function useCeeStats(userId: string): Store {
  const [s, setS] = useState<Store>(() => read(userId));
  useEffect(() => {
    const refresh = () => setS(read(userId));
    refresh();
    window.addEventListener(EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [userId]);
  return s;
}

const today = (s: Store) => (s.days[nepalDay()] ??= { answered: 0, correct: 0, seconds: 0 });

export function recordDayAnswer(userId: string, correct: boolean) {
  write(userId, (s) => {
    const d = today(s);
    d.answered += 1;
    if (correct) d.correct += 1;
  });
}

export function addStudySeconds(userId: string, seconds: number) {
  if (seconds <= 0) return;
  write(userId, (s) => { today(s).seconds += Math.round(seconds); });
}

export function saveSession(userId: string, session: CeeSession) {
  write(userId, (s) => { s.sessions[session.key] = { ...session, updatedAt: Date.now() }; });
}

export function clearSession(userId: string, key: string) {
  write(userId, (s) => { delete s.sessions[key]; });
}

export function toggleBookmark(userId: string, questionId: string) {
  write(userId, (s) => {
    s.bookmarks = s.bookmarks.includes(questionId) ? s.bookmarks.filter((id) => id !== questionId) : [questionId, ...s.bookmarks];
  });
}

export function finishAttempt(userId: string, attempt: CeeAttempt) {
  write(userId, (s) => {
    s.attempts = [attempt, ...s.attempts.filter((a) => a.id !== attempt.id)].slice(0, 200);
    delete s.sessions[attempt.key];
  });
  if (userId === "guest") return;
  void fetch(apiUrl("/api/cee-attempt"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      userId, deviceId: deviceId(), id: attempt.id, title: attempt.title,
      correct: attempt.correct, wrong: attempt.wrong, total: attempt.total, durationSec: attempt.durationSec,
    }),
  }).catch(() => { /* offline: the leaderboard just won't include it */ });
}

/* ── derived numbers ── */

export function summary(s: Store) {
  const solved = s.attempts.reduce((n, a) => n + a.correct + a.wrong, 0);
  const correct = s.attempts.reduce((n, a) => n + a.correct, 0);
  const tests = s.attempts.length;
  const accuracy = solved ? Math.round((correct / solved) * 100) : 0;
  const avgScore = tests ? Math.round(s.attempts.reduce((n, a) => n + (a.total ? (a.correct / a.total) * 100 : 0), 0) / tests) : 0;
  return { solved, correct, tests, accuracy, avgScore };
}

/** Days with any practice, newest last. */
export function activeDays(s: Store): Set<string> {
  const days = new Set(Object.entries(s.days).filter(([, d]) => d.answered > 0).map(([k]) => k));
  for (const a of s.attempts) days.add(nepalDay(a.at));
  return days;
}

const shiftDay = (day: string, by: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
};

export function streaks(s: Store) {
  const days = activeDays(s);
  const sorted = [...days].sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const d of sorted) {
    run = prev && shiftDay(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  // Current streak counts back from today (or yesterday, if today has no practice yet).
  let cursor = nepalDay();
  if (!days.has(cursor)) cursor = shiftDay(cursor, -1);
  let current = 0;
  while (days.has(cursor)) { current += 1; cursor = shiftDay(cursor, -1); }
  return { current, best, last: sorted[sorted.length - 1] ?? null };
}

/** The last `n` Nepal-time days, oldest first. */
export function lastDays(n: number): string[] {
  const end = nepalDay();
  return Array.from({ length: n }, (_, i) => shiftDay(end, i - (n - 1)));
}

export function studySeconds(s: Store, days: string[]) {
  return days.reduce((n, d) => n + (s.days[d]?.seconds ?? 0), 0);
}

/* ── leaderboard ── */

export interface Leader { name: string; avatar: string | null; points: number; tests: number; rank: number; isMe: boolean }
export interface Leaderboard { leaders: Leader[]; me: { points: number; tests: number; rank: number } | null }

export async function fetchLeaderboard(userId: string, range: "week" | "all", limit = 10): Promise<Leaderboard> {
  const params = new URLSearchParams({ range, limit: String(limit) });
  if (userId && userId !== "guest") params.set("userId", userId);
  const response = await fetch(apiUrl(`/api/cee-leaderboard?${params}`), { cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(data?.leaders)) throw new Error(data?.message || "Leaderboard unavailable");
  return { leaders: data.leaders, me: data.me ?? null };
}
