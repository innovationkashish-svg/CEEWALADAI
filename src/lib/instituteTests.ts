import { useSyncExternalStore } from "react";
import { apiUrl } from "@/lib/apiClient";
import { keepFresh } from "@/lib/remoteSettings";
import { registerTest, setTreeExtra, type CeeQuestion, type TreeQuestion } from "@/components/cee/catalog";
import { classifyQuestion } from "@/components/cee/classify";
import { moduleOf } from "@/components/cee/syllabus";

/** A mock test held by a coaching institute, uploaded by the admin. */
export interface InstituteQuestion {
  q: string;
  options: string[];
  answer: number;
  explanation: string;
  subject: string;
  chapter: string;
}

export interface InstituteTest {
  id: string;
  title: string;
  institute: string;
  heldOn: string; // YYYY-MM-DD
  subject: string;
  durationMin: number;
  about: string;
  pdfUrl: string;
  questions: InstituteQuestion[];
  status: "draft" | "published";
  /** "subject" = subject-wise CEE quiz made in Admin → CEE Prep → Subject Quizzes. Missing = institute mock. */
  kind?: "institute" | "subject";
  updatedAt: number;
}

export const isSubjectQuiz = (t: Pick<InstituteTest, "kind">) => t.kind === "subject";

export const instituteKey = (id: string) => `inst:${id}`;

export function toCeeQuestions(t: Pick<InstituteTest, "id" | "title" | "institute" | "subject" | "questions">): CeeQuestion[] {
  return t.questions.map((q, n) => ({
    id: `inst-${t.id}-${n + 1}`,
    q: q.q,
    options: q.options,
    answer: q.answer,
    explanation: q.explanation,
    subject: q.subject || (t.subject !== "Mixed" ? t.subject : "") || "Mixed",
    chapter: q.chapter || t.institute || "Institute test",
    paper: t.title,
  }));
}

export function formatHeldOn(date: string) {
  if (!date) return "";
  const d = new Date(`${date}T00:00:00`);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/* ── tiny store: cached on the device, refreshed from the server ── */

const CACHE_KEY = "ceewala_institute_tests_v1";
type State = { tests: InstituteTest[]; loaded: boolean; error: string };
let state: State = { tests: readCache(), loaded: false, error: "" };
const listeners = new Set<() => void>();
let inflight: Promise<void> | null = null;

function readCache(): InstituteTest[] {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "[]") as InstituteTest[]; } catch { return []; }
}

/* ── subject-wise sections of one institute test ── */

/** CEE order; Zoology and Botany are marked separately in CEE, so they are sections of their own. */
const SECTION_ORDER = ["Physics", "Chemistry", "Zoology", "Botany", "Biology", "Mathematics", "MAT", "English"];

/** "Biology" questions whose chapter is Zoology / Botany count as that section. */
export function sectionOf(q: Pick<CeeQuestion, "subject" | "chapter">): string {
  const chapter = (q.chapter || "").trim();
  if (/^bio/i.test(q.subject) && /^(zoology|botany)$/i.test(chapter)) return chapter[0].toUpperCase() + chapter.slice(1).toLowerCase();
  // Auto-classified Biology chapters ("Excretion", "Photosynthesis") still count as Zoology / Botany.
  if (/^bio/i.test(q.subject)) { const m = moduleOf("Biology", chapter); if (m === "Zoology" || m === "Botany") return m; }
  return q.subject || "Mixed";
}

export interface InstituteSection { name: string; key: string; questions: CeeQuestion[]; durationSec?: number }

/** One playable test per subject in the paper (only when the paper has 2 or more subjects). */
export function instituteSections(t: InstituteTest): InstituteSection[] {
  const questions = toCeeQuestions(t);
  const bySection = new Map<string, CeeQuestion[]>();
  for (const q of questions) {
    const name = sectionOf(q);
    bySection.set(name, [...(bySection.get(name) ?? []), q]);
  }
  if (bySection.size < 2) return [];
  const rank = (s: string) => (SECTION_ORDER.indexOf(s) + 1 || 99);
  return [...bySection.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([name, list]) => ({
      name,
      key: `${instituteKey(t.id)}:${name}`,
      questions: list,
      // Same pace as the full paper: its time shared out by number of questions.
      durationSec: t.durationMin > 0 ? Math.max(60, Math.round((t.durationMin * 60 * list.length) / questions.length)) : undefined,
    }));
}

/** Every published quiz question, placed in Subject → Module → Chapter for the CEE Tests tree. */
function treeQuestions(tests: InstituteTest[]): TreeQuestion[] {
  return tests.filter((t) => t.status !== "draft").flatMap((t) =>
    toCeeQuestions(t).map((cq, n) => {
      const raw = t.questions[n];
      const place = classifyQuestion({ q: raw.q, options: raw.options, subjectHint: raw.subject || t.subject, chapterHint: raw.chapter });
      return { ...cq, subject: place.subject, chapter: place.chapter, module: place.module };
    }).filter((q) => q.subject),
  );
}

function apply(tests: InstituteTest[]) {
  setTreeExtra(treeQuestions(tests));
  for (const t of tests) {
    if (!t.questions?.length) continue;
    const about = isSubjectQuiz(t)
      ? `${t.subject} quiz · ${t.questions.length} questions`
      : [t.institute, formatHeldOn(t.heldOn) && `held on ${formatHeldOn(t.heldOn)}`].filter(Boolean).join(" · ");
    registerTest({
      key: instituteKey(t.id),
      title: t.title,
      about: about + (t.about ? `. ${t.about}` : ""),
      questions: toCeeQuestions(t),
      durationSec: t.durationMin > 0 ? t.durationMin * 60 : undefined,
    });
    // Subject-wise: the same questions (same ids, so results and bookmarks line up), one subject at a time.
    for (const s of instituteSections(t)) {
      registerTest({
        key: s.key,
        title: `${t.title} · ${s.name}`,
        about: `${s.name} only: ${s.questions.length} questions from this paper.${about ? ` ${about}.` : ""}`,
        questions: s.questions,
        durationSec: s.durationSec,
      });
    }
  }
}
apply(state.tests);

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export function refreshInstituteTests() {
  inflight ??= fetch(apiUrl("/api/institute-tests"), { cache: "no-store" })
    .then((r) => r.json())
    .then((data: { success?: boolean; tests?: InstituteTest[]; message?: string }) => {
      if (!data?.success) throw new Error(data?.message || "Could not load institute tests");
      const tests = data.tests ?? [];
      apply(tests);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(tests)); } catch {}
      set({ tests, loaded: true, error: "" });
    })
    .catch((e: Error) => set({ loaded: true, error: e.message || "Offline" }))
    .finally(() => { inflight = null; });
  return inflight;
}

let stopFresh: (() => void) | null = null;

/** Not in the middle of a test: an edited paper must not swap the questions being answered. */
const autoRefresh = () => {
  if (state.loaded && new URLSearchParams(window.location.search).has("play")) return;
  return refreshInstituteTests();
};

function subscribe(l: () => void) {
  listeners.add(l);
  stopFresh ??= keepFresh(autoRefresh);
  return () => {
    listeners.delete(l);
    if (!listeners.size) { stopFresh?.(); stopFresh = null; }
  };
}

/** Published institute tests (cached offline). Using it also makes their questions resolvable. */
export function useInstituteTests() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
