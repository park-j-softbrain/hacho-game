// The 特別賞's sparkles (and the 表彰式's confetti): a canvas of twinkling stars, bursts and trails, drawn every frame.
// Positions are fractions of the canvas (0–1), speeds are scaled to its height, so it looks the same
// on any projector. Finale.tsx drives it from the same timeline as the sounds (scripts/sfx/synth.js sp_*).
export const GOLD = ["#fff7c9", "#ffd54a", "#ffb800", "#ffffff"];
export const MAGIC = ["#ffffff", "#fff1a8", "#ffc3ec", "#b9e6ff", "#ffd54a"];
export const CONFETTI = ["#ff48b0", "#ffc21a", "#3255a4", "#5ad1e6", "#ffffff", "#7a4cff"];

type Part = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  c: string;
  g: number;
  drag: number;
  star: boolean;
  tw: number;
  conf?: { w: number; h: number; rot: number; vrot: number }; // a paper strip instead of a spark
};
type PartOpts = { vx?: number; vy?: number; life?: number; size?: number; c?: string; g?: number; drag?: number; star?: boolean };
type Emitter = { t0: number; dur: number; f: (p: number) => void };

export class Magic {
  private g: CanvasRenderingContext2D;
  private parts: Part[] = [];
  private emitters: Emitter[] = [];
  private stars = Array.from({ length: 120 }, () => ({ x: Math.random(), y: Math.random() * 0.8, r: Math.random() * 1.6 + 0.4, ph: Math.random() * 6 }));
  private raf = 0;
  private last = 0;
  W = 0;
  H = 0;

  // stars: the twinkling night sky behind everything (the 表彰式 has a lit room, so none)
  constructor(private cv: HTMLCanvasElement, private starry = true) {
    this.g = cv.getContext("2d")!;
    this.fit();
    this.raf = requestAnimationFrame(this.frame);
  }

  fit = () => {
    const r = this.cv.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    this.W = r.width;
    this.H = r.height;
    this.cv.width = Math.round(r.width * dpr);
    this.cv.height = Math.round(r.height * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  stop() {
    cancelAnimationFrame(this.raf);
  }

  // one particle at (x, y)
  sp(x: number, y: number, o: PartOpts = {}) {
    this.parts.push({
      x: x * this.W,
      y: y * this.H,
      vx: o.vx ?? 0,
      vy: o.vy ?? 0,
      life: 0,
      max: o.life ?? 1,
      size: o.size ?? 2.4,
      c: o.c ?? "#fff",
      g: o.g ?? 0,
      drag: o.drag ?? 0.985,
      star: o.star ?? false,
      tw: Math.random() * 6,
    });
  }

  // n particles flying out from (x, y)
  burst(x: number, y: number, n = 60, speed = 4, cols = GOLD, o: { life?: number; size?: number; g?: number } = {}) {
    const k = this.H / 700;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.65) * k;
      this.sp(x, y, {
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: (o.life ?? 1.4) * (0.6 + Math.random() * 0.6),
        size: (o.size ?? 2.6) * (0.6 + Math.random() * 0.8),
        c: cols[i % cols.length],
        g: o.g ?? 0.05,
        star: true,
      });
    }
  }

  // n strips of paper shot from (x, y) towards `angle` (radians, 0 = right, -π/2 = up)
  confetti(x: number, y: number, n: number, angle: number, spread = 0.5, speed = 22, cols = CONFETTI) {
    const k = this.H / 700;
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const sp = speed * (0.5 + Math.random() * 0.6) * k;
      this.parts.push({
        x: x * this.W, y: y * this.H, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 3 + Math.random() * 1.5, size: 0,
        c: cols[i % cols.length], g: 0.22, drag: 0.96, star: false, tw: Math.random() * 6,
        conf: { w: (5 + Math.random() * 5) * k, h: 11 * k, rot: Math.random() * 6, vrot: (Math.random() - 0.5) * 0.25 },
      });
    }
  }

  // n strips drifting down from the top
  rain(n: number, cols = CONFETTI) {
    const k = this.H / 700;
    for (let i = 0; i < n; i++)
      this.parts.push({
        x: Math.random() * this.W, y: -12 * k, vx: (Math.random() - 0.5) * 1.2 * k, vy: (1.5 + Math.random() * 1.5) * k, life: 0, max: 6, size: 0,
        c: cols[i % cols.length], g: 0.01, drag: 0.995, star: false, tw: Math.random() * 6,
        conf: { w: (5 + Math.random() * 5) * k, h: 11 * k, rot: Math.random() * 6, vrot: (Math.random() - 0.5) * 0.2 },
      });
  }

  // drop the emitters still running (a scene that ends early)
  clear() {
    this.emitters = [];
  }

  // run f(progress 0–1) every frame for dur seconds
  emit(dur: number, f: (p: number) => void) {
    this.emitters.push({ t0: performance.now(), dur: dur * 1000, f });
  }

  // a particle drawn toward (tx, ty), arriving in about `frames` frames
  toward(x: number, y: number, tx: number, ty: number, c: string, frames = 45) {
    this.parts.push({ x: x * this.W, y: y * this.H, vx: ((tx - x) * this.W) / frames, vy: ((ty - y) * this.H) / frames, life: 0, max: frames / 60, size: 2.2, c, g: 0, drag: 1, star: true, tw: 0 });
  }

  private frame = (now: number) => {
    const g = this.g;
    const W = this.W;
    const H = this.H;
    // step by real time, so a slow projector PC keeps up with the sound
    const dt = this.last ? Math.min(3, (now - this.last) / (1000 / 60)) : 1;
    this.last = now;
    g.clearRect(0, 0, W, H);
    const t = now / 1000;
    for (const s of this.starry ? this.stars : []) {
      g.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + s.ph));
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(s.x * W, s.y * H, s.r, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    this.emitters = this.emitters.filter((e) => {
      const p = (now - e.t0) / e.dur;
      if (p > 1) return false;
      e.f(Math.max(0, p));
      return true;
    });
    g.globalCompositeOperation = "lighter";
    const k = H / 700;
    this.parts = this.parts.filter((p) => {
      p.life += dt / 60;
      if (p.life > p.max) return false;
      const drag = Math.pow(p.drag, dt);
      p.vx *= drag;
      p.vy = p.vy * drag + p.g * k * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = 1 - p.life / p.max;
      if (p.conf) {
        // paper: flutters side to side, falls no faster than it would through air, drawn over the sparks
        const c = p.conf;
        c.rot += c.vrot * dt;
        p.x += Math.sin(p.life * 5 + p.tw) * 0.8 * k * dt;
        p.vy = Math.min(p.vy, 5 * k);
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = Math.min(1, a * 3);
        g.fillStyle = p.c;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(c.rot);
        g.scale(1, Math.cos(p.life * 7 + p.tw));
        g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        g.restore();
        g.globalCompositeOperation = "lighter";
        return true;
      }
      const tw = p.star ? 0.6 + 0.4 * Math.sin(p.life * 25 + p.tw) : 1;
      g.globalAlpha = a * tw;
      g.fillStyle = p.c;
      g.beginPath();
      if (p.star) {
        const r = p.size * 1.6;
        const q = r * 0.25;
        g.moveTo(p.x, p.y - r);
        g.lineTo(p.x + q, p.y - q);
        g.lineTo(p.x + r, p.y);
        g.lineTo(p.x + q, p.y + q);
        g.lineTo(p.x, p.y + r);
        g.lineTo(p.x - q, p.y + q);
        g.lineTo(p.x - r, p.y);
        g.lineTo(p.x - q, p.y - q);
      } else g.arc(p.x, p.y, p.size, 0, 7);
      g.fill();
      return true;
    });
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    this.raf = requestAnimationFrame(this.frame);
  };
}
