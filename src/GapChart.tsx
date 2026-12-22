import { type Spread } from "../shared/game";

// 途中経過 while the totals are hidden: how far each table is behind the top, as anonymous dots on a line,
// with one band marked (the projector marks the top band, a phone its own). Nothing says which dot is whom.
// The axis grows, the dots drop in worst first over a fixed time whatever the number of tables, then the
// band comes up. The projector's sound, gap_show (scripts/sfx/synth.js), is one file made on this timeline.
export const GAP_DOTS_AT = 1200; // ms after mount: the first dot starts to drop
export const GAP_DOTS_MS = 1400; // from the first dot starting to drop to the last
export const GAP_BAND_AT = 3300; // the band comes up

// ticks every `step` points: a multiple of the band width, at most about 7 of them
export function tickStep(top: number, width: number): number {
  for (const k of [1, 2, 5, 10, 20, 50]) if (top / (width * k) <= 7) return width * k;
  return width * 100;
}

export function GapChart({
  spread,
  band,
  label,
  bin,
}: {
  spread: Spread;
  band: number; // the band to mark
  label: preact.ComponentChildren; // its caption
  bin: number; // dots closer than this (% of the line) stack
}) {
  const bands = spread.bands;
  const top = bands.length ? bands[bands.length - 1].hi : 1;
  const pos = (g: number) => (top > 0 ? (g / top) * 100 : 0);
  const step = tickStep(top, spread.width);
  const ticks: number[] = [];
  for (let g = 0; g <= top + 1e-9; g += step) ticks.push(Math.round(g * 10) / 10);
  // stack: worst first, each dot on the lowest free row near its place
  const placed: { p: number; k: number }[] = [];
  const dots = [...spread.gaps].reverse().map((g) => {
    const p = pos(g);
    let k = 0;
    while (placed.some((q) => q.k === k && Math.abs(q.p - p) < bin)) k++;
    placed.push({ p, k });
    return { p, k };
  });
  const rows = Math.max(1, ...dots.map((d) => d.k + 1));
  const b = bands[band];
  const dotStep = dots.length > 1 ? GAP_DOTS_MS / (dots.length - 1) : 0;
  return (
    <div class="gap-chart" style={{ "--rows": rows }}>
      <div class="gap-plot">
        {b && (
          <div
            class={`gap-band${pos(b.lo) > 100 - pos(b.hi) ? " gap-band-right" : ""}`} // the label hangs toward the side with more room
            style={{ left: `${pos(b.lo)}%`, width: `${pos(b.hi) - pos(b.lo)}%`, animationDelay: `${GAP_BAND_AT}ms` }}
          >
            <p class="gap-band-label" style={{ animationDelay: `${GAP_BAND_AT}ms` }}>
              {label}
            </p>
          </div>
        )}
        <i class="gap-axis" />
        {dots.map((d, i) => (
          <i
            class="gap-dot"
            style={{
              left: `${d.p}%`,
              bottom: `calc(var(--gap-axis) + ${d.k} * var(--gap-dot))`,
              animationDelay: `${Math.round(GAP_DOTS_AT + i * dotStep)}ms`,
            }}
          />
        ))}
        {ticks.map((t) => (
          <span class="gap-tick" style={{ left: `${pos(t)}%` }}>
            {t === 0 ? "トップ" : `+${t}`}
          </span>
        ))}
      </div>
    </div>
  );
}
