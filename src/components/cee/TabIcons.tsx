/**
 * Footer icons for the CEE app, drawn for this app.
 * Inactive: thin outline. Active: two-tone, a soft fill plus a solid accent detail.
 */
export type TabIconName = "home" | "tests" | "battle" | "performance" | "community" | "contact";

export function TabIcon({ name, active, className = "h-6 w-6" }: { name: TabIconName; active: boolean; className?: string }) {
  const soft = active ? { fill: "currentColor", fillOpacity: 0.18 } : { fill: "none" };
  const solid = active ? "currentColor" : "none";
  const sw = active ? 2 : 1.7;

  return (
    <svg viewBox="0 0 24 24" className={className} stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
      {name === "home" && (
        <>
          <path d="M3.5 10.2 12 3.5l8.5 6.7V19a1.8 1.8 0 0 1-1.8 1.8H5.3A1.8 1.8 0 0 1 3.5 19z" {...soft} />
          <path d="M9.6 20.8v-5.1a1.6 1.6 0 0 1 1.6-1.6h1.6a1.6 1.6 0 0 1 1.6 1.6v5.1" fill={solid} />
        </>
      )}
      {name === "tests" && (
        <>
          <rect x="4.5" y="4.5" width="15" height="16.5" rx="3" {...soft} />
          <rect x="8.5" y="2.8" width="7" height="3.6" rx="1.4" fill={active ? "white" : "none"} />
          <path d="m8.3 12.6 1.9 1.9 3.6-3.8" />
          <path d="M8.5 17.6h7" />
        </>
      )}
      {name === "battle" && (
        <>
          <path d="M4 3.8h3.4l9.8 9.8-2.6 2.6L4.8 6.4z" {...soft} />
          <path d="M20 3.8h-3.4l-3.4 3.4M9.6 10.8l-2.8 2.8 2.6 2.6 2.8-2.8" />
          <path d="m13 18.2 5.2-5.2M11 18.2 5.8 13" />
          <path d="m16.6 16.6 3.6 3.6M7.4 16.6l-3.6 3.6" />
        </>
      )}
      {name === "performance" && (
        <>
          <rect x="4" y="13.5" width="3.6" height="7" rx="1.2" {...soft} />
          <rect x="10.2" y="10" width="3.6" height="10.5" rx="1.2" {...soft} />
          <rect x="16.4" y="6.5" width="3.6" height="14" rx="1.2" fill={solid} />
          <path d="M4 9.5 9 5.5l3.5 2.5L18.5 3" />
          <path d="M15.5 3h3v3" />
        </>
      )}
      {name === "community" && (
        <>
          <circle cx="12" cy="8" r="3.2" fill={solid} />
          <path d="M6 20.5v-.8A4.7 4.7 0 0 1 10.7 15h2.6a4.7 4.7 0 0 1 4.7 4.7v.8" {...soft} />
          <circle cx="5.2" cy="9.6" r="2.2" />
          <circle cx="18.8" cy="9.6" r="2.2" />
          <path d="M2.5 18.5v-.4a3.2 3.2 0 0 1 3.2-3.2" />
          <path d="M21.5 18.5v-.4a3.2 3.2 0 0 0-3.2-3.2" />
        </>
      )}
      {name === "contact" && (
        <>
          <path d="M4.5 14v-2.5a7.5 7.5 0 0 1 15 0V14" />
          <rect x="3.2" y="12.8" width="4.3" height="6" rx="1.8" fill={solid} />
          <rect x="16.5" y="12.8" width="4.3" height="6" rx="1.8" fill={solid} />
          <path d="M18.6 18.8v.4a2.6 2.6 0 0 1-2.6 2.6h-2.5" />
          <circle cx="12.5" cy="21.8" r="0.4" fill="currentColor" />
        </>
      )}
    </svg>
  );
}
