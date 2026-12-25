import { useEffect, useState } from "preact/hooks";
import type { Feat, View } from "../shared/game";
import { fmt } from "./Dial";
import { serverNow } from "./net";
import { ENDING, endingStep } from "./three/timing";
import "./ending.css";

// The ending on /screen3d: every table with what it did best, then 「Merry Christmas」. The camera is three/world.ts's
// (endingAim), on the same times. All of it follows from when it began, so a reload comes back in the middle.
// The names roll up beside the tree.

// The tables in their own order, and those on the podium last: 3位, 2位, 1位.
function endingOrder(view: View): Feat[] {
  const up = (view.finale?.places ?? []).flatMap((p) => p.tables.map((t) => t.n)), all = view.credits!.feats;
  return [...all.filter((m) => !up.includes(m.n)), ...up.flatMap((n) => all.filter((m) => m.n === n))];
}

// A long question is cut, so that what comes after it stays in the two lines
const short = (p = "") => (p.length > 24 ? `${p.slice(0, 23)}…` : p).replace(/「/g, "『").replace(/」/g, "』");

// What it did, as a title and the fact behind it
function told(f: Feat): [title: string, fact: string] {
  switch (f.kind) {
    case "exact": return ["ぴったりの達人", `${f.v}問で正解ぴったり`];
    case "closest": return ["ニアピンの名手", `${f.v}問で、会場でいちばん近い答え`];
    case "rally": return ["後半の追い上げ", `後半だけで順位を${f.v}つアップ`];
    case "steady": return ["抜群の安定感", `いちばん外した問題でも、ズレ${fmt(f.v)}点`];
    case "streak": return ["連続ヒット", `${f.v}問続けて、平均より正解に近い答え`];
    case "flash": return ["ひらめき", `「${short(f.prompt)}」に${fmt(f.v)}秒で正解`];
    case "fast": return ["即決チーム", `平均${fmt(f.v)}秒で回答`];
    case "slow": return ["じっくり相談", `平均${fmt(f.v)}秒かけて回答`];
    case "good": return ["得意の1問", f.v === 1 ? `「${short(f.prompt)}」で、会場でいちばん近い答え` : `「${short(f.prompt)}」で、会場で${f.v}番目に近い答え`];
    case "none": return ["ご参加ありがとうございました", ""];
  }
}
// Its place in the room for that, when it is a high one
const place = (f: Feat) =>
  f.kind === "good" || f.rank < 1 || f.rank > 5 ? "" : f.rank === 1 ? (f.tied ? "会場No.1タイ" : "会場No.1") : `会場${f.rank}番目`;

export function Ending({ view }: { view: View }) {
  const list = endingOrder(view), step = endingStep(list.length), over = ENDING.head + list.length * step;
  const t = (serverNow() - view.credits!.at) / 1000;
  const totals = view.credits!.totals;
  const [, redraw] = useState(0);
  const titled = t < ENDING.head, done = t >= over + ENDING.tail;
  // wakes at the next change: the names, then the end
  useEffect(() => {
    if (done) return;
    const next = titled ? ENDING.head : over + ENDING.tail;
    const id = setTimeout(() => redraw((n) => n + 1), Math.max(20, (next - t) * 1000 + 15));
    return () => clearTimeout(id);
  });
  return (
    <div class="end">
      {titled && (
        <div class="end-title">
          <small>{view.title}</small>
          <b>みんなの活躍</b>
          {totals && totals.questions > 0 && (
            <p>
              {totals.tables}チームで{totals.questions}問に挑戦
              {totals.exact > 0 && <span>正解ぴったりは、会場全体で<em>{totals.exact}</em>回</span>}
            </p>
          )}
        </div>
      )}
      {!titled && !done && (
        <Roll list={list} secs={over + ENDING.tail - ENDING.head} into={t - ENDING.head} />
      )}
      {done && (
        <div class="end-last">
          <b>Merry Christmas</b>
          <span>2026</span>
          <small>{view.title}</small>
        </div>
      )}
    </div>
  );
}

function Roll({ list, secs, into }: { list: Feat[]; secs: number; into: number }) {
  const [from] = useState(into); // where it was when it came on: changing it later would make the names jump
  return (
    <div class="end-roll">
      <div class="end-list" style={{ animationDuration: `${secs}s`, animationDelay: `${-from}s` }}>
        {list.map((f) => <Entry key={f.n} f={f} />)}
      </div>
    </div>
  );
}

function Entry({ f }: { f: Feat }) {
  const [title, fact] = told(f), at = place(f);
  return (
    <section class={`end-one ${f.kind}`}>
      {f.won.length > 0 && <div class="end-won">{f.won.map((w) => <i key={w}>{w}</i>)}</div>}
      <h3>{f.name}</h3>
      <b>{title}{at && <i>{at}</i>}</b>
      {fact && <p>{fact}</p>}
    </section>
  );
}
