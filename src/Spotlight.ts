// The 表彰式's spotlights: up to four beams hung from the top of the projector, swinging while the drumroll
// runs and gliding onto a podium step when it stops, where they stay, swaying a little, until the next place.
// Each beam is an element whose angle is set every frame; an angle of 0 points straight down.
type Beam = { el: HTMLElement; x: number; a: number; mode: "off" | "swing" | "glide" | "hold"; amp: number; sp: number; ph: number; from: number; to: number; t0: number; dur: number };

export class Rig {
  private beams: Beam[];
  private raf = 0;
  private last = 0;
  private rollT0 = 0;
  private fast = 0;

  constructor(els: HTMLElement[], private box: HTMLElement) {
    this.beams = els.map((el) => ({ el, x: 0.5, a: 0, mode: "off", amp: 0, sp: 0, ph: 0, from: 0, to: 0, t0: 0, dur: 0 }));
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }

  off() {
    for (const b of this.beams) {
      b.mode = "off";
      b.el.style.opacity = "0";
    }
  }

  // n beams at xs (fractions of the width) swinging amp degrees; `fast` speeds them up over 6 s
  swing(xs: number[], colors: string[], amp: number, sp: number, fast = 0) {
    this.rollT0 = performance.now() / 1000;
    this.fast = fast;
    this.beams.forEach((b, i) => {
      if (i >= xs.length) {
        b.mode = "off";
        b.el.style.opacity = "0";
        return;
      }
      Object.assign(b, { x: xs[i], mode: "swing", amp, sp, ph: i * 2.1 + (xs.length === 2 ? i * Math.PI : 0) });
      b.el.style.setProperty("--bc", colors[i % colors.length]);
      b.el.style.opacity = "0.85";
    });
  }

  // the beams in use glide onto (tx, ty) over dur seconds (0: at once), then stay; `xs` hangs them anew
  aim(tx: number, ty: number, dur: number, xs?: number[], color?: string) {
    const now = performance.now() / 1000;
    this.beams.forEach((b, i) => {
      if (xs) {
        if (i >= xs.length) {
          b.mode = "off";
          b.el.style.opacity = "0";
          return;
        }
        b.x = xs[i];
        b.el.style.opacity = "0.95";
        if (color) b.el.style.setProperty("--bc", color);
      } else if (b.mode === "off") return;
      const to = this.angleTo(b.x, tx, ty);
      Object.assign(b, { mode: dur > 0 ? "glide" : "hold", from: b.a, to, t0: now, dur });
      if (dur <= 0) b.a = to;
    });
  }

  // the beams hang from the top of the window (they are position: fixed), so the drop to the target
  // counts the header above the box too
  private angleTo(x: number, tx: number, ty: number) {
    const r = this.box.getBoundingClientRect();
    return (-Math.atan2((tx - x) * r.width, r.top + ty * r.height + 20) * 180) / Math.PI;
  }

  private frame = (ms: number) => {
    const t = ms / 1000;
    const dt = this.last ? Math.min(0.1, t - this.last) : 0;
    this.last = t;
    const e = t - this.rollT0;
    this.beams.forEach((b, i) => {
      if (b.mode === "off") return;
      if (b.mode === "swing") {
        b.ph += (b.sp + this.fast * Math.min(1, e / 6)) * dt;
        b.a = b.amp * Math.sin(b.ph);
      } else if (b.mode === "glide") {
        const p = Math.min(1, (t - b.t0) / b.dur);
        b.a = b.from + (b.to - b.from) * (1 - (1 - p) ** 3);
        if (p >= 1) b.mode = "hold";
      } else b.a = b.to + 1.2 * Math.sin(t * 0.7 + i * 1.9);
      const r = this.box.getBoundingClientRect();
      b.el.style.left = `${r.left + b.x * r.width}px`;
      b.el.style.transform = `translateX(-50%) rotate(${b.a}deg)`;
    });
    this.raf = requestAnimationFrame(this.frame);
  };
}
