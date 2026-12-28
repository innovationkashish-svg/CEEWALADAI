import type { ReactElement } from "react";
import { topicIcon } from "./topicIcons";

/**
 * Small illustrated cover for a chapter, picked from the chapter's name (falls back to the subject).
 * Drawn as SVG so it is sharp, tiny and works offline.
 */
type Art = { bg: [string, string]; ink: string; draw: (ink: string) => ReactElement };

const ART: Record<string, Art> = {
  mechanics: {
    bg: ["#E0F2FE", "#BAE6FD"], ink: "#0369A1",
    draw: (c) => (<g>
      <path d="M8 44 L56 44 L56 22 Z" fill="#fff" stroke={c} strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="30" y="22" width="12" height="10" rx="1.5" transform="rotate(-24 36 27)" fill={c} />
      <path d="M22 16 l10 -4 m0 0 l-3 -3 m3 3 l-3 3" stroke="#F59E0B" strokeWidth="2.5" fill="none" strokeLinecap="round" transform="rotate(-24 27 14)" />
    </g>),
  },
  units: {
    bg: ["#E0E7FF", "#C7D2FE"], ink: "#4338CA",
    draw: (c) => (<g>
      <rect x="8" y="26" width="48" height="12" rx="2" fill="#fff" stroke={c} strokeWidth="2.5" />
      {[14, 20, 26, 32, 38, 44, 50].map((x, i) => <line key={x} x1={x} y1="26" x2={x} y2={i % 2 ? 31 : 34} stroke={c} strokeWidth="2" />)}
      <circle cx="32" cy="16" r="6" fill="none" stroke="#F59E0B" strokeWidth="2.5" />
      <path d="M32 16 l3 -3" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
    </g>),
  },
  optics: {
    bg: ["#FEF3C7", "#FDE68A"], ink: "#B45309",
    draw: (c) => (<g>
      <ellipse cx="32" cy="32" rx="6" ry="20" fill="#fff" stroke={c} strokeWidth="2.5" />
      {[22, 32, 42].map((y) => <path key={y} d={`M6 ${y} L32 ${y} L54 32`} stroke="#EF4444" strokeWidth="2" fill="none" />)}
      <circle cx="54" cy="32" r="3" fill="#EF4444" />
    </g>),
  },
  electro: {
    bg: ["#EDE9FE", "#DDD6FE"], ink: "#6D28D9",
    draw: (c) => (<g>
      {[20, 27, 34, 41].map((x) => <ellipse key={x} cx={x} cy="32" rx="4" ry="12" fill="none" stroke={c} strokeWidth="2.5" />)}
      <rect x="46" y="27" width="7" height="10" fill="#EF4444" /><rect x="53" y="27" width="7" height="10" fill="#3B82F6" />
      <path d="M8 32 L16 32" stroke={c} strokeWidth="2.5" />
      <path d="M12 14 l4 7 h-4 l4 7" stroke="#F59E0B" strokeWidth="2.5" fill="none" strokeLinejoin="round" />
    </g>),
  },
  organic: {
    bg: ["#FFEDD5", "#FED7AA"], ink: "#C2410C",
    draw: (c) => (<g>
      <polygon points="32,12 49,22 49,42 32,52 15,42 15,22" fill="#fff" stroke={c} strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="32" cy="32" r="10" fill="none" stroke={c} strokeWidth="2" />
      <path d="M49 22 L58 16" stroke={c} strokeWidth="2.5" /><text x="54" y="14" fontSize="8" fontWeight="700" fill={c}>OH</text>
    </g>),
  },
  bonding: {
    bg: ["#FCE7F3", "#FBCFE8"], ink: "#BE185D",
    draw: (c) => (<g>
      <path d="M20 40 L32 24 L44 40" stroke={c} strokeWidth="3" fill="none" />
      <circle cx="32" cy="24" r="8" fill={c} /><circle cx="18" cy="42" r="6" fill="#fff" stroke={c} strokeWidth="2.5" /><circle cx="46" cy="42" r="6" fill="#fff" stroke={c} strokeWidth="2.5" />
    </g>),
  },
  chemistry: {
    bg: ["#DCFCE7", "#BBF7D0"], ink: "#15803D",
    draw: (c) => (<g>
      <path d="M26 10 h12 M28 10 v14 L16 48 a4 4 0 0 0 4 6 h24 a4 4 0 0 0 4 -6 L36 24 V10" fill="#fff" stroke={c} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M20 42 h24 l4 8 a2 2 0 0 1 -2 3 H18 a2 2 0 0 1 -2 -3 Z" fill="#4ADE80" />
      <circle cx="28" cy="36" r="2" fill={c} /><circle cx="35" cy="31" r="1.6" fill={c} />
    </g>),
  },
  cell: {
    bg: ["#D1FAE5", "#A7F3D0"], ink: "#047857",
    draw: (c) => (<g>
      <ellipse cx="32" cy="32" rx="24" ry="18" fill="#fff" stroke={c} strokeWidth="2.5" />
      <circle cx="30" cy="31" r="7" fill="#A78BFA" stroke="#6D28D9" strokeWidth="2" />
      <ellipse cx="45" cy="24" rx="5" ry="3" fill="#FCA5A5" /><ellipse cx="18" cy="38" rx="4" ry="2.5" fill="#FCD34D" />
    </g>),
  },
  dna: {
    bg: ["#E0F2FE", "#C7D2FE"], ink: "#4F46E5",
    draw: (c) => (<g>
      <path d="M22 8 C42 20, 22 30, 42 42 S 22 56, 42 58" stroke={c} strokeWidth="3" fill="none" />
      <path d="M42 8 C22 20, 42 30, 22 42 S 42 56, 22 58" stroke="#EC4899" strokeWidth="3" fill="none" />
      {[14, 25, 36, 48].map((y) => <line key={y} x1="26" y1={y} x2="38" y2={y} stroke="#94A3B8" strokeWidth="2" />)}
    </g>),
  },
  heart: {
    bg: ["#FFE4E6", "#FECDD3"], ink: "#BE123C",
    draw: (c) => (<g>
      <path d="M32 52 C10 38, 10 18, 22 16 C28 15, 31 19, 32 22 C33 19, 36 15, 42 16 C54 18, 54 38, 32 52 Z" fill="#FB7185" stroke={c} strokeWidth="2.5" />
      <path d="M8 34 h10 l4 -8 l5 14 l4 -10 h25" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinejoin="round" />
    </g>),
  },
  zoology: {
    bg: ["#FEF9C3", "#FDE68A"], ink: "#A16207",
    draw: (c) => (<g>
      <path d="M32 20 C22 6, 6 12, 12 28 C16 38, 28 34, 32 30 Z" fill="#FB923C" stroke={c} strokeWidth="2" />
      <path d="M32 20 C42 6, 58 12, 52 28 C48 38, 36 34, 32 30 Z" fill="#FB923C" stroke={c} strokeWidth="2" />
      <path d="M32 30 C26 42, 14 50, 22 54 C28 56, 31 46, 32 40 C33 46, 36 56, 42 54 C50 50, 38 42, 32 30 Z" fill="#FDBA74" stroke={c} strokeWidth="2" />
      <line x1="32" y1="18" x2="32" y2="50" stroke={c} strokeWidth="3" strokeLinecap="round" />
    </g>),
  },
  botany: {
    bg: ["#DCFCE7", "#BBF7D0"], ink: "#166534",
    draw: (c) => (<g>
      <path d="M14 50 C14 24, 34 12, 52 12 C52 34, 40 50, 14 50 Z" fill="#4ADE80" stroke={c} strokeWidth="2.5" />
      <path d="M14 50 C26 38, 36 28, 48 16" stroke={c} strokeWidth="2.5" fill="none" />
      <path d="M26 38 l-2 -8 M34 30 l-1 -8 M30 34 l8 1" stroke={c} strokeWidth="1.8" />
    </g>),
  },
  reasoning: {
    bg: ["#FCE7F3", "#E9D5FF"], ink: "#7E22CE",
    draw: (c) => (<g>
      <path d="M12 14 h16 v6 a4 4 0 1 0 0 8 v6 h-16 Z" fill="#fff" stroke={c} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M34 14 h18 v20 h-6 a4 4 0 1 1 -8 0 h-4 Z" fill="#C084FC" stroke={c} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M12 38 h20 v14 h-20 Z" fill="#F0ABFC" stroke={c} strokeWidth="2.5" />
      <text x="38" y="52" fontSize="14" fontWeight="800" fill={c}>?</text>
    </g>),
  },
  ratio: {
    bg: ["#FFE4E6", "#FBCFE8"], ink: "#9D174D",
    draw: (c) => (<g>
      <circle cx="34" cy="30" r="19" fill="#fff" stroke={c} strokeWidth="2.5" />
      <path d="M34 30 L34 11 A19 19 0 0 1 52 36 Z" fill="#F472B6" />
      <path d="M34 30 L52 36 A19 19 0 0 1 24 46 Z" fill="#FBCFE8" />
      <text x="4" y="58" fontSize="8" fontWeight="800" fill={c}>a:b</text>
    </g>),
  },
  physics: {
    bg: ["#E0F2FE", "#BAE6FD"], ink: "#0369A1",
    draw: (c) => (<g>
      {[0, 60, 120].map((r) => <ellipse key={r} cx="32" cy="32" rx="22" ry="8" fill="none" stroke={c} strokeWidth="2.2" transform={`rotate(${r} 32 32)`} />)}
      <circle cx="32" cy="32" r="5" fill="#F59E0B" />
    </g>),
  },
};

/** Keyword → art. First match wins, so put specific words before broad ones. */
const RULES: [RegExp, string][] = [
  [/unit|measure|dimension|error|significant/i, "units"],
  [/optic|light|lens|mirror|refract|reflect|wave|sound/i, "optics"],
  [/heat|thermo|temperature|gas law|kinetic theory/i, "chemistry"],
  [/electro|magnet|induction|current|circuit|charge|capacit|potential|semiconductor|electronics/i, "electro"],
  [/mechanic|motion|force|newton|gravit|work|energy|momentum|rotation|kinemat|friction|projectile|fluid|elastic/i, "mechanics"],
  [/modern physics|atom|nucle|photo|quantum/i, "physics"],
  [/(?<!in)organic|hydrocarbon|alcohol|aldehyde|ketone|amine|benzene|polymer|carboxyl/i, "organic"],
  [/biomolecule|dna|rna|genetic|heredit|protein|enzyme|evolution|molecular/i, "dna"],
  [/bond|molecul|vsepr|hybrid|structure of atom/i, "bonding"],
  [/inorganic|physical|periodic|equilibri|acid|base|redox|solution|stoichi|mole|electrochem|kinetics|thermochem|metal|chemistry/i, "chemistry"],
  [/cell|tissue|division|mitosis|meiosis/i, "cell"],
  [/circulat|heart|blood|cardio|respirat|human/i, "heart"],
  [/zoology|animal|invertebrate|chordat|frog|earthworm|cockroach/i, "zoology"],
  [/botany|plant|photosynth|flower|leaf|root|ecology|algae|fung/i, "botany"],
  [/proportion|ratio|percent|average|number|arithmetic|algebra/i, "ratio"],
  [/reason|aptitude|logic|puzzle|series|verbal|mat\b/i, "reasoning"],
];

const SUBJECT_ART: Record<string, string> = { Physics: "physics", Chemistry: "chemistry", Biology: "botany", MAT: "reasoning" };

export function chapterArtKey(title: string, subject?: string) {
  for (const [re, key] of RULES) if (re.test(title)) return key;
  return SUBJECT_ART[subject ?? ""] ?? "physics";
}

export function ChapterArt({ title, subject, size = 48, className = "" }: { title: string; subject?: string; size?: number; className?: string }) {
  // Syllabus modules and chapters each have their own icon; other names use the keyword art below.
  const named = topicIcon(title);
  if (named) {
    const Icon = named.icon;
    return (
      <span
        role="img" aria-label={title}
        className={`inline-grid shrink-0 place-items-center rounded-2xl ${className}`}
        style={{ width: size, height: size, background: `linear-gradient(135deg, ${named.bg[0]}, ${named.bg[1]})` }}
      >
        <Icon style={{ width: size * 0.5, height: size * 0.5, color: named.ink }} strokeWidth={2.1} aria-hidden />
      </span>
    );
  }
  const key = chapterArtKey(title, subject);
  const art = ART[key];
  const id = `ca-${key}`;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={title} className={`shrink-0 rounded-2xl ${className}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={art.bg[0]} /><stop offset="1" stopColor={art.bg[1]} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${id})`} />
      {art.draw(art.ink)}
    </svg>
  );
}
