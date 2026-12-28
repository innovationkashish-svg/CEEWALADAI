import { Link, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/contexts/AuthContext";
import { TabIcon, type TabIconName } from "@/components/cee/TabIcons";
import { Avatar, type CeeTab } from "@/components/cee/ui";

type Item = { id: TabIconName; label: string; to: "/" | "/battle" | "/community"; tab?: CeeTab };

const ITEMS: Item[] = [
  { id: "home", label: "Home", to: "/" },
  { id: "tests", label: "Tests", to: "/", tab: "tests" },
  { id: "battle", label: "Battle", to: "/battle" },
  { id: "performance", label: "Progress", to: "/", tab: "performance" },
  { id: "community", label: "Community", to: "/community" },
];

type Search = { tab?: string; view?: string; test?: string; result?: string };

/** Which main section the current screen belongs to (null: profile, downloads, help). */
function activeSection(pathname: string, s: Search): TabIconName | null {
  if (pathname.startsWith("/battle")) return "battle";
  if (pathname.startsWith("/community")) return "community";
  if (pathname !== "/") return null;
  if (s.tab === "contact") return null;
  if (s.tab === "tests" || s.tab === "performance") return s.tab;
  if (s.view === "history" || s.result) return "performance";
  if (s.view === "streak" || s.view === "leaders") return "home";
  return s.view || s.test ? "tests" : "home";
}

function useActive() {
  return useRouterState({ select: (r) => activeSection(r.location.pathname, r.location.search as Search) });
}

/** Phones: bottom bar. Larger screens: left sidebar. The same five places on both. */
export function CeeNav() {
  const active = useActive();
  const { user } = useAuth();
  return (
    <>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="mx-auto flex h-16 max-w-md items-stretch px-1">
          {ITEMS.map((item) => {
            const on = item.id === active;
            return (
              <Link key={item.id} to={item.to} search={(item.tab ? { tab: item.tab } : {}) as never} aria-current={on ? "page" : undefined}
                className={`flex flex-1 flex-col items-center justify-center gap-1 text-[11px] leading-none ${on ? "font-bold text-brand-700" : "font-medium text-slate-500"}`}>
                <span className={`grid h-7 w-12 place-items-center rounded-full ${on ? "bg-brand-100" : ""}`}><TabIcon name={item.id} active={on} className="h-[22px] w-[22px]" /></span>
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-slate-200 bg-white px-3 py-5 md:flex">
        <Link to="/" className="mb-7 flex items-center gap-2.5 px-2">
          <img src="/logo.svg" alt="" className="h-9 w-9" />
          <span className="text-[17px] font-extrabold tracking-tight text-brand-900">CEE Wala Dai</span>
        </Link>
        <nav aria-label="Main" className="space-y-1">
          {ITEMS.map((item) => {
            const on = item.id === active;
            return (
              <Link key={item.id} to={item.to} search={(item.tab ? { tab: item.tab } : {}) as never} aria-current={on ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] ${on ? "bg-brand-100 font-bold text-brand-800" : "font-medium text-slate-600 hover:bg-slate-100"}`}>
                <TabIcon name={item.id} active={on} className="h-[22px] w-[22px]" /> {item.label}
              </Link>
            );
          })}
        </nav>
        <Link to="/profile" className="mt-auto flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-100">
          <Avatar name={user?.fullName || "Guest"} src={user?.avatar} size={36} />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-bold text-slate-900">{user?.fullName || "Guest"}</span>
            <span className="block text-xs text-slate-500">{user ? "Profile" : "Sign in to save progress"}</span>
          </span>
        </Link>
      </aside>
    </>
  );
}
