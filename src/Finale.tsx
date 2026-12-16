import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Place, View } from "../shared/game";
import { fmt } from "./Dial";
import { useFitText } from "./fit";
import { GOLD, MAGIC, Magic } from "./Magic";
import { type Sfx, play } from "./sound";

// The projector's final results. The admin reveals one podium place per press:
// 3位, 2位, then 1位. Each place gets a drumroll first (1位 a longer one), then
// rises with its fanfare; 1位 adds the crown, rays and confetti. A projector
// opened partway through shows the places already out, without the show.
const DRUM_MS = 2000;
const DRUM_FIRST_MS = 3800;


export function Finale({ view }: { view: View }) {
  // the 特別賞 step on show when this page opened: only the steps after it play their show
  const from = useRef(view.special?.step ?? 0);
  if (view.special) return <Special sp={view.special} from={from.current} />;
  return <Podium view={view} />;
}

function Podium({ view }: { view: View }) {
  const f = view.finale!;
  const [visible, setVisible] = useState(f.shown); // places fully on the podium
  const [drum, setDrum] = useState<Place | null>(null); // the place being drummed in
  const seen = useRef(f.shown);

  useEffect(() => {
    const before = seen.current;
    seen.current = f.shown;
    if (f.shown <= before) {
      setDrum(null);
      setVisible(f.shown);
      return;
    }
    // places that came out while we weren't watching just appear
    setVisible(f.shown - 1);
    const place = f.places[f.shown - 1];
    const first = place.rank === 1;
    setDrum(place);
    play("drumroll", first ? 0.9 : 1);
    const timers = [
      setTimeout(() => {
        setDrum(null);
        setVisible(f.shown);
        if (first) play("fanfare_first");
        else play("fanfare", place.rank === 2 ? 1.12 : 1);
      }, first ? DRUM_FIRST_MS : DRUM_MS),
    ];
    if (first) timers.push(setTimeout(() => play("drumroll", 0.9), 1900));
    return () => timers.forEach(clearTimeout);
  }, [f.shown]);

  if (f.shown === 0) {
    return (
      <div class="finale finale-wait">
        <p class="finale-big display print">全問終了！</p>
        <p class="finale-sub">
          最終結果の発表まで、もうしばらくお待ちください<span class="finale-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
        </p>
      </div>
    );
  }

  const out = f.places.slice(0, visible);
  const latest = out[out.length - 1];
  const champion = out.some((p) => p.rank === 1);
  const title = drum
    ? drum.rank === 1
      ? drum.tables.length > 1
        ? `そして、第1位は${drum.tables.length}チーム…`
        : "そして、第1位は…"
      : `第${drum.rank}位は${drum.tables.length > 1 ? `${drum.tables.length}チーム` : ""}…`
    : latest
      ? latest.rank === 1
        ? "優勝！"
        : `第${latest.rank}位`
      : "最終結果発表";

  return (
    <div class={`finale${champion ? " finale-champion" : ""}`}>
      {champion && <i class="finale-rays" aria-hidden="true" />}
      <p class={`finale-title display print${drum ? " drumming" : ""}`}>{title}</p>
      <div class="podium">
        {[2, 1, 3].map((rank) => {
          const place = out.find((p) => p.rank === rank);
          return (
            <div class={`podium-step podium-${rank}${place ? " on" : ""}`}>
              <i class="podium-spot" aria-hidden="true" />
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
      {champion && <Confetti />}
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

const COLORS = ["#ff48b0", "#3255a4", "#ffc21a", "#321871", "#5ad1e6"];
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 140 }, (_, i) => ({
        left: `${Math.random() * 100}%`,
        background: COLORS[i % COLORS.length],
        animationDuration: `${2.5 + Math.random() * 2.5}s`,
        animationDelay: `${Math.random() * 1.5}s`,
      })),
    [],
  );
  return (
    <div class="confetti" aria-hidden="true">
      {pieces.map((style) => (
        <i style={style} />
      ))}
    </div>
  );
}

// 特別賞, after 1位, on a night sky full of sparkles: the title written in by a shooting star, the question
// with its 正解, a drumroll while stardust gathers into a glowing orb, then the orb bursts into the winner.
// Each step's sound (sp_title, sp_question, sp_drum, sp_win from scripts/sfx/synth.js) was made on the same
// timeline as the pictures below: [seconds, parts to show, sparkles]. A projector opened partway through
// shows the step at rest.
type SpecialView = NonNullable<View["special"]>;
type Scene = "title" | "question" | "drum" | "win";
type Cue = [number, string[], ((m: Magic) => void)?];
const SP_DRUM_MS = 3800;

const bez = (a: number[], b: number[], c: number[], p: number) =>
  [0, 1].map((i) => (1 - p) ** 2 * a[i] + 2 * (1 - p) * p * b[i] + p * p * c[i]);

const CUES: Record<Scene, Cue[]> = {
  title: [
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
    [2.1, ["prize"], (m) => m.burst(0.5, 0.62, 30, 2.5, GOLD, { life: 1 })],
    [2.7, ["note"]],
  ],
  question: [
    [0, ["card"], (m) => m.emit(0.8, () => m.sp(0.2 + Math.random() * 0.6, 0.18 + Math.random() * 0.64, { life: 0.7, size: 2, c: "#fff1a8", star: true }))],
    [1.3, ["ans"], (m) => m.burst(0.5, 0.7, 50, 3.5, GOLD, { life: 1.2 })],
  ],
  drum: [
    [0, ["dtext", "orb"], (m) => m.emit(SP_DRUM_MS / 1000, (p) => {
      for (let i = 0; i < 1 + Math.floor(p * 4); i++) {
        const a = Math.random() * 7;
        const r = 0.25 + Math.random() * 0.2;
        m.toward(0.5 + Math.cos(a) * r * 0.6, 0.58 + Math.sin(a) * r, 0.5, 0.58, MAGIC[i % 5]);
      }
    })],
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
const SOUND: Record<Scene, Sfx> = { title: "sp_title", question: "sp_question", drum: "sp_drum", win: "sp_win" };
const sceneOf = (step: number): Scene => (step <= 1 ? "title" : step === 2 ? "question" : "win");
const ALL = new Set(Object.values(CUES).flatMap((c) => c.flatMap(([, keys]) => keys)));

// from: the step on show when the finale page opened; steps after it play their show
function Special({ sp, from }: { sp: SpecialView; from: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const magic = useRef<Magic | null>(null);
  const timers = useRef<number[]>([]);
  const seen = useRef(from);
  const [scene, setScene] = useState<Scene>(sceneOf(sp.step));
  const [shown, setShown] = useState<Set<string>>(ALL);

  useEffect(() => {
    const m = new Magic(cv.current!);
    magic.current = m;
    addEventListener("resize", m.fit);
    return () => {
      m.stop();
      removeEventListener("resize", m.fit);
      timers.current.forEach(clearTimeout);
    };
  }, []);

  useEffect(() => {
    const before = seen.current;
    seen.current = sp.step;
    const run = (s: Scene) => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      setScene(s);
      setShown(new Set());
      play(SOUND[s]);
      for (const [t, keys, fx] of CUES[s]) {
        timers.current.push(
          window.setTimeout(() => {
            if (keys.length) setShown((x) => new Set([...x, ...keys]));
            if (fx && magic.current) fx(magic.current);
          }, t * 1000),
        );
      }
      if (s === "drum") timers.current.push(window.setTimeout(() => run("win"), SP_DRUM_MS));
    };
    if (sp.step <= before) {
      timers.current.forEach(clearTimeout);
      setScene(sceneOf(sp.step));
      setShown(ALL);
      return;
    }
    run(sp.step >= 3 ? "drum" : sceneOf(sp.step));
  }, [sp.step]);

  const on = (k: string) => (shown.has(k) ? " on" : "");
  const w = sp.winner;
  return (
    <div class="mg" aria-live="polite">
      <canvas class="mg-sky" ref={cv} aria-hidden="true" />
      {scene === "title" && (
        <div class="mg-title" key="title">
          <p class="mg-letters mg-gold" aria-label="特別賞">
            {[..."特別賞"].map((c, i) => (
              <span class={on(`l${i}`)}>{c}</span>
            ))}
          </p>
          <p class={`mg-sub mg-fade${on("sub")}`}>この1問だけで、いちばん近かったチームに</p>
          {sp.prize && <p class={`mg-ribbon mg-fade${on("prize")}`}>{sp.prize}</p>}
          <p class={`mg-note mg-fade${on("note")}`}>合計の順位とは関係ありません</p>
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
          <p class={`mg-drum mg-gold${on("dtext")}`}>特別賞は…</p>
          <i class={`mg-orb${on("orb")}`} aria-hidden="true" />
        </div>
      )}
      {scene === "win" && w && (
        <div class="mg-win" key="win">
          <i class="mg-flash" aria-hidden="true" />
          <p class={`mg-win-rib mg-fade${on("rib")}`}>特別賞</p>
          <p class={`mg-no mg-fade${on("no")}`}>{w.n}</p>
          <WinnerName name={w.name} cls={`mg-fade${on("name")}`} />
          <p class={`mg-miss mg-fade${on("miss")}`}>ズレ {w.miss}</p>
          {sp.prize && <p class={`mg-ribbon mg-fade${on("prize")}`}>{sp.prize}</p>}
        </div>
      )}
    </div>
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
