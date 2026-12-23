import { useEffect, useState } from "preact/hooks";
import type { Moment, View } from "../shared/game";
import { fmt } from "./Dial";
import { serverNow } from "./net";
import { ENDING, endingStep } from "./three/timing";
import "./ending.css";

// The ending on /screen3d: every table with its best moment, then 「Merry Christmas」. The camera is three/world.ts's
// (endingAim), on the same times. All of it follows from when it began, so a reload comes back in the middle.
// The names roll up beside the tree.

// The tables in their own order, and those on the podium last: 3位, 2位, 1位.
function endingOrder(view: View): Moment[] {
  const up = (view.finale?.places ?? []).flatMap((p) => p.tables.map((t) => t.n)), all = view.credits!.moments;
  return [...all.filter((m) => !up.includes(m.n)), ...up.flatMap((n) => all.filter((m) => m.n === n))];
}

const said = (m: Moment) =>
  m.kind === "exact" ? "ぴったり！" : m.kind === "best" ? "いちばん近い！" : m.kind === "near" ? "EXCELLENT！" : m.kind === "right" ? "正解！" : m.kind === "miss" ? `ズレ ${fmt(m.miss)}点` : "ご参加ありがとうございました";

export function Ending({ view }: { view: View }) {
  const list = endingOrder(view), step = endingStep(list.length), over = ENDING.head + list.length * step;
  const t = (serverNow() - view.credits!.at) / 1000;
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
          <b>みんなの名場面</b>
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

function Roll({ list, secs, into }: { list: Moment[]; secs: number; into: number }) {
  const [from] = useState(into); // where it was when it came on: changing it later would make the names jump
  return (
    <div class="end-roll">
      <div class="end-list" style={{ animationDuration: `${secs}s`, animationDelay: `${-from}s` }}>
        {list.map((m) => <Entry key={m.n} m={m} />)}
      </div>
    </div>
  );
}

function Entry({ m }: { m: Moment }) {
  return (
    <section class={`end-one ${m.kind}`}>
      <h3>{m.name}</h3>
      {m.prompt && <p>{m.prompt}</p>}
      <b>{said(m)}</b>
    </section>
  );
}
