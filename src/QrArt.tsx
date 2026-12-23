import { encode } from "uqr";

// The QR code on the printed cards (pages/QrSheet.tsx), drawn to match them: modules that melt into each other, round
// corner eyes in the team's colour and a gold star in the middle. "M" repairs up to 15% of the code; the star takes under 4%.
// A code out of focus is what sets the limits here: "Q" (more, so smaller, modules), rounder modules and rounder eyes all
// looked fine and were read far worse than a plain code when blurred.
const NAVY = "#14295a", STAR = 5;
// the friends' six colours (three/toykit.ts TEAMS), darker for paper
const INK = ["#c4122a", "#0b62b5", "#44598c", "#0c7a2c", "#c2185f", "#5a22c8"];
export const inkOf = (n: number) => INK[(n - 1 + 3 * (Math.floor((n - 1) / 12) % 2)) % 6]; // toykit.ts teamOf

export function QrArt({ url, ink, all }: { url: string; ink: string; all: boolean }) {
  const { data, size } = encode(url, { ecc: "M", boostEcc: false, border: 0 });
  const eye = (x: number, y: number) => (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);
  const mid = (size - 1) / 2, hole = (x: number, y: number) => Math.max(Math.abs(x - mid), Math.abs(y - mid)) <= STAR / 2 && Math.hypot(x - mid, y - mid) < STAR / 2 + 0.4;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && data[y][x] && !eye(x, y) && !hole(x, y);
  let d = "";
  const R = 0.36;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (!on(x, y)) continue;
      // a corner is round where neither neighbour beside it is dark
      const u = on(x, y - 1), r = on(x + 1, y), b = on(x, y + 1), l = on(x - 1, y);
      const tl = u || l ? 0 : R, tr = u || r ? 0 : R, br = b || r ? 0 : R, bl = b || l ? 0 : R;
      // neighbours overlap a hair, or a fine white line shows between them in print
      const e = 0.02, x1 = x + 1 + (r ? e : 0), y1 = y + 1 + (b ? e : 0);
      d += `M${x + tl} ${y}H${x1 - tr}${tr ? `a${R} ${R} 0 0 1 ${R} ${R}` : ""}V${y1 - br}${br ? `a${R} ${R} 0 0 1 ${-R} ${R}` : ""}H${x + bl}${bl ? `a${R} ${R} 0 0 1 ${-R} ${-R}` : ""}V${y + tl}${tl ? `a${R} ${R} 0 0 1 ${R} ${-R}` : ""}Z`;
    }
  const c = size / 2, star = Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 1.05 : 2.15; return `${(c + r * Math.cos(a)).toFixed(2)} ${(c + 0.15 + r * Math.sin(a)).toFixed(2)}`; }).join("L");
  const q = 1.5; // white round the code, besides the box's own padding
  return (
    <svg viewBox={`${-q} ${-q} ${size + 2 * q} ${size + 2 * q}`} role="img" aria-label="QRコード">
      <path d={d} fill={all ? ink : NAVY} />
      {[[0, 0], [size - 7, 0], [0, size - 7]].map(([x, y]) => (
        <g transform={`translate(${x} ${y})`} fill={ink}>
          <rect x={0.5} y={0.5} width={6} height={6} rx={1.3} fill="none" stroke={ink} stroke-width={1} />
          <rect x={2} y={2} width={3} height={3} rx={0.6} />
        </g>
      ))}
      <path d={`M${star}Z`} fill="#f0b429" stroke="#f0b429" stroke-width={0.7} stroke-linejoin="round" />
    </svg>
  );
}
