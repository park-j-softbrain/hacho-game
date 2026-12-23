import { CUTS, type Cut, FREE } from "./three/timing";
import { useEffect, useRef, useState } from "preact/hooks";
import type { TableRow, View } from "../shared/game";
import { serverNow } from "./net";
import { play } from "./sound";
import { isNight } from "./ui";

// The projector's reveal, played as a little show when it happens live:
// a second of silence, then the answer line swings in, then the results (the
// drumroll is kept for the 表彰式). A page opened
// in the middle of a reveal just shows the results.
export const PAUSE_MS = 1000;
export const SWEEP_MS = 2000; // matches .target-sweep in style.css
const SHOW_MS = PAUSE_MS + SWEEP_MS;
// After the results show, the tables band drops its bars at +1.8 s and settles
// the ranks at +3.6 s (style.css); the HP sounds follow those.
const BARS_MS = 1800;
const SETTLED_MS = 3400;
const CLOSE = 5; // a miss this small counts as a hit for the "correct" sound

export type Stage = "pause" | "sweep" | "done";

export function useReveal(view: View | null) {
  const [, bump] = useState(0);
  const prev = useRef<{ phase?: string; qid?: string | null }>({});
  const start = useRef<number | null>(null);
  // The totals as they stood before this reveal, shown until the results do.
  const before = useRef<TableRow[]>([]);

  if (view) {
    const p = prev.current;
    if (view.phase !== p.phase || view.qid !== p.qid) {
      const live = view.phase === "reveal" && (p.phase === "open" || p.phase === "closed") && view.qid === p.qid;
      start.current = live ? Date.now() : view.phase === "reveal" ? start.current : null;
      prev.current = { phase: view.phase, qid: view.qid };
    }
    if (view.phase !== "reveal") before.current = view.tables;
  }

  const at = start.current;
  const free = !!view?.question?.free;
  useEffect(() => {
    if (at == null) return;
    const timers = [
      setTimeout(() => {
        if (!free) play("needle_sweep"); // a free-input question has no needle to sweep
        bump((x) => x + 1);
      }, PAUSE_MS),
      setTimeout(() => bump((x) => x + 1), SHOW_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [at]);

  const elapsed = at == null ? Infinity : Date.now() - at;
  const stage: Stage = elapsed < PAUSE_MS ? "pause" : elapsed < SHOW_MS ? "sweep" : "done";
  return { stage, before: before.current, live: at != null };
}

// The last question that counts; of one alone nothing is made.
export const isLast = (view: View) => !!view.question && !view.question.practice && view.qCount > 1 && view.qNo === view.qCount;

// The long cut of the 3D reveal only for the first and the last question; the others would drag.
export const cutOf = (view: View): Cut => (!view.question?.practice && (view.qNo === 1 || view.qNo === view.qCount) ? "full" : "short");

// A phone's side of the reveal: whether the projector has shown the answer yet, so that no phone gives it away before.
// True at once for a page opened (or reloaded) after it began.
export function useAnswerOut(view: View): boolean {
  const s = useRef({ phase: "", qid: null as string | null, from: -Infinity }).current;
  const [, bump] = useState(0);
  if (view.phase !== s.phase || view.qid !== s.qid) {
    if (view.phase === "reveal") s.from = view.qid === s.qid && (s.phase === "open" || s.phase === "closed") ? performance.now() : -Infinity;
    s.phase = view.phase;
    s.qid = view.qid;
  }
  const wait = (view.question?.free ? FREE.done : CUTS[cutOf(view)].win) * 1000 + 300;
  useEffect(() => {
    if (view.phase !== "reveal" || !isFinite(s.from)) return;
    const t = setTimeout(() => bump((n) => n + 1), Math.max(0, s.from + wait - performance.now()) + 20);
    return () => clearTimeout(t);
  }, [view.phase, view.qid]);
  return performance.now() - s.from >= wait;
}

// The other sounds, keyed off changes in what the server sends.
export function useScreenSounds(view: View | null, stage: Stage, live: boolean, hp: boolean) {
  const last = useRef<{ phase?: string; qid?: string | null; online?: number; howto?: number }>({});
  const timeUp = useRef<string | null>(null);

  // phase changes: a new question, answering closed, a table joining (the finale plays its own),
  // and the あそびかた slides and the 「ここから本番！」 card
  useEffect(() => {
    if (!view) return;
    const p = last.current;
    const online = view.tables.filter((t) => t.online).length;
    if (p.phase !== undefined) {
      if (view.phase === "howto" && view.howto !== undefined) {
        // from the lobby the opening film plays its own sound instead (Screen.tsx Opening)
        if (p.phase !== "howto") {
          if (!(p.phase === "lobby" && view.howto === 1 && isNight())) play(view.howto === 1 ? "howto_start" : "slide");
        } else if (view.howto !== p.howto) play("slide");
        // slides 2–4 play their own sounds as their example acts out (Screen.tsx HowtoDemo)
      }
      if (view.phase === "kickoff" && p.phase !== "kickoff") play("kickoff");
      if (view.phase === "open" && (p.phase !== "open" || p.qid !== view.qid)) play(isLast(view) ? "r3_last" : "question_start");
      if (view.phase === "closed" && p.phase === "open" && timeUp.current !== view.qid) {
        timeUp.current = view.qid;
        play("time_up");
      }
      if (view.phase === "lobby" && p.online !== undefined && online > p.online) play("join");
    }
    last.current = { phase: view.phase, qid: view.qid, online, howto: view.howto };
  });

  // the last ten seconds tick, then time is up
  const open = view?.phase === "open" ? view : null;
  useEffect(() => {
    if (!open) return;
    let shown = Math.ceil((open.deadline - serverNow()) / 1000);
    const t = setInterval(() => {
      const secs = Math.ceil((open.deadline - serverNow()) / 1000);
      if (secs === shown) return;
      shown = secs;
      if (secs >= 1 && secs <= 10) play("tick");
      if (secs === 0 && timeUp.current !== open.qid) {
        timeUp.current = open.qid;
        play("time_up");
      }
    }, 100);
    return () => clearInterval(t);
  }, [open?.qid, open?.deadline]);

  // the results: correct or wrong, then the healthbars
  const done = live && stage === "done" ? view?.qid : null;
  useEffect(() => {
    const result = view?.result;
    if (!view || !done || !result) return;
    const misses = Object.keys(result.ranks).map((n) => result.points[Number(n)] ?? Infinity);
    // a free-input question: someone got it right; a dial question: someone came close
    const hit = view.question?.free ? misses.some((p) => p < 0) : misses.length && Math.min(...misses) <= CLOSE;
    // the closest within 1 point gets its own big sound: pittari_b for ぴったり (on the 正解), pittari_a for EXCELLENT
    if (result.pittari !== undefined) play(result.pittari === 0 ? "pittari_a" : "pittari_b");
    else play(hit ? "correct" : "miss");
    if (!hp || view.question?.practice) return; // practice takes no HP
    const max = Math.max(1, view.maxScore);
    const low = view.tables.some((t) => {
      const was = max - (t.score - (result.points[t.n] ?? 0));
      const now = max - t.score;
      return now / max < 0.2 && was / max >= 0.2;
    });
    const timers = [setTimeout(() => play("hp_down"), BARS_MS)];
    if (low) timers.push(setTimeout(() => play("hp_low"), SETTLED_MS));
    return () => timers.forEach(clearTimeout);
  }, [done]);
}
