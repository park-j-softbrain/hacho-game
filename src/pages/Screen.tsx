import { useEffect, useRef, useState } from "preact/hooks";
import { endLabel } from "../../shared/color";
import { type Board, type Extreme, GROUP_NAMES, HOWTO_EXAMPLE, groupOrder, HOWTO_STEPS, type View, pointsFor, scaleOf, snap } from "../../shared/game";
import { Dial, Ends, Shown, dialAt, fmt, fmtOn } from "../Dial";
import { Finale } from "../Finale";
import { PITTARI_GLOW_MS, PittariScreen, PittariStamp } from "../Pittari";
import { ScoreBand } from "../ScoreBand";
import { TableBand } from "../TableBand";
import { SoundHint, ViewSwitch, useScoreView } from "../ViewSwitch";
import { useFitChildren, useFitText } from "../fit";
import { serverNow, useGame } from "../net";
import { SWEEP_MS, type Stage, useReveal, useScreenSounds } from "../reveal";
import { SCREEN_SOUNDS, play, useScreenSound } from "../sound";
import { Banner, Center, Countdown, Logo, PHASE_LABEL } from "../ui";

// The projector. Shows nothing secret before the reveal: the server only sends
// the target and the other tables' needles once the round is over.
export function ScreenPage() {
  const { view, status } = useGame("role=screen");
  const [mode, setMode] = useScoreView();
  const sound = useScreenSound(SCREEN_SOUNDS);
  const { stage, before, live } = useReveal(view);
  useScreenSounds(view, stage, live, mode === "tables" && !view?.secret);
  if (!view) return <Center>接続中…</Center>;

  const round =
    (view.phase === "open" || view.phase === "closed" || view.phase === "reveal") && !!view.question;
  // the running totals; the ranking screen has its own full chart
  // While the totals are hidden until the finale, neither band shows.
  const totals =
    !view.secret && view.phase !== "scores" && view.phase !== "finale" && (view.played > 0 || (mode === "tables" && round));
  const band = totals && mode === "band";
  const tables = totals && mode === "tables";
  // Until the reveal's results show, the bands keep the totals from before it.
  const intro = stage !== "done";
  const shown: View = intro ? { ...view, phase: "closed", tables: before, result: undefined } : view;
  const pittari = pittariOf(view, stage, live);

  return (
    <div
      class={`screen${band ? " with-band" : ""}${tables ? " with-tables" : ""}${view.phase === "finale" ? " with-finale" : ""}${pittari?.live && pittari.turn === 0 ? " pittari-shake" : ""}`}
    >
      <Banner status={status} error={null} />
      <header class="screen-head">
        <div class="brand">
          <Logo />
          <h1 class="display print">{view.title}</h1>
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
      {view.phase === "lobby" && <Lobby view={view} />}
      {view.phase === "howto" && <Howto view={view} />}
      {view.phase === "kickoff" && <Kickoff view={view} />}
      {round && <Round view={view} stage={stage} pittari={pittari} />}
      {view.phase === "finale" && view.finale && <Finale view={view} />}
      {view.phase === "scores" && view.secret && <GroupBoard view={view} />}
      {view.phase === "scores" && view.board && (
        <ScoreChart view={view} board={view.board} />
      )}
      {band && <ScoreBand tables={shown.tables} />}
      {tables && <TableBand view={shown} />}
      {pittari?.live && <PittariScreen key={view.qid} turn={pittari.turn} who={pittari.who} />}
      <FullscreenButton />
      {!view.secret && <ViewSwitch mode={mode} onChange={setMode} />}
      {!sound.ready && !sound.muted && <SoundHint />}
    </div>
  );
}

// A table that joins gets 「テーブルn 参加！」 at the bottom for a moment; the next one replaces it.
const JOIN_TOAST_MS = 1200;

function Lobby({ view }: { view: View }) {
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

function useJoinToast(view: View): { name: string; at: number } | null {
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
function pittariOf(view: View, stage: Stage, live: boolean): Pittari | null {
  const r = view.result;
  if (view.phase !== "reveal" || stage !== "done" || !r || r.pittari === undefined || !r.best || view.question?.free) return null;
  const names = new Map(view.tables.map((t) => [t.n, t.name]));
  return { turn: r.pittari, live, who: whoOf(r.best, names), miss: fmt(r.best.miss) };
}

function whoOf(ex: Extreme, names: Map<number, string>): string {
  return ex.ns.length > 3 ? `${ex.ns.length}チーム` : ex.ns.map((n) => names.get(n) ?? `テーブル${n}`).join("・");
}

function Round({ view, stage, pittari }: { view: View; stage: Stage; pittari: Pittari | null }) {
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
const HOWTO_TITLES = ["お題が出ます", "テーブルで相談して、針を回す", "正解とのズレが点数", "おぼえておくこと"];

// The slides come and go like cards: the old one leaves to the left, the new one comes in from the right
// (CARD_OUT_MS, then the in animation in style.css). On slides 2–4 the example dial then acts out the
// card (HowtoDemo). Opening on slide 1 draws the dial and drops the question in.
const CARD_OUT_MS = 300;
const DEMO_AFTER_MS = 550; // the new card has landed

function Howto({ view }: { view: View }) {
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
          <HowtoDemo step={card} t={leaving ? 0 : t - DEMO_AFTER_MS} />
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

function argueAt(t: number, guess: number): number {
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

function HowtoDemo({ step, t }: { step: number; t: number }) {
  const ex = HOWTO_EXAMPLE;
  const sc = scaleOf(ex);
  const frac = (v: number) => (v - sc.min) / (sc.max - sc.min);
  const val = (f: number) => sc.min + f * (sc.max - sc.min);
  useCues(step, t, step === 2 ? [[S2_SEND, () => play("submit")]] : step === 3 ? [[S3_SWEEP, () => play("needle_sweep")], [S3_COUNT + S3_COUNT_MS, () => play("howto_points")]] : step === 4 ? [
    [S4_CLOCK + 0.7 * S4_CLOCK_MS, () => play("tick")],
    [S4_CLOCK + 0.8 * S4_CLOCK_MS, () => play("tick")],
    [S4_CLOCK + 0.9 * S4_CLOCK_MS, () => play("tick")],
    [S4_CLOCK + S4_CLOCK_MS, () => play("time_up")],
  ] : []);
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
          <p class={`howto-points display print${f >= 1 ? " counted" : ""}`}>
            {(full * f).toFixed(1)}
            <small>点</small>
          </p>
          <p class={`screen-comment howto-small${t >= S3_COUNT ? " shown" : " waiting"}`}>
            ズレ {fmt(ex.target - ex.guess, u)} ÷ はばの {fmt(5000, u)} × {ex.worth}点
          </p>
          <p class="screen-comment">合計がいちばん少ないチームが優勝！</p>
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
function Kickoff({ view }: { view: View }) {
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
      <p class="screen-sub">ここからの点数が合計に入ります。合計がいちばん少ないチームが優勝</p>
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
            {worst && <Extremity label="おしかった賞" ex={worst} names={names} />}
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
            const right = judged && (view.result!.points[t.n] ?? 0) < 0;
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
  const right = view.tables.filter((t) => (result.points[t.n] ?? 0) < 0);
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

// While the totals are hidden: the tables in three groups by total, by table
// number inside each group, so nobody can read off who is 1st.
// The groups come out one at a time, lowest first, as the admin presses on (view.groupsShown). Each one
// that comes out while this page is open fills the screen with its name, then the name settles into its
// row and the tables fly in from the right. 首位争い gets a timpani roll before its name and a gold glow.
// Rows not out yet keep their place, hidden, so the board doesn't move as they come.
const GROUP_LEAD_MS = 1000; // 首位争い: the timpani roll before the name (group_top opens with it)
const GROUP_BIG_MS = 1500; // the name filling the screen
const GROUP_CHIP_MS = 110; // between one table flying in and the next

type GroupAnim = { g: number; stage: "lead" | "big" | "in" };

function GroupBoard({ view }: { view: View }) {
  const many = view.tables.length > 30;
  const fit = useFitChildren<HTMLDivElement>(view.tables.map((t) => `${t.group}${t.name}`).join("|"));
  const order = groupOrder(view.tables.map((t) => t.group));
  const shown = Math.min(view.groupsShown ?? order.length, order.length);
  const anim = useGroupAnim(order, shown);
  return (
    <>
      <div class="scoreboard groupboard" ref={fit}>
        <div class="scoreboard-head">
          <h2 class="display print">いまのグループ</h2>
          <div class="legend">
            <span>合計のズレが近いチームどうしで分けています（グループの中はテーブル番号順）。順位は最後の結果発表で</span>
          </div>
        </div>
        {GROUP_NAMES.map((name, g) => {
          const tables = view.tables.filter((t) => t.group === g);
          if (tables.length === 0) return null;
          const out = order.indexOf(g) < shown && !(anim?.g === g && anim.stage !== "in");
          const entering = anim?.g === g && anim.stage === "in";
          return (
            <div
              class={`group-row group-${g}${many ? " many" : ""}${out ? "" : " group-hidden"}${entering ? " group-entering" : ""}`}
            >
              <span class="group-name display">{name}</span>
              <div class="group-chips">
                {tables.map((t, i) => (
                  <span class="table-chip on" style={entering ? { animationDelay: `${300 + i * GROUP_CHIP_MS}ms` } : undefined}>
                    <span class="table-chip-no">{t.n}</span>
                    <span class="table-chip-name">{t.name}</span>
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {/* outside the board, so its fit doesn't measure the overlay */}
      {anim && anim.stage !== "in" && (
        <div class={`group-big${anim.g === 0 ? " group-big-top" : ""}`} aria-hidden="true">
          {anim.stage === "big" && (
            <div>
              <b class="display">{GROUP_NAMES[anim.g]}</b>
              <small>{view.tables.filter((t) => t.group === anim.g).length}チーム</small>
            </div>
          )}
        </div>
      )}
    </>
  );
}

// Which group is coming out right now and how far along it is. A group that was already out when the page
// opened shows at rest; so does every group but the last when several come out at once.
function useGroupAnim(order: number[], shown: number): GroupAnim | null {
  const [anim, setAnim] = useState<GroupAnim | null>(null);
  const was = useRef<number | null>(null);
  useEffect(() => {
    const before = was.current;
    was.current = shown;
    // opened on the first group: that is the admin's 途中経過を表示, so it plays too
    const fresh = before === null ? shown === 1 : shown > before;
    if (!fresh || shown === 0) {
      if (before !== null && shown < before) setAnim(null);
      return;
    }
    const g = order[shown - 1];
    const lead = g === 0 ? GROUP_LEAD_MS : 0;
    play(g === 0 ? "group_top" : "group_in");
    const timers: number[] = [];
    const at = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
    setAnim({ g, stage: lead ? "lead" : "big" });
    if (lead) at(lead, () => setAnim({ g, stage: "big" }));
    at(lead + GROUP_BIG_MS, () => setAnim({ g, stage: "in" }));
    // long enough for a row of 40 tables to land
    at(lead + GROUP_BIG_MS + 300 + 40 * GROUP_CHIP_MS + 600, () => setAnim(null));
    return () => timers.forEach(clearTimeout);
  }, [shown]);
  return anim;
}

// The ranking as a table of numbers: each question's miss (the latest in pink),
// the total, and how far each table moved since the last question.
function ScoreChart({ view, board }: { view: View; board: Board }) {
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

function FullscreenButton() {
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
