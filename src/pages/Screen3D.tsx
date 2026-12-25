import { filmsOf, itemOf } from "../three/gift";
import { giftSide } from "../GiftWords";
import { useEffect, useRef, useState } from "preact/hooks";
import { endLabel } from "../../shared/color";
import { type Extreme, HOWTO_EXAMPLE, HOWTO_STEPS, type Scale, type View, formatValue, fractionOf, gotRight, isDateUnit, parseLabel, scaleOf, snap } from "../../shared/game";
import { Shown, fmt, fmtOn } from "../Dial";
import { Finale3D } from "../Finale3D";
import { MissScale, sample, scaleTop } from "../MissScale";
import { SoundHint } from "../ViewSwitch";
import { tickStep } from "../GapChart";
import { useFitText } from "../fit";
import { noteOf, quizReactions, reactions, useMoveSounds } from "../moves3d";
import { serverNow, useGame } from "../net";
import { SWEEP_MS, type Stage, cutOf, isLast, useScreenSounds } from "../reveal";
import { SCREEN_SOUNDS, play, setMood, useScreenSound } from "../sound";
import { CALL, CALL_LOOKS, CUTS, type Cut, FREE, FLY, LAST_CARD, LAUNCH, SKIM, flyGap } from "../three/timing";
import { type Skin, SKIN_KEYS } from "../three/skins";
import { type Demo, type Gaps3D, type Round3D, type Shot, type World, type WorldState, FLIGHT, createWorld } from "../three/world";
import { Banner, Center, PHASE_LABEL } from "../ui";
import { FullscreenButton, HOWTO_AT, Howto, Kickoff, ScoreChart, ScreenPage, argueAt, useGapSounds, useHowtoCues, useJoinToast, useOpening, whoOf } from "./Screen";
import "../three/screen3d.css";

// The projector in 3D (/screen3d). It shows the same game as /screen and says nothing the server doesn't send
// there. The lobby, the questions and the reveal play out in the 3D world (three/world.ts); あそびかた,
// the named ranking and the 表彰式 are still /screen's own panels, laid over it.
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
  useMoveSounds(view, isDialRound);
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
  const called = useNameCalls(view);
  const host = useWorld(view, show, flying, bright, skin, called, onLost);

  return (
    <>
      <div class="world3d" ref={host} aria-hidden="true" />
      {!view ? (
        <Center>接続中…</Center>
      ) : (
        <div class={`screen screen3d${inRound(view) || gapsOn(view) ? " in-round" : ""}${view.phase === "finale" ? " with-finale" : ""}${view.credits ? " with-ending" : ""}`}>
          <Banner status={status} error={null} />
          <header class="screen-head">
            <h1 class="s3-title">{view.title}</h1>
            <Chip view={view} />
          </header>
          {view.phase === "lobby" && <Lobby view={view} called={!!called} />}
          {view.phase === "howto" && !flying && <Howto view={view} Demo={HowtoDemo3D} />}
          {view.phase === "kickoff" && <Kickoff view={view} />}
          {view.phase === "open" && isLast(view) && serverNow() - (view.startedAt ?? 0) < 1500 + LAST_CARD * 1000 && <p class="s3-last" key={`last${view.startedAt}`}><span>最終問題</span></p>}
          {isDialRound(view) && <Words view={view} show={show} />}
          {view.question?.free && inRound(view) && <FreeWords view={view} show={show} />}
          {view.phase === "finale" && view.finale && <Finale3D view={view} />}
          {gapsOn(view) && <GapWords view={view} />}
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

// A thin gold ornament over and under the question, on a soft veil that keeps its words clear of the sky. The one under it
// is short, to stand between the numbers on the dial's rim, and gives way to a number in the middle (foot).
function Frame({ on, foot = true }: { on: boolean; foot?: boolean }) {
  const line = (long: boolean) => (
    <svg viewBox="0 0 1000 24" aria-hidden="true">
      {long && <path d="M40 12H455M545 12H960" stroke="url(#s3-gold)" stroke-width="1.6" fill="none" />}
      <path d="M452 12q14-10 26 0q-12 10-26 0zM548 12q-14-10-26 0q12 10 26 0z" fill="none" stroke="#ffd777" stroke-width="1.6" />
      <path d="M500 2l3.4 6.6L510 12l-6.6 3.4L500 22l-3.4-6.6L490 12l6.600-3.400z" fill="#ffe9a8" />
    </svg>
  );
  return (
    <div class={`s3-frame${on ? " on" : ""}`} aria-hidden="true">
      <svg class="s3-defs" width="0" height="0"><linearGradient id="s3-gold" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="960" y2="0"><stop offset="0" stop-color="#ffd777" stop-opacity="0" /><stop offset=".3" stop-color="#ffd777" /><stop offset=".7" stop-color="#ffd777" /><stop offset="1" stop-color="#ffd777" stop-opacity="0" /></linearGradient></svg>
      {line(true)}{foot && line(false)}
    </div>
  );
}

const inRound = (view: View) => (view.phase === "open" || view.phase === "closed" || view.phase === "reveal") && !!view.question;
const gapsOn = (view: View) => view.phase === "scores" && view.secret && !!view.spread;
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

// ---- the show: when answering closed and when the answer was announced, as this page saw it ----
type Show = { stage: Stage; live: boolean; closedAt: number; revealAt: number; cut: Cut };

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
  const doneAt = dial ? T.win : FREE.done;

  // the music goes muffled as answering closes and comes back with the 正解 (music.ts)
  useEffect(() => {
    if (view?.phase === "closed") setMood("under");
    else if (view && !(view.phase === "reveal" && isFinite(s.revealAt))) setMood("open");
  }, [view?.phase, view?.qid, s.revealAt]);

  // sounds on the picture's own timeline
  useEffect(() => {
    if (!dial || view!.phase !== "closed" || !isFinite(s.closedAt)) return;
    const cues: [number, () => void][] = [];
    // each friend's own take-off and landing, however many there are
    const n = view!.answers?.length ?? 0;
    for (let k = 0; k < n; k++) { const t = LAUNCH + k * flyGap(n), step = noteOf(k, n); cues.push([t, () => play("r3_go", 0.9 + 0.3 * (k / n))], [t + FLY, () => play("r3_land", step)]); }
    if (s.cut === "full") cues.push([SKIM + 0.3, () => play("r3_skim")]);
    const timers = cues.map(([t, f]) => setTimeout(f, Math.max(0, s.closedAt + t * 1000 - performance.now())));
    return () => timers.forEach(clearTimeout);
  }, [s.closedAt, view?.phase]);
  useEffect(() => {
    if (view?.phase !== "reveal" || !isFinite(s.revealAt)) return;
    const cues: [number, () => void][] = [[doneAt, () => redraw((n) => n + 1)]];
    if (dial) {
      cues.push([Math.max(0, T.needle - 0.2), () => setMood("under")], [T.dark, () => setMood("silent")], [T.boom, () => setMood("open")]);
      cues.push([T.needle, () => play(s.cut === "full" ? "r3_search_full" : "r3_search_short")], [T.boom, () => play("r3_boom")], [T.back, () => redraw((n) => n + 1)]);
      const exact = view.result?.pittari;
      cues.push(...reactions(view, T.win, T.back));
      if (view.result?.best) cues.push([T.win, () => play(exact === undefined ? "r3_win" : exact === 1 ? "pittari_b" : "pittari_a")]);
    }
    else {
      cues.push([0, () => setMood("under")], [FREE.done, () => setMood("open")]);
      cues.push([FREE.back, () => redraw((n) => n + 1)], ...quizReactions(view));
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

// The present for the 賞品 on show. The 島耕作特別賞's is drawn by its manga (Shima.tsx).
function giftOn(view: View): WorldState["gift"] {
  const g = view.finale?.gift;
  if (g) return { key: `${g.rank}`, look: g.rank as 1 | 2 | 3, item: itemOf(g.text), films: 0, x: giftSide(g.rank) * 0.63, y: 0.33, size: 0.94 }; // beside the step they stand on
  return view.special?.intro ? { key: "special", look: "special", item: itemOf(view.special.prize), films: filmsOf(view.special.prize), x: 0, y: 0.4, size: 1.04 } : null;
}

// ---- the 3D world, kept in step with the game ----
function useWorld(view: View | null, show: Show, flying: boolean, bright: number, skin: Skin, called: Called | null, onLost: () => void) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<World | null>(null), seenBefore = useRef(false);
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
    loadFonts().then(() => world.current === w && w.redraw(true));
    return () => {
      world.current = null;
      w.dispose();
    };
  }, []);
  useEffect(() => world.current?.brighten(bright), [bright]);
  useEffect(() => world.current?.wear(skin), [skin]);
  // the tree grows once the answer has been seen, not in the dark before it
  const settled = view?.phase !== "reveal" || (performance.now() - show.revealAt) / 1000 >= (isDialRound(view) ? CUTS[show.cut].back : FREE.back) - 0.02;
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
      award: view.special ? { step: view.special.step, drumming: view.special.drumming, winner: view.special.winner ? view.tables.findIndex((t) => t.n === view.special!.winner!.n) : null, duel: view.special.duel?.map((d) => view.tables.findIndex((t) => t.n === d.n)) ?? null } : null,
      gift: giftOn(view),
      // a drumroll for one of the 特別賞 isn't the podium's
      finale: view.phase === "finale" && view.finale ? { ...view.finale, drumming: view.finale.drumming && !view.special && !view.shima } : null,
      ending: view.credits ? { at: performance.now() - (serverNow() - view.credits.at) } : null,
      round: dial ? round3D(view) : view.phase === "howto" ? EXAMPLE_ROUND : null,
      demo: view.phase === "howto" ? () => demo : null,
      closedAt: show.closedAt,
      revealAt: show.revealAt,
      cut: show.cut,
      gaps: gapsOn(view) ? gaps3D(view.spread!, seenBefore.current) : null,
      quiz: view.question?.free && inRound(view) ? { key: `${view.qid}`, phase: view.phase as "open" | "closed" | "reveal", right: view.phase === "reveal" ? view.tables.flatMap((t, i) => (gotRight(view.result, t.n) ? [i] : [])) : [] } : null,
      called,
      titles: view.phase === "lobby" ? view.tables.map((t) => (t.named ? t.name : "")) : [],
      last: inRound(view) && isLast(view),
      secondsLeft: view.phase === "open" ? () => (view.deadline - serverNow()) / 1000 : null,
    });
    seenBefore.current = true;
    // words with letters the font hasn't loaded yet
    if (dial) loadFonts(view.question!.left + view.question!.right + (view.result ? fmtOn(view.question!.scale, view.result.target) : "")).then((fresh) => fresh && world.current?.redraw(false));
  }, [view, flying, settled, called]);
  const said = view?.phase === "lobby" ? view.tables.map((t) => t.name).join("") : "";
  useEffect(() => { if (said) loadFonts(said).then((fresh) => fresh && world.current?.redraw(false)); }, [said]);
  useEffect(() => { if (called) loadFonts(called.name + "テーブル").then((fresh) => fresh && world.current?.redraw(false)); }, [called]);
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
// In the lobby each table that sends a team name (or another one) is called up in turn, for less time while others wait.
type Called = NonNullable<WorldState["called"]>;
function useNameCalls(view: View | null): Called | null {
  const [called, setCalled] = useState<Called | null>(null);
  const names = useRef<Map<number, string> | null>(null), queue = useRef<{ n: number; name: string }[]>([]);
  const turn = useRef(Math.floor(Math.random() * CALL_LOOKS)); // never the same way twice running
  const lobby = view?.phase === "lobby";
  useEffect(() => {
    if (!view) return;
    const was = names.current; names.current = new Map(view.tables.map((t) => [t.n, t.named ? t.name : ""]));
    if (!lobby) { queue.current = []; setCalled(null); return; }
    if (!was) return; // named before the page opened
    for (const t of view.tables) {
      if (was.get(t.n) === (t.named ? t.name : "")) continue;
      queue.current = queue.current.filter((q) => q.n !== t.n);
      if (was.has(t.n) && t.named) queue.current.push({ n: t.n, name: t.name });
    }
    if (!called) next();
  }, [view]);
  const next = () => {
    const q = queue.current.shift();
    setCalled(q ? { ...q, at: performance.now(), stay: queue.current.length ? CALL.brief : CALL.stay, look: turn.current++ % CALL_LOOKS } : null);
  };
  useEffect(() => {
    if (!called) return;
    play((["r3_name", "r3_name_b", "r3_name_c", "r3_name_d", "r3_name_e"] as const)[called.look]);
    const t = setTimeout(next, (CALL.up + called.stay + CALL.back) * 1000);
    return () => clearTimeout(t);
  }, [called]);
  return called;
}

function Lobby({ view, called }: { view: View; called: boolean }) {
  const toast = useJoinToast(view);
  return (
    <>
      <p class="s3-lead">テーブルのQRコードをスマホで読み取ってください</p>
      <p class="s3-count">
        参加中 <b>{view.tables.filter((t) => t.online).length}</b> / {view.tables.length} テーブル<span class="s3-named">チーム名 <b>{view.tables.filter((t) => t.named).length}</b> / {view.tables.length}</span>
      </p>
      {toast && !called && (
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
      <Frame on={asking} foot={!marksOf(q.left, q.scale).some(([f]) => Math.abs(f - 0.5) < 0.095)} />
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

// A free question: what the tables wrote stands in the dial, over the friends; then the 正解 above it.
function FreeWords({ view, show }: { view: View; show: Show }) {
  const q = view.question!, r = view.phase === "reveal" && show.stage === "done" ? view.result : undefined;
  const prompt = useFitText<HTMLHeadingElement>(q.prompt, "height");
  const said = new Map<string, number[]>();
  for (const a of view.answers ?? []) if (a.text) said.set(a.text, [...(said.get(a.text) ?? []), a.n]);
  const right = r ? view.tables.filter((t) => gotRight(r, t.n)) : [], worth = right.length ? -(r!.points[right[0].n] ?? 0) : 0, ok = new Set(right.map((t) => t.n));
  const list = [...said].sort((a, b) => (r ? Number(ok.has(b[1][0])) - Number(ok.has(a[1][0])) : 0) || b[1].length - a[1].length);
  const [answer, ...also] = (r?.answer ?? "").split(/[/／]/).map((x) => x.trim()).filter(Boolean);
  const texts = useFitText<HTMLDivElement>(`${view.phase}|${!!r}|${list.map(([t, n]) => t + n).join()}`, "height"), big = useFitText<HTMLParagraphElement>(`${answer}|${!!r}`);
  return (
    <>
      <Frame on />
      <h2 class="s3-prompt on" ref={prompt}>{q.prompt}</h2>
      {view.phase === "open" && (
        <p class="s3-count">
          スマホに答えを入力　回答済み <b>{view.tables.filter((t) => t.answered).length}</b> / {view.tables.length}
        </p>
      )}
      {view.phase === "closed" && isFinite(show.closedAt) && <p class="s3-shut" key={view.qid}>締め切り</p>}
      {view.phase !== "open" && (
        <div class={`s3-free${r ? " judged" : ""}`} key={r ? "judged" : "said"}>
          {r ? (
            <>
              <p class="s3-answer" ref={big}><small>正解</small>{answer}</p>
              <p class="s3-who">
                {right.length === 0 ? "正解したチームはありませんでした" : right.length > 3 ? `${right.length}チームが正解！` : `${right.map((t) => t.name).join("・")} が正解！`}
                {worth > 0 && !q.practice && <b> 合計から−{fmt(worth)}点</b>}
              </p>
              {(also.length > 0 || r.comment) && <p class="s3-why">{[also.length ? `${also.join("・")} も正解` : "", r.comment].filter(Boolean).join("　")}</p>}
            </>
          ) : <p class="s3-who">みんなの答え</p>}
          <div class="s3-texts" ref={texts}>
            {list.map(([text, ns]) => <span class={r ? (ok.has(ns[0]) ? "right" : "wrong") : ""} key={text}><b>{text}</b><small>{ns.join("・")}</small></span>)}
            {list.length === 0 && <span class="wrong">回答したチームはありませんでした</span>}
          </div>
        </div>
      )}
    </>
  );
}

// 途中経過 without the names: 0 the top, 1 the last. The first band crows, the last despairs, the one before it worries.
function gaps3D(sp: NonNullable<View["spread"]>, live: boolean): Gaps3D {
  const top = Math.max(sp.span, 1e-9), last = sp.bands.length - 1, f = (g: number) => Math.min(1, g / top);
  const step = tickStep(sp.span, sp.width), ticks: [number, string][] = [];
  if (sp.span > 0) for (let g = 0; g <= sp.span + 1e-9; g += step) ticks.push([f(g), g ? `+${Math.round(g * 10) / 10}` : "トップ"]);
  let i = 0;
  const list = sp.bands.flatMap((b, k) => Array.from({ length: b.n }, () => ({ f: f(sp.gaps[i++]), mood: k === 0 ? "boast" as const : k === last ? "gloom" as const : k === last - 1 && last > 2 ? "missed" as const : "listen" as const })));
  return { live, list, band: Math.min(1, f(sp.bands[0]?.hi ?? 0)), ticks };
}
function GapWords({ view }: { view: View }) {
  const sp = view.spread!, top = sp.bands[0];
  return (
    <div class="s3-gaps">
      <h2>途中経過</h2>
      <p class="s3-gaps-way"><b>◀ 左にいるほど、ズレが少なくて強い</b></p>
      {top && <p class="s3-gaps-top">トップから<b>{fmt(top.hi)}</b>点以内に<b>{top.n}</b>チーム！</p>}
      <p>
        トップといちばん後ろの差 <b>{fmt(sp.span)}</b>点
        {sp.left > 0 && sp.per > 0 && <>　残り <b>{sp.left}</b>問、1問で最大 <b>{sp.per}</b>点の差がつきます</>}
      </p>
      <small>だれがどこかは、ないしょです</small>
    </div>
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
        {r.best ? <One label="ズレがいちばん少ない！" ex={r.best} names={names} best /> : <p class="s3-one">回答したチームはありませんでした</p>}
        {!all && r.best && !view.question!.free && <Ruler3D view={view} />}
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

// the closest table at 0点 and some of the others behind it
function Ruler3D({ view }: { view: View }) {
  const r = view.result!, list = sample(r.points, Object.keys(r.ranks).map(Number)), last = list.length - 1;
  return (
    <MissScale top={scaleTop(r.worst?.miss)} list={list.map((x, i) => (i === 0 || i === last ? { ...x, text: `${fmt(x.miss)}点` } : x))}>
      ズレるほど遠くなる →
    </MissScale>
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
