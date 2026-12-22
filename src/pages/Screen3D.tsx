import { useEffect, useRef, useState } from "preact/hooks";
import { endLabel } from "../../shared/color";
import { type Extreme, HOWTO_EXAMPLE, HOWTO_STEPS, type Scale, type View, formatValue, fractionOf, isDateUnit, parseLabel, scaleOf, snap } from "../../shared/game";
import { Shown, fmt, fmtOn } from "../Dial";
import { Finale3D } from "../Finale3D";
import { SoundHint } from "../ViewSwitch";
import { useFitText } from "../fit";
import { serverNow, useGame } from "../net";
import { SWEEP_MS, type Stage, useScreenSounds } from "../reveal";
import { SCREEN_SOUNDS, play, useScreenSound } from "../sound";
import { CUTS, type Cut, LAUNCH, SKIM } from "../three/timing";
import { type Skin, SKIN_KEYS } from "../three/skins";
import { type Demo, type Round3D, type Shot, type World, FLIGHT, createWorld } from "../three/world";
import { Banner, Center, PHASE_LABEL } from "../ui";
import { FullscreenButton, GapBoard, HOWTO_AT, Howto, Kickoff, Round, ScoreChart, ScreenPage, argueAt, useGapSounds, useHowtoCues, useJoinToast, useOpening, whoOf } from "./Screen";
import "../three/screen3d.css";

// The projector in 3D (/screen3d). It shows the same game as /screen and says nothing the server doesn't send
// there. The lobby, the questions and the reveal play out in the 3D world (three/world.ts); あそびかた,
// 途中経過, free-input questions and the 表彰式 are still /screen's own panels, laid over it.
// Without WebGL, or if the graphics card gives up mid-game, the page becomes /screen.
export function Screen3DPage() {
  const [flat, setFlat] = useState(() => !canDraw3D());
  return flat ? <ScreenPage /> : <Screen3D onLost={() => setFlat(true)} />;
}

function canDraw3D(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

function Screen3D({ onLost }: { onLost: () => void }) {
  const { view, status } = useGame("role=screen");
  const sound = useScreenSound(SCREEN_SOUNDS);
  const show = useShow(view);
  // a dial round's results have their own sounds (useShow), so correct / miss / ぴったり aren't played from here
  useScreenSounds(view, view && isDialRound(view) ? "pause" : show.stage, show.live, false);
  useGapSounds(view);
  useMoveSounds(view);
  const opening = useOpening();
  // lobby → あそびかた: the flight from the cabin through the forest to the lake
  const flying = !!view && opening.stage(view) === "film";
  useEffect(() => {
    if (!flying) return;
    play("r3_opening");
    const t = setTimeout(opening.end, FLIGHT * 1000);
    return () => clearTimeout(t);
  }, [flying]);
  const [bright, turned] = useBrightness();
  const [skin, dressed] = useSkin();
  const host = useWorld(view, show, flying, bright, skin, onLost);

  return (
    <>
      <div class="world3d" ref={host} aria-hidden="true" />
      {!view ? (
        <Center>接続中…</Center>
      ) : (
        <div class={`screen screen3d${isDialRound(view) ? " in-round" : ""}${view.phase === "finale" ? " with-finale" : ""}`}>
          <Banner status={status} error={null} />
          <header class="screen-head">
            <h1 class="s3-title">{view.title}</h1>
            <Chip view={view} />
          </header>
          {view.phase === "lobby" && <Lobby view={view} />}
          {view.phase === "howto" && !flying && <Howto view={view} Demo={HowtoDemo3D} />}
          {view.phase === "kickoff" && <Kickoff view={view} />}
          {isDialRound(view) && <Words view={view} show={show} />}
          {view.question?.free && inRound(view) && <Round view={view} stage={show.stage} pittari={null} />}
          {view.phase === "finale" && view.finale && <Finale3D view={view} />}
          {view.phase === "scores" && view.secret && view.spread && <GapBoard view={view} />}
          {view.phase === "scores" && view.board && <ScoreChart view={view} board={view.board} />}
          <FullscreenButton />
          {turned > 0 && <p class="s3-bright" key={turned}>明るさ {bright} / {BRIGHTEST}</p>}
          {dressed > 0 && <p class="s3-bright" key={`k${dressed}`}>{Object.values(SKIN_KEYS).find(([k]) => k === skin)![1]}</p>}
          {!sound.ready && !sound.muted && <SoundHint />}
        </div>
      )}
    </>
  );
}

const inRound = (view: View) => (view.phase === "open" || view.phase === "closed" || view.phase === "reveal") && !!view.question;
const isDialRound = (view: View) => inRound(view) && !view.question!.free;

function Chip({ view }: { view: View }) {
  const q = view.question;
  const text =
    view.phase === "howto" ? `あそびかた ${view.howto} / ${HOWTO_STEPS}`
    : view.phase === "scores" ? (view.secret ? "途中経過" : view.final ? "最終結果" : "現在の順位")
    : view.phase === "finale" ? PHASE_LABEL.finale
    : inRound(view) ? (q!.practice ? "練習問題　点数には入りません" : `Q${view.qNo} / ${view.qCount}`)
    : "";
  return text ? <span class="s3-chip">{text}</span> : null;
}

// A bell for each table whose answer comes in, higher the more have answered, and the friends' flight to the tree and back.
const STEPS = [0, 2, 4, 7, 9, 12]; // half tones above the first
function useMoveSounds(view: View | null) {
  const was = useRef<{ phase: string; qid: string | null; answered: Set<number> } | null>(null);
  const free = useRef(0); // when the next bell may ring
  useEffect(() => {
    if (!view) return;
    const p = was.current, answered = new Set(view.tables.filter((t) => t.answered).map((t) => t.n));
    was.current = { phase: view.phase, qid: view.qid, answered };
    if (!p) return; // the page has just opened
    if (view.phase === "open" && p.phase === "open" && p.qid === view.qid) {
      const fresh = [...answered].filter((n) => !p.answered.has(n)).length;
      const rate = 2 ** (STEPS[Math.min(STEPS.length - 1, Math.floor((answered.size / view.tables.length) * STEPS.length))] / 12);
      // many at once ring one after another, and past three waiting the rest go without
      for (let i = 0, now = performance.now(); i < fresh && free.current < now + 330; i++) {
        const at = Math.max(now, free.current);
        free.current = at + 110;
        setTimeout(() => play("r3_answer", rate), at - now);
      }
    }
    if (view.phase !== p.phase && view.phase === "finale") play("r3_tree");
    if (view.phase !== p.phase && p.phase === "finale" && view.phase !== "lobby") play("r3_home");
  }, [view]);
}

// ---- the show: when answering closed and when the answer was announced, as this page saw it ----
type Show = { stage: Stage; live: boolean; closedAt: number; revealAt: number; cut: Cut };

// The long cut only for the first and the last question; the others would drag.
const cutOf = (view: View): Cut => (!view.question?.practice && (view.qNo === 1 || view.qNo === view.qCount) ? "full" : "short");

function useShow(view: View | null): Show {
  const [, redraw] = useState(0);
  const s = useRef({ phase: "", qid: null as string | null, closedAt: -Infinity, revealAt: -Infinity, cut: "short" as Cut }).current;
  if (view && (view.phase !== s.phase || view.qid !== s.qid)) {
    const same = view.qid === s.qid, now = performance.now();
    if (view.phase === "closed") s.closedAt = same && s.phase === "open" ? now : -Infinity;
    if (view.phase === "reveal") {
      const live = same && (s.phase === "open" || s.phase === "closed");
      if (same && s.phase === "open") s.closedAt = now; // the closed state never reached this page
      else if (!live) s.closedAt = -Infinity;
      s.revealAt = live ? now : -Infinity;
    }
    if (view.phase === "open") s.closedAt = s.revealAt = -Infinity;
    s.cut = cutOf(view);
    s.phase = view.phase;
    s.qid = view.qid;
  }
  const dial = !!view && isDialRound(view);
  const T = CUTS[s.cut];
  const doneAt = dial ? T.win : 2;

  // sounds on the picture's own timeline
  useEffect(() => {
    if (!dial || view!.phase !== "closed" || !isFinite(s.closedAt)) return;
    const cues: [number, () => void][] = [];
    if (view!.answers?.length) cues.push([LAUNCH, () => play("r3_fly")]);
    if (s.cut === "full") cues.push([SKIM + 0.3, () => play("r3_skim")]);
    const timers = cues.map(([t, f]) => setTimeout(f, Math.max(0, s.closedAt + t * 1000 - performance.now())));
    return () => timers.forEach(clearTimeout);
  }, [s.closedAt, view?.phase]);
  useEffect(() => {
    if (view?.phase !== "reveal" || !isFinite(s.revealAt)) return;
    const cues: [number, () => void][] = [[doneAt, () => redraw((n) => n + 1)]];
    if (dial) {
      cues.push([T.needle, () => play(s.cut === "full" ? "r3_search_full" : "r3_search_short")], [T.boom, () => play("r3_boom")], [T.back, () => redraw((n) => n + 1)]);
      const exact = view.result?.pittari;
      if (view.result?.best) cues.push([T.win, () => play(exact === undefined ? "r3_win" : exact === 1 ? "pittari_b" : "pittari_a")]);
    }
    const timers = cues.map(([t, f]) => setTimeout(f, Math.max(0, s.revealAt + t * 1000 - performance.now())));
    return () => timers.forEach(clearTimeout);
  }, [s.revealAt, view?.phase]);

  const v = (performance.now() - s.revealAt) / 1000;
  // timers may fire a hair early
  const stage: Stage = v < doneAt - 0.02 ? "pause" : "done";
  return { stage, live: isFinite(s.revealAt), closedAt: s.closedAt, revealAt: s.revealAt, cut: s.cut };
}

// ↑ and ↓ on this window brighten the picture, for a projector in a lit room; the PC remembers it.
const BRIGHTEST = 5, BRIGHT_KEY = "hacho-3d-bright";
function useBrightness(): [bright: number, turned: number] {
  const [s, set] = useState(() => ({ bright: Math.min(BRIGHTEST, Math.max(0, Math.round(Number(localStorage.getItem(BRIGHT_KEY))) || 0)), turned: 0 }));
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const by = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
      if (!by) return;
      e.preventDefault();
      set((s) => ({ bright: Math.min(BRIGHTEST, Math.max(0, s.bright + by)), turned: s.turned + 1 }));
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
  useEffect(() => { if (s.turned) localStorage.setItem(BRIGHT_KEY, String(s.bright)); }, [s]);
  return [s.bright, s.turned];
}

// Keys 2 and 5 change what stands for a table; the PC remembers it.
const SKIN_KEY = "hacho-3d-friend";
function useSkin(): [skin: Skin, dressed: number] {
  const [s, set] = useState(() => ({ skin: (localStorage.getItem(SKIN_KEY) === "robot" ? "robot" : "buddy") as Skin, dressed: 0 }));
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const pick = !e.metaKey && !e.ctrlKey && !e.altKey && SKIN_KEYS[e.key];
      if (pick) { localStorage.setItem(SKIN_KEY, pick[0]); set((s) => ({ skin: pick[0], dressed: s.dressed + 1 })); }
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
  return [s.skin, s.dressed];
}

// ---- the 3D world, kept in step with the game ----
function useWorld(view: View | null, show: Show, flying: boolean, bright: number, skin: Skin, onLost: () => void) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<World | null>(null);
  useEffect(() => {
    let w: World;
    try {
      w = createWorld(host.current!, onLost);
    } catch (e) {
      console.error(e);
      onLost();
      return;
    }
    world.current = w;
    loadFonts().then(() => world.current === w && w.redraw());
    return () => {
      world.current = null;
      w.dispose();
    };
  }, []);
  useEffect(() => world.current?.brighten(bright), [bright]);
  useEffect(() => world.current?.wear(skin), [skin]);
  // the tree grows once the answer has been seen, not in the dark before it
  const settled = view?.phase !== "reveal" || (performance.now() - show.revealAt) / 1000 >= (isDialRound(view) ? CUTS[show.cut].back : 2) - 0.02;
  useEffect(() => {
    if (!view || !world.current) return;
    const dial = isDialRound(view);
    const shot: Shot = flying ? "flight" : dial ? (view.phase as "open" | "closed" | "reveal") : inRound(view) ? "free" : view.special ? "castle" : (view.phase as "lobby" | "howto" | "kickoff" | "scores" | "finale");
    world.current.set({
      shot,
      names: view.tables.map((t) => t.n),
      here: view.tables.map((t) => t.online),
      lit: view.tables.map((t) => (view.phase === "open" ? t.answered : inRound(view) ? !!view.answers?.some((a) => a.n === t.n) : t.online)),
      grow: Math.max(0, view.played - (settled || view.question?.practice ? 0 : 1)) / Math.max(1, view.qCount),
      wins: settled ? view.wins ?? [] : (view.wins ?? []).filter((w) => w.q !== view.qid),
      questions: view.qCount,
      award: view.special ? { step: view.special.step, drumming: view.special.drumming, winner: view.special.winner ? view.tables.findIndex((t) => t.n === view.special!.winner!.n) : null } : null,
      // a drumroll for one of the 特別賞 isn't the podium's
      finale: view.phase === "finale" && view.finale ? { ...view.finale, drumming: view.finale.drumming && !view.special && !view.shima } : null,
      round: dial ? round3D(view) : view.phase === "howto" ? EXAMPLE_ROUND : null,
      demo: view.phase === "howto" ? () => demo : null,
      closedAt: show.closedAt,
      revealAt: show.revealAt,
      cut: show.cut,
      secondsLeft: view.phase === "open" ? () => (view.deadline - serverNow()) / 1000 : null,
    });
    // words with letters the font hasn't loaded yet
    if (dial) loadFonts(view.question!.left + view.question!.right + (view.result ? fmtOn(view.question!.scale, view.result.target) : "")).then((fresh) => fresh && world.current?.redraw());
  }, [view, flying, settled]);
  return host;
}

const asked = new Set<string>();
async function loadFonts(text = "正解残り時間0123456789,.") {
  const fresh = [...text].filter((c) => !asked.has(c));
  if (!fresh.length) return false;
  fresh.forEach((c) => asked.add(c));
  await Promise.all([document.fonts.load('800 80px "Shippori Mincho B1"', fresh.join("")), document.fonts.load('900 80px "Zen Maru Gothic"', "0123456789")]).catch(() => {});
  return true;
}

function round3D(view: View): Round3D {
  const q = view.question!, sc = q.scale, r = view.result;
  const index = new Map(view.tables.map((t, i) => [t.n, i]));
  return {
    key: `${view.qid}|${view.startedAt}`,
    left: endLabel(q.left),
    right: endLabel(q.right),
    marks: marksOf(q.left, sc),
    band: sc.band,
    answers: (view.answers ?? []).filter((a) => index.has(a.n)).map((a) => [index.get(a.n)!, fractionOf(sc, a.v)]),
    target: r ? fractionOf(sc, r.target) : null,
    targetText: r ? fmtOn(sc, r.target) : "",
    best: (r?.best?.ns ?? []).map((n) => index.get(n)!).filter((i) => i !== undefined),
    exact: r?.pittari !== undefined,
  };
}

// Round numbers to write around the rim, between the two ends: only where the scale is plain numbers.
function marksOf(left: string, sc: Scale): [number, string][] {
  if (sc.band || isDateUnit(sc.unit) || !parseLabel(left)) return [];
  const raw = (sc.max - sc.min) / 5, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw * 0.999)!;
  const out: [number, string][] = [];
  for (let v = Math.ceil(sc.min / step) * step; v < sc.max && out.length < 6; v += step) {
    const f = fractionOf(sc, v);
    if (f > 0.14 && f < 0.86) out.push([f, formatValue(Number(v.toPrecision(8)), sc.unit)]);
  }
  return out;
}

// ---- あそびかた, acted out on the 3D dial ----
const EX = scaleOf(HOWTO_EXAMPLE), GUESS = fractionOf(EX, HOWTO_EXAMPLE.guess), ANSWER = fractionOf(EX, HOWTO_EXAMPLE.target);
const EXAMPLE_ROUND: Round3D = { key: "howto", left: HOWTO_EXAMPLE.left, right: HOWTO_EXAMPLE.right, marks: marksOf(HOWTO_EXAMPLE.left, EX), answers: [], target: null, targetText: "", best: [], exact: false };
let demo: Demo = {}; // what the dial is doing now; the world reads it every frame

function HowtoDemo3D({ step, t }: { step: number; t: number }) {
  useHowtoCues(step, t);
  const A = HOWTO_AT, u = EX.unit, at = Math.max(0, t), part = (from: number, ms: number) => Math.min(1, Math.max(0, (t - from) / ms));
  const said = (f: number) => fmt(snap(EX, EX.min + f * (EX.max - EX.min)), u);
  if (step === 2) {
    const f = argueAt(at, GUESS);
    demo = { needle: f, text: said(f), ball: part(A.send, 700) };
  } else if (step === 3) {
    demo = { needle: GUESS, ball: 1, target: ANSWER, sweep: part(A.sweep, SWEEP_MS), label: `正解 ${fmt(HOWTO_EXAMPLE.target, u)}`, gap: part(A.gap, 500), small: "ズレ", text: t >= A.gap ? fmt(HOWTO_EXAMPLE.target - HOWTO_EXAMPLE.guess, u) : "" };
  } else if (step === 4) {
    const clock = part(A.clock, A.clockMs), left = Math.ceil(10 * (1 - clock)), over = clock >= 1;
    demo = { needle: 0.52 + 0.18 * Math.sin(Math.min(at, A.clock + A.clockMs) / 500), small: over ? "" : "残り時間", text: over ? "時間切れ！" : String(left), hurry: left <= 3 };
  } else demo = {};
  if (step !== 2) return <></>;
  return (
    <div class="howto-phone" aria-hidden="true">
      <span class="display">テーブル1</span>
      <b class={t >= A.send && t < A.send + 180 ? "press" : ""}>{t >= A.send + 180 ? "回答済み" : "この位置で回答する"}</b>
    </div>
  );
}

// ---- the words over the picture ----
function Lobby({ view }: { view: View }) {
  const toast = useJoinToast(view);
  return (
    <>
      <p class="s3-lead">テーブルのQRコードをスマホで読み取ってください</p>
      <p class="s3-count">
        参加中 <b>{view.tables.filter((t) => t.online).length}</b> / {view.tables.length} テーブル
      </p>
      {toast && (
        <p class="s3-toast" key={toast.at}>
          {toast.name} 参加！
        </p>
      )}
    </>
  );
}

function Words({ view, show }: { view: View; show: Show }) {
  const q = view.question!;
  const prompt = useFitText<HTMLHeadingElement>(q.prompt, "height");
  const v = (performance.now() - show.revealAt) / 1000;
  const T = CUTS[show.cut];
  const settled = view.phase === "reveal" && v >= T.back - 0.02;
  const asking = view.phase === "open" || settled;
  return (
    <>
      <h2 class={`s3-prompt${asking ? " on" : ""}`} ref={prompt}>{q.prompt}</h2>
      {view.phase === "open" && (
        <p class="s3-count">
          回答済み <b>{view.tables.filter((t) => t.answered).length}</b> / {view.tables.length}
        </p>
      )}
      {view.phase === "closed" && isFinite(show.closedAt) && <p class="s3-shut" key={view.qid}>締め切り</p>}
      {view.phase === "closed" && <p class="s3-count s3-after">正解は…？</p>}
      {view.phase === "reveal" && isFinite(v) && v < 1 && <div class="s3-flash" style={{ animationDelay: `${T.boom - v}s` }} />}
      {view.phase === "reveal" && show.stage === "done" && <Results view={view} all={settled} />}
    </>
  );
}

function Results({ view, all }: { view: View; all: boolean }) {
  const r = view.result!;
  const names = new Map(view.tables.map((t) => [t.n, t.name]));
  const worst = r.worst && r.best && r.worst.miss !== r.best.miss ? r.worst : null;
  const comment = useFitText<HTMLParagraphElement>(`${r.comment}|${all}`, "height");
  return (
    <div class={`s3-results${all ? " all" : ""}`}>
      {r.pittari !== undefined && <p class="s3-exact">{r.pittari === 1 ? "ぴったり！" : "EXCELLENT！"}</p>}
      <div class="s3-row">
        {r.best ? <One label="いちばん近い" ex={r.best} names={names} best /> : <p class="s3-one">回答したチームはありませんでした</p>}
        {all && worst && <One label="もう一息" ex={worst} names={names} />}
        {all && view.average != null && (
          <p class="s3-one">
            <small>みんなの平均</small>
            <b><Shown scale={view.question!.scale} v={view.average} /></b>
          </p>
        )}
      </div>
      {all && r.comment && <p class="s3-comment" ref={comment}>{r.comment}</p>}
    </div>
  );
}

function One({ label, ex, names, best }: { label: string; ex: Extreme; names: Map<number, string>; best?: boolean }) {
  const who = whoOf(ex, names);
  const fit = useFitText<HTMLElement>(who);
  return (
    <p class={`s3-one${best ? " best" : ""}`}>
      <small>{label}</small>
      <b ref={fit}>{who}</b>
      <span>ズレ {fmt(ex.miss)}点</span>
    </p>
  );
}
