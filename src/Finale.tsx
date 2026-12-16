import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Place, View } from "../shared/game";
import { fmt } from "./Dial";
import { useFitText } from "./fit";
import { play } from "./sound";

// The projector's final results. The admin reveals one podium place per press:
// 3位, 2位, then 1位. Each place gets a drumroll first (1位 a longer one), then
// rises with its fanfare; 1位 adds the crown, rays and confetti. A projector
// opened partway through shows the places already out, without the show.
const DRUM_MS = 2000;
const DRUM_FIRST_MS = 3800;


export function Finale({ view }: { view: View }) {
  if (view.special) return <Special sp={view.special} />;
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
const GOLD = ["#ffc21a", "#ff48b0", "#ffc21a", "#3255a4", "#fff3b0"];

function Confetti({ gold = false }: { gold?: boolean }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 140 }, (_, i) => ({
        left: `${Math.random() * 100}%`,
        background: (gold ? GOLD : COLORS)[i % COLORS.length],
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

// 特別賞, after 1位: the title, then the question with its 正解, then a drumroll over a wobbling
// ticket that flips over to the winning table. A projector opened partway through skips the show.
type SpecialView = NonNullable<View["special"]>;

function Special({ sp }: { sp: SpecialView }) {
  const seen = useRef(sp.step);
  const [drum, setDrum] = useState(false);
  useEffect(() => {
    const before = seen.current;
    seen.current = sp.step;
    if (sp.step <= before) {
      setDrum(false);
      return;
    }
    if (sp.step === 1) play("kickoff");
    if (sp.step === 2) play("correct");
    if (sp.step !== 3) return;
    setDrum(true);
    play("drumroll", 0.9);
    const timers = [
      setTimeout(() => play("drumroll", 0.9), 1900),
      setTimeout(() => {
        setDrum(false);
        play("fanfare_first");
      }, DRUM_FIRST_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [sp.step]);

  if (sp.step === 1) {
    return (
      <div class="finale sp" key="title">
        <i class="sp-rays" aria-hidden="true" />
        <p class="sp-but">…ですが、</p>
        <p class="sp-kicker">まだ終わりません！</p>
        <p class="sp-stamp display">特別賞</p>
        <p class="sp-cap">この1問だけでいちばん近かったチームに</p>
        {sp.prize && <Prize prize={sp.prize} />}
        <p class="sp-note">合計の順位とは関係ありません</p>
      </div>
    );
  }
  if (sp.step === 2 || !sp.winner) {
    return (
      <div class="finale sp" key="question">
        <p class="sp-chip">特別賞の問題</p>
        <SpecialPrompt prompt={sp.prompt} />
        <div class="sp-answer">
          <span>正解</span>
          <b class="display">{sp.target}</b>
        </div>
      </div>
    );
  }
  const w = sp.winner;
  return (
    <div class={`finale sp${drum ? "" : " sp-win"}`} key="winner">
      {!drum && <i class="sp-rays" aria-hidden="true" />}
      <p class={`finale-title display print${drum ? " drumming" : ""}`}>{drum ? "特別賞は…" : "特別賞！"}</p>
      {drum ? (
        <div class="sp-ticket sp-ticket-back">
          <div class="sp-ticket-face">
            <span class="sp-t-big display">PAIR TICKET</span>
          </div>
        </div>
      ) : (
        <>
          <div class="sp-ticket sp-ticket-front">
            <div class="sp-ticket-face">
              <span class="sp-t-head display">特別賞</span>
              <span class="sp-t-no display">{w.n}</span>
              <TicketName name={w.name} />
              <span class="sp-t-miss">ズレ {w.miss}</span>
            </div>
          </div>
          {sp.prize && <p class="sp-win-prize">{sp.prize}</p>}
          <Confetti gold />
        </>
      )}
    </div>
  );
}

function Prize({ prize }: { prize: string }) {
  return (
    <div class="sp-prize">
      <span class="sp-ticket-mini" aria-hidden="true" />
      {prize}
    </div>
  );
}

function SpecialPrompt({ prompt }: { prompt: string }) {
  const fit = useFitText<HTMLParagraphElement>(prompt, "height");
  return (
    <p class="sp-q display print" ref={fit}>
      {prompt}
    </p>
  );
}

function TicketName({ name }: { name: string }) {
  const fit = useFitText<HTMLSpanElement>(name);
  return (
    <span class="sp-t-name display" ref={fit}>
      {name}
    </span>
  );
}
