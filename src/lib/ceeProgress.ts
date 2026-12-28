/**
 * CEE progress: day streak, coins, level and badges, stored per user in localStorage.
 * Coins: +10 per correct practice answer, +5 per correct battle answer, +20 per battle win.
 */
import { useEffect, useState } from "react";

export interface CeeProgress {
  coins: number;
  correct: number;
  answered: number;
  wins: number;
  streak: number;
  bestStreak: number;
  lastDay: string | null;
}

const EMPTY: CeeProgress = { coins: 0, correct: 0, answered: 0, wins: 0, streak: 0, bestStreak: 0, lastDay: null };
const EVENT = "cee-progress-changed";
const key = (userId: string) => `cee-progress:${userId}`;

const dayStr = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const yesterday = () => dayStr(new Date(Date.now() - 86_400_000));

export function readCeeProgress(userId: string): CeeProgress {
  try {
    const raw = localStorage.getItem(key(userId));
    const p: CeeProgress = raw ? { ...EMPTY, ...JSON.parse(raw) } : { ...EMPTY };
    // Streak is broken if the last practice day was before yesterday.
    if (p.lastDay && p.lastDay !== dayStr() && p.lastDay !== yesterday()) p.streak = 0;
    return p;
  } catch {
    return { ...EMPTY };
  }
}

function update(userId: string, fn: (p: CeeProgress) => void) {
  const p = readCeeProgress(userId);
  const today = dayStr();
  if (p.lastDay !== today) {
    p.streak = p.lastDay === yesterday() ? p.streak + 1 : 1;
    p.lastDay = today;
  }
  fn(p);
  p.bestStreak = Math.max(p.bestStreak, p.streak);
  localStorage.setItem(key(userId), JSON.stringify(p));
  window.dispatchEvent(new Event(EVENT));
}

export function recordCeeAnswer(userId: string, correct: boolean) {
  update(userId, (p) => {
    p.answered += 1;
    if (correct) {
      p.correct += 1;
      p.coins += 10;
    }
  });
}

export function recordCeeBattle(userId: string, correctAnswers: number, won: boolean) {
  update(userId, (p) => {
    p.coins += correctAnswers * 5 + (won ? 20 : 0);
    if (won) p.wins += 1;
  });
}

export const LEVEL_NAMES = ["Beginner", "Learner", "Explorer", "Achiever", "Expert", "Champion"];

export function levelOf(coins: number) {
  const level = Math.floor(coins / 100) + 1;
  return { level, name: LEVEL_NAMES[Math.min(level - 1, LEVEL_NAMES.length - 1)] };
}

export function badgesOf(p: CeeProgress): string[] {
  const all: [string, boolean][] = [
    ["First Answer", p.answered >= 1],
    ["10 Correct", p.correct >= 10],
    ["50 Correct", p.correct >= 50],
    ["3-Day Streak", p.bestStreak >= 3],
    ["7-Day Streak", p.bestStreak >= 7],
    ["First Win", p.wins >= 1],
    ["500 Coins", p.coins >= 500],
  ];
  return all.filter(([, ok]) => ok).map(([name]) => name);
}

export function useCeeProgress(userId: string): CeeProgress {
  const [p, setP] = useState<CeeProgress>(() => readCeeProgress(userId));
  useEffect(() => {
    const refresh = () => setP(readCeeProgress(userId));
    refresh();
    window.addEventListener(EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [userId]);
  return p;
}
