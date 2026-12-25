import { nextStep } from "../../shared/next";
import { startDemo, stopDemo, useDemo } from "../demo";
import { useRef, useState } from "preact/hooks";
import {
  DEFAULT_SECONDS,
  DEFAULT_WORTH,
  HOWTO_STEPS,
  MAX_SECONDS,
  MAX_TABLES,
  MIN_SECONDS,
  type Question,
  type QuestionInput,
  type View,
  type Award,
  AWARD_NAME,
  noWinner,
  bulkHits,
  MAX_WORTH,
  answerShown,
  arrivalOrder,
  formatStep,
  formatValue,
  isCorrectText,
  isDateUnit,
  isFree,
  questionProblem,
  rangeOf,
  scaleOf,
} from "../../shared/game";
import { parseQuestions, readTarget, toTsv } from "../../shared/questions";
import { Dial, Ends, Shown, fmt, fmtOn } from "../Dial";
import { colorEnds } from "../../shared/color";
import { storage, useGame } from "../net";
import { KIND_MAX, SCREEN_SOUNDS, kindVolumes, setKindVolume, trySound, useSoundRelay, type Kind } from "../sound";
import * as bgm from "../music";
import { type ArtKey, saveArt, useArt } from "../art";
import { Banner, Center, Countdown, Logo, PHASE_LABEL } from "../ui";

export const ADMIN_KEY = "adminKey";

// Seconds from the question opening to a table's 回答, to a tenth.
function secs(at: number, startedAt: number): string {
  return ((at - startedAt) / 1000).toFixed(1);
}

function clock(at: number): string {
  return new Date(at).toLocaleTimeString("ja-JP", { hour12: false });
}

type SendRow = { order: number; n: number; name: string; secs: string; clock: string; answer: string; points: number };

// The tables that sent an answer to a revealed question, earliest first. Empty for a question revealed before
// send times were recorded.
function sendLog(view: View, qid: string): SendRow[] {
  const admin = view.admin!;
  const q = admin.questions.find((x) => x.id === qid);
  const r = admin.results[qid];
  if (!q || !r?.at || r.startedAt === undefined) return [];
  const names = new Map(view.tables.map((t) => [t.n, t.name]));
  return arrivalOrder(r.at).map((n, i) => ({
    order: i + 1,
    n,
    name: names.get(n) ?? `${n}卓`,
    secs: secs(r.at![n], r.startedAt!),
    clock: clock(r.at![n]),
    answer: isFree(q) ? (r.texts?.[n] ?? "") : fmtOn(scaleOf(q), r.answers[n]),
    points: r.points[n] ?? 0,
  }));
}

function csvCell(v: string | number): string {
  const x = String(v);
  return /[",\r\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
}

// Every revealed question's send order in one file, for keeping after ゲームをリセット.
function saveSendLog(view: View) {
  const lines = [["問題", "問題文", "送信順", "卓", "チーム", "出題からの秒数", "送信時刻", "回答", "点数"]];
  for (const q of view.admin!.questions) {
    for (const row of sendLog(view, q.id)) {
      lines.push([qLabel(view.admin!.questions, q.id), q.prompt, row.order, row.n, row.name, row.secs, row.clock, row.answer, fmt(row.points)].map(String));
    }
  }
  const csv = "\ufeff" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
  const d = new Date();
  const pad = (x: number) => String(x).padStart(2, "0");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `送信記録-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// A question's name as the room sees it: 練習, or Q1… counting only the questions that score.
function qLabel(questions: { id: string; practice?: boolean }[], id: string): string {
  const q = questions.find((x) => x.id === id);
  if (!q) return "";
  if (q.practice) return "練習";
  return `Q${questions.filter((x) => !x.practice).indexOf(q) + 1}`;
}

export function AdminPage() {
  const [key, setKey] = useState(() => storage.get(ADMIN_KEY));
  if (!key) {
    return (
      <Login
        onLogin={(k) => {
          storage.set(ADMIN_KEY, k);
          setKey(k);
        }}
      />
    );
  }
  return (
    <Console
      k={key}
      onLogout={() => {
        storage.remove(ADMIN_KEY);
        setKey(null);
      }}
    />
  );
}

function Login({ onLogin }: { onLogin: (k: string) => void }) {
  const [k, setK] = useState("");
  return (
    <form
      class="admin-login"
      onSubmit={(e) => {
        e.preventDefault();
        if (k) onLogin(k);
      }}
    >
      <Logo size={48} />
      <h1 class="display print">管理画面</h1>
      <label for="admin-key">パスワード</label>
      <input
        id="admin-key"
        type="password"
        value={k}
        onInput={(e) => setK(e.currentTarget.value)}
      />
      <button class="primary" type="submit">
        ログイン
      </button>
    </form>
  );
}

type Send = ReturnType<typeof useGame>["send"];

// BGM: the songs in public/bgm and files added from this PC, played here and turned down under the game's sounds.
function Music() {
  const m = bgm.useMusic();
  const pick = useRef<HTMLInputElement>(null);
  const now = m.tracks[m.at];
  return (
    <section class="card bgm">
      <b class="bgm-label">BGM</b>
      {m.tracks.length ? (
        <>
          <button class="secondary small" onClick={bgm.prev} aria-label="前の曲">⏮</button>
          {m.playing ? (
            <button class="small" onClick={bgm.pause}>一時停止</button>
          ) : (
            <button class="small" onClick={bgm.play}>再生</button>
          )}
          <button class="secondary small" onClick={bgm.next} aria-label="次の曲">⏭</button>
          <select
            class="bgm-track"
            value={m.at}
            onChange={(e) => bgm.playAt(Number((e.target as HTMLSelectElement).value))}
          >
            {m.tracks.map((t, i) => (
              <option value={i}>
                {i + 1}. {t.name}
              </option>
            ))}
          </select>
          {m.ducked && m.playing && <span class="chip chip-small">効果音中は小さく</span>}
        </>
      ) : (
        <span class="bgm-hint">曲がありません。このPCの音楽ファイルを選ぶと、ここで順番に流します（ファイルはアップロードされません）</span>
      )}
      <button class="secondary small" onClick={() => pick.current?.click()}>
        {m.tracks.length ? "曲を追加" : "曲を選ぶ"}
      </button>
      <input
        ref={pick}
        type="file"
        accept="audio/*"
        multiple
        hidden
        onChange={(e) => {
          const input = e.target as HTMLInputElement;
          if (input.files?.length) bgm.addFiles(input.files);
          input.value = "";
        }}
      />
      {m.tracks.some((t) => t.added) && (
        <button class="link" onClick={() => confirm("このPCから追加した曲をリストから外します。よろしいですか？") && bgm.clearAdded()}>
          追加した曲を外す
        </button>
      )}
      {now && !m.playing && <span class="bgm-hint">停止中</span>}
      <Volumes volume={m.volume} low={m.low} />
    </section>
  );
}

// The volumes for the room, set once at the rehearsal and kept in this browser.
const KINDS: [Kind, string, string][] = [
  ["show", "結果・表彰の音", "正解発表、ドラムロール、オープニングなど"],
  ["game", "進行・回答の音", "出題、残り時間、回答の受付など"],
  ["toys", "キャラクターの音", "ジャンプ、拍手、サンタの鈴など"],
];
function Volumes({ volume, low }: { volume: number; low: number }) {
  const [kinds, setKinds] = useState(kindVolumes());
  const set = (k: Kind, v: number) => (setKindVolume(k, v), setKinds(kindVolumes()));
  const reset = () => {
    if (!confirm("音量をすべて最初の設定に戻します。よろしいですか？")) return;
    bgm.setVolume(0.5);
    bgm.setLow(bgm.LOW);
    KINDS.forEach(([k]) => set(k, 1));
  };
  const row = (name: string, hint: string, v: number, max: number, on: (v: number) => void, hear?: () => void) => (
    <div class="vol">
      <span class="vol-name">{name}<small>{hint}</small></span>
      <input type="range" aria-label={name} min={0} max={max} step={max > 1 ? 0.05 : 0.01} value={v} onInput={(e) => on(Number((e.target as HTMLInputElement).value))} />
      <span class="vol-num">{Math.round(v * 100)}%</span>
      {hear ? <button class="secondary small" onClick={hear}>試聴</button> : <span />}
    </div>
  );
  return (
    <details class="vols" open={storage.get("vols-shut") !== "1"} onToggle={(e) => storage.set("vols-shut", e.currentTarget.open ? "0" : "1")}>
      <summary>音量</summary>
      {row("BGM", "ふだんの大きさ", volume, 1, bgm.setVolume)}
      {row("効果音が鳴る間のBGM", "BGMを100%としたときの大きさ", low, 1, bgm.setLow, bgm.holdLow)}
      {KINDS.map(([k, name, hint]) => row(name, hint, kinds[k], KIND_MAX, (v) => set(k, v), () => trySound(k)))}
      <p class="bgm-hint">
        音量はこのブラウザに保存されます。本番も、リハーサルと同じPC・ブラウザ・URLで開いてください。
        <button class="link" onClick={reset}>最初の設定に戻す</button>
      </p>
    </details>
  );
}

// The 島耕作特別賞's pictures: the prepared ones, or files from this PC, kept in this browser (src/art.ts). The projector
// shows them when it is open in this same browser; without them, those panels play with words only.
const ART_PICKS: { key: ArtKey; label: string }[] = [
  { key: "shima-title", label: "タイトル（横長 16:9）" },
  { key: "shima-call", label: "受賞発表（縦長 3:4）" },
];

function ShimaArt() {
  return (
    <section class="card bgm">
      <b class="bgm-label">島耕作特別賞の絵</b>
      {ART_PICKS.map((p) => (
        <ArtPick key={p.key} k={p.key} label={p.label} />
      ))}
      <span class="bgm-hint">用意した絵が自動で入ります。別の絵に変えることもできます。プロジェクターの画面は、このブラウザで開いてください（ほかのブラウザでは絵が出ません）</span>
    </section>
  );
}

function ArtPick({ k, label }: { k: ArtKey; label: string }) {
  const url = useArt(k);
  const pick = useRef<HTMLInputElement>(null);
  return (
    <span class="art-pick">
      {label}
      {url ? <img class="art-thumb" src={url} alt={`${label}の絵`} /> : <span class="bgm-hint">未選択</span>}
      <button class="secondary small" onClick={() => pick.current?.click()}>
        {url ? "変える" : "選ぶ"}
      </button>
      <input
        ref={pick}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const input = e.target as HTMLInputElement;
          if (input.files?.[0]) saveArt(k, input.files[0]);
          input.value = "";
        }}
      />
      {url && (
        <button class="link" onClick={() => confirm(`${label}の絵を外します。よろしいですか？`) && saveArt(k, null)}>
          外す
        </button>
      )}
    </span>
  );
}

function Console({ k, onLogout }: { k: string; onLogout: () => void }) {
  const { view, status, fatal, error, send } = useGame(
    `role=admin&k=${encodeURIComponent(k)}`,
  );
  // The projector plays its sounds through this window until someone clicks it.
  const sound = useSoundRelay(SCREEN_SOUNDS);
  if (fatal) {
    return (
      <Center>
        <p>{fatal}</p>
        <button class="secondary" onClick={onLogout}>
          ログインし直す
        </button>
      </Center>
    );
  }
  if (!view?.admin) return <Center>接続中…</Center>;
  const questions = view.admin.questions;
  const current = questions.findIndex((q) => q.id === view.qid);

  return (
    <div class="admin">
      <Banner status={status} error={error} />
      <header class="admin-head card">
        <div class="brand">
          <Logo size={30} />
          <h1 class="display print">{view.title}</h1>
          <span class="chip chip-small">管理</span>
        </div>
        <div class="admin-status">
          <span class={`phase phase-${view.phase}`}>
            {PHASE_LABEL[view.phase]}
          </span>
          {current >= 0 && view.question && (
            <span class="chip chip-small">
              {questions[current].practice ? "練習" : `${qLabel(questions, questions[current].id)} / ${view.qCount}`}
            </span>
          )}
          {view.phase === "howto" && (
            <span class="chip chip-small">
              {view.howto} / {HOWTO_STEPS}
            </span>
          )}
          {!sound.ready && (
            <span class="chip chip-small sound-off">
              音を出すには、この画面を一度クリック
            </span>
          )}
          <span class="conn">
            <i
              class={`dot ${status === "open" ? "dot-on" : "dot-off"}`}
              aria-hidden="true"
            />
            {status === "open" ? "接続中" : "再接続中…"}
          </span>
        </div>
        <nav>
          <a href="/screen3d" target="_blank">
            スクリーンを開く
          </a>
          <a href="/admin/qr" target="_blank">
            QRコード印刷
          </a>
          <button class="link" onClick={onLogout}>
            ログアウト
          </button>
        </nav>
      </header>
      <Music />
      <ShimaArt />
      <div class="admin-grid">
        <div class="admin-main">
          <Controls view={view} send={send} />
          <Demo view={view} send={send} />
          <Answers view={view} send={send} />
        </div>
        <Scores view={view} send={send} />
      </div>
      <Questions view={view} send={send} />
      <Settings view={view} send={send} />
      <Import view={view} send={send} />
      <section class="panel">
        <h2>リセット</h2>
        <p>
          得点・チーム名・回答を消して待機画面に戻します。問題・設定・QRコードはそのままです。
        </p>
        <button
          class="danger"
          onClick={() =>
            confirm("得点とチーム名をすべて消します。よろしいですか？") &&
            send({ t: "reset" })
          }
        >
          ゲームをリセット
        </button>
      </section>
    </div>
  );
}

// デモモード (src/demo.ts): the tables join and answer by themselves; the buttons above still run the game.
function Demo({ view, send }: { view: View; send: Send }) {
  const demo = useDemo(view, send);
  const real = view.tables.filter((t) => t.online).length;
  const step = demo.on ? nextStep(view) : null;
  if (demo.on)
    return (
      <section class="panel demo demo-on">
        <h2>デモモード中</h2>
        <p>
          {demo.joining > 0 ? `テーブルが参加しています（あと${demo.joining}）…` : `${demo.tables}テーブルが参加しています。スマホのないテーブルは自動で回答します。`}
          「次へ」を押していくだけで、エンディングまで進みます。
        </p>
        <div class="demo-next">
          {step ? (
            <button
              class="primary"
              onClick={() => {
                step.msgs.forEach(send);
                if (step.ending) bgm.playNamed("We Wish You a Merry");
              }}
            >
              次へ ▶ {step.label}
            </button>
          ) : (
            <b>最後まで進みました。エンディングが終わったら、デモを終了してください。</b>
          )}
          {view.phase === "open" && (
            <span class="muted">
              回答済み {view.tables.filter((t) => t.answered).length} / {view.tables.length}（9秒ほどで全テーブルがそろいます）
            </span>
          )}
        </div>
        <button
          class="danger"
          onClick={() => {
            const reset = confirm("デモを終了します。デモの得点も消して、待機画面に戻しますか？\n\nOK：得点を消して終了\nキャンセル：得点を残して終了");
            stopDemo();
            if (reset) send({ t: "reset" });
          }}
        >
          デモを終了する
        </button>
      </section>
    );
  return (
    <section class="panel demo">
      <h2>デモモード</h2>
      {demo.left && <p class="banner-error">デモの得点が残っています。本番の前に、下の「ゲームをリセット」を押してください。</p>}
      <p>全テーブルが自動で参加し、問題を出すたびに自動で回答します。リハーサルや動作確認用です。スマホで参加中のテーブルは、そのままスマホで答えられます（デモの途中からでも参加できます）。</p>
      <button
        class="secondary"
        onClick={() =>
          (!demo.played || confirm("ゲームがすでに始まっています。デモの回答が、いまの得点に加わります。続けますか？")) &&
          (!real || confirm(`スマホで参加中のテーブルが${real}つあります。それ以外のテーブルが自動で回答します。始めますか？`)) &&
          startDemo(view)
        }
      >
        デモを始める
      </button>
    </section>
  );
}

function Controls({ view, send }: { view: View; send: Send }) {
  const admin = view.admin!;
  const questions = admin.questions;
  const current = questions.findIndex((q) => q.id === view.qid);
  // The next question not yet played, looking forward from the current one first.
  const next =
    questions.slice(current + 1).find((q) => !q.done) ??
    questions.find((q) => !q.done && q.id !== view.qid) ??
    null;
  const start = (qid: string) => send({ t: "start", qid });
  const q = questions[current];
  const open = view.phase === "open";
  const howto = view.phase === "howto";
  const step = view.howto ?? 1;
  // After あそびかた: the practice question if there is one still to play, else 本番.
  const practice = questions.find((x) => x.practice && !x.done) ?? null;
  const afterHowto = () => (practice ? start(practice.id) : send({ t: "kickoff" }));
  const afterHowtoLabel = practice ? `▶ 練習問題を出題（${practice.seconds}秒）` : "本番をはじめる ▶";
  // Before anything has been played, the game opens with あそびかた.
  const fresh = view.phase === "lobby" && !questions.some((x) => x.done);
  const practiceShown = view.phase === "reveal" && !!q?.practice;

  return (
    <section class="panel controls">
      <h2>進行</h2>
      {q && view.question && (
        <p class="controls-q">
          {qLabel(questions, q.id)}「{q.prompt}」 {q.left} ↔ {q.right}
        </p>
      )}
      {howto && (
        <p class="controls-q">
          あそびかた {step} / {HOWTO_STEPS}（スクリーンとスマホが一緒に進みます）
        </p>
      )}
      {open && (
        <Countdown startedAt={view.startedAt} deadline={view.deadline} />
      )}
      <div class="controls-buttons">
        {fresh && (
          <button class="primary" onClick={() => send({ t: "howto", step: 1 })}>
            あそびかたを始める
          </button>
        )}
        {howto && (
          <>
            <button class="secondary" disabled={step <= 1} onClick={() => send({ t: "howto", step: step - 1 })}>
              ◀ 前へ
            </button>
            {step < HOWTO_STEPS ? (
              <>
                <button class="primary" onClick={() => send({ t: "howto", step: step + 1 })}>
                  次へ ▶
                </button>
                <button class="secondary" onClick={afterHowto}>
                  あそびかたを飛ばす
                </button>
              </>
            ) : (
              <button class="primary" onClick={afterHowto}>
                {afterHowtoLabel}
              </button>
            )}
          </>
        )}
        {open && (
          <button class="primary" onClick={() => send({ t: "close" })}>
            締め切る
          </button>
        )}
        {view.phase === "closed" && (
          <button class="primary" onClick={() => send({ t: "reveal" })}>
            正解を発表
          </button>
        )}
        {practiceShown && (
          // practice counts for nothing, so there is no score screen after it
          <button class="primary" onClick={() => send({ t: "kickoff" })}>
            本番をはじめる ▶
          </button>
        )}
        {view.phase === "reveal" && !view.final && !practiceShown && (
          <button
            class={next ? "secondary" : "primary"}
            onClick={() => send({ t: "scores" })}
          >
            {view.secret ? "途中経過を表示" : "スコアを表示"}
          </button>
        )}
        {!open && !howto && view.phase !== "closed" && view.phase !== "finale" && next && (
          <button class={fresh || practiceShown ? "secondary" : "primary"} onClick={() => start(next.id)}>
            {next.practice ? "▶ 練習問題を出題" : `▶ ${qLabel(questions, next.id)} を出題`}（{next.seconds}秒）
          </button>
        )}
        {!open && !howto && view.phase !== "closed" && view.phase !== "finale" && !next && (
          <button class="primary" onClick={() => send({ t: "finale" })}>
            全問終了画面へ
          </button>
        )}
        {view.phase === "finale" && view.finale && <FinaleButtons view={view} send={send} />}
        {(open || view.phase === "closed") && (
          <button
            class="secondary"
            disabled={!open}
            onClick={() => send({ t: "addTime", seconds: 15 })}
          >
            +15秒
          </button>
        )}
        {view.phase !== "lobby" && !open && (
          <button class="secondary" onClick={() => send({ t: "lobby" })}>
            待機画面に戻す
          </button>
        )}
        {!fresh && (view.phase === "lobby" || view.phase === "kickoff") && (
          <button class="secondary" onClick={() => send({ t: "howto", step: 1 })}>
            あそびかたを見せる
          </button>
        )}
      </div>
    </section>
  );
}

// The finale: 最終結果発表 (3位), then 2位を発表, then 1位を発表. Ties share a
// place; fix them first with ±1 in スコア if you want one table per place.
// Each press starts that place's drumroll on the projector; the button then becomes
// ドラムロールを止める, and the place is named when it is pressed.
function FinaleButtons({ view, send }: { view: View; send: Send }) {
  const f = view.finale!;
  const next = f.places[f.shown];
  const ties = f.places.filter((p) => p.tables.length > 1);
  const missing = f.places.length > 0 ? [3, 2].filter((r) => !f.places.some((p) => p.rank === r)) : [];
  const podiumDrum = f.drumming && !view.special && !view.shima;
  // the 島耕作特別賞 goes just before 1位, which waits until it is out (or was never marked or played)
  const beforeLast = f.shown === f.places.length - 1;
  const sh = view.admin!.shima, sp = view.admin!.special;
  const shimaFirst = beforeLast && !!sh && sh.rows.length > 0 && (sh.step < 3 || f.drumming);
  const gift = view.admin!.gift, waits = !!gift && !gift.shown && gift.kind === "place"; // the 賞品 comes first; the next drumroll stays there for skipping it
  return (
    <>
      {waits && <GiftButton gift={gift!} send={send} />}
      {podiumDrum ? (
        <button class="primary drum-stop" onClick={() => send({ t: "drumStop" })}>
          ドラムロールを止める（{f.places[f.shown - 1].rank}位を発表）
        </button>
      ) : shimaFirst ? null : next ? (
        <button class={waits ? "secondary" : "primary"} onClick={() => send({ t: "finaleNext" })}>
          {f.shown === 0 ? `最終結果発表（${next.rank}位のドラムロールを始める）` : `${next.rank}位のドラムロールを始める`}
        </button>
      ) : (
        <button class="primary" onClick={() => send({ t: "scores" })}>
          スコアを表示
        </button>
      )}
      {f.shown === 0 && ties.length > 0 && (
        <span class="finale-tie">
          同点：
          {ties.map((p) => `${p.rank}位（${p.tables.map((t) => t.n).join("・")}）`).join("、")}
          。このままだと同じ段に並びます
        </span>
      )}
      {f.shown === 0 && missing.length > 0 && (
        <span class="muted">同点のため、{missing.join("・")}位はいません</span>
      )}
      <SpecialControls view={view} send={send} kind="shima" ready={beforeLast && !podiumDrum} />
      <SpecialControls view={view} send={send} kind="special" ready={!next && !podiumDrum} />
      {view.credits ? (
        <button class="secondary" onClick={() => send({ t: "credits", on: false })}>エンディングを終える</button>
      ) : !next && !f.drumming && (!sp || sp.rows.length === 0 || sp.step >= 3) ? (
        <button class="primary" onClick={() => { send({ t: "credits", on: true }); bgm.playNamed("We Wish You a Merry"); }}>エンディングを流す（全テーブルの名場面）</button>
      ) : null}
    </>
  );
}

function GiftButton({ gift, send }: { gift: NonNullable<NonNullable<View["admin"]>["gift"]>; send: Send }) {
  return (
    <button class="primary" onClick={() => send({ t: "gift" })}>
      {gift.kind === "place" ? `${gift.rank}位の賞品を発表` : `${AWARD_NAME[gift.kind]}：賞品${gift.giver ? "と提供者" : ""}を紹介`}（{gift.text}）
    </button>
  );
}

// 特別賞, after the podium: 特別賞を発表 (the title), 問題と正解, then the winner. The winner can only be
// one table, so a tie is flagged here and the tied tables get ± buttons that move their miss for the
// 特別賞 only (the totals stay as they are).
// The 島耕作特別賞 works the same way, between 2位 and 1位.
const buttons = (name: string) => [`${name}を発表`, `${name}：問題と正解を表示`, `${name}：ドラムロールを始める`];

function SpecialControls({ view, send, ready, kind }: { view: View; send: Send; ready: boolean; kind: Award }) {
  const sp = view.admin![kind];
  const name = AWARD_NAME[kind];
  const SPECIAL_BUTTONS = buttons(name);
  // Nothing marked (or the mark went with a re-import): say so, or the 特別賞 just never comes up.
  if (!sp)
    return kind === "shima" ? (
      <span class="muted">島耕作特別賞の問題は選ばれていません（選ばなければ、2位のあとはそのまま1位です）</span>
    ) : (
      <p class="finale-tie">
        ⚠ 特別賞の問題が選ばれていません。問題一覧のカードの「☆ 特別賞の問題にする」で選ぶと、1位のあとに特別賞を発表できます
      </p>
    );
  if (sp.rows.length === 0) return <p class="finale-tie">⚠ {noWinner(kind, sp.played)}</p>;
  if (kind === "shima" && sp.step === 0 && view.finale!.shown >= view.finale!.places.length)
    return <span class="muted">{name}は、1位の発表が始まったので発表できません</span>;
  const drumming = !!view[kind]?.drumming;
  const gift = view.admin!.gift, waits = ready && gift?.kind === kind && !gift.shown;
  const top = sp.rows[0];
  const tied = new Set(sp.tie ?? []);
  const duel = sp.rows.filter((r) => r.sentText); // equally close: the fastest of them first
  const shownRows = sp.rows.filter((r, i) => i < 3 || r.sentText);
  return (
    <div class="special-admin">
      {drumming && (
        <button class="primary drum-stop" onClick={() => send({ t: "drumStop" })}>
          {name}：ドラムロールを止める（受賞チームを発表）
        </button>
      )}
      {waits && <GiftButton gift={gift!} send={send} />}
      {ready && sp.step < SPECIAL_BUTTONS.length && (
        <button
          class={gift && !gift.shown ? "secondary" : "primary"}
          disabled={sp.step === SPECIAL_BUTTONS.length - 1 && !!sp.tie}
          onClick={() => send({ t: "specialNext", kind })}
        >
          {SPECIAL_BUTTONS[sp.step]}
        </button>
      )}
      {sp.step >= SPECIAL_BUTTONS.length && !drumming && <span class="muted">{name}：{top.name} を発表しました</span>}
      {sp.tie ? (
        <p class="finale-tie">
          ⚠ {name}が同点です（{sp.tie.map((n) => `テーブル${n}`).join("・")}、ズレ {top.missText}）。どのチームも「回答する」を押さずに時間切れになったため、早さでは決められません。± で1チームのズレを動かしてください（合計の点数は変わりません）
        </p>
      ) : duel.length > 1 ? (
        <span class="muted">
          {name}は {top.name}。{duel.length}チームが同点（ズレ {top.missText}）で、回答がいちばん早かったチームです。ドラムロールのあいだ、スクリーンでは同点のチームが対決します
        </span>
      ) : (
        <span class="muted">{name}は {top.name}（ズレ {top.missText}）</span>
      )}
      <table class="admin-table special-table">
        <tbody>
          {shownRows.map((r, i) => (
            <tr key={r.n} class={tied.has(r.n) ? "special-tied" : ""}>
              <td class="display">{i + 1}</td>
              <td>{r.name}</td>
              <td class="display">ズレ {r.missText}</td>
              <td class="display">{r.sentText}</td>
              <td>
                {(tied.has(r.n) || r.adjust !== 0) && (
                  <>
                    <button class="secondary stepper-btn" aria-label={`${r.name}のズレを減らす`} onClick={() => send({ t: "specialAdjust", n: r.n, delta: -sp.step1, kind })}>
                      −
                    </button>
                    <button class="secondary stepper-btn" aria-label={`${r.name}のズレを増やす`} onClick={() => send({ t: "specialAdjust", n: r.n, delta: sp.step1, kind })}>
                      +
                    </button>
                    {r.adjust !== 0 && <span class="muted">（調整 {r.adjust > 0 ? "+" : ""}{r.adjust}）</span>}
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// What a free question takes off a table that gets it right, as the admin's hint says it.
function freeMinusText(view: View, q: Question): string {
  if (!q.avg) return `正解したテーブルは合計から${q.worth}点ひかれます。`;
  const res = view.admin!.results[q.id];
  if (view.phase === "reveal" && res) {
    return `正解したテーブルは、全テーブルの合計の平均 ${fmt(res.minus ?? 0)}点が合計からひかれました。`;
  }
  return `正解したテーブルは、正解発表のときの全テーブルの合計の平均（今なら${fmt(view.admin!.average)}点）が合計からひかれます。`;
}

function Answers({ view, send }: { view: View; send: Send }) {
  const answers = new Map((view.answers ?? []).map((a) => [a.n, a]));
  const q = view.admin!.questions.find((x) => x.id === view.qid);
  const showRound =
    view.phase === "open" || view.phase === "closed" || view.phase === "reveal";
  if (!showRound || !q) {
    return (
      <section class="panel">
        <h2>回答状況</h2>
        <p>出題すると、ここに各テーブルの回答が表示されます。</p>
      </section>
    );
  }
  const values = [...answers.values()].map((a) => a.v);
  const sc = scaleOf(q);
  const free = isFree(q);
  const byHand = view.admin!.judged;
  const right = (a?: { n: number; text?: string }) => free && !!a?.text && (byHand[a.n] ?? isCorrectText(q.answer!, a.text));
  const canJudge = view.phase !== "open"; // until then the answer can still change
  const u = (v: number) => fmtOn(sc, v);
  return (
    <section class="panel">
      <h2>
        回答状況
        <span class="answers-target">
          正解 <b class="display">{free ? answerShown(q.answer!) : <Shown scale={sc} v={q.target} />}</b>（管理者のみ表示）
        </span>
      </h2>
      <div class="answers">
        {free ? (
          <div class="answers-dial">
            <p class="small">
              自由回答の問題です。回答が「{q.answer}」の言葉を含めば正解です（全角・半角、カタカナ・ひらがなの違いは問いません）。
              {freeMinusText(view, q)}
            </p>
            <p class="small">
              <b>判定は、締め切ったあとにテーブルごとに変えられます。</b>正解発表の前に変えておくと、スクリーンには直した判定で出ます。発表のあとに変えても、点数は計算し直されます。
            </p>
            <div class="answers-stats">
              <div class="stat">
                <span>回答</span>
                <b class="display">
                  {answers.size} / {view.tables.length}
                </b>
              </div>
              <div class="stat stat-pink">
                <span>いまの正解</span>
                <b class="display">{[...answers.values()].filter((a) => right(a)).length}</b>
              </div>
            </div>
          </div>
        ) : (
          <div class="answers-dial">
            <Dial
              scale={sc}
              target={q.target}
              markers={(view.answers ?? []).map((a) => ({
                ...a,
                hollow: !a.submitted,
                best: view.result?.ranks[a.n] === 1,
              }))}
              label="回答の分布"
            />
            <Ends left={q.left} right={q.right} />
            <p class="legend small">
              <span>
                <i class="dot dot-on" aria-hidden="true" />
                送信済み
              </span>
              <span>
                <i class="dot dot-off" aria-hidden="true" />
                未送信
              </span>
            </p>
            <div class="answers-stats">
              <div class="stat">
                <span>回答</span>
                <b class="display">
                  {answers.size} / {view.tables.length}
                </b>
              </div>
              <div class="stat stat-pink">
                <span>平均</span>
                <b class="display">
                  {view.average != null ? u(view.average) : "—"}
                </b>
              </div>
              <div class="stat stat-wide">
                <span>
                  最小{" "}
                  <b class="display">
                    {values.length ? u(Math.min(...values)) : "—"}
                  </b>
                </span>
                <span>/</span>
                <span>
                  最大{" "}
                  <b class="display">
                    {values.length ? u(Math.max(...values)) : "—"}
                  </b>
                </span>
              </div>
            </div>
          </div>
        )}
        <div class="answers-table">
          <table class="admin-table">
            <thead>
              <tr>
                <th>卓</th>
                <th>チーム</th>
                <th>回答</th>
                {free && <th>判定</th>}
                <th>状態</th>
                <th>送信順</th>
                {view.result && <th>{free ? "点数" : "ズレ"}</th>}
              </tr>
            </thead>
            <tbody>
              {view.tables.map((t) => {
                const a = answers.get(t.n);
                return (
                  <tr>
                    <td class="display">{t.n}</td>
                    <td>
                      <i
                        class={`dot ${t.online ? "dot-on" : "dot-off"}`}
                        title={t.online ? "接続中" : "未接続"}
                        aria-label={t.online ? "接続中" : "未接続"}
                      />
                      {t.name}
                    </td>
                    <td class={free ? "" : "display num"}>
                      {free ? (a?.text ? `${right(a) ? "◯ " : "× "}${a.text}` : "—") : a ? u(a.v) : "—"}
                    </td>
                    {free && (
                      <td class="judge">
                        {a?.text ? (
                          <button
                            class="secondary"
                            disabled={!canJudge}
                            title={canJudge ? undefined : "締め切ると変えられます"}
                            aria-label={`${t.name}を${right(a) ? "不正解" : "正解"}にする`}
                            onClick={() => send({ t: "judge", qid: q.id, n: t.n, right: !right(a) })}
                          >
                            {right(a) ? "不正解にする" : "正解にする"}
                          </button>
                        ) : (
                          "—"
                        )}
                        {t.n in byHand && <small>手動で変更</small>}
                      </td>
                    )}
                    <td>
                      <span
                        class={`status ${a ? (a.submitted ? "status-sent" : "status-unsent") : "status-none"}`}
                      >
                        {a
                          ? a.submitted
                            ? "送信済み"
                            : free
                              ? "未送信（入力中）"
                              : "未送信（針の位置）"
                          : "未回答"}
                      </span>
                    </td>
                    <td class="num send-order">
                      {t.order && a?.at !== undefined ? (
                        <>
                          <b class="display">{t.order}着</b>
                          <small>{secs(a.at, view.startedAt)}秒</small>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    {view.result && (
                      <td class="display">{fmt(view.result.points[t.n] ?? 0)}点</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function Scores({ view, send }: { view: View; send: Send }) {
  const rows = [...view.tables].sort((a, b) => a.rank - b.rank || a.n - b.n);
  const [editing, setEditing] = useState<number | null>(null);
  return (
    <section class="panel admin-scores">
      <h2>スコア<span class="answers-target">ズレの合計。少ないほど上位{view.secret && "（スクリーンとスマホには非表示）"}</span></h2>
      <ol class="score-list">
        {rows.map((t) => (
          <li>
            <span
              class={`rank-badge rank-badge-small${view.played > 0 && t.rank <= 3 ? ` rank-${t.rank}` : ""}`}
            >
              {t.rank}
            </span>
            <button
              class="score-name"
              title="チーム名を変更"
              onClick={() => {
                const name = prompt(`テーブル${t.n}のチーム名`, t.name);
                if (name !== null) send({ t: "rename", n: t.n, name });
              }}
            >
              {t.name}
            </button>
            {editing === t.n ? (
              <ScoreInput
                name={t.name}
                score={t.score}
                onDone={(score) => {
                  setEditing(null);
                  if (score !== null && score !== t.score) send({ t: "setScore", n: t.n, score });
                }}
              />
            ) : (
              <button class="score-points" title="点数を直接入力" onClick={() => setEditing(t.n)}>
                <b class="display">{fmt(t.score)}</b>点
              </button>
            )}
            <button
              class="round"
              aria-label={`${t.name} −1点`}
              onClick={() => send({ t: "adjust", n: t.n, delta: -1 })}
            >
              −1
            </button>
            <button
              class="round round-fill"
              aria-label={`${t.name} +1点`}
              onClick={() => send({ t: "adjust", n: t.n, delta: 1 })}
            >
              +1
            </button>
          </li>
        ))}
      </ol>
      <p class="small">チーム名を押すと名前を、点数を押すと点数を直接変更できます</p>
    </section>
  );
}

// Enter or leaving the field saves, Esc cancels. An empty or unreadable value changes nothing.
function ScoreInput({ name, score, onDone }: { name: string; score: number; onDone: (score: number | null) => void }) {
  const done = useRef(false);
  const finish = (v: number | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };
  const read = (el: HTMLInputElement) => {
    const v = Number(el.value.trim().replace(/[０-９．－]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace("ー", "-"));
    return el.value.trim() === "" || !Number.isFinite(v) ? null : v;
  };
  return (
    <span class="score-points score-edit">
      <input
        class="display"
        type="text"
        inputMode="decimal"
        aria-label={`${name}の点数`}
        defaultValue={String(score)}
        ref={(el) => {
          if (el && document.activeElement !== el) {
            el.focus();
            el.select();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.isComposing) finish(read(e.currentTarget));
          if (e.key === "Escape") finish(null);
        }}
        onBlur={(e) => finish(read(e.currentTarget))}
      />
      点
    </span>
  );
}

// One field of まとめて変更: sets the same 所要時間 or 配点 on every question still to be played.
function Bulk({ what, label, unit, min, max, start, view, send }: {
  what: "seconds" | "worth";
  label: string;
  unit: string;
  min: number;
  max: number;
  start: number;
  view: View;
  send: Send;
}) {
  const [text, setText] = useState(String(start));
  const [done, setDone] = useState("");
  const busy = view.phase === "open" || view.phase === "closed";
  const hits = view.admin!.questions.filter((q) => bulkHits(q, what, q.done || (busy && q.id === view.qid)));
  const v = Number(text);
  const valid = text.trim() !== "" && Number.isInteger(v) && v >= min && v <= max;
  return (
    <form
      class="bulk-field"
      onSubmit={(e) => {
        e.preventDefault();
        if (!confirm(`未出題の${hits.length}問の${label}を${v}${unit}にします。よろしいですか？`)) return;
        if (send(what === "seconds" ? { t: "bulk", seconds: v } : { t: "bulk", worth: v })) setDone(`${hits.length}問を${v}${unit}にしました`);
      }}
    >
      <label>
        {label}
        <input
          type="number"
          min={min}
          max={max}
          step={1}
          required
          value={text}
          onInput={(e) => {
            setText(e.currentTarget.value);
            setDone("");
          }}
        />
        {unit}
      </label>
      <button class="secondary small" type="submit" disabled={!valid || hits.length === 0}>
        未出題の{hits.length}問に適用
      </button>
      {done && <span class="muted" role="status">{done}</span>}
    </form>
  );
}

function Questions({ view, send }: { view: View; send: Send }) {
  const admin = view.admin!;
  const busy = view.phase === "open" || view.phase === "closed";
  // The card being edited, or "new" for the blank form at the end.
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const save = (message: Parameters<Send>[0]) => {
    if (send(message)) setEditing(null);
  };
  return (
    <section class="questions">
      <h2 class="section-title">問題一覧</h2>
      <div class="card bulk">
        <b>まとめて変更</b>
        <Bulk what="seconds" label="所要時間" unit="秒" min={MIN_SECONDS} max={MAX_SECONDS} start={30} view={view} send={send} />
        <Bulk what="worth" label="配点" unit="点" min={1} max={MAX_WORTH} start={DEFAULT_WORTH} view={view} send={send} />
        <span class="small">まだ出題していない問題だけが変わります。配点は自由回答と練習問題には適用しません</span>
      </div>
      <div class="question-cards">
        {admin.questions.map((q, i) => {
          const live = q.id === view.qid && view.phase !== "lobby";
          const locked = busy && q.id === view.qid; // the round on screen can't change
          if (editing === q.id) {
            return (
              <QuestionForm
                title={`${qLabel(admin.questions, q.id)} を編集`}
                initial={q}
                note={
                  q.done
                    ? "出題済みの問題です。正解を変えると、これまでの得点も新しい正解で計算し直します。"
                    : undefined
                }
                onSave={(question) =>
                  save({ t: "updateQuestion", id: q.id, question })
                }
                onCancel={() => setEditing(null)}
              />
            );
          }
          const log = q.done ? sendLog(view, q.id) : [];
          return (
            <article
              class={`card question-card${live ? " card-dots live" : ""}`}
            >
              <div class="question-top">
                <span class="display q-big">{qLabel(admin.questions, q.id)}</span>
                <span
                  class={`status ${live ? "status-unsent" : q.done ? "status-sent" : "status-none"}`}
                >
                  {live ? "出題中" : q.done ? "済" : "未出題"}
                </span>
              </div>
              <p class="question-prompt">{q.prompt}</p>
              {q.practice && <p class="small">練習問題：点数には入りません。番号は次の問題から Q1 です</p>}
              {q.special && <p class="small special-badge">★ 特別賞の問題：この問題でいちばん近かったチームに、1位のあとで特別賞を発表します</p>}
              {q.shima && <p class="small special-badge">★ 島耕作特別賞の問題：2位のあと、1位の前に、この問題でいちばん近かったチームを発表します</p>}
              {isFree(q) ? (
                <p class="question-meta">
                  自由回答・正解 <b class="display">{answerShown(q.answer!)}</b>・{q.seconds}秒・正解で−{q.avg ? "全テーブルの合計の平均" : `${q.worth}点`}
                </p>
              ) : (
                <p class="question-meta">
                  正解 <b class="display"><Shown scale={scaleOf(q)} v={q.target} /></b>・{q.left} ↔{" "}
                  {q.right}・{q.seconds}秒・配点{q.worth}
                  {q.step !== undefined && `・刻み${formatStep(q.step, scaleOf(q).unit)}`}
                </p>
              )}
              <button
                class={q.done || live ? "secondary" : "primary"}
                onClick={() =>
                  (!busy ||
                    confirm(
                      "出題中の問題を中断して、この問題を出題しますか？",
                    )) &&
                  send({ t: "start", qid: q.id })
                }
              >
                {q.done || live ? "もう一度" : "出題"}
              </button>
              {!isFree(q) && !q.practice && !q.shima && (
                <button
                  class="link special-toggle"
                  onClick={() => send({ t: "special", id: q.special ? null : q.id })}
                >
                  {q.special ? "★ 特別賞をやめる" : "☆ 特別賞の問題にする"}
                </button>
              )}
              {!isFree(q) && !q.practice && !q.special && (
                <button
                  class="link special-toggle"
                  onClick={() => send({ t: "special", id: q.shima ? null : q.id, kind: "shima" })}
                >
                  {q.shima ? "★ 島耕作特別賞をやめる" : "☆ 島耕作特別賞の問題にする"}
                </button>
              )}
              {log.length > 0 && (
                <details class="send-log">
                  <summary>送信順を見る（{log.length}テーブル）</summary>
                  <table class="admin-table">
                    <thead>
                      <tr>
                        <th>送信順</th>
                        <th>卓</th>
                        <th>チーム</th>
                        <th>送信</th>
                        <th>回答</th>
                        <th>{isFree(q) ? "点数" : "ズレ"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {log.map((r) => (
                        <tr key={r.n}>
                          <td class="display">{r.order}着</td>
                          <td class="display">{r.n}</td>
                          <td>{r.name}</td>
                          <td>
                            {r.secs}秒<span class="muted">（{r.clock}）</span>
                          </td>
                          <td class={isFree(q) ? "" : "display"}>{r.answer || "—"}</td>
                          <td class="display">{fmt(r.points)}点</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              )}
              <div class="question-edit">
                <button
                  class="link question-move"
                  disabled={busy || i === 0}
                  aria-label={`${qLabel(admin.questions, q.id)}を上へ`}
                  title="上へ"
                  onClick={() => send({ t: "moveQuestion", id: q.id, by: -1 })}
                >
                  ↑
                </button>
                <button
                  class="link question-move question-move-last"
                  disabled={busy || i === admin.questions.length - 1}
                  aria-label={`${qLabel(admin.questions, q.id)}を下へ`}
                  title="下へ"
                  onClick={() => send({ t: "moveQuestion", id: q.id, by: 1 })}
                >
                  ↓
                </button>
                <button
                  class="link"
                  disabled={locked}
                  onClick={() => setEditing(q.id)}
                >
                  編集
                </button>
                <button
                  class="link link-danger"
                  disabled={locked}
                  onClick={() =>
                    confirm(
                      `${qLabel(admin.questions, q.id)}「${q.prompt}」を削除しますか？${q.done ? "この問題の得点も消えます。" : ""}`,
                    ) && send({ t: "deleteQuestion", id: q.id })
                  }
                >
                  削除
                </button>
              </div>
            </article>
          );
        })}
        {editing === "new" ? (
          <QuestionForm
            title="問題を追加"
            onSave={(question) => save({ t: "addQuestion", question })}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <button class="question-add" onClick={() => setEditing("new")}>
            ＋ 問題を追加
          </button>
        )}
      </div>
      <p class="send-log-save">
        <button
          class="secondary"
          disabled={!admin.questions.some((q) => sendLog(view, q.id).length > 0)}
          onClick={() => saveSendLog(view)}
        >
          全問の送信記録をCSVで保存
        </button>
        <span class="muted small">
          問題ごとに、各テーブルが「回答」を押した順番と時刻です。ゲームをリセットすると記録が消えるので、その前に保存してください
        </span>
      </p>
    </section>
  );
}

function QuestionForm({
  title,
  initial,
  note,
  onSave,
  onCancel,
}: {
  title: string;
  initial?: QuestionInput;
  note?: string;
  onSave: (q: QuestionInput) => void;
  onCancel: () => void;
}) {
  const [free, setFree] = useState(!!initial && isFree(initial));
  const [prompt, setPrompt] = useState(initial?.prompt ?? "");
  const [left, setLeft] = useState(initial?.left ?? "");
  const [right, setRight] = useState(initial?.right ?? "");
  const [target, setTarget] = useState(() => {
    if (!initial || isFree(initial)) return "";
    const unit = rangeOf(initial.left, initial.right).unit;
    return initial.color ?? (isDateUnit(unit) ? formatValue(initial.target, unit) : String(initial.target));
  });
  const [answer, setAnswer] = useState(initial?.answer ?? "");
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [seconds, setSeconds] = useState(String(initial?.seconds ?? DEFAULT_SECONDS));
  const [worth, setWorth] = useState(String(initial?.worth ?? DEFAULT_WORTH));
  // a free question takes off the average of the totals unless a fixed number is chosen
  const [avg, setAvg] = useState(initial ? !!initial.avg || (isFree(initial) && initial.worth === undefined) : true);
  const [step, setStep] = useState(initial?.step !== undefined ? String(initial.step) : "");
  const [practice, setPractice] = useState(!!initial?.practice);
  const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
  const color = colorEnds(left, right) && !/^\s*-?[\d.]+\s*$/.test(target);
  const q: QuestionInput = free
    ? { prompt, left: "", right: "", target: 0, answer, comment, seconds: num(seconds), ...(avg ? { avg: true } : { worth: num(worth) }), practice }
    : {
        prompt,
        left,
        right,
        target: color ? NaN : (readTarget(target, left, right) ?? NaN),
        ...(color ? { color: target.trim() } : {}),
        comment,
        seconds: num(seconds),
        worth: num(worth),
        ...(step.trim() !== "" ? { step: num(step) } : {}),
        practice,
      };
  const range = rangeOf(left, right);
  const sc = scaleOf({ left, right });
  const filled = free ? answer.trim() !== "" : target.trim() !== "";
  const problem = filled ? questionProblem(q) : null;
  const valid = prompt.trim() !== "" && filled && !problem;
  const span = `${formatValue(range.min, range.unit)}〜${formatValue(range.max, range.unit)}`;
  return (
    <form
      class="card question-card question-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave(q);
      }}
    >
      <h3>{title}</h3>
      <label>
        お題
        <input
          value={prompt}
          maxLength={80}
          required
          onInput={(e) => setPrompt(e.currentTarget.value)}
        />
      </label>
      <label>
        問題の種類
        <select value={free ? "free" : "dial"} onChange={(e) => setFree(e.currentTarget.value === "free")}>
          <option value="dial">ダイヤルで答える</option>
          <option value="free">自由回答（文字で答える）</option>
        </select>
      </label>
      {free ? (
        <label>
          正解とみなす言葉（回答がこの言葉を含めば正解。「/」で区切ると複数）
          <input value={answer} maxLength={40} required onInput={(e) => setAnswer(e.currentTarget.value)} />
        </label>
      ) : (
        <>
          <div class="question-form-ends">
            <label>
              左端
              <input
                value={left}
                maxLength={24}
                onInput={(e) => setLeft(e.currentTarget.value)}
              />
            </label>
            <label>
              右端
              <input
                value={right}
                maxLength={24}
                onInput={(e) => setRight(e.currentTarget.value)}
              />
            </label>
          </div>
          <p class="small">
            左右が「0m」「5,000m」のように数字で始まると、その範囲と単位でダイヤルを読みます。「1950年1月1日」「2000年12月31日」のように日付を入れると日付のダイヤル（「1990年1月」なら月ごと）になります。左右の両方に「明るい赤 #FF9A9A」のように色コードを入れると、色のダイヤルになります。今の範囲：{colorEnds(left, right) ? "色（左 → 正解 → 右）" : span}
          </p>
          <label>
            {colorEnds(left, right) ? "正解（色コード #BC002D か 0〜100 の位置）" : `正解（${span}）`}
            <input
              type="text"
              inputMode={colorEnds(left, right) || isDateUnit(range.unit) ? "text" : "decimal"}
              required
              value={target}
              onInput={(e) => setTarget(e.currentTarget.value)}
            />
          </label>
        </>
      )}
      <label>
        解説（省略可）
        <input
          value={comment}
          maxLength={160}
          onInput={(e) => setComment(e.currentTarget.value)}
        />
      </label>
      <label>
        所要時間（秒）
        <input
          type="number"
          min={MIN_SECONDS}
          max={MAX_SECONDS}
          step={1}
          required
          value={seconds}
          onInput={(e) => setSeconds(e.currentTarget.value)}
        />
      </label>
      {free && (
        <fieldset class="minus-choice">
          <legend>正解したときに合計からひく点数</legend>
          <label class="check">
            <input type="radio" name="minus" checked={avg} onChange={() => setAvg(true)} />
            全テーブルの合計の平均（正解発表のときの点数で計算します）
          </label>
          <label class="check">
            <input type="radio" name="minus" checked={!avg} onChange={() => setAvg(false)} />
            決まった点数
          </label>
        </fieldset>
      )}
      {(!free || !avg) && (
      <label>
        {free ? "ひく点数" : "配点（範囲の端から端までずれたときの点数）"}
        <input
          type="number"
          min={1}
          step={1}
          required
          value={worth}
          onInput={(e) => setWorth(e.currentTarget.value)}
        />
      </label>
      )}
      {!free && (
      <label>
        針の刻み（空欄なら{formatStep(sc.step, sc.unit)}{isDateUnit(sc.unit) ? "。日付のダイヤルは日数か月数" : ""}）
        <input
          type="number"
          min={0}
          step="any"
          value={step}
          placeholder={String(sc.step)}
          onInput={(e) => setStep(e.currentTarget.value)}
        />
      </label>
      )}
      <label class="check">
        <input type="checkbox" checked={practice} onChange={(e) => setPractice(e.currentTarget.checked)} />
        練習問題（点数に入れない。あそびかたのあとに出題します）
      </label>
      {problem && <p class="small error">{problem}</p>}
      {note && <p class="small">{note}</p>}
      <div class="controls-buttons">
        <button class="primary" type="submit" disabled={!valid}>
          保存
        </button>
        <button class="secondary" type="button" onClick={onCancel}>
          キャンセル
        </button>
      </div>
    </form>
  );
}

function Settings({ view, send }: { view: View; send: Send }) {
  const admin = view.admin!;
  const [title, setTitle] = useState(view.title);
  const [prize, setPrize] = useState(admin.prize);
  const [shimaPrize, setShimaPrize] = useState(admin.shimaPrize);
  const [places, setPlaces] = useState(admin.placePrizes);
  const [givers, setGivers] = useState(admin.givers);
  return (
    <section class="panel">
      <h2>設定</h2>
      <form
        class="settings"
        onSubmit={(e) => {
          e.preventDefault();
          send({ t: "settings", title, prize, shimaPrize, placePrizes: places, givers });
        }}
      >
        <label>
          タイトル
          <input
            value={title}
            maxLength={40}
            onInput={(e) => setTitle(e.currentTarget.value)}
          />
        </label>
        <label>
          特別賞の賞品
          <input
            value={prize}
            maxLength={40}
            onInput={(e) => setPrize(e.currentTarget.value)}
          />
        </label>
        <label>
          島耕作特別賞の賞品（空欄なら表示しません）
          <input
            value={shimaPrize}
            maxLength={40}
            onInput={(e) => setShimaPrize(e.currentTarget.value)}
          />
        </label>
        {(["special", "shima"] as const).map((k) => (
          <label key={k}>
            {AWARD_NAME[k]}の賞品を提供した人（「〇〇様」なら「ご提供 〇〇様」、「〇〇から頂いた」なら賞品名の上にそのまま出ます。{k === "special" && "賞品が「A＋B」で提供した人が別々なら「〇〇様＋△△様」。"}空欄なら表示しません）
            <input value={givers[k] ?? ""} maxLength={40} onInput={(e) => setGivers({ ...givers, [k]: e.currentTarget.value })} />
          </label>
        ))}
        {([1, 2, 3] as const).map((r) => (
          <label key={r}>
            {r}位の賞品（空欄なら発表しません）
            <input value={places[r] ?? ""} maxLength={40} onInput={(e) => setPlaces({ ...places, [r]: e.currentTarget.value })} />
          </label>
        ))}
        <button class="primary" type="submit">
          保存
        </button>
      </form>
      <div class="stepper">
        <span class="stepper-label">テーブル数</span>
        <button
          class="secondary stepper-btn"
          type="button"
          aria-label="テーブルを1つ減らす"
          disabled={admin.tableCountLocked || admin.tableCount <= 1}
          onClick={() => send({ t: "settings", tableCount: admin.tableCount - 1 })}
        >
          −
        </button>
        <output class="stepper-value">{admin.tableCount}</output>
        <button
          class="secondary stepper-btn"
          type="button"
          aria-label="テーブルを1つ増やす"
          disabled={admin.tableCountLocked || admin.tableCount >= MAX_TABLES}
          onClick={() => send({ t: "settings", tableCount: admin.tableCount + 1 })}
        >
          +
        </button>
      </div>
      <p class="muted small">
        {admin.tableCountLocked
          ? "ゲームが始まったので変更できません。ゲームをリセットすると変更できます。"
          : "ゲーム開始前（最初の問題を出すまで）なら増やしたり減らしたりできます。増やしたテーブルのQRコードは「QRコード印刷」から印刷してください。"}
      </p>
      <label class="check">
        <input
          type="checkbox"
          checked={admin.hideTotals}
          onChange={(e) => send({ t: "settings", hideTotals: e.currentTarget.checked })}
        />
        合計と順位を最後の結果発表まで隠す
      </label>
      <p class="muted small">
        オンのあいだ、スクリーンには毎問の「いちばん近い」「もう一息」と、途中経過（トップからの差の散らばり。どれがどのテーブルかは出しません）だけを出します。スマホには毎問の自分のズレだけを出し、途中経過のどこにいるかは出しません。この画面には合計がそのまま出ます。
      </p>
    </section>
  );
}

function Import({ view, send }: { view: View; send: Send }) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const busy = view.phase === "open" || view.phase === "closed";
  return (
    <section class="panel">
      <h2>問題の読み込み</h2>
      <p class="muted">
        スプレッドシートで「お題・左・右・正解・解説・所要時間(秒)・配点・針の刻み」の8列を作り、範囲をコピーして貼り付けてください。
        1行目に見出し（お題・左・右・正解…）を付けると、列は好きな順に並べられ、カテゴリなど見出しにない列は読み飛ばします。見出し行がないときは、この8列をこの順に並べてください。
        左右が「0m」「5,000m」のように数字で始まると、その範囲と単位でダイヤルを読みます。正解と針の刻みはその単位で書きます（5,000mの問題なら 3776）。
        解説・所要時間・配点・針の刻みは空欄にでき、それぞれ「なし」「60秒」「100」「範囲の約1%」になります。点数は「ズレ ÷ 範囲の幅 × 配点」です。
        左右の両方に「明るい赤 #FF9A9A」「暗い赤 #4A0012」のように色コードを入れると、色のダイヤルになります。正解も「#BC002D」のように色コードで書き、左右の間の明るさにしてください。
        左右に「1950年1月1日」「2000年12月31日」のような日付を入れると、日付のダイヤルになります。正解も「1983年4月15日」のように書きます。針の刻みを「1月単位」にすると月ごと（正解は「2019年10月」）、「1年単位」にすると年ごとになります。
        左右を空欄か「x」にすると自由回答の問題になり、スマホで文字を入力して答えます。正解の欄には正解とみなす言葉を書きます。回答がその言葉を含めば正解で、配点のぶん合計から点をひきます（「/」で区切ると複数の言葉を正解にできます）。
        「カテゴリ」の列に「練習問題」と書いた行は練習問題になり、点数に入りません。
        読み込むと問題一覧が置き換わります。これまでの得点は残ります。
      </p>
      <textarea
        rows={8}
        value={text}
        placeholder={
          "お題\t左\t右\t正解\t解説\t所要時間(秒)\t配点\t針の刻み\n富士山の高さは？\t0m\t5,000m\t3776\t剣ヶ峰の標高\t45\t200\t10\n日本の国旗の赤い丸は、正確にはどんな赤？\t明るい赤 #FF9A9A\t暗い赤 #4A0012\t#BC002D\t法律では「紅色」とだけ決まっています\t60\t100\t"
        }
        onInput={(e) => setText(e.currentTarget.value)}
      />
      <div class="controls-buttons">
        <button
          class="primary"
          disabled={busy}
          onClick={() => {
            const parsed = parseQuestions(text);
            if ("error" in parsed) return setMessage(parsed.error);
            if (
              !confirm(
                `${parsed.questions.length}問を読み込みます。今の問題一覧は置き換わります。よろしいですか？`,
              )
            )
              return;
            if (send({ t: "questions", questions: parsed.questions })) {
              setMessage(`${parsed.questions.length}問を読み込みました`);
              setText("");
            }
          }}
        >
          読み込む
        </button>
        <button
          class="secondary"
          onClick={() => setText(toTsv(view.admin!.questions))}
        >
          今の問題をここに書き出す
        </button>
        {busy && <span class="muted">出題中は読み込めません</span>}
        {message && <span>{message}</span>}
      </div>
    </section>
  );
}
