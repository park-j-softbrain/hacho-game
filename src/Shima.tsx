import { useEffect, useRef, useState } from "preact/hooks";
import type { AwardView } from "../shared/game";
import { type ArtKey, useArt } from "./art";
import { useFitText } from "./fit";
import { leadsIn } from "./GiftWords";
import { MangaFight } from "./MangaFight";
import { DUEL } from "./three/timing";
import { type Sfx, play, startLoop, stopLoop } from "./sound";
import "./shima.css";

// The 島耕作特別賞, after 2位 and before 1位, as a black-and-white 劇画 page: the title panel slams in
// with speed lines, the question and its 正解 in two panels, a rumbling drumroll until the admin stops it,
// then the panel where he calls the winning table up, and a 「ババーン！」 panel with its name.
// Two pictures, prepared in public/shima or picked by the admin (src/art.ts): the title's (16:9, him on the right, the left empty)
// and the call-up's (3:4, him at the lower left). Both are just him on white: the panels' frames, speed
// lines, lettering and balloons are drawn here, so there is one set of effects. Without a picture the panel
// plays with its words only.

type Scene = "title" | "question" | "drum" | "win";
const sceneOf = (step: number): Scene => (step <= 1 ? "title" : step === 2 ? "question" : "win");
const SOUND: Record<Exclude<Scene, "drum">, Sfx> = { title: "shima_title", question: "shima_answer", win: "shima_call" };
const TIE_AT = 1.2; // seconds of 「島耕作特別賞は……」 before the equally close tables come in
const WIN_SECOND = 3.4; // seconds from the call-up panel to the 「ババーン！」 one

// confetti in the 「ババーン！」 panel: [left %, delay s, duration s, turn deg, tone]
const BITS = Array.from({ length: 28 }, (_, i) => [(i * 37) % 100, (i % 7) * 0.35, 2.6 + (i % 5) * 0.5, (i * 53) % 360, i % 3] as const);

export function Shima({ aw, from }: { aw: AwardView; from: number }) {
  const seen = useRef(from);
  const timers = useRef<number[]>([]);
  const [scene, setScene] = useState<Scene>(aw.step >= 3 && aw.drumming ? "drum" : sceneOf(aw.step));
  const [beat, setBeat] = useState(1); // win: 0 the call-up panel, 1 with the 「ババーン！」 panel too
  const [won, setWon] = useState<number | null>(null); // the fight's last blow is being struck, for this table
  const [boom, setBoom] = useState(false);
  const [tied, setTied] = useState(aw.step >= 3); // the fight has begun, a moment into the drumroll
  const [live, setLive] = useState(false); // this scene plays its show (not at rest)

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      stopLoop();
    },
    [],
  );

  useEffect(() => {
    const before = seen.current;
    seen.current = aw.step;
    const run = (s: Scene) => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      setScene(s);
      setLive(true);
      if (s === "drum") {
        setWon(null);
        setBoom(false);
        setTied(false);
        startLoop("shima_roll");
        const at = (sec: number, f: () => void) => timers.current.push(window.setTimeout(f, sec * 1000));
        if (aw.duel) {
          at(TIE_AT, () => setTied(true));
          at(TIE_AT + 0.15, () => play("shima_answer"));
          at(TIE_AT + DUEL.bell - 0.1, () => play("r3_bell"));
          for (let i = 0; i < 120; i++) at(TIE_AT + DUEL.bell + 0.2 + i * DUEL.bout, () => play("r3_scuffle", [1, 1.06, 0.95, 1.1][i % 4]));
        }
        return;
      }
      stopLoop(0.03);
      play(SOUND[s]);
      if (s === "win") {
        setBeat(0);
        timers.current.push(
          window.setTimeout(() => {
            setBeat(1);
            play("shima_baban");
          }, WIN_SECOND * 1000),
        );
      }
    };
    if (aw.step >= 3 && aw.drumming) {
      if (scene !== "drum" || before < 3) run("drum");
      return;
    }
    if (aw.step >= 3 && scene === "drum") {
      if (!aw.duel || !aw.winner) return run("win");
      timers.current.forEach(clearTimeout);
      stopLoop(0.03);
      play("r3_blow");
      setTied(true);
      setWon(aw.winner.n);
      timers.current = [window.setTimeout(() => setBoom(true), DUEL.boom * 1000), window.setTimeout(() => run("win"), DUEL.end * 1000)];
      return;
    }
    if (aw.step <= before) {
      setScene(sceneOf(aw.step));
      setBeat(1);
      setLive(false);
      return;
    }
    run(sceneOf(aw.step));
  }, [aw.step, aw.drumming]);

  const w = aw.winner;
  return (
    <div class={`sh${live ? " live" : ""}`} aria-live="polite">
      <i class="sh-lines" aria-hidden="true" />
      {scene === "title" && (
        <div class="sh-stage" key="title">
          <div class="sh-panel sh-wide sh-in">
            <i class="sh-lines sh-lines-left" aria-hidden="true" />
            <Art k="shima-title" />
            <p class="sh-sfx sh-gogo" aria-hidden="true">ゴゴゴゴ</p>
            <div class="sh-titlebox">
              <small>その前に――</small>島耕作特別賞
            </div>
            {!aw.intro && <p class="sh-sfx sh-don" aria-hidden="true">ドンッ!!</p>}
            <p class="sh-note">この1問だけで、いちばん近かったチームに</p>
            {aw.intro && <GiftPanel aw={aw} />}
          </div>
        </div>
      )}
      {scene === "question" && (
        <div class="sh-stage sh-qa" key="question">
          <div class="sh-box sh-q">
            <span class="sh-chip">島耕作特別賞の問題</span>
            <Prompt text={aw.prompt} />
          </div>
          <div class="sh-box sh-a">
            <i class="sh-lines" aria-hidden="true" />
            <span>正解</span>
            <Answer text={aw.target} />
          </div>
        </div>
      )}
      {scene === "drum" && (
        <div class="sh-stage" key="drum">
          <p class="sh-sfx sh-rumble" aria-hidden="true">ゴゴゴゴゴ</p>
          {aw.duel && tied ? <Duel duel={aw.duel} won={won} boom={boom} /> : <p class="sh-drum">島耕作特別賞は……</p>}
        </div>
      )}
      {scene === "win" && w && (
        <div class="sh-stage sh-win" key="win">
          <div class="sh-panel sh-tall sh-in">
            <Art k="shima-call" />
            <div class="sh-bal sh-bal1">
              <span>今すぐ特別賞を<br />受け取りに来てくれ</span>
            </div>
            <div class="sh-bal sh-bal2">
              <span>
                <b style={{ fontSize: `${Math.min(5.2, 22 / short(w).length)}cqw` }}>{short(w)}</b>
                <br />だ
              </span>
            </div>
          </div>
          {beat > 0 && (
            <div class="sh-panel sh-tall sh-in2 sh-baban-panel">
              <i class="sh-lines" aria-hidden="true" />
              {BITS.map(([x, d, t, r, c]) => (
                <i class={`sh-bit c${c}`} style={{ left: `${x}%`, animationDelay: `${d}s`, animationDuration: `${t}s`, rotate: `${r}deg` }} aria-hidden="true" />
              ))}
              <p class="sh-sfx sh-baban" aria-hidden="true">ババーン！</p>
              <div class="sh-oval">
                <small>受賞は……</small>
                <Name name={`${w.name}！`} />
                {aw.duel?.[0].sent && aw.duel[0].sent !== aw.duel[1].sent && <p class="sh-why">回答がいちばん早い {aw.duel[0].sent}<small>（2番目は {aw.duel[1].sent}）</small></p>}
              </div>
              {aw.prize && <Prize text={aw.prize} cls="sh-prize-win" />}
              <p class="sh-miss">ズレ {w.miss}{aw.duel && `・${aw.duel.length}チーム同点`}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Several tables equally close: who they are, and their fight
function Duel({ duel, won, boom }: { duel: NonNullable<AwardView["duel"]>; won: number | null; boom: boolean }) {
  const all = [...duel].sort((a, b) => a.n - b.n);
  return (
    <div class="sh-duel">
      <MangaFight list={all} won={won} boom={boom} />
      <p class="sh-drum" key={boom ? "boom" : "tie"}>{boom ? "決着！！" : `${all.length}チームが同点！！`}</p>
      {!boom && <p class="sh-rule">先に回答したチームの勝ちだ</p>}
    </div>
  );
}

// The table as the call-up balloon can hold it: a long name gives way to its number (the next panel has it
// in full).
const short = (w: { n: number; name: string }) => (w.name.length <= 8 ? w.name : `テーブル${w.n}`);

// The admin's picture for this panel, laid over the panel's white: multiply lets the panel's own lines show
// through the picture's white background.
function Art({ k }: { k: ArtKey }) {
  const url = useArt(k);
  return url ? <img class="sh-art" src={url} alt="" /> : null;
}

function Prompt({ text }: { text: string }) {
  const fit = useFitText<HTMLParagraphElement>(text, "height");
  return (
    <p class="sh-prompt" ref={fit}>
      {text}
    </p>
  );
}

// on one line, however long: 2008年, a date, a number in the millions
function Answer({ text }: { text: string }) {
  const fit = useFitText<HTMLElement>(text, "width", 0.15);
  return <b ref={fit}>{text}</b>;
}

// The 賞品 and who gave it: a panel over the title's left half, so that he is the one presenting it
function GiftPanel({ aw }: { aw: AwardView }) {
  useEffect(() => {
    const t = setTimeout(() => play("shima_answer"), 700);
    return () => clearTimeout(t);
  }, []);
  return (
    <div class="sh-gift">
      <i class="sh-gift-paper" aria-hidden="true" />
      <div class="sh-gift-in">
        <svg viewBox="0 0 210 200" aria-hidden="true">
          <g fill="none" stroke="#000" stroke-width="8" stroke-linecap="round">
            <path d="M70 58c-14-16 12-24 0-46M100 54c-14-16 12-24 0-46M130 58c-14-16 12-24 0-46" stroke-width="6" />
            <path d="M160 96c44-8 40 56-12 50" stroke-width="11" />
            <path d="M36 78h130c0 62-18 88-65 88s-65-26-65-88Z" fill="#fff" />
            <ellipse cx="101" cy="80" rx="65" ry="15" fill="#2a1408" />
            <path d="M16 182h170" stroke-width="12" />
          </g>
          <path d="M52 106c4 24 12 36 26 44" stroke="#000" stroke-width="5" fill="none" />
        </svg>
        {aw.giver && leadsIn(aw.giver) && <p class="sh-gift-by sh-gift-lead"><b>{aw.giver}</b></p>}
        <Prize text={aw.prize} cls="" />
        {aw.giver && !leadsIn(aw.giver) && <p class="sh-gift-by">ご提供<b>{aw.giver}</b></p>}
      </div>
    </div>
  );
}

function Prize({ text, cls }: { text: string; cls: string }) {
  const fit = useFitText<HTMLElement>(text);
  return (
    <p class={`sh-prize ${cls}${text.length > 13 ? " sh-prize-long" : ""}`}>
      <span>賞品</span>
      <b ref={fit}>{text}</b>
    </p>
  );
}

function Name({ name }: { name: string }) {
  const fit = useFitText<HTMLParagraphElement>(name);
  return (
    <p class="sh-name" ref={fit}>
      {name}
    </p>
  );
}
