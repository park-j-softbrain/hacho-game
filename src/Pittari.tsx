import { useEffect, useRef } from "preact/hooks";

// The celebration when the closest table came within PITTARI points; the server says which (turn).
// A (0), EXCELLENT, the closest was near but not on the 正解: a stamp drops on the dial with rays and
// confetti from the sides. B (1), ぴったり, a needle was on the 正解: a banner sweeps across the whole
// screen, then confetti falls. Each has its own sound (pittari_a / pittari_b), started by
// useScreenSounds at the same moment.
// When the reveal happens live it all plays; a page opened later shows only A's stamp, at rest.

// pittari_b opens with galloping wood blocks; the banner comes in on the hit
export const PITTARI_B_LEAD_MS = 900;
// when the card and the marker light up, after the effect starts
export const PITTARI_GLOW_MS = [300, PITTARI_B_LEAD_MS + 2000] as const;

type Props = { turn: 0 | 1; live: boolean; who: string; miss: string };

// A's rays and stamp, over the dial.
export function PittariStamp({ turn, live, who, miss }: Props) {
  if (turn !== 0) return null;
  return (
    <div class={`pittari-a${live ? " live" : ""}`} aria-hidden="true">
      <div class="pittari-rays" />
      <div class="pittari-stamp excellent">
        <b class="display">EXCELLENT!</b>
        <span class="display">
          {who}・ズレ{miss}点
        </span>
      </div>
    </div>
  );
}

// Over the whole screen, live only: the flash, B's banner, and the confetti.
export function PittariScreen({ turn, who }: Pick<Props, "turn" | "who">) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let stop = () => {};
    const t = setTimeout(
      () => (stop = confetti(canvas.current!, turn === 0 ? "sides" : "top")),
      turn === 0 ? 250 : PITTARI_B_LEAD_MS + 1700,
    );
    return () => {
      clearTimeout(t);
      stop();
    };
  }, []);
  return (
    <div class={`pittari-screen pittari-screen-${turn === 0 ? "a" : "b"}`} aria-hidden="true">
      {turn === 1 && <div class="pittari-dim" />}
      {turn === 1 && (
        <div class="pittari-cut">
          <b class="display">ぴったり！</b>
          <span class="display">{who}</span>
        </div>
      )}
      <canvas ref={canvas} />
      <div class="pittari-flash" />
    </div>
  );
}

// Paper confetti in the two inks plus gold, thrown in from the bottom corners or dropped from the top.
function confetti(cv: HTMLCanvasElement, from: "sides" | "top"): () => void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const g = cv.getContext("2d");
  if (!g) return () => {};
  const r = cv.getBoundingClientRect();
  const W = (cv.width = r.width * devicePixelRatio);
  const H = (cv.height = r.height * devicePixelRatio);
  const colors = ["#ff48b0", "#3255a4", "#ffc21a", "#321871", "#ffffff"];
  const parts = Array.from({ length: 240 }, (_, i) => {
    const left = i % 2 === 0;
    const sides = from === "sides";
    return {
      x: sides ? (left ? 0 : W) : Math.random() * W,
      y: sides ? H * 0.9 : -Math.random() * H * 0.3,
      vx: sides ? (left ? 1 : -1) * (W * 0.004 + Math.random() * W * 0.012) : (Math.random() - 0.5) * W * 0.003,
      vy: sides ? -(H * 0.012 + Math.random() * H * 0.02) : Math.random() * H * 0.004,
      w: W * (0.004 + Math.random() * 0.006),
      h: W * (0.002 + Math.random() * 0.004),
      a: Math.random() * 6,
      va: (Math.random() - 0.5) * 0.3,
      color: colors[i % colors.length],
      age: 0,
    };
  });
  let raf = 0;
  const tick = () => {
    g.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of parts) {
      p.age++;
      p.vy = Math.min(p.vy + H * 0.0006, H * 0.006);
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.a += p.va;
      if (p.y > H + 20) continue;
      alive++;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.a);
      g.scale(1, Math.cos(p.age * 0.15)); // the flutter
      g.fillStyle = p.color;
      g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      g.restore();
    }
    if (alive) raf = requestAnimationFrame(tick);
  };
  tick();
  return () => {
    cancelAnimationFrame(raf);
    g.clearRect(0, 0, W, H);
  };
}
