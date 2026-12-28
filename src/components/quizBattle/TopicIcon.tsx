import { useId, type ReactElement } from "react";

/**
 * Hand-drawn subject icons for Quiz Battle topics (instead of emoji, which look different on every phone).
 * Keyed by subject; CEE topics ("cee-physics") reuse the subject icon and "cee-mix" gets the medical one.
 */

type Kind = "medical" | "physics" | "chemistry" | "biology";

const KIND: Record<string, Kind> = {
  "cee-mix": "medical",
  physics: "physics",
  chemistry: "chemistry",
  biology: "biology",
};

export const topicKind = (id: string): Kind => KIND[id] ?? KIND[id.replace(/^cee-/, "")] ?? "medical";

const ICONS: Record<Kind, (u: string) => ReactElement> = {
  // Stethoscope over a medical cross
  medical: (u) => (
    <>
      <defs>
        <linearGradient id={`${u}a`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2DD4BF" /><stop offset="1" stopColor="#0F766E" /></linearGradient>
        <linearGradient id={`${u}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F87171" /><stop offset="1" stopColor="#DC2626" /></linearGradient>
      </defs>
      <rect x="34" y="6" width="22" height="22" rx="6" fill={`url(#${u}b)`} />
      <path d="M42.5 10.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z" fill="#fff" />
      <path d="M12 8v14a12 12 0 0 0 24 0V8" fill="none" stroke={`url(#${u}a)`} strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="12" cy="8" r="3.2" fill="#134E4A" /><circle cx="36" cy="8" r="3.2" fill="#134E4A" />
      <path d="M24 34v6a12 12 0 0 0 24 0v-4" fill="none" stroke={`url(#${u}a)`} strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="48" cy="33" r="8" fill="#E2E8F0" stroke="#0F766E" strokeWidth="3" />
      <circle cx="48" cy="33" r="3.5" fill="#94A3B8" />
      <circle cx="46" cy="31" r="1.3" fill="#fff" />
    </>
  ),
  // Atom: three electron orbits, glowing nucleus, electrons
  physics: (u) => (
    <>
      <defs>
        <radialGradient id={`${u}n`} cx="0.35" cy="0.35" r="0.7"><stop offset="0" stopColor="#FDE68A" /><stop offset="1" stopColor="#F59E0B" /></radialGradient>
        <linearGradient id={`${u}o`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#60A5FA" /><stop offset="1" stopColor="#1D4ED8" /></linearGradient>
      </defs>
      {[0, 60, 120].map((r) => (
        <ellipse key={r} cx="32" cy="32" rx="26" ry="10" fill="none" stroke={`url(#${u}o)`} strokeWidth="3.2" transform={`rotate(${r} 32 32)`} />
      ))}
      <circle cx="32" cy="32" r="7" fill={`url(#${u}n)`} />
      <circle cx="30" cy="30" r="2" fill="#fff" opacity=".8" />
      <circle cx="58" cy="32" r="3.4" fill="#1D4ED8" />
      <circle cx="19" cy="9.5" r="3.4" fill="#1D4ED8" />
      <circle cx="19" cy="54.5" r="3.4" fill="#1D4ED8" />
    </>
  ),
  // Erlenmeyer flask with bubbling liquid
  chemistry: (u) => (
    <>
      <defs>
        <linearGradient id={`${u}l`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FDBA74" /><stop offset="1" stopColor="#EA580C" /></linearGradient>
        <clipPath id={`${u}c`}><path d="M25 8h14v16l15 26a6 6 0 0 1-5.2 9H15.2A6 6 0 0 1 10 50l15-26z" /></clipPath>
      </defs>
      <path d="M25 8h14v16l15 26a6 6 0 0 1-5.2 9H15.2A6 6 0 0 1 10 50l15-26z" fill="#FFF7ED" />
      <g clipPath={`url(#${u}c)`}>
        <path d="M4 38c8-4 14 4 22 0s14-4 22 0 12 2 14 0v26H4z" fill={`url(#${u}l)`} />
        <circle cx="26" cy="48" r="3" fill="#fff" opacity=".85" />
        <circle cx="36" cy="52" r="2" fill="#fff" opacity=".7" />
        <circle cx="31" cy="43" r="1.6" fill="#fff" opacity=".8" />
      </g>
      <path d="M25 8h14v16l15 26a6 6 0 0 1-5.2 9H15.2A6 6 0 0 1 10 50l15-26z" fill="none" stroke="#9A3412" strokeWidth="3" strokeLinejoin="round" />
      <rect x="22" y="4.5" width="20" height="5" rx="2.5" fill="#9A3412" />
      <path d="M20 30l-3 5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".9" />
      <circle cx="46" cy="14" r="3" fill="none" stroke="#FB923C" strokeWidth="2" />
      <circle cx="51" cy="7" r="2" fill="none" stroke="#FB923C" strokeWidth="1.8" />
    </>
  ),
  // DNA double helix
  biology: (u) => (
    <>
      <defs>
        <linearGradient id={`${u}g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4ADE80" /><stop offset="1" stopColor="#15803D" /></linearGradient>
        <linearGradient id={`${u}p`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F472B6" /><stop offset="1" stopColor="#BE185D" /></linearGradient>
      </defs>
      {[11, 19, 27, 37, 45, 53].map((y, i) => {
        const w = [12, 16, 8, 8, 16, 12][i];
        return <rect key={y} x={32 - w / 2} y={y - 1.6} width={w} height="3.2" rx="1.6" fill={i % 2 ? "#FACC15" : "#38BDF8"} />;
      })}
      <path d="M20 4c0 14 24 14 24 28S20 46 20 60" fill="none" stroke={`url(#${u}g)`} strokeWidth="5" strokeLinecap="round" />
      <path d="M44 4c0 14-24 14-24 28s24 14 24 28" fill="none" stroke={`url(#${u}p)`} strokeWidth="5" strokeLinecap="round" />
      <path d="M44 4c0 6-3 9-7 12" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".6" />
    </>
  ),
};

export function TopicIcon({ id, size = 40, className = "" }: { id: string; size?: number; className?: string }) {
  const kind = topicKind(id);
  // unique gradient ids so several icons on one screen don't clash
  const uid = `ti${kind}${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
      {ICONS[kind](uid)}
    </svg>
  );
}
