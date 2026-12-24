import { useEffect, useRef } from "preact/hooks";
import { Friend, loadYay } from "./Friend";
import { DUEL } from "./three/timing";

// The 島耕作特別賞 when several tables are equally close: three/duel.ts's fight as a black-and-white manga panel, on the
// same times. In from both sides, a glare, then a dust cloud they brawl in without a break; once the roll has stopped
// (won), the last blow at DUEL.boom, and only the fastest is left standing. Units: % of the width, from the middle.
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const TAU = Math.PI * 2, W = 1600, H = 900, BIG = 27, HITS = ["ポカ", "ドカッ", "バキ", "ボコ", "ガッ"];

export function MangaFight({ list, won, boom }: { list: { n: number; name: string }[]; won: number | null; boom: boolean }) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null), blow = useRef<{ n: number; at: number } | null>(null);
  if (won !== null && !blow.current) blow.current = { n: won, at: performance.now() / 1000 };
  useEffect(() => {
    list.forEach((d) => loadYay(d.n));
    const root = box.current!, els = [...root.querySelectorAll<HTMLElement>(".mf-one")], n = els.length, rows = n > 6 ? 2 : 1, per = Math.ceil(n / rows), size = Math.min(25, 80 / per), cloud = Math.min(17, 14 + n), t0 = performance.now() / 1000, last = els.map(() => [0, 0]);
    const back = cv.current!.getContext("2d")!, front = over.current!.getContext("2d")!; let frame = 0;
    // drawn at the winner's size and shrunk, so nobody is blurred when growing
    els.forEach((el) => (el.style.width = `${BIG}%`));
    const px = (x: number) => W / 2 + (x / 100) * W, py = (y: number) => H / 2 + (y / 100) * W;
    // black discs, then white ones on top: one outline round the whole cloud
    const puffs = (g: CanvasRenderingContext2D, cx: number, cy: number, r: number, now: number, from: number, till: number) => {
      const at = Array.from({ length: till - from }, (_, k) => { const i = from + k, a = i * 2.39996 + now * 1.7, d = r * (0.35 + 0.6 * hash(i)) * (1 + 0.1 * Math.sin(now * 9 + i)); return [px(cx + Math.cos(a) * d * 1.25), py(cy + Math.sin(a) * d * 0.62), ((r * (0.36 + 0.14 * hash(i + 0.5) + 0.05 * Math.sin(now * 12 + i * 2))) / 100) * W]; });
      g.fillStyle = "#000"; for (const [x, y, q] of at) { g.beginPath(); g.arc(x, y, Math.max(0, q + 7), 0, TAU); g.fill(); }
      g.fillStyle = "#fff"; g.beginPath(); g.ellipse(px(cx), py(cy), (r * 0.9 * W) / 100, (r * 0.45 * W) / 100, 0, 0, TAU); g.fill(); for (const [x, y, q] of at) { g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill(); }
    };
    const star = (g: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) => { g.beginPath(); for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU + rot, q = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = "#fff"; g.strokeStyle = "#000"; g.lineWidth = 8; g.stroke(); g.fill(); };
    const draw = () => {
      if (!root.isConnected) return;
      const now = performance.now() / 1000, t = now - t0, f = t - DUEL.bell, b = blow.current ? now - blow.current.at : -1, g = b - DUEL.boom, hit = b >= 0 && g >= 0;
      const calm = b >= 0 ? 1 - ss(0, DUEL.boom - 0.3, b) : 1, k = ss(0.02, DUEL.rush, f), cx = 13 * Math.sin(now * 1.9) * ss(0.3, 2, f) * calm, cy = (4 - 2 * Math.abs(Math.sin(now * 3.8)) * calm) * k;
      back.clearRect(0, 0, W, H); front.clearRect(0, 0, W, H);
      const shake = hit ? 2.2 * Math.exp(-g * 6) : k * 0.25; root.style.translate = `${shake * Math.sin(now * 71)}vw ${shake * Math.sin(now * 83)}vh`;
      const r = cloud * k * (b >= 0 ? 1 + 0.3 * ss(0.3, DUEL.boom, b) : 1);
      if (r > 0.5 && !hit) {
        puffs(back, cx, cy, r, now, 0, 16); puffs(front, cx, cy + r * 0.6, r * 0.62, now, 20, 32);
        const slot = Math.floor(now / 0.16);
        for (let s = slot; s > slot - 3; s--) { const u = (now - s * 0.16) / 0.45, a = hash(s) * TAU; if (u > 1) continue; star(front, px(cx + Math.cos(a) * r * 1.35), py(cy + Math.sin(a) * r * 0.85), (30 + 34 * hash(s + 0.3)) * Math.min(1, u * 5) * (1 - ss(0.7, 1, u)), s); }
        if (f > 0.4) { const w = Math.floor(now / 0.42), u = now / 0.42 - w, side = w % 2 ? 1 : -1; front.save(); front.translate(px(cx + side * (r * 1.25 + 6)), py(cy - r * (0.05 + 0.35 * hash(w)))); front.rotate(side * 0.16); front.scale(1 + 0.6 * Math.exp(-u * 12), 1 + 0.6 * Math.exp(-u * 12));
        front.font = `900 ${92}px "Dela Gothic One","Hiragino Kaku Gothic StdN","Yu Gothic",sans-serif`; front.textAlign = "center"; front.lineJoin = "round"; front.lineWidth = 20; front.strokeStyle = "#000"; front.fillStyle = "#fff"; front.strokeText(HITS[w % 5], 0, 0); front.fillText(HITS[w % 5], 0, 0); front.restore(); }
      }
      if (hit && g < 0.5) star(back, W / 2, H / 2, 900 * (1 - Math.exp(-g * 9)) * (1 - ss(0.25, 0.5, g)), 0.3);
      els.forEach((el, j) => {
        const row = Math.floor(j / per), here = Math.min(per, n - row * per), c = j % per, mid = here > 1 ? c / (here - 1) - 0.5 : 0, side = mid < 0 ? -1 : 1, hx = mid * Math.min(74, 34 * (here - 1)), hy = rows > 1 ? (row ? 7 : -5) : 0, land = ss(0, 1, (t - 0.15 - 0.12 * Math.min(c, here - 1 - c)) / 0.7);
        let x = mix(side * 80, hx, land), y = hy, rot = 0, big = size / BIG, z = 1;
        if (land >= 1 && f < 0) { y -= 0.9 * Math.abs(Math.sin(t * 9 + j)); rot = -side * 7; x -= side * 1.2 * Math.max(0, Math.sin(t * 9 + j)); }
        if (f > 0) {
          const a = now * 5.5 + (j * TAU) / n, pop = Math.max(0, Math.sin(now * 3.4 + (j * TAU) / n)) ** 3;
          x = mix(hx, cx + mix(Math.cos(a) * r * 0.5, Math.cos(now * 1.1 + j * 2.4) * r * 1.15, pop), k); y = mix(hy, cy - r * (0.12 + 0.42 * pop) + Math.sin(now * 13 + j), k); rot = 48 * Math.sin(now * 6.5 + j * 3) * k; big = mix(size, Math.min(size, 17), k) / BIG; z = pop > 0.25 ? 3 : 1;
        }
        if (!hit) last[j] = [x, y, rot, big]; else {
          [x, y, rot, big] = last[j];
          if (list[j].n === blow.current!.n) { const u = ss(0, 0.25, g); x = mix(x, 0, u); y = mix(y, -2, u) - 2.4 * Math.abs(Math.sin(g * 6)) * Math.exp(-g); rot = mix(rot, 0, u); big = mix(big, 1, u); z = 4; }
          else { const a = (j / n) * TAU + 0.5, s = g * 95; x += Math.cos(a) * s * 1.2; y += Math.sin(a) * s * 0.5 - 20 * g + 40 * g * g; rot += side * 900 * g; }
        }
        el.style.zIndex = String(z); el.style.transform = `translate(-50%,-50%) translate(${(x / 100) * root.clientWidth}px,${(y / 100) * root.clientWidth}px) rotate(${rot}deg) scale(${big})`;
      });
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div class="mf" ref={box} aria-hidden="true">
      <canvas ref={cv} width={W} height={H} style={{ zIndex: 0 }} />
      {list.map((d) => <div class="mf-one" key={d.n}><Friend n={d.n} {...(boom && d.n === won ? { yay: true } : { pose: "glare" as const })} instead={<b class="sh-num">{d.n}</b>} /></div>)}
      <canvas ref={over} width={W} height={H} style={{ zIndex: 2 }} />
    </div>
  );
}
