import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import {
  type Extreme,
  HOWTO_EXAMPLE,
  HOWTO_STEPS,
  MONTH,
  type Scale,
  type View,
  answerShown,
  gotRight,
  dateValue,
  fractionOf,
  isDateUnit,
  isoDate,
  parseLabel,
  scaleOf,
  snap,
} from "../../shared/game";
import { Dial, Ends, Shown, fmt, fmtOn, widestLabel } from "../Dial";
import { NudgeButton, Ruler, fineDial } from "../Fine";
import { serverNow, useGame, useTick } from "../net";
import { click, play, useSound } from "../sound";
import { useFitText } from "../fit";
import { Friend, loadYay } from "../Friend";
import { Banner, Burst, Center, Countdown, Fit, isNight } from "../ui";
import { Mascot } from "../Mascot";
import { useAnswerOut } from "../reveal";
import { Dim, WinnerPhone } from "../WinnerPhone";

export function TablePage({ n, k }: { n: number; k: string }) {
  const { view, status, fatal, error, send } = useGame(
    `role=table&n=${n}&k=${encodeURIComponent(k)}`,
  );
  const [renaming, setRenaming] = useState(false);
  const cheer = useJustNamed(view);
  useSound(PHONE_SOUNDS);

  if (fatal) return <Center>{fatal}</Center>;
  if (!view?.me) return <Center>接続中…</Center>;
  const me = view.me;
  const canName = view.phase === "lobby" || view.phase === "scores"; // in the middle of the game only when asked for

  return (
    <div class="phone">
      <Banner status={status} error={error} />
      <header class="phone-head">
        <Friend n={me.n} class="friend-badge" instead={<span class="table-badge" aria-hidden="true">{me.n}</span>} />
        <div class="phone-who">
          <span class="phone-name">{me.name}</span>
          {me.name !== `テーブル${me.n}` && (
            <span class="phone-table">テーブル{me.n}</span>
          )}
        </div>
        {!view.secret && ( // while the totals are hidden, nothing on the phone says where the table stands
          <span class="score-pill">
            <b>{fmt(me.score)}</b>点
          </span>
        )}
      </header>
      {canName && ((view.phase === "lobby" && !me.hasName) || renaming) ? (
        <NameForm
          n={me.n}
          initial={me.hasName ? me.name : ""}
          onDone={(name) => {
            if (send({ t: "name", name })) setRenaming(false);
          }}
        />
      ) : (
        <Body view={view} send={send} cheer={cheer} onRename={() => setRenaming(true)} />
      )}
    </div>
  );
}

// The team has just sent its name (or another one): for a moment its friend cheers here as well as on the projector.
const CHEER_MS = 3800;
function useJustNamed(view: View | null): boolean {
  const [on, setOn] = useState(0);
  const was = useRef<string | null>(null);
  const me = view?.me, name = me ? (me.hasName ? me.name : "") : null;
  useEffect(() => {
    if (name === null) return;
    const before = was.current;
    was.current = name;
    if (before !== null && name && name !== before && view?.phase === "lobby") setOn((k) => k + 1); // not on opening the page
  }, [name]);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setOn(0), CHEER_MS);
    return () => clearTimeout(t);
  }, [on]);
  return on > 0;
}

type Send = ReturnType<typeof useGame>["send"];

function Body({
  view,
  send,
  cheer,
  onRename,
}: {
  view: View;
  send: Send;
  cheer: boolean;
  onRename: () => void;
}) {
  const me = view.me!;
  const out = useAnswerOut(view);
  switch (view.phase === "reveal" && !out ? "closed" : view.phase) {
    case "lobby":
      if (cheer)
        return (
          <Center>
            <div class="named-cheer">
              <Friend n={me.n} class="friend-phone friend-leap" say="よろしく！" yay instead={<Mascot class="mascot-phone" say="よろしく！" />} />
              {Array.from({ length: 14 }, (_, i) => <i key={i} aria-hidden="true" style={{ "--a": `${i * 25.7 + (i % 2) * 9}deg`, "--d": `${30 + (i % 3) * 9}vmin`, "--w": `${(i % 4) * 0.05}s` }} />)}
            </div>
            <p class="named-board"><b>{me.name}</b></p>
            <p>スクリーンにも登場します！</p>
          </Center>
        );
      return (
        <Center>
          <Friend
            n={me.n}
            class="friend-phone"
            say="準備OK!"
            instead={isNight() ? (
              <Mascot class="mascot-phone" say="準備OK!" />
            ) : (
              <Burst>
                <span class="display">準備OK!</span>
              </Burst>
            )}
          />
          <p class="big">スクリーンでは、<br />この子があなたのテーブルです</p>
          <p>ゲームの開始をお待ちください</p>
          <button class="link" onClick={onRename}>
            チーム名を変更
          </button>
        </Center>
      );
    case "howto":
      return <HowtoTry view={view} />;
    case "kickoff":
      return (
        <Center>
          <Friend
            n={me.n}
            class="friend-phone"
            say="本番！"
            instead={isNight() ? (
              <Mascot class="mascot-phone" mood="happy" say="本番！" />
            ) : (
              <Burst>
                <span class="display">本番！</span>
              </Burst>
            )}
          />
          <p class="big">ここからの点数が合計に入ります</p>
          <p>スクリーンに Q1 が出るまでお待ちください</p>
        </Center>
      );
    case "open":
      return view.question!.free ? <FreeAnswering view={view} send={send} /> : <Answering view={view} send={send} />;
    case "closed":
      return (
        <div class="phone-round">
          <QuestionHead view={view} />
          {view.question!.free ? (
            <FreeCard>
              <p class="free-mine">{me.answer?.text ?? "回答なし"}</p>
            </FreeCard>
          ) : (
            <DialCard>
              <Dial scale={view.question!.scale} value={me.answer?.v ?? null} />
              <Ends left={view.question!.left} right={view.question!.right} />
            </DialCard>
          )}
          <p class="big display">締め切りました</p>
          <p>
            {view.question!.free ? (
              me.answer?.text ? "この答えで回答しました" : "回答なし"
            ) : me.answer ? (
              <>
                あなたの回答: <Shown scale={view.question!.scale} v={me.answer.v} />
              </>
            ) : (
              "回答なし"
            )}
            ・正解発表をお待ちください
          </p>
        </div>
      );
    case "reveal": {
      const result = view.result!;
      if (view.question!.free) return <FreeResult view={view} />;
      const points = result.points[me.n];
      const sc = view.question!.scale;
      return (
        <div class="phone-round">
          <Burst label={view.question!.practice ? "練習のズレ" : "今回の点数（ズレ）"}>
            {me.answer ? (
              <Fit class="points">
                {fmt(points ?? 0)}
                <small>点</small>
              </Fit>
            ) : (
              <span class="points points-none">回答なし</span>
            )}
          </Burst>
          {!me.answer && !view.question!.practice && points != null && (
            <p class="small">回答がないときは、正解からいちばん遠い答えと同じ<b>{fmt(points)}点</b>になります</p>
          )}
          {result.ranks[me.n] != null && (
            <Fit tag="p" class="total-pill">
              今回 <b>{result.ranks[me.n]}</b>位
            </Fit>
          )}
          <DialCard>
            <Dial
              scale={sc}
              value={me.answer?.v ?? null}
              target={result.target}
              label={`ダイヤル。正解${fmtOn(sc, result.target)}${me.answer ? `、あなたの針は${fmtOn(sc, me.answer.v)}` : ""}`}
            />
            <Ends left={view.question!.left} right={view.question!.right} />
          </DialCard>
          <p class="answer-line">
            正解は{" "}
            <Fit tag="b" class="display print">
              <Shown scale={sc} v={result.target} />
            </Fit>
            {me.answer && (
              <span class="answer-mine">（あなたの回答: <Shown scale={sc} v={me.answer.v} />）</span>
            )}
          </p>
          {result.comment && <p class="small">{result.comment}</p>}
          {me.answer && points != null && <Spread best={result.best} worst={result.worst} mine={points} />}
          {view.question!.practice ? (
            <PracticeNote />
          ) : view.secret ? null : (
            <Fit tag="p" class="total-pill">
              合計 <b>{fmt(me.score)}</b>点・<b>{me.rank}</b>位
            </Fit>
          )}
        </div>
      );
    }
    case "finale":
      return <PhoneFinale view={view} />;
    case "scores":
      if (view.secret) return <GapNow view={view} onRename={onRename} />;
      return (
        <Center>
          <Burst label={view.final ? "最終結果" : "現在の順位"}>
            <Fit class="points">
              {me.rank}
              <small>位</small>
            </Fit>
          </Burst>
          <Fit tag="p" class="total-pill">
            <b>{fmt(me.score)}</b>点・{view.tables.length}チーム中
          </Fit>
          <p class="small">ズレの合計が少ないほど上位です</p>
          {me.rank > 1 && <p class="big">{chase(view, me.score)}</p>}
          <p>スクリーンをご覧ください</p>
          <button class="link" onClick={onRename}>
            チーム名を変更
          </button>
        </Center>
      );
  }
}

function Answering({ view, send }: { view: View; send: Send }) {
  const me = view.me!;
  const answer = me.answer;
  const sc = view.question!.scale;
  const middle = snap(sc, (sc.min + sc.max) / 2);
  const [pos, setPosState] = useState(answer?.v ?? middle);
  // Read by the ◀ ▶ buttons, so quick taps between renders each still count.
  const posRef = useRef(pos);
  const setPos = (v: number) => {
    posRef.current = v;
    setPosState(v);
  };
  // The player moving the needle: a click per step, stronger on or past each tenth of the range.
  const tenth = (v: number) => Math.floor(fractionOf(sc, v) * 10 + 1e-9);
  const move = (v: number) => {
    const from = posRef.current;
    if (v === from) return;
    const onTenth = Math.abs(fractionOf(sc, v) * 10 - Math.round(fractionOf(sc, v) * 10)) < 1e-6;
    click(onTenth || tenth(v) !== tenth(from));
    setPos(v);
  };
  const moveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useTick(250);

  // New question: start from the middle (or wherever this table already answered).
  useEffect(() => {
    setPos(answer?.v ?? middle);
  }, [view.qid]);
  // Another phone at the same table submitted: follow it.
  useEffect(() => {
    if (answer?.submitted) setPos(answer.v);
  }, [answer?.submitted, answer?.v]);

  const timeUp = serverNow() >= view.deadline;
  const locked = !!answer?.submitted || timeUp;
  // The last position counts even if nobody presses 回答, so report it after each change.
  const commit = (v: number) => {
    clearTimeout(moveTimer.current);
    moveTimer.current = setTimeout(() => send({ t: "move", v }), 250);
  };
  const widest = widestLabel(sc);
  // ◀ ▶ move toward that end of the dial: one step per tap, more at a time while held.
  const nudge = (d: number, steps = 1) => {
    const v = snap(sc, posRef.current + d * steps * sc.step * Math.sign(sc.max - sc.min));
    move(v);
    commit(v);
  };

  return (
    <div class="phone-round answering">
      <QuestionHead view={view} />
      <Countdown startedAt={view.startedAt} deadline={view.deadline} />
      <DialCard>
        <Dial scale={sc} value={pos} onChange={move} onCommit={commit} disabled={locked} />
        <Ends left={view.question!.left} right={view.question!.right} />
        {fineDial(sc) && <Ruler scale={sc} value={pos} onChange={move} onCommit={commit} disabled={locked} />}
      </DialCard>
      <div class="nudge">
        <NudgeButton scale={sc} d={-1} onStep={nudge} disabled={locked} label="左へ">
          <Chevron d="M15 5 L8 12 L15 19" />
        </NudgeButton>
        {sc.band ? (
          <Fit class="nudge-value nudge-color">
            <Shown scale={sc} v={pos} />
          </Fit>
        ) : (
          // Sized for the longest label this dial can show, so the number keeps one size as it turns.
          <Fit class={`nudge-value nudge-stack${widest.length > 7 ? " longer" : widest.length > 4 ? " long" : ""}`}>
            <span class="nudge-sizer" aria-hidden="true">
              {widest}
            </span>
            <span>{fmtOn(sc, pos)}</span>
          </Fit>
        )}
        {isDateUnit(sc.unit) && (
          // Over the date: a tap opens the phone's own date picker, for an exact day.
          <input
            class="nudge-picker"
            type={sc.unit === MONTH ? "month" : "date"}
            aria-label="日付を選ぶ"
            disabled={locked}
            value={isoDate(pos, sc.unit)}
            min={isoDate(Math.min(sc.min, sc.max), sc.unit)}
            max={isoDate(Math.max(sc.min, sc.max), sc.unit)}
            onChange={(e) => {
              const v = dateValue(e.currentTarget.value, sc.unit);
              if (v === null) return;
              const at = snap(sc, v);
              move(at);
              commit(at);
            }}
          />
        )}
        {!isDateUnit(sc.unit) && !sc.band && (
          <NumberEntry
            scale={sc}
            disabled={locked}
            onEnter={(v) => {
              const at = snap(sc, v);
              move(at);
              commit(at);
            }}
          />
        )}
        <NudgeButton scale={sc} d={1} onStep={nudge} disabled={locked} label="右へ">
          <Chevron d="M9 5 L16 12 L9 19" />
        </NudgeButton>
      </div>
      {answer?.submitted ? (
        <div class="submitted">
          <p class="big display">回答しました！</p>
          <button
            class="secondary"
            onClick={() => send({ t: "unsubmit" })}
            disabled={timeUp}
          >
            修正する
          </button>
        </div>
      ) : (
        <button
          class="primary"
          disabled={timeUp}
          onClick={() => {
            clearTimeout(moveTimer.current);
            send({ t: "submit", v: pos });
            play("submit");
          }}
        >
          {timeUp ? "時間切れ" : "この位置で回答する"}
        </button>
      )}
      {!answer?.submitted && !timeUp && (
        <p class="hint">
          {fineDial(sc) ? "下のものさしを左右になでると、細かく合わせられます。" : ""}
          {sc.band ? "" : "‹ › は押し続けると速く動きます。"}
          {isDateUnit(sc.unit) ? "日付をタップすると、カレンダーから選べます。" : sc.band ? "" : "数字をタップすると、直接入力できます。"}
          時間切れのときは、針の位置がそのまま回答になります
        </p>
      )}
    </div>
  );
}

// A free-input question: the table types its answer. Like the needle, what is typed
// is sent as it changes, so the last text counts if nobody presses 回答.
function FreeAnswering({ view, send }: { view: View; send: Send }) {
  const answer = view.me!.answer;
  const [text, setText] = useState(answer?.text ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useTick(250);

  useEffect(() => setText(answer?.text ?? ""), [view.qid]);
  // Another phone at the same table submitted: show its answer.
  useEffect(() => {
    if (answer?.submitted) setText(answer.text ?? "");
  }, [answer?.submitted, answer?.text]);

  const timeUp = serverNow() >= view.deadline;
  const locked = !!answer?.submitted || timeUp;
  const type = (v: string) => {
    setText(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => send({ t: "type", text: v }), 400);
  };
  const submit = () => {
    if (!text.trim() || timeUp) return;
    clearTimeout(timer.current);
    send({ t: "submitText", text });
    play("submit");
  };

  return (
    <div class="phone-round answering">
      <QuestionHead view={view} />
      <Countdown startedAt={view.startedAt} deadline={view.deadline} />
      <form
        class="free-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <FreeCard>
          <input
            class="free-input"
            value={text}
            maxLength={40}
            disabled={locked}
            placeholder="答えを入力"
            aria-label="答え"
            enterKeyHint="done"
            autoComplete="off"
            onInput={(e) => type(e.currentTarget.value)}
          />
        </FreeCard>
        {answer?.submitted ? (
          <div class="submitted">
            <p class="big display">回答しました！</p>
            <button type="button" class="secondary" onClick={() => send({ t: "unsubmit" })} disabled={timeUp}>
              修正する
            </button>
          </div>
        ) : (
          <button class="primary" type="submit" disabled={timeUp || !text.trim()}>
            {timeUp ? "時間切れ" : "この答えで回答する"}
          </button>
        )}
      </form>
      {!answer?.submitted && !timeUp && <p class="hint">時間切れのときは、入力中の答えがそのまま回答になります</p>}
    </div>
  );
}

// A free-input question's result: right or not, and what the answer was.
function FreeResult({ view }: { view: View }) {
  const me = view.me!;
  const result = view.result!;
  const points = result.points[me.n] ?? 0;
  const mine = result.texts?.[me.n];
  const right = gotRight(result, me.n);
  return (
    <div class="phone-round">
      <Burst label={mine === undefined ? "今回の点数" : right ? "正解！" : "ざんねん…"}>
        {mine === undefined ? (
          <span class="points points-none">回答なし</span>
        ) : (
          <Fit class="points">
            {right ? fmt(points) : "±0"}
            <small>点</small>
          </Fit>
        )}
      </Burst>
      <p class="answer-line">
        正解は{" "}
        <Fit tag="b" class="display print">
          {answerShown(result.answer ?? "")}
        </Fit>
      </p>
      {mine !== undefined && <p class="answer-mine">あなたの回答: {mine}</p>}
      {result.comment && <p class="small">{result.comment}</p>}
      {right && !view.question!.practice && <p class="small">合計から{fmt(-points)}点ひかれます（少ないほど上位）</p>}
      {view.question!.practice ? (
        <PracticeNote />
      ) : view.secret ? null : (
        <Fit tag="p" class="total-pill">
          合計 <b>{fmt(me.score)}</b>点・<b>{me.rank}</b>位
        </Fit>
      )}
    </div>
  );
}

function PracticeNote() {
  return (
    <p class="total-pill practice-note">
      練習なので合計には入りません。
      <br />
      本番ならこの点数でした
    </p>
  );
}

// Number questions: an invisible box over the value, so a tap brings up the keypad to type an exact
// number. It shows only while typing; 完了 or a tap elsewhere moves the needle there (to the nearest step).
function NumberEntry({ scale, disabled, onEnter }: { scale: Scale; disabled: boolean; onEnter: (v: number) => void }) {
  const [text, setText] = useState("");
  const typing = useRef(false);
  const lo = Math.min(scale.min, scale.max);
  const enter = () => {
    if (!typing.current) return;
    typing.current = false;
    const n = parseLabel(text)?.n;
    setText("");
    if (n !== undefined) onEnter(n);
  };
  return (
    <input
      class="nudge-number"
      type="text"
      // iPhone's number pad has no minus key, so a dial that goes below zero gets the full keyboard.
      inputMode={lo < 0 ? "text" : "decimal"}
      enterKeyHint="done"
      autoComplete="off"
      aria-label="数字を入力"
      placeholder={scale.unit ? `数字（${scale.unit}）` : "数字"}
      disabled={disabled}
      value={text}
      onFocus={() => {
        typing.current = true;
        setText("");
      }}
      onInput={(e) => setText(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          typing.current = false;
          setText("");
          e.currentTarget.blur();
        }
      }}
      onBlur={enter}
    />
  );
}

// あそびかた: the projector explains, and the phone has a needle to try. Nothing is sent.
function HowtoTry({ view }: { view: View }) {
  const ex = HOWTO_EXAMPLE;
  const sc = scaleOf(ex);
  const [pos, setPosState] = useState(() => snap(sc, (sc.min + sc.max) / 2));
  // read by held ‹ ›, whose repeats come faster than renders
  const posRef = useRef(pos);
  const move = (v: number) => {
    const from = posRef.current;
    if (v === from) return;
    click(Math.floor(fractionOf(sc, v) * 10) !== Math.floor(fractionOf(sc, from) * 10));
    posRef.current = v;
    setPosState(v);
  };
  const nudge = (d: number, steps = 1) => move(snap(sc, posRef.current + d * steps * sc.step));
  return (
    <div class="phone-round answering">
      <div class="q-head">
        <span class="q-no">
          あそびかた {view.howto ?? 1} / {HOWTO_STEPS}
        </span>
        <h2 class="q-prompt">{ex.prompt}</h2>
      </div>
      <DialCard>
        <Dial scale={sc} value={pos} onChange={move} label="ためしに回すダイヤル" />
        <Ends left={ex.left} right={ex.right} />
        {fineDial(sc) && <Ruler scale={sc} value={pos} onChange={move} />}
      </DialCard>
      <div class="nudge">
        <NudgeButton scale={sc} d={-1} onStep={nudge} label="左へ">
          <Chevron d="M15 5 L8 12 L15 19" />
        </NudgeButton>
        <Fit class="nudge-value long">{fmtOn(sc, pos)}</Fit>
        <NudgeButton scale={sc} d={1} onStep={nudge} label="右へ">
          <Chevron d="M9 5 L16 12 L9 19" />
        </NudgeButton>
      </div>
      <p class="hint">ためしに針を回してみましょう（送信されません）。説明はスクリーンをご覧ください</p>
    </div>
  );
}

function FreeCard({ children }: { children: ComponentChildren }) {
  return <div class="dial-card free-card">{children}</div>;
}

// Where this table's miss sits between this question's closest and farthest tables.
function Spread({ best, worst, mine }: { best: Extreme | null; worst: Extreme | null; mine: number }) {
  if (!best || !worst) return null;
  const width = worst.miss - best.miss;
  const at = width > 0 ? Math.min(100, Math.max(0, ((mine - best.miss) / width) * 100)) : 0;
  const top = mine <= best.miss;
  return (
    <div class="spread">
      {width > 0 && (
        <>
          <div class="spread-bar" role="img" aria-label={`いちばん近いチームのズレ${fmt(best.miss)}点、あなた${fmt(mine)}点、もう一息${fmt(worst.miss)}点`}>
            <i class="spread-mark spread-mine" style={{ left: `${at}%` }}>
              <span>あなた</span>
            </i>
          </div>
          <div class="spread-ends" aria-hidden="true">
            <span>いちばん近い {fmt(best.miss)}点</span>
            <span>もう一息 {fmt(worst.miss)}点</span>
          </div>
        </>
      )}
      <p class="spread-note">
        {top
          ? "今回いちばん近いチームです！"
          : width > 0 && mine >= worst.miss
            ? "今回は「もう一息」でした。次で取り返しましょう！"
            : `いちばん近いチームまで あと${fmt(mine - best.miss)}点`}
      </p>
    </div>
  );
}

// 途中経過 while the totals are hidden: the projector shows the gaps without names, and the phone doesn't say which is
// its own either (paku-j, 2026-12-23): it would tell the top tables, and the last, how the 表彰式 is going to end.
function GapNow({ view, onRename }: { view: View; onRename: () => void }) {
  return (
    <Center>
      <Friend n={view.me!.n} class="friend-phone" say="どこかな？" instead={<h2 class="display">途中経過</h2>} />
      <p class="big">途中経過を発表しています</p>
      <p>だれがどこかは、<br />最後の結果発表までないしょです。<br />スクリーンをご覧ください</p>
      <button class="link" onClick={onRename}>
        チーム名を変更
      </button>
    </Center>
  );
}

const PHONE_SOUNDS = ["submit"] as const;

// The phone's side of the finale: wait while the projector reveals 3位 → 1位, then show this table's final
// place. Phones are dark during every drumroll. When 1位 is named (its drumroll stopped), the winners' phones
// light up with the projector's light, and the others stay dark until its fanfare is well over. The times are
// seconds on Finale.tsx's timeline for 1位: a phone must never give the winner away before the projector does.
const LIGHT_MS = 2300;
const OTHERS_MS = 9000;

// 0: everybody dark, 1: the winners are lit, 2: everybody has their screen
const stepAt = (ms: number) => (ms < LIGHT_MS ? 0 : ms < OTHERS_MS ? 1 : 2);

function PhoneFinale({ view }: { view: View }) {
  const me = view.me!;
  const f = view.finale!;
  const done = f.total > 0 && f.shown >= f.total && !(f.drumming && !view.special); // 特別賞's drumroll isn't the podium's
  const champion = done && !!f.places.find((p) => p.rank === 1)?.tables.some((t) => t.n === me.n);

  // when this phone saw 1位 named, kept so that reloading in those seconds doesn't show the winner early
  const key = `first-named-${me.n}`;
  const since = () => Date.now() - Number(sessionStorage.getItem(key) ?? 0);
  const [step, setStep] = useState(() => (done ? stepAt(since()) : 0));
  const [live, setLive] = useState(false); // the light came on while this page was open
  const waiting = useRef(!done);
  useEffect(() => {
    if (!done) {
      waiting.current = true;
      sessionStorage.removeItem(key);
      setStep(0);
      setLive(false);
      return;
    }
    if (waiting.current) sessionStorage.setItem(key, String(Date.now()));
    waiting.current = false;
    const past = since();
    setStep(stepAt(past));
    const timers: number[] = [];
    if (past < LIGHT_MS)
      timers.push(
        window.setTimeout(() => {
          setStep(1);
          setLive(true);
        }, LIGHT_MS - past),
      );
    if (past < OTHERS_MS) timers.push(window.setTimeout(() => setStep(2), OTHERS_MS - past));
    return () => timers.forEach(clearTimeout);
  }, [done]);

  useEffect(() => {
    if (live && champion) navigator.vibrate?.([300, 150, 300, 150, 900]);
  }, [live, champion]);

  useWakeLock();

  const lit = champion && step > 0;
  const dark = done ? (champion ? step === 0 : step < 2) : f.drumming;
  return (
    <>
      {lit || (done && step === 2) ? <FinalRank view={view} /> : <FinaleWaiting view={view} />}
      <Dim on={dark} />
      {lit && <WinnerPhone n={me.n} name={me.name} enter={live} />}
    </>
  );
}

// The screen stays on through the ceremony, where the browser can.
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let gone = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock?.request("screen");
        if (gone) await lock?.release();
      } catch {
        // refused (battery saver): the phone just sleeps as usual
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask); // the lock is dropped whenever the page is hidden
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, []);
}

function FinaleWaiting({ view }: { view: View }) {
  const f = view.finale!;
  return (
    <Center>
      {isNight() && f.shown === 0 ? (
        <Friend n={view.me!.n} class="friend-phone" say="全問終了！" instead={<Mascot class="mascot-phone" mood="happy" say="全問終了！" />} />
      ) : (
        <Burst>
          <span class="display">{f.shown === 0 ? "全問終了！" : "発表中"}</span>
        </Burst>
      )}
      {f.shown === 0 ? (
        <p class="big">
          全ての問題が完了しました。
          <br />
          結果発表まで<br />もうしばらくお待ちください
        </p>
      ) : (
        <p class="big">結果発表中です</p>
      )}
      <p>スクリーンをご覧ください</p>
    </Center>
  );
}

function FinalRank({ view }: { view: View }) {
  const me = view.me!;
  return (
    <Center>
      <Burst label="最終結果">
        <Fit class="points">
          {me.rank}
          <small>位</small>
        </Fit>
      </Burst>
      <p class="big display">{me.rank <= 3 ? "おめでとうございます！" : "おつかれさまでした！"}</p>
      <Fit tag="p" class="total-pill">
        <b>{fmt(me.score)}</b>点・{view.tables.length}チーム中
      </Fit>
    </Center>
  );
}

function QuestionHead({ view }: { view: View }) {
  // shrinks when a long prompt would push the dial and the button off the screen
  const prompt = useFitText<HTMLHeadingElement>(view.question!.prompt, "height", 0.45);
  return (
    <div class="q-head">
      <span class={`q-no${view.question!.practice ? " q-practice" : ""}`}>
        {view.question!.practice ? "練習・点数には入りません" : `Q${view.qNo} / ${view.qCount}`}
      </span>
      <h2 class="q-prompt" ref={prompt}>{view.question!.prompt}</h2>
    </div>
  );
}

function DialCard({ children }: { children: ComponentChildren }) {
  return <div class="dial-card">{children}</div>;
}

function Chevron({ d }: { d: string }) {
  return (
    <svg
      aria-hidden="true"
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="3.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

// "1.5 points behind 3rd place": the gap to the next better score.
function chase(view: View, score: number): string {
  const above = view.tables
    .filter((t) => t.score < score)
    .sort((a, b) => b.score - a.score)[0];
  return above ? `${above.rank}位まで あと${fmt(score - above.score)}点` : "";
}

function NameForm({
  n,
  initial,
  onDone,
}: {
  n: number;
  initial: string;
  onDone: (name: string) => void;
}) {
  const [name, setName] = useState(initial);
  useEffect(() => loadYay(n), [n]);
  return (
    <form
      class="name-form"
      onSubmit={(e) => {
        e.preventDefault();
        onDone(name.trim() || `テーブル${n}`);
      }}
    >
      <label class="big display" for="team-name">
        チーム名を決めてください
      </label>
      <input
        id="team-name"
        value={name}
        maxLength={20}
        placeholder={`例：テーブル${n}チーム`}
        onInput={(e) => setName(e.currentTarget.value)}
      />
      <button class="primary" type="submit">
        決定
      </button>
      <p class="muted small">
        空欄なら「テーブル{n}」になります。あとで変更できます
      </p>
    </form>
  );
}
