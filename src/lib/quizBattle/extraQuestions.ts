/**
 * Feeds the admin's subject quizzes and institute mock tests into the 1v1 battle pools,
 * so LaTeX / image questions uploaded by the admin are played in battles too.
 * Uses the on-device caches straight away and refreshes from the server when a battle screen opens.
 */
import { useEffect, useSyncExternalStore } from "react";
import { refreshInstituteTests, type InstituteTest } from "@/lib/instituteTests";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { getQuestion, setCeeBattleExclusions, setExtraBattleQuestions, type ExtraBattleQuestion } from "./questions";

const INSTITUTE_CACHE = "ceewala_institute_tests_v1";
const POOL_CACHE = "ceewala_cee_battle_pool_v1";
/** app_settings key holding the admin's CEE Battle question choice. */
export const CEE_BATTLE_POOL_KEY = "cee_battle_pool";
export interface CeeBattlePool { off: string[] }
let pool: CeeBattlePool = { off: [] };

let institute: InstituteTest[] = [];
let version = 0;
const listeners = new Set<() => void>();
let refreshing: Promise<void> | null = null;

function rebuild() {
  const extra: ExtraBattleQuestion[] = [
    ...institute.flatMap((t) => (t.questions ?? []).map((q, n) => ({
      id: `inst-${t.id}-${n + 1}`,
      q: q.q,
      options: q.options,
      answer: q.answer,
      subject: q.subject || t.subject || "",
      src: `inst:${t.id}`,
      srcLabel: `${t.kind === "subject" ? "Subject quiz" : "Institute test"}: ${t.title}`,
    }))),
  ];
  setExtraBattleQuestions(extra);
  setCeeBattleExclusions(pool.off);
  version++;
  listeners.forEach((l) => l());
}

try {
  institute = JSON.parse(localStorage.getItem(INSTITUTE_CACHE) || "[]") as InstituteTest[];
  pool = parsePool(localStorage.getItem(POOL_CACHE)) ?? pool;
} catch { /* no storage */ }
rebuild();

function parsePool(raw: unknown): CeeBattlePool | null {
  try {
    const v = typeof raw === "string" ? JSON.parse(raw) : raw;
    return v && Array.isArray(v.off) ? { off: v.off.map(String) } : null;
  } catch { return null; }
}

/** Use a CEE Battle question choice right away (admin just saved it). */
export function applyCeeBattlePool(next: CeeBattlePool) {
  pool = { off: [...next.off] };
  try { localStorage.setItem(POOL_CACHE, JSON.stringify(pool)); } catch { /* ignore */ }
  rebuild();
}

export function currentCeeBattlePool(): CeeBattlePool { return { off: [...pool.off] }; }

async function loadPool() {
  if (!isSupabaseConfigured || !supabase) return;
  const { data, error } = await supabase.from("app_settings").select("value").eq("key", CEE_BATTLE_POOL_KEY).maybeSingle();
  if (error) return;
  const next = parsePool(data?.value) ?? { off: [] };
  pool = next;
  try { localStorage.setItem(POOL_CACHE, JSON.stringify(next)); } catch { /* ignore */ }
}

/** Pull the latest quizzes and institute tests (one request at a time). */
export function refreshBattleQuestions(): Promise<void> {
  refreshing ??= Promise.allSettled([
    refreshInstituteTests().then(() => {
      try { institute = JSON.parse(localStorage.getItem(INSTITUTE_CACHE) || "[]") as InstituteTest[]; } catch { /* ignore */ }
    }),
    loadPool(),
  ]).then(() => rebuild()).finally(() => { refreshing = null; });
  return refreshing;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Re-renders when the pools change; refreshes them once when the battle screen mounts. */
export function useBattleQuestionPools() {
  useEffect(() => { void refreshBattleQuestions(); }, []);
  return useSyncExternalStore(subscribe, () => version, () => version);
}

/**
 * The opponent may have picked a question this device has not loaded yet (admin just uploaded it).
 * Re-renders with it once it arrives.
 */
export function useEnsureBattleQuestion(topicId: string, questionId: string) {
  useSyncExternalStore(subscribe, () => version, () => version);
  const missing = Boolean(topicId && questionId && !getQuestion(topicId, questionId));
  useEffect(() => { if (missing) void refreshBattleQuestions(); }, [missing]);
}
