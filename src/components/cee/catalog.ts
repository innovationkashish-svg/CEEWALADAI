/** CEE test catalog: every practice test is a key that resolves to a list of questions. */
import { ceeQuestions, type CeeQuestion } from "@/data/ceeQuestions";
import { CEE_PAPER, moduleOf, SYLLABUS } from "./syllabus";

export type { CeeQuestion };

export const SUBJECTS = ["Physics", "Chemistry", "Biology", "MAT"] as const;

export const SUBJECT_COLOR: Record<string, string> = {
  Physics: "#1D4ED8",
  Chemistry: "#C2410C",
  Biology: "#047857",
  Zoology: "#0F766E",
  Botany: "#4D7C0F",
  MAT: "#BE185D",
};
export const subjectColor = (s: string) => SUBJECT_COLOR[s] ?? "#6D28D9";

/** ~54 seconds a question, the CEE exam pace (200 questions in 3 hours). */
export const SECONDS_PER_QUESTION = 54;

export const byId = new Map(ceeQuestions.map((q) => [q.id, q]));

export interface CeeTest {
  key: string;
  title: string;
  about: string;
  questions: CeeQuestion[];
  /** Fixed exam length (institute mocks). Otherwise the timer uses SECONDS_PER_QUESTION. */
  durationSec?: number;
}

/** Tests loaded at runtime (institute mocks). Their questions join byId so sessions and results find them. */
const extraTests = new Map<string, CeeTest>();
export function registerTest(test: CeeTest) {
  extraTests.set(test.key, test);
  for (const q of test.questions) byId.set(q.id, q);
}

export interface Group { key: string; title: string; subject?: string; year?: string; questions: CeeQuestion[] }

function group(by: (q: CeeQuestion) => string | null, make: (k: string, q: CeeQuestion) => Omit<Group, "questions">): Group[] {
  const map = new Map<string, Group>();
  for (const q of ceeQuestions) {
    const k = by(q);
    if (!k) continue;
    if (!map.has(k)) map.set(k, { ...make(k, q), questions: [] });
    map.get(k)!.questions.push(q);
  }
  return [...map.values()];
}

export const papers = group((q) => q.paper, (k) => ({ key: `paper:${k}`, title: k, year: k.match(/\b(19|20)\d{2}\b/)?.[0] }));
/* ── Subject → Module → Chapter tree: built-in questions + questions from published quizzes ── */

/** A question placed in the tree. Quiz questions keep their own id so bookmarks and results line up. */
export type TreeQuestion = CeeQuestion & { module: string };

const builtIn: TreeQuestion[] = ceeQuestions.map((q) => ({ ...q, module: moduleOf(q.subject, q.chapter) }));
let tree: TreeQuestion[] = builtIn;

export interface ModuleGroup { key: string; title: string; subject: string; chapterNames: string[]; questions: CeeQuestion[] }

// Live bindings: components read the latest tree after setTreeExtra() runs.
export let subjects: Group[] = [];
export let modules: ModuleGroup[] = [];
export let chapters: Group[] = [];

function rebuild() {
  subjects = SUBJECTS.map((s) => ({ key: `subject:${s}`, title: s, subject: s, questions: tree.filter((q) => q.subject === s) }));
  modules = SUBJECTS.flatMap((subject) =>
    [...(SYLLABUS[subject] ?? []), { module: "Other", chapters: [] as string[] }].map((m) => ({
      key: `module:${subject}|${m.module}`,
      title: m.module,
      subject,
      chapterNames: m.chapters,
      questions: tree.filter((q) => q.subject === subject && q.module === m.module),
    })),
  ).filter((m) => m.title !== "Other" || m.questions.length);
  const map = new Map<string, Group>();
  for (const q of tree) {
    if (!q.chapter) continue;
    const k = `${q.subject}|${q.chapter}`;
    if (!map.has(k)) map.set(k, { key: `chapter:${k}`, title: q.chapter, subject: q.subject, questions: [] });
    map.get(k)!.questions.push(q);
  }
  chapters = [...map.values()];
}
rebuild();

/** Questions from published quizzes, already classified into the tree. Replaces the previous set. */
export function setTreeExtra(extra: TreeQuestion[]) {
  tree = [...builtIn, ...extra.filter((q) => SUBJECTS.includes(q.subject as never))];
  for (const q of extra) if (!byId.has(q.id)) byId.set(q.id, q);
  rebuild();
}

const shuffle = <T,>(list: T[]) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Which part of the CEE paper a tree question counts for. */
const paperPart = (q: TreeQuestion) => (q.subject === "Biology" ? q.module : q.subject);

/** Every question in the app: built-in plus published quizzes. */
export const bankSize = () => tree.length;

/** Questions a full mock has right now: the real paper's split, or fewer while the bank is small. */
export const mockSize = () => CEE_PAPER.reduce((n, p) => n + Math.min(p.marks, tree.filter((q) => paperPart(q) === p.name).length), 0);

/** Random paper with the CEE split (Physics 50, Chemistry 50, Zoology 40, Botany 40, MAT 20). */
const buildMock = () => CEE_PAPER.flatMap((p) => shuffle(tree.filter((q) => paperPart(q) === p.name)).slice(0, p.marks));

/** Resolve a test key. Random tests pick fresh questions each time they start. */
export function resolveTest(key: string, bookmarks: string[] = []): CeeTest | null {
  const kind = key.split(":")[0];
  switch (kind) {
    case "mock": {
      const questions = buildMock();
      const full = questions.length >= 200;
      return { key, title: "Full Mock Test", about: full
        ? "A fresh 200-question paper with the CEE subject split. Wrong answers cost 0.25 marks."
        : `The question bank is still growing, so this mock has ${questions.length} questions instead of 200. Wrong answers cost 0.25 marks.`, questions };
    }
    case "quick": {
      const questions = shuffle(tree).slice(0, 30);
      return { key, title: `Daily Quick ${questions.length}`, about: `${questions.length} random questions from all subjects. A fast daily set.`, questions };
    }
    case "bookmarks": {
      const questions = bookmarks.map((id) => byId.get(id)).filter(Boolean) as CeeQuestion[];
      return { key, title: "Bookmarked Questions", about: "Questions you saved while practising.", questions };
    }
    case "paper": {
      const g = papers.find((p) => p.key === key);
      return g ? { key, title: g.title, about: `Questions from ${g.title}. Attempt it like the real paper with the timer on.`, questions: g.questions } : null;
    }
    case "subject": {
      const g = subjects.find((p) => p.key === key);
      return g && g.questions.length ? { key, title: `${g.title} Test`, about: `All ${g.title} questions across every chapter.`, questions: g.questions } : null;
    }
    case "module": {
      const g = modules.find((p) => p.key === key);
      return g && g.questions.length ? { key, title: g.title, about: `${g.subject} · every chapter of ${g.title}.`, questions: g.questions } : null;
    }
    case "chapter": {
      const g = chapters.find((p) => p.key === key);
      return g ? { key, title: g.title, about: `${g.subject} · ${g.title}. Focused practice on one chapter.`, questions: g.questions } : null;
    }
    case "inst":
      return extraTests.get(key) ?? null;
    default:
      return null;
  }
}
