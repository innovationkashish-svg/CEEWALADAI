/**
 * Puts any question into the CEE syllabus tree (Subject → Module → Chapter) automatically.
 * Order: the chapter name from the file (\subsection{…}) if it matches the syllabus, then
 * keywords in that name, then keywords in the question text itself.
 */
import { SYLLABUS, moduleOf } from "./syllabus";

const TREE_SUBJECTS = Object.keys(SYLLABUS);

/** Physics / Chemistry / Biology / MAT, or "" when the subject is not part of the CEE tree. */
export function normalizeSubject(raw: string): string {
  const s = (raw || "").toLowerCase();
  if (/phys/.test(s)) return "Physics";
  if (/chem/.test(s)) return "Chemistry";
  if (/bio|zoo|botan/.test(s)) return "Biology";
  if (/\bmat\b|aptitude|reason|mental/.test(s)) return "MAT";
  return "";
}

/** Keywords per chapter (lower case, matched as whole words / phrases). */
const KEYWORDS: Record<string, string[]> = {
  // Physics · Mechanics
  "Units and Measurements": ["dimension", "dimensional", "unit", "si unit", "significant figure", "error", "vernier", "screw gauge", "planck's constant"],
  Kinematics: ["velocity", "acceleration", "displacement", "projectile", "motion in a straight line", "relative velocity", "free fall", "uniformly accelerated", "range"],
  "Laws of Motion": ["newton", "force", "friction", "momentum", "impulse", "recoil", "bullet", "rifle", "gun", "inertia", "tension", "pulley", "conservation of momentum"],
  "Work, Energy and Power": ["work", "energy", "kinetic energy", "potential energy", "power", "work-energy", "collision", "elastic", "inelastic"],
  "Circular Motion": ["circular", "centripetal", "centrifugal", "banking", "angular velocity", "radius r with constant speed", "conical pendulum"],
  Gravitation: ["gravitation", "gravitational", "satellite", "orbit", "escape velocity", "kepler", "acceleration due to gravity", "geostationary"],
  "Rotational Motion": ["torque", "moment of inertia", "angular momentum", "rolling", "radius of gyration", "rotational"],
  "Properties of Matter": ["elasticity", "young's modulus", "stress", "strain", "surface tension", "viscosity", "bernoulli", "capillary", "hooke", "pressure", "fluid"],
  // Physics · Heat
  "Heat and Temperature": ["temperature", "thermal expansion", "calorimetry", "specific heat", "latent heat", "conduction", "convection", "radiation", "stefan", "wien", "newton's law of cooling"],
  "Kinetic Theory of Gases": ["kinetic theory", "rms speed", "mean free path", "degrees of freedom", "ideal gas equation", "gas molecules"],
  Thermodynamics: ["thermodynamic", "adiabatic", "isothermal", "isobaric", "isochoric", "carnot", "entropy", "heat engine", "refrigerator", "first law", "second law", "internal energy"],
  // Physics · Waves & Optics
  "Waves and Sound": ["wave", "sound", "doppler", "resonance", "frequency", "wavelength", "beats", "stationary wave", "organ pipe", "string", "simple harmonic", "shm", "oscillation", "pendulum"],
  "Ray Optics": ["lens", "mirror", "refraction", "reflection", "prism", "refractive index", "focal length", "total internal reflection", "critical angle", "microscope", "telescope", "dispersion"],
  "Wave Optics": ["interference", "diffraction", "polarization", "young's double slit", "fringe", "huygens", "coherent", "brewster"],
  // Physics · Electricity & Magnetism
  Electrostatics: ["charge", "coulomb", "electric field", "electric potential", "capacitor", "capacitance", "dielectric", "gauss", "electric dipole"],
  "Current Electricity": ["current", "resistance", "resistor", "ohm", "kirchhoff", "wheatstone", "potentiometer", "emf", "internal resistance", "drift velocity", "resistivity"],
  Magnetism: ["magnetic field", "magnet", "biot", "ampere", "solenoid", "lorentz force", "cyclotron", "galvanometer", "magnetic moment", "earth's magnetism", "diamagnetic", "paramagnetic", "ferromagnetic"],
  "Electromagnetic Induction": ["induction", "faraday", "lenz", "induced emf", "self inductance", "mutual inductance", "transformer", "eddy current", "generator", "flux"],
  "Alternating Current": ["alternating current", "ac circuit", "rms value", "impedance", "reactance", "lcr", "resonant frequency", "power factor"],
  // Physics · Modern
  "Electrons and Photons": ["photoelectric", "photon", "work function", "threshold frequency", "de broglie", "stopping potential", "cathode ray", "millikan"],
  "Atomic Physics": ["bohr", "hydrogen atom", "spectral series", "lyman", "balmer", "rutherford", "x-ray", "energy level", "laser"],
  "Nuclear Physics": ["nucleus", "nuclear", "radioactive", "half-life", "half life", "decay", "fission", "fusion", "binding energy", "alpha", "beta", "gamma", "isotope"],
  Semiconductors: ["semiconductor", "diode", "transistor", "p-n junction", "pn junction", "logic gate", "rectifier", "zener", "doping", "npn", "pnp"],

  // Chemistry · Physical
  "Atomic Structure": ["quantum number", "orbital", "electronic configuration", "aufbau", "hund", "pauli", "bohr model", "de broglie", "heisenberg"],
  "Chemical Bonding": ["vsepr", "hybridization", "hybridisation", "bond angle", "molecular orbital", "ionic bond", "covalent", "dipole moment", "geometry", "bond order", "hydrogen bond", "resonance structure"],
  "States of Matter": ["gas law", "boyle", "charles", "van der waals", "ideal gas", "partial pressure", "dalton", "graham", "liquid", "solid state", "crystal", "unit cell"],
  "Chemical Equilibrium": ["equilibrium constant", "le chatelier", "kp", "kc", "reversible reaction", "chemical equilibrium"],
  "Ionic Equilibrium": ["ph", "poh", "buffer", "acid", "base", "hydrolysis", "solubility product", "ksp", "common ion", "indicator", "pka", "dissociation constant"],
  "Chemical Kinetics": ["rate of reaction", "rate constant", "order of reaction", "half-life", "activation energy", "arrhenius", "first order", "zero order", "catalyst"],
  Electrochemistry: ["electrolysis", "electrode potential", "electrochemical", "galvanic", "nernst", "faraday's law", "conductance", "emf of cell", "salt bridge", "corrosion"],
  Thermochemistry: ["enthalpy", "heat of reaction", "hess", "heat of formation", "heat of combustion", "bond energy", "exothermic", "endothermic", "gibbs"],
  // Chemistry · Inorganic
  "Periodic Table": ["periodic", "ionization energy", "ionisation energy", "electronegativity", "electron affinity", "atomic radius", "periodicity", "group", "period"],
  "s-Block Elements": ["alkali metal", "alkaline earth", "sodium", "potassium", "calcium", "magnesium", "lithium", "s-block"],
  "p-Block Elements": ["boron", "aluminium", "carbon family", "nitrogen", "phosphorus", "oxygen", "sulphur", "sulfur", "halogen", "chlorine", "noble gas", "p-block", "ozone", "ammonia", "nitric acid", "sulphuric acid"],
  "Transition Metals": ["transition metal", "transition element", "d-block", "f-block", "lanthanide", "actinide", "kmno4", "k2cr2o7", "iron", "copper", "zinc"],
  "Coordination Compounds": ["complex", "metal complex", "ligand", "coordination", "crystal field", "diamagnetic", "paramagnetic", "chelate", "werner", "iupac name of complex"],
  Metallurgy: ["metallurgy", "ore", "smelting", "roasting", "calcination", "refining", "extraction of", "froth flotation"],
  // Chemistry · Organic
  "General Organic Chemistry": ["carbocation", "carbanion", "free radical", "inductive effect", "hyperconjugation", "resonance", "isomerism", "iupac", "nucleophile", "electrophile", "stability"],
  Hydrocarbons: ["alkane", "alkene", "alkyne", "benzene", "aromatic", "markovnikov", "ozonolysis", "hydrocarbon", "wurtz", "friedel"],
  "Haloalkanes and Haloarenes": ["haloalkane", "haloarene", "alkyl halide", "sn1", "sn2", "chloroform", "grignard", "elimination"],
  "Alcohols, Phenols and Ethers": ["alcohol", "phenol", "ether", "reimer", "tiemann", "lucas", "williamson", "salicylaldehyde"],
  "Carbonyl Compounds": ["aldehyde", "ketone", "carboxylic", "iodoform", "aldol", "cannizzaro", "tollen", "fehling", "carbonyl", "ester"],
  Amines: ["amine", "aniline", "diazonium", "hofmann", "carbylamine", "nitro compound", "amide"],
  Biomolecules: ["amino acid", "protein", "carbohydrate", "glucose", "vitamin", "nucleic acid", "dna", "rna", "enzyme", "polymer", "sucrose"],

  // Biology · Botany
  "Cell Biology": ["cell organelle", "mitochondria", "lysosome", "ribosome", "golgi", "endoplasmic", "nucleus", "cell wall", "plasma membrane", "suicide bag", "chloroplast", "prokaryotic", "eukaryotic"],
  "Cell Division": ["mitosis", "meiosis", "crossing over", "prophase", "metaphase", "anaphase", "telophase", "cell cycle", "pachytene", "chiasma"],
  Genetics: ["mendel", "allele", "dominant", "recessive", "genotype", "phenotype", "linkage", "mutation", "dihybrid", "monohybrid", "chromosome", "sex determination", "codominance"],
  "Plant Diversity": ["algae", "fungi", "bryophyte", "pteridophyte", "gymnosperm", "angiosperm", "virus", "bacteria", "lichen", "monera", "kingdom plantae"],
  "Plant Anatomy": ["xylem", "phloem", "meristem", "vascular bundle", "stomata", "epidermis", "cambium", "secondary growth", "tissue"],
  Photosynthesis: ["photosynthesis", "c4", "c3", "calvin", "chlorophyll", "light reaction", "dark reaction", "co2 acceptor", "pep", "rubisco", "photorespiration"],
  "Plant Physiology": ["transpiration", "osmosis", "plant hormone", "auxin", "gibberellin", "cytokinin", "photoperiodism", "respiration in plants", "glycolysis", "krebs", "mineral nutrition"],
  "Plant Reproduction": ["double fertilization", "double fertilisation", "fertilization", "pollination", "pollen", "ovule", "endosperm", "embryo sac", "flower", "seed", "fruit", "angiosperm reproduction"],
  Ecology: ["ecosystem", "food chain", "food web", "biodiversity", "pollution", "population", "ecological", "biome", "succession", "greenhouse"],
  // Biology · Zoology
  "Animal Kingdom": ["phylum", "chordata", "echinodermata", "arthropoda", "mollusca", "annelida", "water vascular", "coelom", "porifera", "cnidaria", "classification of animals"],
  "Human Digestive System": ["digestion", "digestive", "stomach", "intestine", "liver", "bile", "pancreas", "enzyme pepsin", "villi", "saliva"],
  "Human Circulatory System": ["heart", "blood", "pacemaker", "sa node", "artery", "vein", "cardiac", "circulation", "lymph", "blood pressure", "hemoglobin", "haemoglobin"],
  Respiration: ["respiration", "lungs", "alveoli", "breathing", "respiratory", "tidal volume", "oxygen transport"],
  Excretion: ["kidney", "nephron", "urine", "excretion", "excretory", "glomerulus", "bowman", "ultrafiltration", "loop of henle", "urea", "dialysis"],
  "Nervous System": ["neuron", "nerve", "brain", "spinal cord", "reflex", "synapse", "nervous", "eye", "ear", "sense organ"],
  "Endocrine System": ["hormone", "endocrine", "pituitary", "thyroid", "adrenal", "insulin", "gland"],
  "Human Reproduction": ["ovulation", "graafian follicle", "menstrual", "sperm", "ovary", "testis", "fertilization", "placenta", "lh", "fsh", "pregnancy", "contraception"],
  Evolution: ["evolution", "darwin", "lamarck", "natural selection", "fossil", "homologous", "analogous", "origin of life", "hardy-weinberg"],

  // MAT
  "Number Series": ["series", "sequence", "missing number", "next number", "next term"],
  "Coding-Decoding": ["coded as", "code language", "coding", "decode", "written in that code"],
  "Blood Relations": ["father", "mother", "brother", "sister", "son", "daughter", "uncle", "aunt", "relation", "photograph"],
  "Direction Sense": ["north", "south", "east", "west", "direction", "turns left", "turns right"],
  Analogy: ["analogy", "is related to", "is to", "odd one out", "odd man out"],
  "Aptitude and Proportions": ["ratio", "proportion", "doctors can", "men can", "average"],
  Percentage: ["percent", "percentage", "%", "profit", "loss", "discount", "interest"],
  "Time and Work": ["days to complete", "work in", "can do a work", "pipe", "cistern", "time and work"],
  "Speed and Distance": ["speed", "km/h", "train", "distance", "boat", "stream"],
  "Figure Series": ["figure", "pattern", "next figure"],
  "Mirror and Water Images": ["mirror image", "water image"],
};

const SUBSCRIPTS = "₀₁₂₃₄₅₆₇₈₉";
/** Light stemming so "complexes", "energies", "momenta" match "complex", "energy", "momentum". */
const stem = (w: string) =>
  w === "momenta" ? "momentum"
  : w.length > 4 ? w.replace(/ies$/, "y").replace(/(x|ch|sh|ss)es$/, "$1").replace(/([^s])s$/, "$1")
  : w;
const norm = (s: string) => (s || "")
  .replace(/[₀-₉]/g, (c) => String(SUBSCRIPTS.indexOf(c)))
  .toLowerCase()
  .replace(/\\ce\{([^}]*)\}/g, " $1 ")
  .replace(/\\[a-z]+/g, " ")
  .replace(/[^a-z0-9%'+-]+/g, " ")
  .split(" ").filter(Boolean).map(stem).join(" ");
const squash = (s: string) => norm(s).replace(/\b(and|the|of)\b/g, "").replace(/[^a-z0-9]/g, "");

function score(text: string, words: string[]): number {
  if (!text) return 0;
  const padded = ` ${text} `;
  let s = 0;
  for (const w of words) {
    const k = norm(w);
    if (!k) continue;
    if (k === "%" ? text.includes("%") : padded.includes(` ${k} `)) s += k.includes(" ") ? 2 : 1;
  }
  return s;
}

/** Best chapter for some text inside a subject (optionally only inside one module). 0 score = no match. */
function bestChapter(subject: string, text: string, onlyModule?: string, options = ""): { chapter: string; score: number } {
  let best = { chapter: "", score: 0 };
  for (const m of SYLLABUS[subject] ?? []) {
    if (onlyModule && m.module !== onlyModule) continue;
    for (const ch of m.chapters) {
      // Options count half: they often name neighbouring topics (e.g. "Gymnosperms" in a fertilization question).
      const s = score(text, KEYWORDS[ch] ?? []) + score(options, KEYWORDS[ch] ?? []) * 0.5;
      if (s > best.score) best = { chapter: ch, score: s };
    }
  }
  return best;
}

export interface Placement { subject: string; module: string; chapter: string }

/**
 * Where a question belongs. `subjectHint` / `chapterHint` come from the file (\section / \subsection)
 * or the quiz's subject. Returns subject "" when it is not a CEE tree subject (e.g. English).
 */
export function classifyQuestion(input: { q: string; options?: string[]; subjectHint?: string; chapterHint?: string }): Placement {
  const chapterHint = (input.chapterHint || "").trim();
  const text = norm(input.q);
  const opts = norm((input.options ?? []).join(" "));
  const hint = norm(chapterHint);
  let subject = normalizeSubject(input.subjectHint || "") || normalizeSubject(chapterHint);

  // No subject given: let the keywords decide it too.
  const subjects = subject ? [subject] : TREE_SUBJECTS;

  for (const sub of subjects) {
    // 1. Chapter name matches the syllabus exactly (ignoring case, "and", punctuation).
    for (const m of SYLLABUS[sub]) {
      const exact = m.chapters.find((c) => squash(c) === squash(chapterHint));
      if (exact) return { subject: sub, module: m.module, chapter: exact };
    }
  }

  let pick: Placement & { score: number } = { subject: "", module: "", chapter: "", score: 0 };
  for (const sub of subjects) {
    // 2. The hint is a module name ("Mechanics", "Zoology", "Organic Chemistry"): search inside it.
    const mod = SYLLABUS[sub].find((m) => squash(m.module) === squash(chapterHint) || (hint && squash(m.module).startsWith(squash(chapterHint))));
    // 3. Keywords in the chapter name count three times more than in the question.
    const fromHint = bestChapter(sub, hint, mod?.module);
    const fromText = bestChapter(sub, text, mod?.module, opts);
    const cands = [
      { chapter: fromHint.chapter, score: fromHint.score * 3 },
      { chapter: fromText.chapter, score: fromText.score },
    ].filter((c) => c.chapter);
    for (const c of cands) if (c.score > pick.score) pick = { subject: sub, module: moduleOf(sub, c.chapter), chapter: c.chapter, score: c.score };
    if (!pick.chapter && mod) pick = { subject: sub, module: mod.module, chapter: chapterHint, score: 0 };
  }
  if (pick.chapter) return { subject: pick.subject, module: pick.module, chapter: pick.chapter };

  // 4. Nothing matched: keep what the file said, filed under "Other".
  subject ||= "";
  return { subject, module: subject ? "Other" : "", chapter: chapterHint || "General" };
}
