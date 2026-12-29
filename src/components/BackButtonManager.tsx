import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import { LogOut } from "lucide-react";

/* ── back handlers: open sheets/dialogs/players register here; the newest one gets the back press ── */

const stack: { id: number; run: () => void }[] = [];
let nextId = 1;

/** While `active`, the phone's back button calls `onBack` instead of leaving the screen. */
export function useBackHandler(active: boolean, onBack: () => void) {
  const fn = useRef(onBack);
  fn.current = onBack;
  useEffect(() => {
    if (!active) return;
    const id = nextId++;
    stack.push({ id, run: () => fn.current() });
    return () => {
      const i = stack.findIndex((h) => h.id === id);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [active]);
}


/**
 * Android back button: closes open sheets first, then goes to the previous screen.
 * A main tab goes Home; on Home it asks before closing the app.
 */
export function BackButtonManager() {
  const navigate = useNavigate();
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const searchStr = useRouterState({ select: (s) => s.location.searchStr });
  const [ask, setAsk] = useState(false);
  const state = useRef({ pathname, searchStr, ask });
  state.current = { pathname, searchStr, ask };

  useEffect(() => {
    const native = Capacitor.isNativePlatform();
    if (!native && !import.meta.env.DEV) return;
    let remove: (() => void) | undefined;
    let cancelled = false;

    const onBack = async () => {
      const { pathname: path, searchStr: search, ask: open } = state.current;
      // 1. our own confirmation is showing → dismiss it
      if (open) { setAsk(false); return; }
      // 2. video fullscreen → leave fullscreen
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
        (window as Window & { Android?: { exitVideoFullscreen?: () => void } }).Android?.exitVideoFullscreen?.();
        return;
      }
      // 3. a sheet, dialog or player is open → let it handle back
      const top = stack[stack.length - 1];
      if (top) { top.run(); return; }
      // 4. Home → ask before closing the app
      const plain = !search || search === "?";
      if ((path === "/" && plain) || path === "/login") { setAsk(true); return; }
      // 5. a main tab → Home
      if (["/battle", "/community", "/profile"].includes(path) || (path === "/" && /^\?tab=[a-z]+$/.test(search))) { navigate({ to: "/" }); return; }
      // 6. anywhere else → previous screen
      if (router.history.canGoBack()) router.history.back();
      else navigate({ to: "/" });
    };

    // Local development only: lets the browser simulate the phone's back button.
    if (!native) {
      (window as Window & { __simulateBack?: () => void }).__simulateBack = () => { void onBack(); };
      return () => { delete (window as Window & { __simulateBack?: () => void }).__simulateBack; };
    }

    import("@capacitor/app").then(({ App }) => {
      if (cancelled) return;
      void App.addListener("backButton", () => { void onBack(); }).then((h) => { remove = () => void h.remove(); });
    }).catch(() => {});
    return () => { cancelled = true; remove?.(); };
  }, [navigate, router]);

  const exitApp = () => {
    setAsk(false);
    import("@capacitor/app").then(({ App }) => App.exitApp()).catch(() => {});
  };

  return (
    <AnimatePresence>
      {ask && (
        <motion.div
          className="fixed inset-0 z-[200] flex items-end justify-center bg-slate-950/55 backdrop-blur-[3px] sm:items-center sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAsk(false)}
        >
          <motion.div
            role="dialog" aria-modal="true" aria-labelledby="back-ask-title"
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm select-none overflow-hidden rounded-t-[32px] bg-white text-center shadow-2xl sm:rounded-[32px]"
          >
            <img src="/logo.webp" alt="" draggable={false} className="pointer-events-none mx-auto mt-7 h-16 w-16" />
            <div className="px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4">
              <h3 id="back-ask-title" className="text-[22px] font-extrabold tracking-tight text-slate-900">
                Close the app?
              </h3>
              <p className="mx-auto mt-1.5 max-w-[260px] text-sm leading-relaxed text-slate-500">
                Your progress is saved on this device.
              </p>

              <div className="mt-6 grid grid-cols-2 gap-3">
                <button onClick={exitApp} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-3.5 text-[15px] font-bold text-slate-700">
                  <LogOut className="h-4 w-4" /> Close
                </button>
                <button onClick={() => setAsk(false)} autoFocus
                  className="rounded-xl bg-brand-700 py-3.5 text-[15px] font-bold text-white">
                  Stay
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
