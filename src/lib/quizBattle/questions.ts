import { ceeQuestions } from "@/data/ceeQuestions";

/**
 * Question bank for Quiz Battle (real-time 1v1 quiz).
 * Each question: q = prompt, o = 4 options, a = index of correct option.
 */

export interface BattleQuestion {
  id: string;
  q: string;
  o: [string, string, string, string];
  a: number;
  /** Where the question comes from (used by the admin's CEE Battle question picker). */
  src?: string;
}

export interface BattleTopic {
  id: string;
  name: string;
  emoji: string;
  /** soft card background */
  tint: string;
  /** solid accent colour */
  color: string;
  questions: BattleQuestion[];
}

const mk = (prefix: string, rows: [string, [string, string, string, string], number][]): BattleQuestion[] =>
  rows.map(([q, o, a], i) => ({ id: `${prefix}${i}`, q, o, a }));

const GENERAL_TOPICS: BattleTopic[] = [
  {
    id: "biology",
    name: "Biology",
    emoji: "🧬",
    tint: "#EDE9FE",
    color: "#6D28D9",
    questions: mk("bio", [
      ["Powerhouse of the cell is…", ["Nucleus", "Mitochondria", "Ribosome", "Golgi body"], 1],
      ["DNA is mainly found in the…", ["Cytoplasm", "Cell wall", "Nucleus", "Vacuole"], 2],
      ["Which blood cells fight infection?", ["RBC", "WBC", "Platelets", "Plasma"], 1],
      ["Photosynthesis takes place in…", ["Chloroplast", "Mitochondria", "Lysosome", "Nucleus"], 0],
      ["Normal human body temperature is about…", ["35 °C", "37 °C", "39 °C", "41 °C"], 1],
      ["Insulin is secreted by the…", ["Liver", "Kidney", "Pancreas", "Thyroid"], 2],
      ["The functional unit of kidney is…", ["Neuron", "Nephron", "Alveolus", "Villus"], 1],
      ["How many chambers does the human heart have?", ["2", "3", "4", "5"], 2],
      ["Father of Genetics is…", ["Darwin", "Mendel", "Lamarck", "Morgan"], 1],
      ["Which vitamin is made in skin by sunlight?", ["Vitamin A", "Vitamin C", "Vitamin D", "Vitamin K"], 2],
      ["Largest gland of the human body is…", ["Pancreas", "Liver", "Thyroid", "Pituitary"], 1],
      ["Haemoglobin contains which metal?", ["Iron", "Copper", "Zinc", "Magnesium"], 0],
      ["Site of protein synthesis is…", ["Ribosome", "Lysosome", "Centrosome", "Vacuole"], 0],
      ["Number of bones in adult human body…", ["206", "212", "196", "300"], 0],
    ]),
  },
  {
    id: "physics",
    name: "Physics",
    emoji: "⚛️",
    tint: "#DBEAFE",
    color: "#3B82F6",
    questions: mk("phy", [
      ["SI unit of force is…", ["Joule", "Newton", "Watt", "Pascal"], 1],
      ["Speed of light in vacuum is about…", ["3×10⁸ m/s", "3×10⁶ m/s", "3×10⁵ m/s", "3×10¹⁰ m/s"], 0],
      ["Unit of electric resistance is…", ["Volt", "Ampere", "Ohm", "Tesla"], 2],
      ["Acceleration due to gravity on Earth ≈", ["8.9 m/s²", "9.8 m/s²", "10.8 m/s²", "6.8 m/s²"], 1],
      ["Which lens is used to correct myopia?", ["Convex", "Concave", "Cylindrical", "Bifocal"], 1],
      ["Work done = ", ["Force × displacement", "Mass × velocity", "Force / area", "Power × mass"], 0],
      ["Sound cannot travel through…", ["Water", "Steel", "Air", "Vacuum"], 3],
      ["Ohm's law: V = ", ["I/R", "IR", "R/I", "I²R"], 1],
      ["Unit of power is…", ["Joule", "Watt", "Newton", "Hertz"], 1],
      ["Momentum = ", ["m × a", "m × v", "F × t²", "m / v"], 1],
      ["Frequency is measured in…", ["Hertz", "Decibel", "Metre", "Second"], 0],
      ["Which colour has the longest wavelength?", ["Violet", "Blue", "Green", "Red"], 3],
      ["Newton's 3rd law is about…", ["Inertia", "Action–reaction", "Gravity", "Friction"], 1],
      ["1 horsepower ≈", ["746 W", "1000 W", "500 W", "100 W"], 0],
    ]),
  },
  {
    id: "chemistry",
    name: "Chemistry",
    emoji: "🧪",
    tint: "#FFEDD5",
    color: "#FF8A00",
    questions: mk("chem", [
      ["Chemical formula of water is…", ["H₂O₂", "H₂O", "HO", "OH₂"], 1],
      ["pH of pure water is…", ["5", "7", "9", "14"], 1],
      ["Atomic number of Carbon is…", ["4", "6", "8", "12"], 1],
      ["Most abundant gas in air is…", ["Oxygen", "Carbon dioxide", "Nitrogen", "Argon"], 2],
      ["NaCl is commonly known as…", ["Baking soda", "Common salt", "Washing soda", "Bleach"], 1],
      ["Lightest element is…", ["Helium", "Hydrogen", "Lithium", "Oxygen"], 1],
      ["Symbol of Gold is…", ["Go", "Gd", "Au", "Ag"], 2],
      ["Acids turn blue litmus…", ["Red", "Green", "Yellow", "No change"], 0],
      ["Which is a noble gas?", ["Nitrogen", "Neon", "Chlorine", "Hydrogen"], 1],
      ["Avogadro number ≈", ["6.022×10²³", "3×10⁸", "1.6×10⁻¹⁹", "9.8"], 0],
      ["Rusting of iron needs…", ["Only water", "Only oxygen", "Water and oxygen", "Nitrogen"], 2],
      ["Formula of methane is…", ["CH₄", "C₂H₆", "CO₂", "C₂H₄"], 0],
      ["Electron was discovered by…", ["Rutherford", "J.J. Thomson", "Bohr", "Chadwick"], 1],
      ["Dry ice is solid…", ["Water", "Nitrogen", "Carbon dioxide", "Ammonia"], 2],
    ]),
  },
];

/* ── CEE battle topics ───────────────────────────────────────
 * Separate topic ids (prefixed "cee-") so CEE students get their own
 * matchmaking lobbies and only battle other CEE students.
 */
const ceeFor = (subject?: string): BattleQuestion[] =>
  ceeQuestions
    .filter((q) => !subject || q.subject === subject)
    .map((q) => ({ id: `cee-${q.id}`, q: q.q, o: q.options as [string, string, string, string], a: q.answer, src: "cee-builtin" }));

const base = (id: string) => (GENERAL_TOPICS.find((t) => t.id === id)?.questions ?? []).map((q) => ({ ...q, src: "general" }));

export const CEE_BATTLE_TOPICS: BattleTopic[] = [
  { id: "cee-mix", name: "CEE Mix", emoji: "🩺", tint: "#EDE9FE", color: "#6D28D9", questions: ceeFor() },
  { id: "cee-physics", name: "Physics", emoji: "⚛️", tint: "#DBEAFE", color: "#1D4ED8", questions: [...ceeFor("Physics"), ...base("physics")] },
  { id: "cee-chemistry", name: "Chemistry", emoji: "🧪", tint: "#FFEDD5", color: "#C2410C", questions: [...ceeFor("Chemistry"), ...base("chemistry")] },
  { id: "cee-biology", name: "Biology", emoji: "🧬", tint: "#DCFCE7", color: "#047857", questions: [...ceeFor("Biology"), ...base("biology")] },
];

/* ── Admin-uploaded questions (subject quizzes + institute mock tests) ─────────
 * Added to the pool of the matching subject, so LaTeX / image questions the admin
 * imports are played in 1v1 battles too. Ids are stable ("inst-…") so both
 * players resolve the same question.
 */
export interface ExtraBattleQuestion { id: string; q: string; options: string[]; answer: number; subject: string; src: string; srcLabel: string }

/** Source key → readable name, for the admin picker. */
export const BATTLE_SOURCE_LABELS = new Map<string, string>([
  ["cee-builtin", "Built-in CEE question bank"],
  ["general", "Built-in general questions (Physics / Chemistry / Biology)"],
]);

const BUILT_IN = new Map([...CEE_BATTLE_TOPICS].map((t) => [t.id, t.questions]));

/** "Chemistry", "Botany", "Maths" … → the battle topic it belongs to. */
function topicForSubject(subject: string): string | null {
  const s = subject.toLowerCase();
  if (/phys/.test(s)) return "physics";
  if (/chem/.test(s)) return "chemistry";
  if (/bio|botan|zoo/.test(s)) return "biology";
  return null;
}

export function setExtraBattleQuestions(extra: ExtraBattleQuestion[]) {
  const byTopic = new Map<string, BattleQuestion[]>();
  const seen = new Set<string>();
  for (const x of extra) {
    if (x.options.length !== 4 || x.answer < 0 || x.answer > 3 || !x.q.trim() || seen.has(x.id)) continue;
    seen.add(x.id);
    const bq: BattleQuestion = { id: x.id, q: x.q, o: x.options as [string, string, string, string], a: x.answer, src: x.src };
    BATTLE_SOURCE_LABELS.set(x.src, x.srcLabel);
    const topic = topicForSubject(x.subject);
    // Questions without their own battle topic (MAT) still come up in the mix.
    for (const t of topic ? [`cee-${topic}`, "cee-mix"] : ["cee-mix"]) byTopic.set(t, [...(byTopic.get(t) ?? []), bq]);
  }
  for (const t of [...CEE_BATTLE_TOPICS]) {
    t.questions = [...(BUILT_IN.get(t.id) ?? []), ...(byTopic.get(t.id) ?? [])];
  }
}

export const QUESTIONS_PER_MATCH = 10;
export const SECONDS_PER_QUESTION = 15;

export function getTopic(id: string): BattleTopic | undefined {
  return CEE_BATTLE_TOPICS.find((t) => t.id === id);
}

export function getQuestion(topicId: string, questionId: string): BattleQuestion | undefined {
  return getTopic(topicId)?.questions.find((q) => q.id === questionId);
}

/* ── Admin choice of CEE Battle questions ───────────────────
 * Entries are question ids, or "src:<source>" to switch off a whole source.
 * Only applied when picking a match's questions; lookups by id still see the full
 * pool, so a player with an older copy of the setting can resolve every question.
 */
let ceeOff = new Set<string>();

export function setCeeBattleExclusions(off: string[]) {
  ceeOff = new Set(off);
}

export function isCeeQuestionOn(q: BattleQuestion, off: ReadonlySet<string> = ceeOff): boolean {
  return !off.has(q.id) && !(q.src && off.has(`src:${q.src}`));
}

/** Questions a new match on this topic may use. Falls back to the full pool if the admin switched everything off. */
export function playableQuestions(topicId: string): BattleQuestion[] {
  const all = getTopic(topicId)?.questions ?? [];
  const on = all.filter((q) => isCeeQuestionOn(q));
  return on.length ? on : all;
}

export function pickQuestionIds(topicId: string, count = QUESTIONS_PER_MATCH): string[] {
  const pool = [...playableQuestions(topicId)];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count).map((q) => q.id);
}

/** Speed-based scoring: correct answers earn 100 + up to 100 bonus for speed. */
export function scoreFor(correct: boolean, timeMs: number): number {
  if (!correct) return 0;
  const limit = SECONDS_PER_QUESTION * 1000;
  const remaining = Math.max(0, limit - timeMs) / limit;
  return 100 + Math.round(remaining * 100);
}
