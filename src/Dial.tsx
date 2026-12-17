import type { ComponentChildren } from "preact";
import { useId, useRef } from "preact/hooks";
import { bandColor, endLabel } from "../shared/color";
import { type Scale, formatValue, fractionOf, snap } from "../shared/game";

// A half-circle dial from the question's left end to its right end (0–100 when
// the labels aren't numbers). Values come in and go out in the question's own
// units; inside, positions run 0 at the left end to 100 at the right. Drawn like a
// two-ink risograph print: blue halftone track, a pink target line, and
// slightly misregistered pink "plates" under the needle.
const CX = 100;
const CY = 100;
const R = 94; // outer rim
const RI = 46; // inner edge of the track

function at(v: number, r: number): [number, number] {
  const a = Math.PI * (1 - v / 100);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
}

// A point on the dial for a value on this scale, in the dial's own drawing units: for things drawn
// over it (a Dial's children), such as a label at the answer.
export function dialAt(sc: Scale, v: number, r: number): [number, number] {
  return at(100 * fractionOf(sc, v), r);
}

// The track between two positions (0–100), for the gap between an answer and the 正解.
function wedge(a: number, b: number): string {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const [x1, y1] = at(lo, R);
  const [x2, y2] = at(hi, R);
  const [x3, y3] = at(hi, RI);
  const [x4, y4] = at(lo, RI);
  return `M${x1},${y1} A${R},${R} 0 0 1 ${x2},${y2} L${x3},${y3} A${RI},${RI} 0 0 0 ${x4},${y4} Z`;
}

const TRACK = (() => {
  const [ox, oy] = at(0, R);
  const [ex, ey] = at(100, R);
  const [ix, iy] = at(100, RI);
  const [jx, jy] = at(0, RI);
  return `M${ox},${oy} A${R},${R} 0 0 1 ${ex},${ey} L${ix},${iy} A${RI},${RI} 0 0 0 ${jx},${jy} Z`;
})();

// A colour question's track: one wedge per position, each a hair wider so no seams show.
function bandWedges(band: string[]) {
  const n = band.length - 1;
  return band.slice(0, n).map((_, i) => {
    const [a, b] = at((i / n) * 100, R);
    const [c, d] = at(Math.min(100, ((i + 1.2) / n) * 100), R);
    const [e, f] = at(Math.min(100, ((i + 1.2) / n) * 100), RI);
    const [g, h] = at((i / n) * 100, RI);
    return (
      <path
        d={`M${a},${b} A${R},${R} 0 0 1 ${c},${d} L${e},${f} A${RI},${RI} 0 0 0 ${g},${h} Z`}
        fill={bandColor(band, ((i + 0.5) / n) * 100)}
      />
    );
  });
}

// 聖夜 (night.css): a string of coloured bulbs around the rim, hidden in the paper look.
const LIGHTS = (() => {
  const bulbs: { x: number; y: number; deg: number; k: number }[] = [];
  let k = 0;
  for (let a = 177; a > 0; a -= 7, k++) {
    const r = (a * Math.PI) / 180;
    bulbs.push({ x: CX + (R + 5) * Math.cos(r), y: CY - (R + 5) * Math.sin(r), deg: 90 - a, k: k % 5 });
  }
  return bulbs;
})();

// A five-pointed star centred on x, y: the needle's tip in the 聖夜 look.
function starPath(x: number, y: number, ro: number, ri = ro * 0.45): string {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? ri : ro;
    const a = ((-90 + i * 36) * Math.PI) / 180;
    d += `${i ? "L" : "M"}${(x + r * Math.cos(a)).toFixed(2)},${(y + r * Math.sin(a)).toFixed(2)}`;
  }
  return d + "Z";
}

const TICKS = (() => {
  let major = "";
  let minor = "";
  for (let v = 0; v <= 100; v += 5) {
    const [a, b] = at(v, R - 2);
    const [c, d] = at(v, R - (v % 10 === 0 ? 9 : 6));
    if (v % 10 === 0) major += `M${a},${b} L${c},${d} `;
    else minor += `M${a},${b} L${c},${d} `;
  }
  return { major, minor };
})();

const NEAR = 0.3; // radians (about 17°): grabbing this close to the needle turns it from where it is

// hollow: a needle the table hasn't sent yet (admin view); best: the closest answer
export type Marker = { n: number; v: number; best?: boolean; hollow?: boolean };

const PLAIN: Scale = { min: 0, max: 100, unit: "", step: 1 };

type Props = {
  scale?: Scale; // the question's range; 0–100 in steps of 1 if left out
  value?: number | null; // this table's needle
  target?: number | null; // draws the answer line
  markers?: Marker[]; // every table's needle (projector / admin)
  onChange?: (v: number) => void; // while dragging
  onCommit?: (v: number) => void; // on release
  disabled?: boolean;
  label?: string;
  sweep?: boolean; // the answer line swings in from the left end (projector reveal)
  gap?: [number, number] | null; // fills the track between two values (あそびかた: the answer and the 正解)
  drawIn?: boolean; // the outline draws itself from the left end and the track fades in (entrances)
  children?: ComponentChildren; // drawn last, over everything, in the dial's units (see dialAt)
};

export function Dial({
  scale = PLAIN,
  value,
  target,
  markers,
  onChange,
  onCommit,
  disabled,
  label,
  sweep,
  gap,
  drawIn,
  children,
}: Props) {
  const svg = useRef<SVGSVGElement>(null);
  // While dragging: the finger's last angle, the needle unsnapped (so slow turns add up), the last value sent.
  const drag = useRef<{ a: number; exact: number; last: number } | null>(null);
  const pos = (v: number) => 100 * fractionOf(scale, v);
  // Pattern ids must be unique when two dials share a page.
  const id = useId().replace(/[^\w-]/g, "");
  const interactive = !!onChange && !disabled;

  // The finger's angle around the hub: π at the left end, 0 at the right; below the dial, the nearer end.
  const angleAt = (e: PointerEvent): number => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    const a = Math.atan2(CY - p.y, p.x - CX);
    return a < 0 ? (p.x < CX ? Math.PI : 0) : a;
  };
  const valueAt = (a: number, on: Scale) => on.min + (1 - a / Math.PI) * (on.max - on.min);
  const send = (exact: number) => {
    const d = drag.current!;
    const lo = Math.min(scale.min, scale.max);
    const hi = Math.max(scale.min, scale.max);
    d.exact = Math.min(hi, Math.max(lo, exact));
    const v = snap(scale, d.exact);
    if (v !== d.last) onChange!(v);
    d.last = v;
  };
  const down = (e: PointerEvent) => {
    if (!interactive) return;
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // keep dragging without capture; the pointer just has to stay over the dial
    }
    const a = angleAt(e);
    const now = value ?? snap(scale, (scale.min + scale.max) / 2);
    drag.current = { a, exact: now, last: now };
    // Far from the needle: it jumps under the finger. Near it: it turns on from where it is.
    if (Math.abs(a - Math.PI * (1 - fractionOf(scale, now))) > NEAR) send(valueAt(a, scale));
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const a = angleAt(e);
    send(d.exact - ((a - d.a) / Math.PI) * (scale.max - scale.min));
    d.a = a;
  };
  const up = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    onCommit?.(d.last);
  };

  return (
    <svg
      ref={svg}
      class={`dial${interactive ? " dial-live" : ""}${drawIn ? " dial-draw" : ""}`}
      viewBox="-10 -10 220 120"
      role="img"
      aria-label={label ?? (value != null ? `ダイヤル。針は${fmtOn(scale, value)}の位置` : "ダイヤル")}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    >
      <defs>
        <pattern id={`${id}-track`} width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(15)">
          <circle class="ink-blue" cx="1.7" cy="1.7" r="0.62" />
        </pattern>
      </defs>
      <g class="dial-track">{scale.band ? bandWedges(scale.band) : <path d={TRACK} fill={`url(#${id}-track)`} />}</g>
      {gap && <path class="dial-gap" d={wedge(pos(gap[0]), pos(gap[1]))} />}
      <path class="dial-outline" d={TRACK} pathLength={1} />
      <g class="dial-lights">
        {LIGHTS.map((b, i) => (
          <g transform={`translate(${b.x.toFixed(2)} ${b.y.toFixed(2)}) rotate(${b.deg})`}>
            <ellipse class={`bulb bulb-${b.k}`} style={{ animationDelay: `${((i * 0.37) % 2.4).toFixed(2)}s` }} cx="0" cy="-3.2" rx="1.7" ry="2.7" />
          </g>
        ))}
      </g>
      {!scale.band && <path class="dial-tick" d={TICKS.major} />}
      {!scale.band && <path class="dial-tick dial-tick-minor" d={TICKS.minor} />}
      {target != null && <TargetLine target={pos(target)} sweep={sweep} />}
      {markers && <Markers markers={markers.map((m) => ({ ...m, v: pos(m.v) }))} />}
      {value != null && <Needle v={pos(value)} fill={scale.band && bandColor(scale.band, pos(value))} />}
      <circle class="dial-hub" cx={CX} cy={CY} r={8} />
      <circle class="dial-hub-dot" cx={CX} cy={CY} r={3} />
      {children}
    </svg>
  );
}

// Drawn pointing at 0 and turned to the answer, so a sweep is one CSS rotation.
function TargetLine({ target, sweep }: { target: number; sweep?: boolean }) {
  return (
    <line
      class={`target-line${sweep ? " target-sweep" : ""}`}
      x1={CX - 10}
      y1={CY}
      x2={CX - R - 3}
      y2={CY}
      style={{ transform: `rotate(${(target / 100) * 180}deg)` }}
    />
  );
}

function Needle({ v, fill }: { v: number; fill?: string }) {
  const [x, y] = at(v, R + 2);
  return (
    <g class="needle">
      <g class="needle-plate" transform="translate(1.4 1)">
        <line x1={CX} y1={CY} x2={x} y2={y} />
        <circle cx={x} cy={y} r={6} />
      </g>
      <line class="needle-ink" x1={CX} y1={CY} x2={x} y2={y} />
      <circle class="needle-ink" cx={x} cy={y} r={6} />
      <path class="needle-star" d={starPath(x, y, 8.5)} />
      {fill ? (
        <circle class="needle-swatch" cx={x} cy={y} r={4.6} fill={fill} />
      ) : (
        <circle class="needle-dot" cx={x} cy={y} r={2.2} />
      )}
    </g>
  );
}

// Every table's needle, with its number at the tip. Each number goes on the
// outermost ring where it clears the numbers already placed; with 20 tables
// answering close together the dots shrink and use more rings.
function Markers({ markers }: { markers: Marker[] }) {
  const dense = markers.length > 12;
  const dot = dense ? 4.8 : 5.6;
  const rings = Array.from({ length: dense ? 6 : 5 }, (_, i) => R - 8 - i * (2 * dot + 1));
  const done: { x: number; y: number }[] = [];
  const placed = [...markers]
    .sort((a, b) => a.v - b.v)
    .map((m) => {
      // the clearance from the nearest placed number, per ring
      const room = rings.map((r) => {
        const [x, y] = at(m.v, r);
        return Math.min(Infinity, ...done.map((p) => Math.hypot(p.x - x, p.y - y)));
      });
      let ring = room.findIndex((d) => d >= 2 * dot + 0.6);
      if (ring < 0) ring = room.indexOf(Math.max(...room)); // nowhere is clear: least overlap
      const [x, y] = at(m.v, rings[ring]);
      done.push({ x, y });
      return { ...m, r: rings[ring] };
    });
  return (
    <g class={`markers${dense ? " markers-dense" : ""}`}>
      {placed.map((m) => {
        const [hx, hy] = at(m.v, 9);
        const [x, y] = at(m.v, m.r);
        return <line class="marker-stem" x1={hx} y1={hy} x2={x} y2={y} />;
      })}
      {placed.map((m) => {
        const [x, y] = at(m.v, m.r);
        const kind = m.hollow ? " marker-hollow" : m.best ? " marker-hit" : "";
        return (
          <g class={`marker${kind}`}>
            <circle class="marker-plate" cx={x + 1} cy={y + 0.8} r={dot} />
            <circle class="marker-dot" cx={x} cy={y} r={dot} />
            <text x={x} y={y}>
              {m.n}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function Ends({ left, right }: { left: string; right: string }) {
  return (
    <div class="ends">
      <span>{endLabel(left)}</span>
      <span>{endLabel(right)}</span>
    </div>
  );
}

export function fmt(v: number, unit = ""): string {
  return formatValue(v, unit);
}

// A value on this question's dial as text: "3,776m", or the colour code on a colour dial.
export function fmtOn(sc: Scale, v: number): string {
  return sc.band ? bandColor(sc.band, 100 * fractionOf(sc, v)) : formatValue(v, sc.unit);
}

// The longest label this dial can show, so the number under it can keep one size for the whole question
// instead of growing and shrinking as the needle turns (12,345 → 12,345.5). Digits are all one width
// (tabular-nums), so the most characters is the widest; the ends and one step in from each cover the
// sign, the most digits and the decimals.
export function widestLabel(sc: Scale): string {
  const toward = Math.sign(sc.max - sc.min) * sc.step;
  return [sc.min, sc.max, snap(sc, sc.min + toward), snap(sc, sc.max - toward)]
    .map((v) => fmtOn(sc, v))
    .reduce((a, b) => (b.length > a.length ? b : a));
}

// The same, with a colour chip in front on a colour dial.
export function Shown({ scale, v }: { scale: Scale; v: number }) {
  const text = fmtOn(scale, v);
  if (!scale.band) return <>{text}</>;
  return (
    <span class="shown-color">
      <span class="color-chip" style={{ background: text }} aria-hidden="true" />
      {text}
    </span>
  );
}
