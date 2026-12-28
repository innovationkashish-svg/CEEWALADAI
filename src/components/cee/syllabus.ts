/** Parts of the CEE paper and their marks: 200 questions, one mark each, 3 hours. */
export const CEE_PAPER = [
  { name: "Physics", marks: 50 },
  { name: "Chemistry", marks: 50 },
  { name: "Zoology", marks: 40 },
  { name: "Botany", marks: 40 },
  { name: "MAT", marks: 20 },
] as const;

/** Marks lost for each wrong answer. */
export const NEGATIVE_MARK = 0.25;

/** CEE syllabus tree: Subject → Module → Chapter. Question `chapter` values must match a chapter name here. */
export const SYLLABUS: Record<string, { module: string; chapters: string[] }[]> = {
  Physics: [
    { module: "Mechanics", chapters: ["Units and Measurements", "Kinematics", "Laws of Motion", "Work, Energy and Power", "Circular Motion", "Gravitation", "Rotational Motion", "Properties of Matter"] },
    { module: "Heat & Thermodynamics", chapters: ["Heat and Temperature", "Kinetic Theory of Gases", "Thermodynamics"] },
    { module: "Waves & Optics", chapters: ["Waves and Sound", "Ray Optics", "Wave Optics"] },
    { module: "Electricity & Magnetism", chapters: ["Electrostatics", "Current Electricity", "Magnetism", "Electromagnetic Induction", "Alternating Current"] },
    { module: "Modern Physics", chapters: ["Electrons and Photons", "Atomic Physics", "Nuclear Physics", "Semiconductors"] },
  ],
  Chemistry: [
    { module: "Physical Chemistry", chapters: ["Atomic Structure", "Chemical Bonding", "States of Matter", "Chemical Equilibrium", "Ionic Equilibrium", "Chemical Kinetics", "Electrochemistry", "Thermochemistry"] },
    { module: "Inorganic Chemistry", chapters: ["Periodic Table", "s-Block Elements", "p-Block Elements", "Transition Metals", "Coordination Compounds", "Metallurgy"] },
    { module: "Organic Chemistry", chapters: ["General Organic Chemistry", "Hydrocarbons", "Haloalkanes and Haloarenes", "Alcohols, Phenols and Ethers", "Carbonyl Compounds", "Amines", "Biomolecules"] },
  ],
  Biology: [
    { module: "Botany", chapters: ["Cell Biology", "Cell Division", "Genetics", "Plant Diversity", "Plant Anatomy", "Photosynthesis", "Plant Physiology", "Plant Reproduction", "Ecology"] },
    { module: "Zoology", chapters: ["Animal Kingdom", "Human Digestive System", "Human Circulatory System", "Respiration", "Excretion", "Nervous System", "Endocrine System", "Human Reproduction", "Evolution"] },
  ],
  MAT: [
    { module: "Verbal Reasoning", chapters: ["Number Series", "Coding-Decoding", "Blood Relations", "Direction Sense", "Analogy"] },
    { module: "Quantitative Aptitude", chapters: ["Aptitude and Proportions", "Percentage", "Time and Work", "Speed and Distance"] },
    { module: "Non-verbal Reasoning", chapters: ["Figure Series", "Mirror and Water Images"] },
  ],
};

/** Which module a chapter belongs to (questions with an unknown chapter fall into "Other"). */
export function moduleOf(subject: string, chapter: string): string {
  return SYLLABUS[subject]?.find((m) => m.chapters.includes(chapter))?.module ?? "Other";
}
