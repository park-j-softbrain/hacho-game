// One firework, drawn as dots: rising for the second before a = 0, then open. Used by the 表彰式 and the castle.
export type Shell = { y: number; r: number; c: number[]; kind: number; seed: number }; // height, size, colour
export const WILLOW = 1, RING = 2; // kinds; 0 is a plain ball of sparks
export const GOLDEN = [2.2, 1.2, 0.35];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const BALL = Array.from({ length: 150 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 150, a = i * 2.39996, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; });

// a: seconds since it opened; calm: 0–1 brightness. Returns how strongly it flashes now.
export function drawShell(dot: (x: number, y: number, z: number, s: number, r: number, g: number, b: number) => void, x: Shell, cx: number, cz: number, a: number, now: number, calm = 1): number {
  if (a < -1) return 0;
  if (a < 0) {
    for (let k = 0; k < 14; k++) { const u = clamp(1 + a - k * 0.018), y = x.y * (1 - (1 - u) ** 2); if (u > 0) dot(cx + Math.sin(u * 9 + x.seed) * 0.15, y, cz, 0.55 * (1 - k / 14) + 0.1, 0.9 * (1 - k / 14), 0.6 * (1 - k / 14), 0.25 * (1 - k / 14)); }
    return 0;
  }
  const life = x.kind === WILLOW ? 3.6 : 2.3; if (a > life) return 0;
  const f0 = Math.exp(-a * 5) * calm, f1 = 0.32 * f0 + 0.05 * Math.exp(-a * 1.2);
  dot(cx, x.y, cz, 15, x.c[0] * f1, x.c[1] * f1, x.c[2] * f1);
  const sn = Math.sin(x.seed), cs = Math.cos(x.seed), kd = x.kind === WILLOW ? 1.5 : 2.6, tail = x.kind === WILLOW ? 8 : 6, N = x.kind === RING ? 76 : x.kind === WILLOW ? 80 : 110;
  for (let i = 0; i < N; i++) {
    let vx: number, vy: number, vz: number;
    if (x.kind === RING && i < 46) { const g = (i / 46) * 6.283; vx = Math.cos(g); vy = Math.sin(g) * 0.45 + Math.cos(g) * 0.3 * sn; vz = Math.sin(g) * 0.8; } else { const p = BALL[Math.floor((i * 150) / N)], s = x.kind === RING ? 0.45 : i % 3 ? 1 : 0.62; vx = (p[0] * cs - p[2] * sn) * s; vy = p[1] * s; vz = (p[0] * sn + p[2] * cs) * s; }
    const h = hash(i + x.seed), dies = life * (0.7 + 0.3 * h); if (a > dies) continue;
    const v = (1 - (a / dies) ** 2) * (a > life * 0.45 ? 0.45 + 0.55 * Math.sin(now * 26 + i * 5) ** 2 : 1) * calm, white = Math.exp(-a * 4);
    for (let k = 0; k < tail; k++) {
      const b = a - k * (x.kind === WILLOW ? 0.055 : 0.028); if (b < 0) break;
      const r = x.r * (0.92 + 0.16 * h) * (1 - Math.exp(-b * kd)), m = v * (1 - k / tail);
      dot(cx + vx * r, x.y + vy * r - (x.kind === WILLOW ? 0.62 : 0.5) * b * b, cz + vz * r, (0.52 - 0.3 * (k / tail)) * (x.kind === WILLOW ? 0.85 : 1), 1.7 * (x.c[0] + white) * m, 1.7 * (x.c[1] + white) * m, 1.7 * (x.c[2] + white) * m);
    }
  }
  return f0;
}
