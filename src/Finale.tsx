import { leadsIn, useGift } from "./GiftWords";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Place, View } from "../shared/game";
import { fmt } from "./Dial";
import { useFitText } from "./fit";
import { GOLD, MAGIC, Magic } from "./Magic";
import { Rig } from "./Spotlight";
import { type Sfx, play, startLoop, stopLoop } from "./sound";
import { Mascot } from "./Mascot";
import { Shima } from "./Shima";
import { DUEL, GIFT, CASTLE_LEAD, TAKEOFF } from "./three/timing";
import { isNight } from "./ui";

// The projector's final results, as a stage show. The admin's first press for a place dims the room and
// starts a drumroll, with spotlights swinging over the podium; it runs until the admin's second press, when
// the lights glide onto the step and it is named. The lights stay on that step until the next place, when they
// slip off it and the room lifts only a little before the next roll. 1位's roll stops into the dark: two heartbeats, then the
// fanfare, the crown, rays and confetti. Each place's sound (podium_* from scripts/sfx/synth.js) was made on
// the timeline of the cues below. A projector opened partway through shows where the show is, at rest (or
// with the drumroll going, if one is). Under 聖夜 the header's mascot then flies down to 1位 and cheers.

export function Finale({ view }: { view: View }) {
  // the 特別賞 step, and the podium, as they were when this page opened: only what comes after plays its show
  const from = useRef(view.special?.step ?? 0);
  const fromShima = useRef(view.shima?.step ?? 0);
  const opened = useRef(view.finale!.shown);
  if (view.special) return <Special sp={view.special} from={from.current} />;
  if (view.shima) return <Shima aw={view.shima} from={fromShima.current} />;
  if (view.finale!.shown === 0) return <FinaleWait />;
  return <Podium view={view} live={view.finale!.shown > opened.current} />;
}

function FinaleWait() {
  return (
    <div class="finale finale-wait">
      {isNight() && <Mascot class="mascot-finale" mood="happy" />}
      <p class="finale-big display print">全問終了！</p>
      <p class="finale-sub">
        最終結果の発表まで、もうしばらくお待ちください<span class="finale-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
      </p>
    </div>
  );
}

const BEAM_X: Record<number, number[]> = { 3: [0.5], 2: [0.3, 0.7], 1: [0.12, 0.38, 0.62, 0.88] };
const BEAM_COLORS: Record<number, string[]> = { 3: ["#fffbe0"], 2: ["#fffbe0"], 1: ["#fffbe0", "#ffb3e0", "#b3ecff", "#ffe27a"] };
const DIM = 0.82; // how dark the room is while the lights are on a step

const LIFT = 0.62; // between two places: the room lifts this far, just enough to see the step's light go

const placeTitle = (p: Place, drum: boolean) =>
  drum
    ? p.rank === 1
      ? p.tables.length > 1 ? `そして、第1位は${p.tables.length}チーム…` : "そして、第1位は…"
      : `第${p.rank}位は${p.tables.length > 1 ? `${p.tables.length}チーム` : ""}…`
    : p.rank === 1 ? "優勝！" : `第${p.rank}位`;

// live: a place has come out since this page opened (so the first one dims the room as the show starts)
function Podium({ view, live }: { view: View; live: boolean }) {
  const f = view.finale!;
  const named0 = f.drumming ? f.shown - 1 : f.shown;
  const [risen, setRisen] = useState(!live || f.shown > 1); // the empty steps are up (they rise as the room first goes down)
  const [named, setNamed] = useState(named0); // places whose tables are up
  const [lit, setLit] = useState(0); // the rank the lights are on
  const [dark, setDark] = useState<[number, number]>(live && f.shown > 1 ? [LIFT, 0] : [0, 1]); // the room's darkness, and how fast it changes (coming back from the 島耕作特別賞, it is still down)
  const [title, setTitle] = useState("");
  const [rolling, setRolling] = useState(false);
  const [rays, setRays] = useState(false);
  const [jolt, setJolt] = useState(0); // a heartbeat shakes the screen
  const [flash, setFlash] = useState(0);
  const [bot, setBot] = useState<"off" | "fly" | "here">("off"); // the mascot beside 1位 (聖夜 only)
  const botAt = useRef<[number, number] | null>(null); // where its sparkles start, as fractions of the window
  const box = useRef<HTMLDivElement>(null);
  const beamEls = useRef<HTMLElement[]>([]);
  const cv = useRef<HTMLCanvasElement>(null);
  const rig = useRef<Rig | null>(null);
  const magic = useRef<Magic | null>(null);
  const timers = useRef<number[]>([]);
  const seen = useRef({ shown: live ? f.shown - 1 : f.shown, drumming: live ? false : f.drumming });

  // where a step's lights land: its middle, a little above its block
  const target = (rank: number): [number, number] => {
    const b = box.current!.getBoundingClientRect();
    const step = box.current!.querySelector<HTMLElement>(`.podium-${rank}`)!;
    const r = step.getBoundingClientRect();
    const block = step.querySelector<HTMLElement>(".podium-block")!;
    return [(r.left + r.width / 2 - b.left) / b.width, (r.top + block.offsetTop - b.top) / b.height - 0.1];
  };
  // the confetti canvas covers the whole window: a point on the box (fractions of it) as fractions of the window
  const win = (x: number, y: number): [number, number] => {
    const b = box.current!.getBoundingClientRect();
    return [(b.left + x * b.width) / innerWidth, (b.top + y * b.height) / innerHeight];
  };
  const at = (sec: number, fn: () => void) => timers.current.push(window.setTimeout(fn, sec * 1000));
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  // at rest: the places named so far, the lights on the latest
  const rest = () => {
    clear();
    const n = f.drumming ? f.shown - 1 : f.shown;
    const last = f.places[n - 1];
    setRisen(true);
    setNamed(n);
    setRolling(false);
    const champ = f.places.slice(0, n).some((p) => p.rank === 1);
    setRays(champ);
    setBot(champ && isNight() ? "here" : "off");
    if (last) {
      setLit(last.rank);
      setDark([DIM, 0.3]);
      setTitle(placeTitle(last, false));
      const [x, y] = target(last.rank);
      rig.current!.aim(x, y, 0, BEAM_X[last.rank], last.rank === 1 ? "#fff3b0" : undefined);
    } else {
      setLit(0);
      setDark([0, 0.3]);
      rig.current!.off();
      setTitle("最終結果発表");
    }
  };

  const roll = (p: Place) => {
    setRolling(true);
    setTitle(placeTitle(p, true));
    rig.current!.swing(BEAM_X[p.rank], BEAM_COLORS[p.rank], p.rank === 1 ? 32 : 38, p.rank === 1 ? 2.2 : 1.8, p.rank === 1 ? 2.4 : 0.6);
    startLoop(p.rank === 1 ? "podium_roll1" : "podium_roll");
  };

  // the admin's first press: the room goes down and the roll starts. If a step was lit (held), its lights
  // slip off and the room, already down, only breathes; the roll follows with no sound of its own before it
  const intro = (p: Place, held: boolean) => {
    clear();
    const down = p.rank === 1 ? 0.88 : DIM;
    setRisen(true);
    if (held) {
      rig.current!.off();
      setLit(0);
      setDark([LIFT, 0.4]);
      at(0.45, () => {
        setDark([down, 0.6]);
        setTitle(placeTitle(p, true));
      });
      at(1, () => roll(p));
      return;
    }
    play("podium_down");
    setDark([down, 1.2]);
    setTitle(placeTitle(p, true));
    at(1.3, () => roll(p));
  };

  // the second press: the place is named, on its own timeline
  const hit = (p: Place, i: number) => {
    clear();
    stopLoop(0.03);
    setRolling(false);
    play(`podium_hit${p.rank}` as Sfx);
    const m = magic.current!;
    const [x, y] = target(p.rank);
    const name = () => setNamed(i + 1);
    if (p.rank === 3) {
      rig.current!.aim(x, y, 0.7);
      setLit(3);
      setTitle(placeTitle(p, false));
      at(0.55, () => {
        name();
        m.confetti(win(x, 1)[0], 1, 50, -Math.PI / 2, 0.7, 20);
      });
    } else if (p.rank === 2) {
      rig.current!.aim(x, y, 0.5);
      at(0.5, () => {
        setLit(2);
        setTitle(placeTitle(p, false));
      });
      at(0.8, () => {
        name();
        m.confetti(win(x - 0.1, 1)[0], 1, 70, -Math.PI / 2 + 0.35, 0.5, 22);
        m.confetti(win(x + 0.1, 1)[0], 1, 70, -Math.PI / 2 - 0.35, 0.5, 22);
      });
    } else {
      // 1位: the roll stops dead into the dark, two heartbeats, then everything
      rig.current!.off();
      setDark([0.97, 0.3]);
      at(0.8, () => setJolt((j) => j + 1));
      at(1.5, () => setJolt((j) => j + 1));
      at(2.3, () => {
        setFlash((k) => k + 1);
        setDark([0.6, 0.6]);
        rig.current!.aim(x, y, 0, BEAM_X[1], "#fff3b0");
        setLit(1);
        setRays(true);
        setTitle(placeTitle(p, false));
      });
      at(3.0, () => {
        name();
        m.confetti(0.1, 1, 90, -Math.PI / 2 + 0.55, 0.5, 26);
        m.confetti(0.9, 1, 90, -Math.PI / 2 - 0.55, 0.5, 26);
        m.emit(7, () => m.rain(1));
      });
      if (isNight()) {
        // the mascot leaves the header, swoops down beside the champion and sends it sparkles, which land
        // with the gold burst
        at(3.2, () => {
          setBot("fly");
          play("bot_fly");
        });
        at(3.2 + BOT_PATH - 0.3, () => {
          const from = botAt.current;
          if (!from) return;
          m.emit(0.3, () => {
            for (let k = 0; k < 3; k++) m.toward(from[0], from[1], ...win(x + (Math.random() - 0.5) * 0.08, y - 0.05 + (Math.random() - 0.5) * 0.06), GOLD[k % 4], 20);
          });
        });
      }
      at(5.1, () => {
        setFlash((k) => k + 1);
        m.burst(...win(x, y - 0.05), 140, 7, GOLD, { life: 2, g: 0.04 });
      });
      at(9.5, () => setDark([DIM, 2]));
    }
  };

  useEffect(() => {
    rig.current = new Rig(beamEls.current, box.current!);
    const m = new Magic(cv.current!, false);
    magic.current = m;
    addEventListener("resize", m.fit);
    return () => {
      clear();
      stopLoop();
      rig.current!.stop();
      m.stop();
      removeEventListener("resize", m.fit);
    };
  }, []);

  useEffect(() => {
    const was = seen.current;
    seen.current = { shown: f.shown, drumming: f.drumming };
    const p = f.places[f.shown - 1];
    if (f.shown === was.shown + 1 && f.drumming) intro(p, was.shown > 0);
    else if (f.shown === was.shown && was.drumming && !f.drumming) hit(p, f.shown - 1);
    else if (f.shown === was.shown && f.drumming === was.drumming && f.drumming) {
      // opened partway through a drumroll: it just goes on
      rest();
      setDark([p.rank === 1 ? 0.88 : DIM, 0.3]);
      setLit(0);
      roll(p);
    } else rest();
  }, [f.shown, f.drumming]);

  const out = f.places.slice(0, named);
  const lights = dark[0] > 0.3;
  return (
    <div ref={box} class={`finale finale-spot${rays ? " finale-champion" : ""}${lights ? " lights-down" : ""}${jolt ? ` jolt${jolt % 2}` : ""}`}>
      {rays && <i class="finale-rays" aria-hidden="true" />}
      <p class={`finale-title display print${rolling ? " drumming" : ""}`}>{title}</p>
      <div class="podium">
        {[2, 1, 3].map((rank) => {
          const place = out.find((p) => p.rank === rank);
          return (
            <div class={`podium-step podium-${rank}${risen && f.ranks.includes(rank) ? " on" : ""}${place ? " named" : ""}${lit === rank ? " lit" : ""}`}>
              <div class={`podium-teams${place && place.tables.length > 1 ? " many" : ""}`}>
                {place?.tables.map((t) => (
                  <div class="podium-team">
                    {rank === 1 && <Crown />}
                    <span class="podium-no">{t.n}</span>
                    <PodiumName name={t.name} />
                    <span class="podium-pts">合計のズレ {fmt(t.score)}点</span>
                  </div>
                ))}
              </div>
              <div class="podium-block display">
                {rank}
                <small>位</small>
              </div>
            </div>
          );
        })}
      </div>
      <i class="spot-dark" style={{ opacity: dark[0], transitionDuration: `${dark[1]}s` }} aria-hidden="true" />
      {[0, 1, 2, 3].map((i) => (
        <i class="spot-beam" ref={(el) => { if (el) beamEls.current[i] = el; }} aria-hidden="true" />
      ))}
      {bot !== "off" && <ChampionBot fly={bot === "fly"} at={botAt} />}
      <canvas class="spot-fx" ref={cv} aria-hidden="true" />
      {flash > 0 && <i class="spot-flash" key={flash} aria-hidden="true" />}
    </div>
  );
}

// The mascot beside 1位: it sits at the top right of the champion's crown, hopping, with おめでとう！ in a bubble.
// fly: it comes from the header's mascot (hidden meanwhile, see .champion-bot in style.css), growing as it
// swoops over the title and out to the right and back up to its place, then bounces as it lands. It is
// position: fixed so the flight can start above the finale's box, which clips.
const BOT_PATH = 1.6; // seconds in the air
const BOT_FLY = 1.9; // with the bounce on landing

function ChampionBot({ fly, at }: { fly: boolean; at: { current: [number, number] | null } }) {
  const el = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(!fly);
  useLayoutEffect(() => {
    const me = el.current!;
    const box = me.parentElement!;
    const place = () => {
      const b = box.getBoundingClientRect();
      const teams = box.querySelector(".podium-1 .podium-teams")?.getBoundingClientRect();
      if (!teams) return null;
      const w = me.offsetWidth;
      const h = me.offsetHeight;
      const left = Math.min(b.right - w, teams.right - w * 0.3);
      const top = Math.max(b.top, teams.top - h * 0.55);
      me.style.left = `${left}px`;
      me.style.top = `${top}px`;
      at.current = [(left + w * 0.35) / innerWidth, (top + h * 0.65) / innerHeight]; // on the window-wide canvas
      return { b, x: left + w / 2, y: top + h / 2, h };
    };
    const p = place();
    addEventListener("resize", place);
    let anim: Animation | undefined;
    if (fly && p && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const { b, x, y, h } = p;
      const head = document.querySelector(".mascot-head")?.getBoundingClientRect();
      const start = head ? [head.left + head.width / 2, head.top + head.height / 2] : [b.left - h, b.top - h];
      const s0 = head ? head.height / h : 0.4;
      const pts = [start, [b.left + b.width * 0.3, b.top - b.height * 0.1], [b.left + b.width * 0.98, b.top + b.height * 0.6], [x, y]];
      const at3 = (t: number, i: number) => (1 - t) ** 3 * pts[0][i] + 3 * (1 - t) ** 2 * t * pts[1][i] + 3 * (1 - t) * t * t * pts[2][i] + t ** 3 * pts[3][i];
      const ease = (u: number) => 0.5 - Math.cos(u * Math.PI) / 2;
      const N = 40;
      const frames: Keyframe[] = [];
      for (let k = 0; k <= N; k++) {
        const t = ease(k / N);
        const tilt = Math.max(-22, Math.min(22, (at3(Math.min(1, t + 0.01), 0) - at3(t, 0)) * 0.5));
        const sc = s0 + (1 - s0) * Math.min(1, t * 1.4);
        frames.push({ offset: (k / N) * (BOT_PATH / BOT_FLY), transform: `translate(${at3(t, 0) - x}px, ${at3(t, 1) - y}px) rotate(${tilt}deg) scale(${sc})` });
      }
      frames.push({ offset: 0.92, transform: "scale(1.12, 0.88)" }, { offset: 1, transform: "none" });
      anim = me.animate(frames, { duration: BOT_FLY * 1000, fill: "backwards" });
      anim.onfinish = () => setLanded(true);
    } else setLanded(true);
    return () => {
      removeEventListener("resize", place);
      anim?.cancel();
    };
  }, []);
  return (
    <div class={`champion-bot${landed ? " landed" : ""}`} ref={el}>
      <Mascot mood="happy" say={landed ? "おめでとう！" : undefined} />
    </div>
  );
}

// One line, shrunk to the width of its step so a long name can't reach the next one.
function PodiumName({ name }: { name: string }) {
  const fit = useFitText<HTMLSpanElement>(name);
  return (
    <span class="podium-name" ref={fit}>
      {name}
    </span>
  );
}

function Crown() {
  return (
    <svg class="podium-crown" viewBox="-30 -24 60 46" aria-label="優勝">
      <path d="M-22,10 L-26,-14 L-11,-2 L0,-20 L11,-2 L26,-14 L22,10 Z" />
      <rect x={-22} y={12} width={44} height={7} rx={2} />
      <circle class="gem" cx={0} cy={-20} r={3.5} />
    </svg>
  );
}

// 特別賞, after 1位, on a night sky full of sparkles: the title written in by a shooting star, the question
// with its 正解, a drumroll while stardust gathers into a glowing orb (until the admin stops it), then the
// orb bursts into the winner.
// Each step's sound (sp_title, sp_question, sp_roll, sp_win from scripts/sfx/synth.js) was made on the same
// timeline as the pictures below: [seconds, parts to show, sparkles]. A projector opened partway through
// shows the step at rest.
type SpecialView = NonNullable<View["special"]>;
type Scene = "title" | "question" | "drum" | "win";
type Cue = [number, string[], ((m: Magic) => void)?];
const SP_SWELL = 3.8;
// 「…ですが、まだ終わりません！」 comes first (sp_lead), then the title's show starts this many seconds in
const SP_LEAD = 2.6; // seconds the stardust takes to build up; then it keeps coming at that rate

const bez = (a: number[], b: number[], c: number[], p: number) =>
  [0, 1].map((i) => (1 - p) ** 2 * a[i] + 2 * (1 - p) * p * b[i] + p * p * c[i]);

const CUES: Record<Scene, Cue[]> = {
  title: [
    [-SP_LEAD, ["but"]],
    [-SP_LEAD + 1, ["kick"], (m) => m.burst(0.5, 0.3, 70, 6, GOLD, { life: 1.2 })],
    [-0.35, ["leadOut"]],
    [0, [], (m) => m.emit(0.85, (p) => {
      const [x, y] = bez([0.06, 0.78], [0.3, 0.05], [0.5, 0.3], p);
      m.sp(x, y, { life: 0.9, size: 3, star: true });
      for (let i = 0; i < 3; i++) m.sp(x, y, { vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.2) * 1.2, life: 0.9 + Math.random() * 0.6, size: 1.6 + Math.random() * 1.6, c: MAGIC[i % 5], g: 0.03, star: true });
    })],
    [0.85, ["l0"], (m) => m.burst(0.42, 0.33, 40, 3.5, GOLD, { life: 1.2 })],
    [0.97, ["l1"], (m) => m.burst(0.5, 0.33, 40, 3.5, GOLD, { life: 1.2 })],
    [1.09, ["l2"], (m) => m.burst(0.58, 0.33, 40, 3.5, GOLD, { life: 1.2 })],
    [1.21, [], (m) => m.emit(1.6, () => { if (Math.random() < 0.5) m.sp(0.36 + Math.random() * 0.28, 0.2 + Math.random() * 0.25, { life: 0.8, size: 2.6, star: true }); })],
    [1.6, ["sub"]],
    [2.1, ["note"]],
  ],
  question: [
    [0, ["card"], (m) => m.emit(0.8, () => m.sp(0.2 + Math.random() * 0.6, 0.18 + Math.random() * 0.64, { life: 0.7, size: 2, c: "#fff1a8", star: true }))],
    [1.3, ["ans"], (m) => m.burst(0.5, 0.7, 50, 3.5, GOLD, { life: 1.2 })],
  ],
  drum: [
    [0, ["dtext", "orb"], (m) => m.emit(600, (p) => {
      for (let i = 0; i < 1 + Math.floor(Math.min(1, (p * 600) / SP_SWELL) * 4); i++) {
        const a = Math.random() * 7;
        const r = 0.25 + Math.random() * 0.2;
        m.toward(0.5 + Math.cos(a) * r * 0.6, 0.58 + Math.sin(a) * r, 0.5, 0.58, MAGIC[i % 5]);
      }
    })],
    [1.3, ["tie"]], // several equally close: who they are
  ],
  win: [
    [0, ["rib"], (m) => m.burst(0.5, 0.55, 160, 9, GOLD, { life: 1.8, g: 0.06 })],
    [0.36, [], (m) => m.burst(0.25, 0.35, 50, 5, MAGIC, { life: 1.3 })],
    [0.6, [], (m) => m.burst(0.75, 0.35, 50, 5, MAGIC, { life: 1.3 })],
    [0.86, ["no", "name"], (m) => {
      m.burst(0.5, 0.45, 120, 7, GOLD, { life: 1.6 });
      m.emit(3.2, () => { for (let i = 0; i < 2; i++) m.sp(Math.random(), -0.02, { vy: (1 + Math.random() * 1.5) * (m.H / 700), vx: (Math.random() - 0.5) * 0.6, life: 3, size: 2 + Math.random() * 2, c: GOLD[i % 4], g: 0.004, star: true }); });
    }],
    [1.5, ["miss", "prize"]],
  ],
};
const SOUND: Record<Scene, Sfx> = { title: "sp_title", question: "sp_question", drum: "sp_roll", win: "sp_win" };
const sceneOf = (step: number): Scene => (step <= 1 ? "title" : step === 2 ? "question" : "win");
const ALL = new Set(Object.values(CUES).flatMap((c) => c.flatMap(([, keys]) => keys)));

// from: the step on show when the finale page opened; steps after it play their show
// over: only the words and the sounds, over /screen3d's castle, which keeps the same cues; there the title comes later,
// after a flight without words (three/timing.ts)
export function Special({ sp, from, over }: { sp: SpecialView; from: number; over?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const magic = useRef<Magic | null>(null);
  const timers = useRef<number[]>([]);
  const seen = useRef(from);
  const [scene, setScene] = useState<Scene>(sceneOf(sp.step));
  const [shown, setShown] = useState<Set<string>>(sp.step > from ? new Set() : ALL); // empty at once, or its last words show for a frame

  useEffect(() => {
    if (over) return () => { timers.current.forEach(clearTimeout); stopLoop(); };
    const m = new Magic(cv.current!);
    magic.current = m;
    addEventListener("resize", m.fit);
    return () => {
      m.stop();
      removeEventListener("resize", m.fit);
      timers.current.forEach(clearTimeout);
      stopLoop();
    };
  }, []);

  useEffect(() => {
    const before = seen.current;
    seen.current = sp.step;
    const run = (s: Scene) => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      magic.current?.clear();
      setScene(s);
      setShown(new Set());
      // the title starts with the lead-in: its cues sit before 0, so everything moves along by SP_LEAD
      const lead = s !== "title" ? 0 : over ? CASTLE_LEAD : SP_LEAD;
      if (s === "drum") startLoop(SOUND[s]);
      else {
        stopLoop(0.03);
        if (lead) {
          play("sp_lead");
          if (over) timers.current.push(window.setTimeout(() => play("r3_journey"), TAKEOFF * 1000 - 200));
          timers.current.push(window.setTimeout(() => play(SOUND[s]), lead * 1000));
        } else play(SOUND[s]);
      }
      for (const [t, keys, fx] of CUES[s]) {
        timers.current.push(
          window.setTimeout(() => {
            if (keys.length) setShown((x) => new Set([...x, ...keys]));
            if (fx && magic.current) fx(magic.current);
          }, (over && t === -0.35 ? TAKEOFF + 0.9 : t < 0 ? t + SP_LEAD : t + lead) * 1000),
        );
      }
    };
    // step 3 is the drumroll until the admin stops it, then the winner
    if (sp.step >= 3 && sp.drumming) {
      if (scene !== "drum" || before < 3) run("drum");
      return;
    }
    if (sp.step >= 3 && scene === "drum") {
      if (!sp.duel || !over) return run("win");
      // the last blow of the fight comes first (three/duel.ts); moves3d.ts has its sound
      stopLoop(0.03);
      timers.current.forEach(clearTimeout);
      setShown(new Set(["tie"]));
      timers.current = [window.setTimeout(() => setShown(new Set(["blow"])), DUEL.boom * 1000), window.setTimeout(() => run("win"), DUEL.end * 1000)];
      return;
    }
    if (sp.step <= before) {
      timers.current.forEach(clearTimeout);
      setScene(sceneOf(sp.step));
      setShown(ALL);
      return;
    }
    run(sceneOf(sp.step));
  }, [sp.step, sp.drumming]);

  const on = (k: string) => (shown.has(k) ? " on" : "");
  const w = sp.winner;
  return (
    <div class={over ? "mg mg3" : "mg"} aria-live="polite">
      {!over && <canvas class="mg-sky" ref={cv} aria-hidden="true" />}
      {scene === "title" && sp.intro && <SpecialGift sp={sp} key="gift" />}
      {scene === "title" && !sp.intro && (
        <div class={`mg-title${shown.has("leadOut") && !shown.has("l0") ? " flying" : ""}`} key="title">
          <div class={`mg-lead${shown.has("leadOut") ? " out" : ""}`}>
            <p class={`mg-but mg-fade${on("but")}`}>…ですが、</p>
            <p class={`mg-kick mg-gold${on("kick")}`}>まだ終わりません！</p>
          </div>
          {/* gold on each letter: on the line, its gradient would show the letters still to come */}
          <p class="mg-letters" aria-label="特別賞">
            {[..."特別賞"].map((c, i) => (
              <span class={`mg-gold${on(`l${i}`)}`}>{c}</span>
            ))}
          </p>
          <p class={`mg-sub mg-fade${on("sub")}`}>この1問だけで、いちばん近かったチームに</p>
          <p class={`mg-note mg-fade${on("note")}`}>合計の順位とは関係ありません。同点のときは、先に回答したチームの勝ち</p>
        </div>
      )}
      {scene === "question" && (
        <div class={`mg-card mg-fade${on("card")}`} key="question">
          <span class="mg-chip">特別賞の問題</span>
          <SpecialPrompt prompt={sp.prompt} />
          <div class={`mg-ans mg-fade${on("ans")}`}>
            <span>正解</span>
            <b>{sp.target}</b>
          </div>
        </div>
      )}
      {scene === "drum" && (
        <div key="drum">
          {shown.has("blow") ? <p class="mg-drum mg-gold on">決着！</p>
          : sp.duel && shown.has("tie") ? <Tie names={[...sp.duel].sort((a, b) => a.n - b.n).map((d) => d.name)} />
          : <p class={`mg-drum mg-gold${on("dtext")}`}>特別賞は…</p>}
          {!over && <i class={`mg-orb${on("orb")}`} aria-hidden="true" />}
        </div>
      )}
      {scene === "win" && w && (
        <div class="mg-win" key="win">
          {!over && <i class="mg-flash" aria-hidden="true" />}
          <p class={`mg-win-rib mg-fade${on("rib")}`}>特別賞</p>
          <p class={`mg-no mg-fade${on("no")}`}>{w.n}</p>
          <WinnerName name={w.name} cls={`mg-fade${on("name")}`} />
          <p class={`mg-miss mg-fade${on("miss")}`}>ズレ {w.miss}{sp.duel && ` で${sp.duel.length}チームが同点`}</p>
          {sp.duel && <Why duel={sp.duel} cls={`mg-fade${on("miss")}`} />}
          {sp.prize && <p class={`mg-ribbon mg-fade${on("prize")}`}>{sp.prize}</p>}
        </div>
      )}
    </div>
  );
}

// The 賞品 and who gave it, before the question; over the castle a present opens above them (three/gift.ts)
// 「A＋B」: B follows on a line of its own. A giver written 「X＋Y」 is X for A and Y for B; one alone is said of A
function SpecialGift({ sp }: { sp: SpecialView }) {
  const open = useGift(true);
  const [first, ...rest] = sp.prize.split(/\s*[＋+]\s*/), more = rest.join("＋");
  const [by, ...others] = more ? sp.giver.split(/\s*[＋+]\s*/) : [sp.giver], moreBy = others.join("＋");
  const [also, setAlso] = useState(false);
  const fit = useFitText<HTMLParagraphElement>(first);
  useEffect(() => {
    if (!more) return;
    const t = setTimeout(() => (setAlso(true), play("r3_win")), GIFT.more * 1000);
    return () => clearTimeout(t);
  }, [more]);
  return (
    <div>
      <div class={`mg-gift${open ? " on" : ""}${more ? " more" : ""}`}>
        <span class="mg-chip">特別賞の賞品</span>
        {by && leadsIn(by) && <p class="mg-giver"><b>{by}</b></p>}
        <p class="mg-gift-name mg-gold on" ref={fit}>{first}</p>
        {by && !leadsIn(by) && <p class="mg-giver">ご提供<b>{by}</b></p>}
        {more && <p class={`mg-gift-more${also ? " on" : ""}`}>さらに<b>{more}</b>{moreBy && <span>{leadsIn(moreBy) ? "" : "ご提供"}<b>{moreBy}</b></span>}</p>}
      </div>
    </div>
  );
}

// Several tables are equally close: who they are, and what decides it
function Tie({ names }: { names: string[] }) {
  const text = names.length <= 6 ? names.join(" × ") : "";
  const fit = useFitText<HTMLParagraphElement>(text);
  return (
    <div class="mg-tie">
      <p class="mg-tie-head mg-gold on">なんと、{names.length}チームが同点！</p>
      {text && <p class="mg-tie-names" ref={fit}>{text}</p>}
      <p class="mg-tie-rule">先に回答したチームの勝ち！</p>
    </div>
  );
}

// Why this one of them won: its time, and the next one's
function Why({ duel, cls }: { duel: NonNullable<SpecialView["duel"]>; cls: string }) {
  const [a, b] = duel;
  if (a.sent === undefined || a.sent === b.sent) return null; // the admin decided it
  return (
    <p class={`mg-why ${cls}`}>
      回答がいちばん早い！ <b>{a.sent}</b>
      <small>
        2番目は{b.name}（{b.sent}）
      </small>
    </p>
  );
}

function SpecialPrompt({ prompt }: { prompt: string }) {
  const fit = useFitText<HTMLParagraphElement>(prompt, "height");
  return (
    <p class="mg-q" ref={fit}>
      {prompt}
    </p>
  );
}

function WinnerName({ name, cls }: { name: string; cls: string }) {
  const fit = useFitText<HTMLParagraphElement>(name);
  return (
    <p class={`mg-name mg-gold ${cls}`} ref={fit}>
      {name}
    </p>
  );
}
