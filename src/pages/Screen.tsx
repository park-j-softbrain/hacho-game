import { GiftWords } from "../GiftWords";
import { MissScale } from "../MissScale";
import { useEffect, useRef, useState } from "preact/hooks";
import { endLabel } from "../../shared/color";
import { type Board, type Extreme, HOWTO_EXAMPLE, HOWTO_STEPS, type View, gotRight, pointsFor, scaleOf, snap } from "../../shared/game";
import { GapChart } from "../GapChart";
import { Dial, Ends, Shown, dialAt, fmt, fmtOn } from "../Dial";
import { Finale } from "../Finale";
import { PITTARI_GLOW_MS, PittariScreen, PittariStamp } from "../Pittari";
import { TableBand } from "../TableBand";
import { SoundHint, ViewSwitch } from "../ViewSwitch";
import { useFitChildren, useFitText } from "../fit";
import { serverNow, useGame } from "../net";
import { SWEEP_MS, type Stage, useReveal, useScreenSounds } from "../reveal";
import { SCREEN_SOUNDS, play, useScreenSound } from "../sound";
import { Banner, Center, Countdown, Logo, PHASE_LABEL, isNight } from "../ui";
import { Mascot, type Mood } from "../Mascot";

// The projector. Shows nothing secret before the reveal: the server only sends
// the target and the other tables' needles once the round is over.
export function ScreenPage() {
  const { view, status } = useGame("role=screen");
  const sound = useScreenSound(SCREEN_SOUNDS);
  const { stage, before, live } = useReveal(view);
  useScreenSounds(view, stage, live, !view?.secret);
  useGapSounds(view);
  const opening = useOpening();
  if (!view) return <Center>接続中…</Center>;

  const round =
    (view.phase === "open" || view.phase === "closed" || view.phase === "reveal") && !!view.question;
  // the running totals; the ranking screen has its own full chart
  // While the totals are hidden until the finale, the band doesn't show.
  const tables =
    !view.secret && view.phase !== "scores" && view.phase !== "finale" && (view.played > 0 || round);
  // Until the reveal's results show, the band keeps the totals from before it.
  const intro = stage !== "done";
  const shown: View = intro ? { ...view, phase: "closed", tables: before, result: undefined } : view;
  const pittari = pittariOf(view, stage, live);
  const film = opening.stage(view);

  return (
    <div
      class={`screen${tables ? " with-tables" : ""}${view.phase === "finale" ? " with-finale" : ""}${pittari?.live && pittari.turn === 0 ? " pittari-shake" : ""}`}
    >
      <Banner status={status} error={null} />
      <header class="screen-head">
        <div class="brand">
          {isNight() ? <Mascot class="mascot-head" mood={MASCOT[view.phase].mood} /> : <Logo />}
          <h1 class="display print">{view.title}</h1>
          {isNight() && MASCOT[view.phase].say && (
            <span class="brand-say" key={view.phase}>
              {MASCOT[view.phase].say}
            </span>
          )}
        </div>
        <div class="screen-chips">
          {view.question && view.phase !== "scores" && view.phase !== "finale" && (
            view.question.practice ? (
              <span class="chip chip-q chip-practice">練習</span>
            ) : (
              <span class="chip chip-q">
                Q{view.qNo} / {view.qCount}
              </span>
            )
          )}
          {view.phase === "howto" && (
            <span class="chip chip-q">
              あそびかた {view.howto} / {HOWTO_STEPS}
            </span>
          )}
          {view.phase !== "lobby" && view.phase !== "howto" && view.phase !== "kickoff" && (
            <span class="chip chip-phase">
              {view.phase === "scores"
                ? view.secret
                  ? "途中経過"
                  : view.final
                    ? "最終結果"
                    : "現在の順位"
                : PHASE_LABEL[view.phase]}
            </span>
          )}
        </div>
      </header>
      {view.phase === "lobby" && isNight() && <div class="lobby-bg" aria-hidden="true" />}
      {view.phase === "lobby" && <Lobby view={view} />}
      {view.phase === "howto" && film !== "film" && <Howto view={view} />}
      {film !== "off" && <Opening fading={film === "fade"} onEnd={opening.end} />}
      {view.phase === "kickoff" && <Kickoff view={view} />}
      {round && <Round view={view} stage={stage} pittari={pittari} />}
      {view.phase === "finale" && view.finale && <Finale view={view} />}
      {view.finale?.gift && <GiftWords key={view.finale.gift.rank} rank={view.finale.gift.rank} text={view.finale.gift.text} />}
      {view.phase === "scores" && view.secret && view.spread && <GapBoard view={view} />}
      {view.phase === "scores" && view.board && (
        <ScoreChart view={view} board={view.board} />
      )}
      {tables && <TableBand view={shown} />}
      {pittari?.live && <PittariScreen key={view.qid} turn={pittari.turn} who={pittari.who} />}
      <FullscreenButton />
      {!view.secret && <ViewSwitch />}
      {!sound.ready && !sound.muted && <SoundHint />}
    </div>
  );
}

// A table that joins gets 「テーブルn 参加！」 at the bottom for a moment; the next one replaces it.
const JOIN_TOAST_MS = 1200;

// What the mascot in the header does in each phase.
const MASCOT: Record<View["phase"], { mood: Mood; say?: string }> = {
  lobby: { mood: "normal" },
  howto: { mood: "normal", say: "あそびかたを説明するね" },
  kickoff: { mood: "happy", say: "いよいよ本番！" },
  open: { mood: "normal", say: "みんなで相談してね" },
  closed: { mood: "think", say: "正解は…？" },
  reveal: { mood: "happy", say: "正解はこちら！" },
  scores: { mood: "happy" },
  finale: { mood: "happy" },
};

// The opening film (public/opening/opening.mp4, made in scripts/opening): when the host starts あそびかた from
// the lobby, the camera flies from the lobby's own picture (lobby.jpg is its first frame) through the snowy
// forest to a cabin's door, and あそびかた 1 comes up as the film fades out of the light. The film is silent;
// its sound is the "opening" sound effect, so it goes wherever the projector's sounds go (and ducks the BGM).
// Only on the 聖夜 theme, and only on a live change from the lobby: reopening the page on あそびかた skips it.
const FILM_URL = "/opening/opening.mp4";
const FILM_FALLBACK_MS = 10_000; // the film is 7.6 s; if it stalls, move on
const FILM_FADE_MS = 900; // as in .opening.fading
type FilmStage = "off" | "film" | "fade";

// The lobby fetches the film ahead, so it starts at once and in step with its sound.
let filmBlob: Promise<string> | null = null;
export function preloadFilm() {
  filmBlob ??= fetch(FILM_URL)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
    .then((b) => URL.createObjectURL(b))
    .catch(() => FILM_URL);
}

export function useOpening() {
  const last = useRef<{ phase?: View["phase"]; stage: FilmStage }>({ stage: "off" });
  const [, redraw] = useState(0);
  const set = (stage: FilmStage) => {
    if (last.current.stage === stage) return;
    last.current.stage = stage;
    redraw((n) => n + 1);
    if (stage === "fade") setTimeout(() => set("off"), FILM_FADE_MS);
  };
  return {
    // decided while drawing, so あそびかた never shows for a frame before the film covers it
    stage(view: View): FilmStage {
      const l = last.current;
      if (l.phase !== undefined && l.phase !== view.phase) {
        if (l.phase === "lobby" && view.phase === "howto" && view.howto === 1 && isNight()) l.stage = "film";
        else if (view.phase !== "howto") l.stage = "off";
      }
      // the host went on past slide 1 during the film
      if (l.stage === "film" && view.phase === "howto" && (view.howto ?? 1) > 1) {
        l.stage = "fade";
        setTimeout(() => set("off"), FILM_FADE_MS);
      }
      l.phase = view.phase;
      return l.stage;
    },
    end: () => {
      if (last.current.stage === "film") set("fade");
    },
  };
}

export function Opening({ fading, onEnd }: { fading: boolean; onEnd: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let started = false;
    let gone = false;
    const v = ref.current!;
    const fail = () => {
      if (!started) play("howto_start"); // no film: あそびかた comes up with its usual sound
      onEnd();
    };
    v.onplaying = () => {
      if (started) return;
      started = true;
      play("opening");
    };
    (filmBlob ?? Promise.resolve(FILM_URL)).then((src) => {
      if (gone) return;
      v.src = src;
      v.play().catch(fail);
    });
    const t = setTimeout(fail, FILM_FALLBACK_MS);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, []);
  return (
    <div class={`opening${fading ? " fading" : ""}`} aria-hidden="true">
      <video ref={ref} muted playsInline poster="/opening/lobby.jpg" onEnded={onEnd} onError={() => onEnd()} />
    </div>
  );
}

function Lobby({ view }: { view: View }) {
  useEffect(() => {
    if (isNight()) preloadFilm();
  }, []);
  const joined = view.tables.filter((t) => t.online).length;
  const fit = useFitChildren<HTMLDivElement>(view.tables.map((t) => t.name).join("|"));
  const toast = useJoinToast(view);
  return (
    <div class="screen-lobby" ref={fit}>
      {toast && (
        <p class="join-toast display" key={toast.at}>
          {toast.name} 参加！
        </p>
      )}
      {isNight() && <Mascot class="mascot-lobby" say="メリークリスマス！" />}
      <p class="screen-lead display print">
        テーブルのQRコードをスマホで読み取って参加してください
      </p>
      <p class="screen-sub">
        参加中 <b class="display">{joined}</b> / {view.tables.length} テーブル
      </p>
      <div class="table-grid">
        {view.tables.map((t) => (
          <div class={`table-chip${t.online ? " on" : ""}`}>
            <span class="table-chip-no">{t.n}</span>
            <span class="table-chip-name">{t.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function useJoinToast(view: View): { name: string; at: number } | null {
  const [toast, setToast] = useState<{ name: string; at: number } | null>(null);
  const was = useRef<Set<number> | null>(null);
  const online = view.tables.filter((t) => t.online).map((t) => t.n);
  useEffect(() => {
    const before = was.current;
    was.current = new Set(online);
    if (!before) return; // those already here when the page opened
    const fresh = view.tables.filter((t) => t.online && !before.has(t.n));
    if (fresh.length === 0) return;
    setToast({ name: fresh[fresh.length - 1].name, at: Date.now() });
  }, [online.join()]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), JOIN_TOAST_MS);
    return () => clearTimeout(t);
  }, [toast?.at]);
  return toast;
}

type Pittari = { turn: 0 | 1; live: boolean; who: string; miss: string };

// The ぴったり celebration for this reveal, once its results are showing.
export function pittariOf(view: View, stage: Stage, live: boolean): Pittari | null {
  const r = view.result;
  if (view.phase !== "reveal" || stage !== "done" || !r || r.pittari === undefined || !r.best || view.question?.free) return null;
  const names = new Map(view.tables.map((t) => [t.n, t.name]));
  return { turn: r.pittari, live, who: whoOf(r.best, names), miss: fmt(r.best.miss) };
}

export function whoOf(ex: Extreme, names: Map<number, string>): string {
  return ex.ns.length > 3 ? `${ex.ns.length}チーム` : ex.ns.map((n) => names.get(n) ?? `テーブル${n}`).join("・");
}

export function Round({ view, stage, pittari }: { view: View; stage: Stage; pittari: Pittari | null }) {
  const q = view.question!;
  const intro = stage !== "done";
  const result = view.result;
  const markers =
    view.phase === "open"
      ? undefined
      : (view.answers ?? []).map((a) => ({
          ...a,
          best: !intro && result?.ranks[a.n] === 1,
        }));
  const long =
    q.prompt.length > 32
      ? " prompt-xlong"
      : q.prompt.length > 14
        ? " prompt-long"
        : "";
  const prompt = useFitText<HTMLHeadingElement>(q.prompt, "height");
  const side = useFitChildren<HTMLElement>(`${view.phase}|${stage}|${view.qid}`);
  const entering = useQuestionEntrance(view);
  return (
    <div
      class={`screen-round${pittari ? ` pittari${pittari.live ? " live" : ""}` : ""}${entering ? " q-enter" : ""}`}
      style={pittari ? { "--pittari-delay": `${PITTARI_GLOW_MS[pittari.turn]}ms` } : undefined}
    >
      {entering && (
        <p class="q-intro display" aria-hidden="true">
          {q.practice ? "練習" : `Q${view.qNo}`}
        </p>
      )}
      <div class="screen-main">
        <span class="chip chip-small">お題</span>
        <h2 class={`screen-prompt display print${long}`} ref={prompt}>{q.prompt}</h2>
        {q.free ? (
          <FreeBoard view={view} intro={intro} />
        ) : (
          <div class="dial-box">
            <Dial
              scale={q.scale}
              drawIn={entering}
              target={stage === "pause" ? undefined : result?.target}
              sweep={stage === "sweep"}
              markers={markers}
              label={`ダイヤル。${endLabel(q.left)}から${endLabel(q.right)}`}
            />
            <Ends left={q.left} right={q.right} />
            {pittari && <PittariStamp {...pittari} />}
          </div>
        )}
      </div>
      <aside class="screen-side" ref={side}>
        {view.question!.practice && view.phase === "open" && <PracticeBanner />}
        {view.phase === "open" && <Answering view={view} />}
        {(view.phase === "closed" || (view.phase === "reveal" && intro)) && (
          <div class="card card-dots side-card">
            <p class="screen-big display print">締め切り！</p>
            <p class="screen-sub">正解は…？</p>
          </div>
        )}
        {view.phase === "reveal" && !intro && result && (q.free ? <FreeResult view={view} /> : <Result view={view} />)}
        {view.question!.practice && view.phase === "reveal" && !intro && <PracticeBanner after />}
        {view.phase !== "open" && !intro && view.average != null && (
          <div class="average-pill">
            <span>みんなの平均</span>
            <Average view={view} />
          </div>
        )}
      </aside>
    </div>
  );
}

// A question just put up: its number fills the screen, shrinks away to the top left, then the question
// slams in, the dial draws itself and the side panel slides in (style.css .q-enter). Only when the page
// sees the question open; one opened earlier (the page reloaded mid-question) just shows.
const ENTRANCE_WINDOW_MS = 2000;

function useQuestionEntrance(view: View): boolean {
  // a question played again opens with a new start time, so it enters again
  const key = `${view.qid}|${view.startedAt}`;
  const seen = useRef<{ key: string; enter: boolean }>({ key: "", enter: false });
  if (view.phase === "open" && seen.current.key !== key) {
    seen.current = { key, enter: serverNow() - view.startedAt < ENTRANCE_WINDOW_MS };
  }
  return view.phase === "open" && seen.current.key === key && seen.current.enter;
}

function PracticeBanner({ after }: { after?: boolean }) {
  return (
    <p class="practice-banner">
      {after ? "練習なので、" : "練習問題　"}
      <b>点数には入りません</b>
    </p>
  );
}

// あそびかた: four slides on one fixed example question, stepped through from the admin page.
const HOWTO_TITLES = ["お題が出ます", "テーブルで相談して、針を回す", "ズレが少ないほど勝ち", "おぼえておくこと"];

// The slides come and go like cards: the old one leaves to the left, the new one comes in from the right
// (CARD_OUT_MS, then the in animation in style.css). On slides 2–4 the example dial then acts out the
// card (HowtoDemo). Opening on slide 1 draws the dial and drops the question in.
const CARD_OUT_MS = 300;
const DEMO_AFTER_MS = 550; // the new card has landed

// Demo is what acts the slides out: this page's dial, or the 3D screen's.
export function Howto({ view, Demo = HowtoDemo }: { view: View; Demo?: typeof HowtoDemo }) {
  const step = view.howto ?? 1;
  // the slide on show: it trails `step` while the old card leaves
  const [card, setCard] = useState(step);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (step === card) return;
    setLeaving(true);
    const t = setTimeout(() => {
      setCard(step);
      setLeaving(false);
    }, CARD_OUT_MS);
    return () => clearTimeout(t);
  }, [step]);
  const ex = HOWTO_EXAMPLE;
  const t = useElapsed(card, 9000);
  const side = useFitChildren<HTMLElement>(`howto|${card}|${view.practiceNext}`);
  return (
    <div class="screen-round howto howto-enter">
      <div class="screen-main">
        <span class="chip chip-small">お題</span>
        <h2 class="screen-prompt display print">{ex.prompt}</h2>
        <div class={`dial-box${card === 1 ? " howto-ends" : ""}`}>
          <Demo step={card} t={leaving ? 0 : t - DEMO_AFTER_MS} />
          <Ends left={card === 1 ? `左のはし ${ex.left}` : ex.left} right={card === 1 ? `${ex.right} 右のはし` : ex.right} />
        </div>
      </div>
      <aside class="screen-side" ref={side}>
        <div class={`card card-dots side-card howto-card ${leaving ? "howto-out" : "howto-in"}`} key={card}>
          <p class="howto-title display">
            <span class="howto-num">{card}</span>
            {HOWTO_TITLES[card - 1]}
          </p>
          <HowtoBody step={card} t={leaving ? 0 : t - DEMO_AFTER_MS} />
        </div>
        <div class="howto-dots" aria-hidden="true">
          {Array.from({ length: HOWTO_STEPS }, (_, i) => (
            <i class={i + 1 === card ? "on" : ""} />
          ))}
        </div>
        {card === HOWTO_STEPS && (
          <p class="practice-banner">
            {view.practiceNext ? (
              <>
                次は<b>練習問題</b>。点数には入りません
              </>
            ) : (
              <>
                次は<b>本番</b>です
              </>
            )}
          </p>
        )}
      </aside>
    </div>
  );
}

// Milliseconds since `key` last changed, re-rendering every frame until `until`.
function useElapsed(key: unknown, until: number): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    let raf = 0;
    const tick = () => {
      const e = performance.now() - t0;
      setT(e);
      if (e < until) raf = requestAnimationFrame(tick);
    };
    setT(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key]);
  return t;
}

// Plays each sound once when the timeline passes its time; starts over when `key` changes.
function useCues(key: unknown, t: number, cues: [number, () => void][]) {
  const done = useRef<{ key: unknown; n: number }>({ key, n: 0 });
  if (done.current.key !== key) done.current = { key, n: 0 };
  useEffect(() => {
    const d = done.current;
    while (d.n < cues.length && t >= cues[d.n][0]) cues[d.n++][1]();
  });
}

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

// Slide 2: the needle wanders as if a table were arguing, settles on the example answer, and the phone sends it.
// Each leg: [from, to] as fractions of the dial, and how long it takes.
const ARGUE: [number, number, number][] = [
  [0.5, 0.24, 700],
  [0.24, 0.86, 900],
  [0.86, 0.6, 650],
  [0.6, 0.78, 600],
  [0.78, 0.68, 450],
];
const ARGUE_PAUSE = 180;
const SETTLE_MS = 350;
// Slide 3: when the 正解 line starts its sweep (SWEEP_MS long), the gap fills, the points count up
const S3_SWEEP = 300;
const S3_GAP = S3_SWEEP + SWEEP_MS + 300;
const S3_COUNT = S3_GAP + 700;
const S3_COUNT_MS = 900;
// Slide 4: a ten-second clock run in four seconds, then 時間切れ and the rules lit in turn
const S4_CLOCK = 200;
const S4_CLOCK_MS = 4000;
const S4_ROW_MS = 900;

export function argueAt(t: number, guess: number): number {
  let at = 0;
  for (const [a, b, ms] of ARGUE) {
    if (t < at + ms) return a + (b - a) * ease(Math.max(0, t - at) / ms);
    at += ms + ARGUE_PAUSE;
    if (t < at) return b;
  }
  const last = ARGUE[ARGUE.length - 1][1];
  return last + (guess - last) * ease(Math.min(1, Math.max(0, t - at) / SETTLE_MS));
}
const ARGUE_END = ARGUE.reduce((a, [, , ms]) => a + ms + ARGUE_PAUSE, 0) + SETTLE_MS;
const S2_SEND = ARGUE_END + 300;
export const HOWTO_AT = { send: S2_SEND, sweep: S3_SWEEP, gap: S3_GAP, count: S3_COUNT, clock: S4_CLOCK, clockMs: S4_CLOCK_MS };

export function useHowtoCues(step: number, t: number) {
  useCues(step, t, step === 2 ? [[S2_SEND, () => play("submit")]] : step === 3 ? [[S3_SWEEP, () => play("needle_sweep")], [S3_COUNT + S3_COUNT_MS, () => play("howto_points")]] : step === 4 ? [
    [S4_CLOCK + 0.7 * S4_CLOCK_MS, () => play("tick")],
    [S4_CLOCK + 0.8 * S4_CLOCK_MS, () => play("tick")],
    [S4_CLOCK + 0.9 * S4_CLOCK_MS, () => play("tick")],
    [S4_CLOCK + S4_CLOCK_MS, () => play("time_up")],
  ] : []);
}

function HowtoDemo({ step, t }: { step: number; t: number }) {
  const ex = HOWTO_EXAMPLE;
  const sc = scaleOf(ex);
  const frac = (v: number) => (v - sc.min) / (sc.max - sc.min);
  const val = (f: number) => sc.min + f * (sc.max - sc.min);
  useHowtoCues(step, t);
  const dial = (props: Partial<Parameters<typeof Dial>[0]>) => (
    <Dial scale={sc} label="あそびかたの例のダイヤル" drawIn={step === 1} {...props} />
  );
  if (step === 1) return dial({});
  if (step === 2) {
    const v = snap(sc, val(argueAt(Math.max(0, t), frac(ex.guess))));
    const sent = t >= S2_SEND;
    return (
      <>
        {dial({ value: v })}
        <b class="howto-readout display">{fmt(v, sc.unit)}</b>
        <div class="howto-phone" aria-hidden="true">
          <span class="display">テーブル1</span>
          <b class={t >= S2_SEND && t < S2_SEND + 180 ? "press" : ""}>この位置で回答する</b>
        </div>
        {sent && <span class="howto-sent display">回答済み</span>}
      </>
    );
  }
  if (step === 3) {
    const sweeping = t >= S3_SWEEP;
    const gap = t >= S3_GAP;
    const miss = Math.abs(ex.target - ex.guess);
    const [tx, ty] = dialAt(sc, ex.target, 103);
    const [gx, gy] = dialAt(sc, (ex.target + ex.guess) / 2, 70);
    return dial({
      value: ex.guess,
      target: sweeping ? ex.target : undefined,
      sweep: sweeping && t < S3_SWEEP + SWEEP_MS,
      gap: gap ? [ex.guess, ex.target] : null,
      children: (
        <>
          {t >= S3_SWEEP + SWEEP_MS && (
            <text class="howto-label howto-label-target" x={tx} y={ty}>
              正解 {fmt(ex.target, sc.unit)}
            </text>
          )}
          {gap && (
            <text class="howto-label howto-label-gap" x={gx} y={gy}>
              ズレ {fmt(miss, sc.unit)}
            </text>
          )}
        </>
      ),
    });
  }
  // step 4
  const clock = Math.min(1, Math.max(0, t - S4_CLOCK) / S4_CLOCK_MS);
  const over = clock >= 1;
  const wander = (u: number) => 0.52 + 0.18 * Math.sin(u / 500);
  const v = snap(sc, val(wander(over ? S4_CLOCK + S4_CLOCK_MS : Math.max(0, t))));
  const left = Math.ceil(10 * (1 - clock));
  return (
    <>
      {dial({ value: v })}
      <div class={`howto-clock${left <= 3 ? " low" : ""}`} aria-hidden="true">
        <span>
          残り <b class="display">{left}</b>秒
        </span>
        <i>
          <b style={{ width: `${100 * (1 - clock)}%` }} />
        </i>
      </div>
      {over && (
        <p class="howto-timeup display">
          時間切れ！<small>この位置が回答になります</small>
        </p>
      )}
    </>
  );
}

function HowtoBody({ step, t }: { step: number; t: number }) {
  const ex = HOWTO_EXAMPLE;
  const u = scaleOf(ex).unit;
  switch (step) {
    case 1:
      return (
        <p class="screen-comment">
          答えは、左のはしと右のはしのあいだのどこか。この例なら {fmt(0, u)}〜{fmt(5000, u)} のどこかです。
        </p>
      );
    case 2:
      return (
        <p class="screen-comment">
          スマホは1テーブルに1台。みんなで相談して針を合わせ、「この位置で回答する」を押します。時間内なら何度でも直せます。
        </p>
      );
    case 3: {
      const full = pointsFor(ex, ex.guess);
      const f = Math.min(1, Math.max(0, t - S3_COUNT) / S3_COUNT_MS);
      return (
        <>
          <p class="screen-comment">
            正解 {fmt(ex.target, u)} に、{fmt(ex.guess, u)} と答えたら
          </p>
          <MissScale top={100} right="100点" list={[{ n: 4, miss: 48, far: true }, { n: 7, miss: 92, far: true }, { n: 1, miss: full * f, text: `${(full * f).toFixed(1)}点`, yay: true, pop: f >= 1 }]}>
            ズレるほど遠くなる →
          </MissScale>
          <p class={`screen-comment howto-small${t >= S3_COUNT ? " shown" : " waiting"}`}>
            ズレ {fmt(ex.target - ex.guess, u)} ÷ はばの {fmt(5000, u)} × {ex.worth}点 ＝ {full.toFixed(1)}点
          </p>
          <p class="screen-comment howto-goal">合計が<b>0点</b>に近いチームが優勝！</p>
        </>
      );
    }
    default: {
      // after 時間切れ each rule lights in turn; the last stays lit
      const since = t - S4_CLOCK - S4_CLOCK_MS;
      const lit = since < 0 ? -1 : Math.min(2, Math.floor(since / S4_ROW_MS));
      const rules: [string, string][] = [
        ["時間切れ", "最後の針の位置が回答になります"],
        ["針を動かさなかった", "いちばん大きいズレになります"],
        ["文字で答える問題", "正解すると、合計から点が引かれます"],
      ];
      return (
        <dl class="howto-rules">
          {rules.map(([dt, dd], i) => (
            <div class={i === lit ? "lit" : ""}>
              <dt>{dt}</dt>
              <dd>{dd}</dd>
            </div>
          ))}
        </dl>
      );
    }
  }
}

// Between the practice question and Q1: from here on, points count.
// 「ここから本番！」 stamps on a letter at a time; then the screen shakes and rays turn behind it (style.css).
export function Kickoff({ view }: { view: View }) {
  const letters = [..."ここから本番！"];
  return (
    <div class="screen-lobby kickoff" style={{ "--letters": letters.length }}>
      <div class="kickoff-rays" aria-hidden="true" />
      <p class="kickoff-title display print" aria-label="ここから本番！">
        {letters.map((c, i) => (
          <span aria-hidden="true" style={{ "--i": i }}>
            {c}
          </span>
        ))}
      </p>
      <p class="screen-sub">合計のズレが<b class="less">少ない</b>チームの勝ち！</p>
      <span class="chip chip-pink kickoff-count">全{view.qCount}問</span>
    </div>
  );
}

function Average({ view }: { view: View }) {
  const fit = useFitText<HTMLElement>(`${view.qid}|${view.average}`);
  return (
    <b class="display" ref={fit}>
      <Shown scale={view.question!.scale} v={view.average!} />
    </b>
  );
}

// Tables that have sent line up in the order they sent; the rest wait below in table order.
function Answering({ view }: { view: View }) {
  const sent = view.tables
    .filter((t) => t.answered)
    .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.n - b.n);
  const waiting = view.tables.filter((t) => !t.answered);
  return (
    <>
      <Countdown startedAt={view.startedAt} deadline={view.deadline} large />
      <p class="screen-sub">
        回答済み <b class="display">{sent.length}</b> / {view.tables.length}
      </p>
      {sent.length > 0 && (
        <div class="arrival-lane">
          {sent.map((t) => (
            <div class={`arrival${t.order === 1 ? " first" : ""}`} key={t.n}>
              <em>{t.order ? `${t.order}着` : ""}</em>
              <span class="answered-chip on">{t.n}</span>
            </div>
          ))}
        </div>
      )}
      {waiting.length > 0 && (
        <div class="answered-grid waiting">
          {waiting.map((t) => (
            <span class="answered-chip" key={t.n}>
              {t.n}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

function Result({ view }: { view: View }) {
  const result = view.result!;
  const names = new Map(view.tables.map((t) => [t.n, t.name]));
  // One table, or every table on the same miss: the closest is also the farthest, so show it once.
  const worst = result.worst && result.best && result.worst.miss !== result.best.miss ? result.worst : null;
  const target = useFitText<HTMLParagraphElement>(`${view.qid}|${result.target}`);
  return (
    <>
      <div class="card card-dots side-card target-card">
        <span class="chip chip-pink">正解</span>
        {view.question!.scale.band ? (
          <p class="screen-target screen-target-color display" ref={target}>
            <span class="color-chip color-chip-big" style={{ background: fmtOn(view.question!.scale, result.target) }} aria-hidden="true" />
            {fmtOn(view.question!.scale, result.target)}
          </p>
        ) : (
          <p class="screen-target display" ref={target}>{fmt(result.target, view.question!.scale.unit)}</p>
        )}
        {result.comment && <p class="screen-comment">{result.comment}</p>}
      </div>
      <div class="card winners extremes">
        {result.best ? (
          <>
            <Extremity label="いちばん近い" ex={result.best} names={names} best />
            {worst && <Extremity label="もう一息" ex={worst} names={names} />}
          </>
        ) : (
          <p class="screen-sub">回答したチームはありませんでした</p>
        )}
      </div>
    </>
  );
}

// A free-input question, where the dial would be: while answering, a note; once
// closed, every table's answer; after the reveal, the right ones lit up.
function FreeBoard({ view, intro }: { view: View; intro: boolean }) {
  const texts = new Map((view.answers ?? []).filter((a) => a.text).map((a) => [a.n, a.text!]));
  const judged = view.phase === "reveal" && !intro && view.result;
  const fit = useFitChildren<HTMLDivElement>(`${view.phase}|${intro}|${[...texts.values()].join("|")}`);
  if (view.phase === "open") {
    return (
      <div class="free-box">
        <p class="free-note display print">スマホに答えを入力してください</p>
      </div>
    );
  }
  return (
    <div class="free-box" ref={fit}>
      <div class="table-grid free-grid">
        {view.tables
          .filter((t) => texts.has(t.n))
          .map((t) => {
            const right = judged && gotRight(view.result, t.n);
            return (
              <div class={`table-chip on free-chip${judged ? (right ? " right" : " wrong") : ""}`}>
                <span class="table-chip-no">{t.n}</span>
                <span class="table-chip-name">{texts.get(t.n)}</span>
              </div>
            );
          })}
      </div>
      {texts.size === 0 && <p class="free-note">回答したチームはありませんでした</p>}
    </div>
  );
}

function FreeResult({ view }: { view: View }) {
  const result = view.result!;
  const right = view.tables.filter((t) => gotRight(result, t.n));
  const worth = right.length ? -(result.points[right[0].n] ?? 0) : 0;
  // the first word big; any other accepted words on a line of their own
  const [shown, ...also] = (result.answer ?? "").split(/[/／]/).map((x) => x.trim()).filter(Boolean);
  const target = useFitText<HTMLParagraphElement>(`${view.qid}|${shown}`);
  const who = right.length > 3 ? `${right.length}チーム` : right.map((t) => t.name).join("・");
  const fit = useFitText<HTMLSpanElement>(who);
  return (
    <>
      <div class="card card-dots side-card target-card">
        <span class="chip chip-pink">正解</span>
        <p class="screen-target display" ref={target}>{shown}</p>
        {also.length > 0 && <p class="screen-comment">{also.join("・")} も正解</p>}
        {result.comment && <p class="screen-comment">{result.comment}</p>}
      </div>
      <div class="card winners extremes">
        {right.length ? (
          <div class="extreme extreme-best">
            <span class="extreme-label">正解</span>
            <span class="extreme-names" ref={fit}>{who}</span>
            <span class="extreme-miss">
              合計から <b class="display">{fmt(worth)}</b>点ひきます
            </span>
          </div>
        ) : (
          <p class="screen-sub">正解したチームはありませんでした</p>
        )}
      </div>
    </>
  );
}

// One end of this question's results: the table(s) and their miss.
function Extremity({ label, ex, names, best }: { label: string; ex: Extreme; names: Map<number, string>; best?: boolean }) {
  const who = whoOf(ex, names);
  const fit = useFitText<HTMLSpanElement>(who);
  return (
    <div class={`extreme${best ? " extreme-best" : ""}`}>
      <span class="extreme-label">{label}</span>
      <span class="extreme-names" ref={fit}>{who}</span>
      <span class="extreme-miss">
        ズレ <b class="display">{fmt(ex.miss)}</b>点
      </span>
    </div>
  );
}

// While the totals are hidden: how far the tables are behind the top, without who is where. Anonymous dots
// on a line and only the top band named, so nobody can read off who is 1st. Each phone marks its own band.
// Sounds play only when the screen comes up while this page is open (the admin's 途中経過を表示).
export function GapBoard({ view }: { view: View }) {
  const sp = view.spread!;
  const top = sp.bands[0];
  return (
    <div class="scoreboard gapboard">
      <div class="scoreboard-head">
        <h2 class="display print">途中経過</h2>
        <div class="legend">
          <span>だれがどこかは、ないしょ。トップからどれだけ離れているかだけ見せます</span>
        </div>
      </div>
      <GapChart
        spread={sp}
        band={0}
        bin={3.2}
        label={
          top && (
            <>
              トップから<b>{fmt(top.hi)}</b>点以内に<b>{top.n}</b>チーム
            </>
          )
        }
      />
      <div class="gapboard-foot">
        <span class="left">
          {sp.left > 0 && sp.per > 0 && (
            <>
              残り<b>{sp.left}</b>問。1問で最大<b>{sp.per}</b>点の差がつきます
            </>
          )}
        </span>
        <span>
          トップといちばん後ろの差<b>{fmt(sp.span)}</b>点
        </span>
      </div>
    </div>
  );
}

// gap_show, made on GapChart's timeline (axis, dots, roll into the band), starts with the chart: when the
// projector turns to 途中経過 while this page is open (the admin's 途中経過を表示), not when it opens on it.
export function useGapSounds(view: View | null) {
  const was = useRef<string | null>(null);
  const on = !!view && view.phase === "scores" && view.secret && !!view.spread;
  const now = view ? (on ? "gap" : view.phase) : null;
  useEffect(() => {
    const before = was.current;
    was.current = now;
    if (!on || before === null || before === "gap") return;
    play("gap_show");
  }, [now]);
}

// The ranking as a table of numbers: each question's miss (the latest in pink),
// the total, and how far each table moved since the last question.
export function ScoreChart({ view, board }: { view: View; board: Board }) {
  const rows = new Map(board.rows.map((r) => [r.n, r]));
  const tables = [...view.tables].sort((a, b) => a.rank - b.rank || a.n - b.n);
  const columns = tables.length > 12 ? 2 : 1;
  const perColumn = Math.ceil(tables.length / columns);
  const qNos = board.qNos;
  const last = qNos.length - 1;
  const fit = useFitChildren<HTMLDivElement>(`${view.final}|${qNos.join()}|${tables.map((t) => t.name).join("|")}`);

  return (
    <div class="scoreboard" ref={fit}>
      <div class="scoreboard-head">
        <h2 class="display print">
          {view.final ? "最終結果" : "合計のズレ"}
          <small class="board-note">少ないほど上位</small>
        </h2>
        <div class="legend">
          <span>数字は各問題のズレ</span>
          {board.lastQNo && (
            <span>
              <i class="swatch swatch-last" aria-hidden="true" />
              最新の問題（Q{board.lastQNo}）
            </span>
          )}
        </div>
      </div>
      <div
        class="chart"
        role="table"
        aria-label={`合計のズレ。${tables.map((t) => `${t.rank}位 ${t.name} ${fmt(t.score)}点`).join("、")}`}
        style={{ "--columns": columns, "--rows": perColumn, "--qs": Math.max(1, qNos.length) }}
      >
        {Array.from({ length: columns }, (_, c) => (
          <div class="chart-column">
            <div class="chart-head" aria-hidden="true">
              <span class="pts-row">
                {qNos.map((q, i) => (
                  <span class={`pts-q${i === last ? " pts-q-last" : ""}`}>Q{q}</span>
                ))}
              </span>
              <span class="chart-head-total">合計</span>
            </div>
            <div class="chart-rows">
              {tables.slice(c * perColumn, (c + 1) * perColumn).map((t) => {
                const r = rows.get(t.n);
                const pts = r?.pts ?? [];
                const move = r?.prevRank != null ? r.prevRank - t.rank : null;
                return (
                  <div class="chart-row">
                    <span class={`rank-badge${t.rank === 1 ? " rank-1" : ""}`}>
                      {t.rank}
                    </span>
                    <span class="chart-name">{t.name}</span>
                    <span class="pts-row">
                      {pts.map((p, i) => (
                        <Pts v={p} last={i === last} />
                      ))}
                    </span>
                    <span class="chart-total display">
                      {fmt(t.score)}
                      <small>点</small>
                    </span>
                    <span class={`move${move ? (move > 0 ? " move-up" : " move-down") : ""}`}>
                      {move == null
                        ? ""
                        : move > 0
                          ? `▲${move}`
                          : move < 0
                            ? `▼${-move}`
                            : "―"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FullscreenButton() {
  const [hidden, setHidden] = useState(false);
  if (hidden || !document.fullscreenEnabled) return null;
  return (
    <button
      class="fullscreen secondary"
      onClick={() => {
        document.documentElement.requestFullscreen().catch(() => {});
        setHidden(true);
      }}
    >
      全画面
    </button>
  );
}

// One question's miss in the score chart, shrunk to its cell when the number is long.
function Pts({ v, last }: { v: number; last: boolean }) {
  const fit = useFitText<HTMLSpanElement>(v);
  return (
    <span class={`pts${last ? " pts-last" : ""}`} ref={fit}>
      {fmt(v)}
    </span>
  );
}
