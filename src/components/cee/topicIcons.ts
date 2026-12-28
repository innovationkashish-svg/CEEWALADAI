import {
  Activity, ArrowDownUp, ArrowLeftRight, Atom, Baby, BatteryCharging, Beaker, Biohazard, Bird, Blocks, Boxes, Brain, Bug,
  Cable, Calculator, Car, CircleDot, Cog, Compass, Cpu, Cuboid, Divide, Dna, Droplets, Dumbbell, Egg, Factory, Filter,
  Fish, FlaskConical, Flame, FlipHorizontal2, Flower, Flower2, Fuel, Gauge, Gem, Glasses, Grid3x3, Hammer, HeartPulse,
  Hexagon, KeyRound, Leaf, Lightbulb, Link, ListOrdered, Magnet, Microscope, Network, Orbit, Percent, Pickaxe,
  Puzzle, Radiation, Rainbow, RefreshCw, Rocket, RotateCw, Ruler, Scale, Shapes, Shuffle, Sparkles, Split, Sprout, Sun,
  Syringe, TestTube, Thermometer, Timer, Trees, Users, Utensils, Waves, Waypoints, Wind, Zap, AudioWaveform, Apple, PawPrint,
  type LucideIcon,
} from "lucide-react";

/** Tile colours: [gradient from, gradient to, icon colour]. */
const C = {
  sky: ["#E0F2FE", "#BAE6FD", "#0369A1"],
  blue: ["#DBEAFE", "#BFDBFE", "#1D4ED8"],
  indigo: ["#E0E7FF", "#C7D2FE", "#4338CA"],
  violet: ["#EDE9FE", "#DDD6FE", "#6D28D9"],
  purple: ["#F3E8FF", "#E9D5FF", "#7E22CE"],
  fuchsia: ["#FAE8FF", "#F5D0FE", "#A21CAF"],
  pink: ["#FCE7F3", "#FBCFE8", "#BE185D"],
  rose: ["#FFE4E6", "#FECDD3", "#BE123C"],
  red: ["#FEE2E2", "#FECACA", "#B91C1C"],
  orange: ["#FFEDD5", "#FED7AA", "#C2410C"],
  amber: ["#FEF3C7", "#FDE68A", "#B45309"],
  yellow: ["#FEF9C3", "#FEF08A", "#A16207"],
  lime: ["#ECFCCB", "#D9F99D", "#4D7C0F"],
  green: ["#DCFCE7", "#BBF7D0", "#15803D"],
  emerald: ["#D1FAE5", "#A7F3D0", "#047857"],
  teal: ["#CCFBF1", "#99F6E4", "#0F766E"],
  cyan: ["#CFFAFE", "#A5F3FC", "#0E7490"],
  slate: ["#F1F5F9", "#E2E8F0", "#334155"],
} as const;
type Color = keyof typeof C;

export type TopicIcon = { icon: LucideIcon; bg: [string, string]; ink: string };

/** One icon per CEE module and chapter (names as in syllabus.ts). */
const NAMED: Record<string, [LucideIcon, Color]> = {
  /* Physics */
  "Mechanics": [Cog, "sky"],
  "Units and Measurements": [Ruler, "indigo"],
  "Kinematics": [Gauge, "sky"],
  "Laws of Motion": [Rocket, "orange"],
  "Work, Energy and Power": [Dumbbell, "amber"],
  "Circular Motion": [RefreshCw, "teal"],
  "Gravitation": [Apple, "red"],
  "Rotational Motion": [RotateCw, "violet"],
  "Properties of Matter": [Cuboid, "slate"],
  "Heat & Thermodynamics": [Flame, "orange"],
  "Heat and Temperature": [Thermometer, "red"],
  "Kinetic Theory of Gases": [Wind, "cyan"],
  "Thermodynamics": [Factory, "slate"],
  "Waves & Optics": [Rainbow, "violet"],
  "Waves and Sound": [AudioWaveform, "cyan"],
  "Ray Optics": [Glasses, "amber"],
  "Wave Optics": [Waves, "blue"],
  "Electricity & Magnetism": [Zap, "yellow"],
  "Electrostatics": [Sparkles, "violet"],
  "Current Electricity": [Lightbulb, "amber"],
  "Magnetism": [Magnet, "red"],
  "Electromagnetic Induction": [Cable, "indigo"],
  "Alternating Current": [Activity, "teal"],
  "Modern Physics": [Atom, "sky"],
  "Electrons and Photons": [Sun, "yellow"],
  "Atomic Physics": [Orbit, "indigo"],
  "Nuclear Physics": [Radiation, "lime"],
  "Semiconductors": [Cpu, "slate"],
  /* Chemistry */
  "Physical Chemistry": [Beaker, "blue"],
  "Atomic Structure": [Atom, "violet"],
  "Chemical Bonding": [Link, "pink"],
  "States of Matter": [Droplets, "cyan"],
  "Chemical Equilibrium": [Scale, "indigo"],
  "Ionic Equilibrium": [ArrowDownUp, "teal"],
  "Chemical Kinetics": [Timer, "orange"],
  "Electrochemistry": [BatteryCharging, "green"],
  "Thermochemistry": [Flame, "red"],
  "Inorganic Chemistry": [TestTube, "emerald"],
  "Periodic Table": [Grid3x3, "indigo"],
  "s-Block Elements": [Blocks, "sky"],
  "p-Block Elements": [Boxes, "violet"],
  "Transition Metals": [Gem, "pink"],
  "Coordination Compounds": [Network, "teal"],
  "Metallurgy": [Pickaxe, "slate"],
  "Organic Chemistry": [Hexagon, "orange"],
  "General Organic Chemistry": [Waypoints, "amber"],
  "Hydrocarbons": [Fuel, "orange"],
  "Haloalkanes and Haloarenes": [Biohazard, "lime"],
  "Alcohols, Phenols and Ethers": [FlaskConical, "purple"],
  "Carbonyl Compounds": [CircleDot, "amber"],
  "Amines": [Fish, "cyan"],
  "Biomolecules": [Egg, "yellow"],
  /* Biology */
  "Botany": [Leaf, "green"],
  "Cell Biology": [Microscope, "emerald"],
  "Cell Division": [Split, "teal"],
  "Genetics": [Dna, "indigo"],
  "Plant Diversity": [Flower2, "pink"],
  "Plant Anatomy": [Sprout, "lime"],
  "Photosynthesis": [Sun, "amber"],
  "Plant Physiology": [Droplets, "blue"],
  "Plant Reproduction": [Flower, "rose"],
  "Ecology": [Trees, "green"],
  "Zoology": [PawPrint, "amber"],
  "Animal Kingdom": [Bug, "orange"],
  "Human Digestive System": [Utensils, "orange"],
  "Human Circulatory System": [HeartPulse, "red"],
  "Respiration": [Wind, "sky"],
  "Excretion": [Filter, "yellow"],
  "Nervous System": [Brain, "pink"],
  "Endocrine System": [Syringe, "violet"],
  "Human Reproduction": [Baby, "rose"],
  "Evolution": [Bird, "teal"],
  /* MAT */
  "Verbal Reasoning": [Puzzle, "purple"],
  "Number Series": [ListOrdered, "indigo"],
  "Coding-Decoding": [KeyRound, "amber"],
  "Blood Relations": [Users, "rose"],
  "Direction Sense": [Compass, "teal"],
  "Analogy": [ArrowLeftRight, "violet"],
  "Quantitative Aptitude": [Calculator, "blue"],
  "Aptitude and Proportions": [Divide, "pink"],
  "Percentage": [Percent, "green"],
  "Time and Work": [Hammer, "orange"],
  "Speed and Distance": [Car, "sky"],
  "Non-verbal Reasoning": [Shapes, "fuchsia"],
  "Figure Series": [Shuffle, "indigo"],
  "Mirror and Water Images": [FlipHorizontal2, "cyan"],
};

const BY_LOWER = new Map(Object.entries(NAMED).map(([k, v]) => [k.toLowerCase().replace(/\s+/g, " ").trim(), v]));

/** Icon for a module or chapter name, or null when the name is not in the syllabus. */
export function topicIcon(name: string): TopicIcon | null {
  const hit = BY_LOWER.get(name.toLowerCase().replace(/\s+/g, " ").trim());
  if (!hit) return null;
  const [icon, color] = hit;
  const [a, b, ink] = C[color];
  return { icon, bg: [a, b], ink };
}
