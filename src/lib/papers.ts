import { useSyncExternalStore } from "react";
import { apiUrl } from "@/lib/apiClient";
import { keepFresh } from "@/lib/remoteSettings";

/** A question paper or note as a PDF, uploaded in Admin → Past Papers. */
export interface Paper {
  id: string;
  title: string;
  category: string;
  pageCount: number;
  pdfUrl: string;
  status: "draft" | "published";
}

const CACHE_KEY = "ceewala_papers_v1";
type State = { papers: Paper[]; loaded: boolean };

function readCache(): Paper[] {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "[]") as Paper[]; } catch { return []; }
}

let state: State = { papers: readCache(), loaded: false };
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
const set = (next: State) => { state = next; listeners.forEach((l) => l()); };

/** Reload from the server. The cached list stays when the server can't be reached. */
export function refreshPapers(): Promise<void> {
  inflight ??= fetch(apiUrl("/api/notes"), { cache: "no-store" })
    .then((r) => r.json())
    .then((data: { success?: boolean; notes?: Paper[] }) => {
      if (!data?.success || !Array.isArray(data.notes)) throw new Error("Papers unavailable");
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(data.notes)); } catch { /* storage full */ }
      set({ papers: data.notes, loaded: true });
    })
    .catch(() => set({ ...state, loaded: true }))
    .finally(() => { inflight = null; });
  return inflight;
}

let stopFresh: (() => void) | null = null;

function subscribe(l: () => void) {
  listeners.add(l);
  stopFresh ??= keepFresh(refreshPapers);
  return () => {
    listeners.delete(l);
    if (!listeners.size) { stopFresh?.(); stopFresh = null; }
  };
}

/** Published papers, newest title first. */
export function usePapers() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
