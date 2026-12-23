// What is drawn on the white paper of the printed QR cards (pages/QrSheet.tsx), in mm: fir sprigs and a thin line round the
// edge ("frame"), or pale firs and snowflakes ("snow"). Little ink, and nothing nearer the edge than a printer can reach.
const rnd = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const f = (n: number) => n.toFixed(2);

// a fir sprig from (0,0) along +x: a stem that bends a little, with needles both sides
function sprig(len: number, seed: number) {
  const r = rnd(seed), bend = (r() - 0.5) * 0.25, at = (u: number) => [u * len, bend * len * u * u] as const;
  let needles = "";
  for (let i = 0; i < len * 1.5; i++) {
    const u = 0.06 + (0.94 * i) / (len * 1.5), [x, y] = at(u), l = (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.25 + u * 0.8))) * 6.2 * (0.85 + r() * 0.3);
    for (const s of [-1, 1]) { const a = s * (0.6 + r() * 0.25) + bend; needles += `M${f(x)} ${f(y)}l${f(l * Math.cos(a))} ${f(l * Math.sin(a))}`; }
  }
  const [ex, ey] = at(1);
  return { needles, stem: `M0 0Q${f(ex / 2)} 0 ${f(ex)} ${f(ey)}` };
}

const FAN = [[4, 40, 11, "#2c7a50"], [86, 40, 23, "#2c7a50"], [24, 32, 37, "#1c5c3c"], [66, 32, 41, "#1c5c3c"], [45, 24, 59, "#3c9463"]] as const;
const SPRIGS = FAN.map(([turn, len, seed, color]) => ({ turn, color, ...sprig(len, seed) }));

function Corner({ x, y, turn, size }: { x: number; y: number; turn: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`} fill="none" stroke-linecap="round">
      {SPRIGS.map((s) => (
        <g transform={`rotate(${s.turn})`}>
          <path d={s.needles} stroke={s.color} stroke-width={0.75} />
          <path d={s.stem} stroke="#6b4a2f" stroke-width={0.9} />
        </g>
      ))}
      {[[9, 5, 2.9], [5, 10.5, 2.6], [12, 11.5, 3.2]].map(([cx, cy, r]) => (
        <>
          <circle cx={cx} cy={cy} r={r} fill="#d62f42" />
          <circle cx={cx - r * 0.3} cy={cy - r * 0.35} r={r * 0.25} fill="#fff" />
        </>
      ))}
    </g>
  );
}

function Flake({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  const arm = `M0 0V${-r}M0 ${-r * 0.55}l${r * 0.28} ${-r * 0.25}M0 ${-r * 0.55}l${-r * 0.28} ${-r * 0.25}`;
  return (
    <g transform={`translate(${x} ${y})`} stroke={color} stroke-width={Math.max(0.35, r * 0.1)} fill="none" stroke-linecap="round">
      {[0, 60, 120, 180, 240, 300].map((a) => <path d={arm} transform={`rotate(${a})`} />)}
    </g>
  );
}

function Fir({ x, y, h, color }: { x: number; y: number; h: number; color: string }) {
  const tier = (top: number, bottom: number, w: number) => `M0 ${-h * top}L${h * w} ${-h * bottom}Q0 ${-h * (bottom - 0.05)} ${-h * w} ${-h * bottom}Z`;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M${-h * 0.03} 0V${-h * 0.15}H${h * 0.03}V0Z`} fill="#a58f80" />
      <path d={tier(0.62, 0.08, 0.27) + tier(0.82, 0.32, 0.21) + tier(1, 0.56, 0.15)} fill={color} />
    </g>
  );
}

const NAVY = "#17356b", GOLD = "#d9a430", ICE = "#9cc3e6";

export function CardArt({ look, w, h }: { look: "frame" | "snow"; w: number; h: number }) {
  const wide = w > h, m = 8, v = wide ? 5.5 : m, // v: the faces of the folded card end at folds, not at the paper's edge
     y0 = h - (wide ? 11 : 17);
  const ground = `M0 ${y0}Q${w * 0.25} ${y0 - (wide ? 6 : 10)} ${w * 0.5} ${y0}T${w} ${y0 - 1}`;
  return (
    <svg class="qc-art" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {look === "frame" ? (
        <>
          <rect x={m} y={v} width={w - 2 * m} height={h - 2 * v} rx={6} fill="none" stroke={NAVY} stroke-width={0.9} />
          <rect x={m + 2.2} y={v + 2.2} width={w - 2 * m - 4.4} height={h - 2 * v - 4.4} rx={4.4} fill="none" stroke={GOLD} stroke-width={0.45} />
          <Corner x={m - 1} y={v - 1} turn={0} size={wide ? 0.62 : 1.05} />
          <Corner x={w - m + 1} y={h - v + 1} turn={180} size={wide ? 0.62 : 1.05} />
          {(wide ? [[w - 100, 17, 3], [58, 18, 3.4], [w - 98, h - 17, 2.6], [18, h - 18, 3.6]] : [[w - 24, 26, 8], [w - 40, 19, 3.6], [w - 19, 43, 3.6], [24, h - 26, 8], [40, h - 19, 3.6], [19, h - 43, 3.6]]).map(([x, y, r]) => <Flake x={x} y={y} r={r} color={ICE} />)}
        </>
      ) : (
        <>
          {(wide
            ? [[14, 16, 5], [62, 14, 3], [88, 12, 2.4], [116, 13, 3.4], [203, 9, 3]]
            : [[24, 34, 8], [44, 18, 4], [18, 62, 4], [186, 28, 9], [165, 15, 3.6], [193, 58, 4.4], [30, 92, 5], [182, 90, 5.5], [14, 118, 3], [197, 122, 3.4]]
          ).map(([x, y, r]) => <Flake x={x} y={y} r={r} color={ICE} />)}
          {(wide
            ? [[11, 46, "#c9dff1"], [76, 42, "#c9dff1"], [114, 44, "#c9dff1"], [66, 26, "#94bedd"], [203, 34, "#94bedd"]]
            : [[20, 100, "#c9dff1"], [190, 108, "#c9dff1"], [44, 74, "#c9dff1"], [168, 70, "#c9dff1"], [31, 60, "#94bedd"], [180, 58, "#94bedd"], [12, 42, "#6fa3cb"], [199, 40, "#6fa3cb"]]
          ).map(([x, t, c]) => <Fir x={x as number} y={h - (wide ? 9 : 13)} h={t as number} color={c as string} />)}
          <path d={`${ground}V${h}H0Z`} fill="#fff" />
          <path d={ground} fill="none" stroke={ICE} stroke-width={0.6} />
        </>
      )}
    </svg>
  );
}
