import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { type Scale, formatStep, formatValue, isDateUnit, snap } from "../shared/game";
import { fmtOn } from "./Dial";

// Fine-tuning a dial with many steps, under the dial: the dial sets the needle roughly, the ruler
// (a strip of one mark per step, swiped left and right) brings it close, and ‹ › finish it, step by
// step or faster while held. Nothing to switch on or off, so nothing to explain.

const width = (sc: Scale) => Math.abs(sc.max - sc.min);

// Steps on the dial beyond which the arc alone can't land on a single step: the ruler shows.
export const RULER_STEPS = 200;

export function fineDial(sc: Scale): boolean {
  return !sc.band && width(sc) / sc.step > RULER_STEPS;
}

const PX = 9; // px per step on the ruler
const GAIN = 6; // a fast swipe moves further than the finger: ×(1 + GAIN·speed²), speed in px/ms…
const MAX_SPEED = 1.5; // …counted up to this, so a flick goes up to ×14.5, not across the whole range
const FRICTION = 0.93; // what a flick keeps of its speed each frame

// The value as text on a ruler label: the number without its unit, a date without its year.
function rulerLabel(sc: Scale, v: number): string {
  return isDateUnit(sc.unit) ? fmtOn(sc, v).replace(/^\d+年/, "") : formatValue(v);
}

export function Ruler({
  scale: sc,
  value,
  onChange,
  onCommit,
  disabled,
}: {
  scale: Scale;
  value: number;
  onChange: (v: number) => void;
  onCommit?: (v: number) => void;
  disabled?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  // exact: where the ruler sits, unsnapped (so slow swipes add up); last: the last value sent
  const st = useRef({ exact: value, last: value, x: 0, t: 0, vel: 0, drag: false, raf: 0 });
  const dir = Math.sign(sc.max - sc.min) || 1;
  const lo = Math.min(sc.min, sc.max);
  const hi = Math.max(sc.min, sc.max);

  const paint = () => {
    const c = canvas.current;
    const b = box.current;
    if (!c || !b) return;
    const w = b.clientWidth;
    const h = b.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const g = c.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const ink = getComputedStyle(b).color;
    g.strokeStyle = ink;
    g.fillStyle = ink;
    g.font = `700 ${Math.round(h * 0.26)}px ${getComputedStyle(b).fontFamily}`;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    // label every 10, 20, 50 or 100 steps, whichever leaves room between labels
    const wide = g.measureText(rulerLabel(sc, sc.max)).width + 16;
    const every = [10, 20, 50, 100, 200, 500].find((k) => k * PX >= wide) ?? 1000;
    const at = (st.current.exact - sc.min) / (sc.step * dir); // steps from the left end
    const first = Math.floor(at - w / 2 / PX) - 1;
    const last = Math.ceil(at + w / 2 / PX) + 1;
    for (let i = first; i <= last; i++) {
      const v = sc.min + i * sc.step * dir;
      if (v < lo - 1e-9 || v > hi + 1e-9) continue;
      const x = w / 2 + (i - at) * PX;
      const big = i % 10 === 0;
      g.lineWidth = big ? 2 : 1.2;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h * (big ? 0.42 : i % 5 === 0 ? 0.3 : 0.18));
      g.stroke();
      if (i % every === 0) g.fillText(rulerLabel(sc, v), x, h * 0.84);
    }
  };

  // The dial or ‹ › moved the needle: the ruler follows, unless a finger is on it.
  useEffect(() => {
    const s = st.current;
    if (s.drag || s.raf) return;
    s.exact = value;
    s.last = value;
    paint();
  }, [value, sc.min, sc.max, sc.step]);
  useEffect(() => {
    const again = () => paint();
    addEventListener("resize", again);
    document.fonts?.ready.then(again);
    return () => {
      removeEventListener("resize", again);
      cancelAnimationFrame(st.current.raf);
    };
  }, []);

  const send = (exact: number) => {
    const s = st.current;
    s.exact = Math.min(hi, Math.max(lo, exact));
    const v = snap(sc, s.exact);
    if (v !== s.last) onChange(v);
    s.last = v;
    paint();
  };
  const down = (e: PointerEvent) => {
    if (disabled) return;
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // keep going without capture
    }
    const s = st.current;
    cancelAnimationFrame(s.raf);
    s.raf = 0;
    s.drag = true;
    s.x = e.clientX;
    s.t = performance.now();
    s.vel = 0;
  };
  const move = (e: PointerEvent) => {
    const s = st.current;
    if (!s.drag) return;
    const now = performance.now();
    const dt = Math.max(1, now - s.t);
    const dx = s.x - e.clientX; // a swipe to the left moves on toward the right end
    const speed = Math.min(MAX_SPEED, Math.abs(dx) / dt);
    const steps = (dx / PX) * (1 + GAIN * speed * speed);
    s.vel = 0.7 * s.vel + 0.3 * (steps / dt) * 16; // steps per frame
    s.x = e.clientX;
    s.t = now;
    send(s.exact + steps * sc.step * dir);
  };
  const up = () => {
    const s = st.current;
    if (!s.drag) return;
    s.drag = false;
    // a flick keeps going and slows down
    const coast = () => {
      if (Math.abs(s.vel) < 0.05 || s.exact <= lo || s.exact >= hi) {
        s.raf = 0;
        s.exact = s.last;
        paint();
        onCommit?.(s.last);
        return;
      }
      send(s.exact + s.vel * sc.step * dir);
      s.vel *= FRICTION;
      s.raf = requestAnimationFrame(coast);
    };
    coast();
  };

  return (
    <div
      ref={box}
      class={`ruler${disabled ? " ruler-off" : ""}`}
      aria-hidden="true"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    >
      <canvas ref={canvas} />
    </div>
  );
}

// ‹ › that speed up while held: one step per tap; held, they repeat and move 1, then 10, 100 and
// 1,000 steps at a time, never more than a fiftieth of the range per repeat.
const SPEEDS: [number, number][] = [
  [0, 1],
  [1200, 10],
  [2600, 100],
  [4200, 1000],
];
const FIRST_REPEAT_MS = 400;
const REPEAT_MS = 90;

export function NudgeButton({
  scale: sc,
  d,
  disabled,
  onStep,
  label,
  children,
}: {
  scale: Scale;
  d: number; // -1 toward the left end, 1 toward the right
  disabled?: boolean;
  onStep: (d: number, steps: number) => void;
  label: string;
  children: ComponentChildren;
}) {
  const [speed, setSpeed] = useState(0); // steps per repeat while held, 0 when not held
  const timer = useRef(0);
  const start = useRef(0);
  // the repeats run from the render that was current at the press, so they read the latest onStep here
  const step = useRef(onStep);
  step.current = onStep;
  const stop = () => {
    clearTimeout(timer.current);
    timer.current = 0;
    setSpeed(0);
  };
  useEffect(() => {
    if (disabled) stop();
  }, [disabled]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const cap = Math.max(1, width(sc) / sc.step / 50);
  const tick = () => {
    const held = performance.now() - start.current;
    const steps = [...SPEEDS].reverse().find(([t, n]) => held >= t && n <= cap)?.[1] ?? 1;
    setSpeed(steps);
    step.current(d, steps);
    timer.current = window.setTimeout(tick, held < FIRST_REPEAT_MS ? FIRST_REPEAT_MS : REPEAT_MS);
  };
  return (
    <button
      class={`nudge-btn${speed > 1 ? " nudge-fast" : ""}`}
      disabled={disabled}
      aria-label={label}
      onPointerDown={(e) => {
        if (disabled || e.button > 0) return;
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // fine without capture
        }
        start.current = performance.now();
        tick();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(e) => e.preventDefault()}
      // the keyboard (Enter, Space): one step; a pointer's steps came from pointerdown
      onClick={(e) => {
        if (e.detail === 0) onStep(d, 1);
      }}
    >
      {children}
      {speed > 1 && <span class="nudge-speed">{formatStep(speed * sc.step, sc.unit)}ずつ</span>}
    </button>
  );
}
