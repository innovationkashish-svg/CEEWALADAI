/**
 * Quiz sound effects, synthesised with Web Audio (no audio files to download).
 * Sounds are on by default; the player's speaker button toggles them and the choice is remembered.
 */
import { useEffect, useState } from "react";

const KEY = "cee-sound";
const EVENT = "cee-sound-changed";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
    return { ctx, out: master! };
  } catch {
    return null;
  }
}

export function soundOn(): boolean {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}

export function setSoundOn(on: boolean) {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVENT));
  if (on) sfx.tap();
}

export function useSoundOn() {
  const [on, setOn] = useState(soundOn);
  useEffect(() => {
    const refresh = () => setOn(soundOn());
    window.addEventListener(EVENT, refresh);
    return () => window.removeEventListener(EVENT, refresh);
  }, []);
  return on;
}

/** One enveloped oscillator note. */
function note(freq: number, at: number, dur: number, opts: { type?: OscillatorType; gain?: number; slideTo?: number; filter?: number } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime + at;
  const osc = a.ctx.createOscillator();
  const g = a.ctx.createGain();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(freq, t);
  if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t + dur);
  const peak = opts.gain ?? 0.3;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node: AudioNode = osc;
  if (opts.filter) {
    const f = a.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = opts.filter;
    osc.connect(f);
    node = f;
  }
  node.connect(g);
  g.connect(a.out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** Short filtered noise burst (whoosh). */
function whoosh(at = 0, dur = 0.18, gain = 0.12) {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime + at;
  const len = Math.floor(a.ctx.sampleRate * dur);
  const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  const f = a.ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.setValueAtTime(600, t);
  f.frequency.exponentialRampToValueAtTime(2600, t + dur);
  f.Q.value = 0.8;
  const g = a.ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(a.out);
  src.start(t);
}

const buzz = (pattern: number | number[]) => {
  try {
    // Browsers only allow vibration after the user has tapped the page.
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive) return;
    navigator.vibrate?.(pattern);
  } catch { /* not supported */ }
};

// C major pentatonic steps, so combos climb pleasantly.
const STEP = [0, 2, 4, 7, 9, 12];
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export const sfx = {
  /** Option tapped (no reveal). */
  tap() {
    if (!soundOn()) return;
    note(1250, 0, 0.05, { type: "triangle", gain: 0.12 });
  },
  /** Right answer. `combo` = correct answers in a row (1, 2, 3…) raises the pitch. */
  correct(combo = 1) {
    buzz(25);
    if (!soundOn()) return;
    const base = 72 + STEP[Math.min(combo - 1, STEP.length - 1)];
    note(hz(base), 0, 0.16, { type: "triangle", gain: 0.28 });
    note(hz(base + 4), 0.08, 0.16, { type: "triangle", gain: 0.26 });
    note(hz(base + 7), 0.16, 0.32, { type: "sine", gain: 0.3 });
    note(hz(base + 19), 0.16, 0.25, { type: "sine", gain: 0.06 });
  },
  /** Wrong answer. */
  wrong() {
    buzz([40, 50, 40]);
    if (!soundOn()) return;
    note(196, 0, 0.16, { type: "square", gain: 0.12, filter: 900 });
    note(147, 0.13, 0.28, { type: "square", gain: 0.12, filter: 700, slideTo: 120 });
  },
  /** Moved to another question. */
  next() {
    if (!soundOn()) return;
    whoosh(0, 0.16, 0.08);
    note(880, 0.02, 0.07, { type: "sine", gain: 0.07, slideTo: 1320 });
  },
  /** Timer: last seconds. */
  tick(urgent = false) {
    if (!soundOn()) return;
    note(urgent ? 1500 : 1100, 0, 0.04, { type: "square", gain: 0.05, filter: 3000 });
  },
  /** Battle: opponent found. */
  matched() {
    buzz(30);
    if (!soundOn()) return;
    whoosh(0, 0.3, 0.1);
    note(hz(67), 0.05, 0.14, { type: "triangle", gain: 0.22 });
    note(hz(74), 0.17, 0.3, { type: "triangle", gain: 0.24 });
  },
  /** Battle: 3-2-1 countdown beep. */
  count() {
    if (!soundOn()) return;
    note(hz(69), 0, 0.12, { type: "square", gain: 0.08, filter: 2500 });
  },
  /** Battle: GO! */
  go() {
    buzz(40);
    if (!soundOn()) return;
    note(hz(81), 0, 0.28, { type: "square", gain: 0.1, filter: 3500 });
    note(hz(88), 0, 0.28, { type: "triangle", gain: 0.12 });
  },
  /** Battle: answer locked in (result comes later). */
  lock() {
    if (!soundOn()) return;
    note(hz(76), 0, 0.06, { type: "triangle", gain: 0.16 });
    note(hz(83), 0.05, 0.08, { type: "triangle", gain: 0.12 });
  },
  /** Battle: opponent answered first. */
  ping() {
    if (!soundOn()) return;
    note(hz(91), 0, 0.12, { type: "sine", gain: 0.08 });
  },
  /** Battle won. */
  win() {
    buzz([30, 40, 30, 40, 80]);
    if (!soundOn()) return;
    [72, 76, 79, 84, 79, 84].forEach((m, i) => note(hz(m), i * 0.1, i === 5 ? 0.7 : 0.14, { type: "triangle", gain: 0.25 }));
    note(hz(96), 0.5, 0.7, { type: "sine", gain: 0.08 });
    whoosh(0.45, 0.45, 0.06);
  },
  /** Battle lost. */
  lose() {
    buzz(60);
    if (!soundOn()) return;
    [71, 67, 64].forEach((m, i) => note(hz(m), i * 0.18, i === 2 ? 0.55 : 0.2, { type: "sine", gain: 0.2 }));
  },
  /** Test submitted. Happier fanfare for a better score. */
  finish(pct: number) {
    buzz(pct >= 50 ? [30, 40, 30, 40, 60] : 40);
    if (!soundOn()) return;
    if (pct >= 50) {
      [72, 76, 79, 84].forEach((m, i) => note(hz(m), i * 0.11, i === 3 ? 0.6 : 0.16, { type: "triangle", gain: 0.26 }));
      note(hz(88), 0.33, 0.6, { type: "sine", gain: 0.1 });
      whoosh(0.3, 0.35, 0.05);
    } else {
      [67, 72, 76].forEach((m, i) => note(hz(m), i * 0.13, i === 2 ? 0.45 : 0.18, { type: "sine", gain: 0.22 }));
    }
  },
};
