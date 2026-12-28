import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { refreshAll } from "@/lib/refresh";

/** Finger travel (after damping) that starts a refresh, and the furthest the circle goes. */
const TRIGGER = 64;
const MAX = 96;

/** False when the finger is on a sheet, a reader or a list that scrolls by itself. */
function canPull(target: EventTarget | null, area: HTMLElement) {
  for (let el = target instanceof Element ? target : null; el && el !== area; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (style.position === "fixed" || (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight)) return false;
  }
  return true;
}

/** Slide down at the top of a screen to load the latest content. */
export function PullToRefresh({ area }: { area: RefObject<HTMLElement | null> }) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    let start: { x: number; y: number } | null = null;
    let distance = 0;
    const reset = () => { start = null; distance = 0; setPull(0); };

    const onStart = (e: TouchEvent) => {
      start = null;
      if (busyRef.current || e.touches.length !== 1 || window.scrollY > 0 || !canPull(e.target, el)) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const dy = e.touches[0].clientY - start.y;
      const dx = Math.abs(e.touches[0].clientX - start.x);
      // Scrolling the page, swiping sideways or a second finger: not a pull.
      if (e.touches.length !== 1 || window.scrollY > 0 || (distance === 0 && dx > Math.abs(dy))) { reset(); return; }
      distance = Math.min(MAX, Math.max(0, (dy - 8) * 0.5));
      setPull(distance);
    };
    const onEnd = async () => {
      const go = Boolean(start) && distance >= TRIGGER;
      reset();
      if (!go) return;
      if (!navigator.onLine) { toast.error("You're offline. Connect to the internet to refresh."); return; }
      busyRef.current = true;
      setBusy(true);
      // Long enough to see it worked; a dead connection must not leave it spinning.
      await Promise.all([
        Promise.race([refreshAll(), new Promise((r) => setTimeout(r, 12_000))]),
        new Promise((r) => setTimeout(r, 500)),
      ]);
      busyRef.current = false;
      setBusy(false);
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", reset);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", reset);
    };
  }, [area]);

  const shown = busy ? TRIGGER : pull;
  return (
    <div role="status" aria-label={busy ? "Refreshing" : undefined}
      className="pointer-events-none fixed inset-x-0 top-[calc(20px+env(safe-area-inset-top))] z-40 flex justify-center md:left-[232px]"
      style={{ transform: `translateY(${shown}px)`, opacity: shown ? 1 : 0, transition: pull ? "none" : "transform .2s, opacity .2s" }}>
      <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-brand-700 shadow-lg ring-1 ring-brand-100">
        {busy ? <Loader2 className="h-5 w-5 animate-spin" />
          : <ArrowDown className="h-5 w-5 transition-transform" style={{ transform: pull >= TRIGGER ? "rotate(180deg)" : undefined }} />}
      </span>
    </div>
  );
}
