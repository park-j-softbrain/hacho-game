import { useEffect, useRef } from "preact/hooks";
import { type View, gotRight } from "../shared/game";
import { type Sfx, play } from "./sound";
import { BURSTS as CASTLE_BURSTS } from "./three/castle";
import { BURSTS, CROWN, SANTA } from "./three/ceremony";
import { FAR, LOOP, SCENES } from "./three/friends";
import { CHICKS_AT, EVERY, BUMP, RABBITS_FROM, TUMBLE } from "./three/critters";
import { DUEL, FREE, GAPS, ROUTINE } from "./three/timing";

// The sounds of what moves on /screen3d: the tables' friends, the fireworks, and the company round the lake. Those on the
// timeline of a question's end are cued in Screen3D.tsx (useShow) with these helpers.
export type Cue = [seconds: number, f: () => void];
const cue = (t: number, name: Sfx, rate = 1, vol = 1): Cue => [t, () => play(name, rate, vol)];
const FIVE = [0, 2, 4, 7, 9];
export const noteOf = (k: number, n: number) => { const i = Math.floor((k / Math.max(1, n)) * 10); return 2 ** ((FIVE[i % 5] + 12 * Math.floor(i / 5)) / 12); }; // two octaves from the first to the last

// the winner's routine (joy in three/toykit.ts): a somersault, round on its head, a freeze, and a twirl
const routine = (at: number, vol = 1): Cue[] => [cue(at + ROUTINE.flip, "r3_trick", 0.95, vol), cue(at + ROUTINE.spin, "r3_spin", 1, vol), cue(at + ROUTINE.twirl, "r3_trick", 1.1, vol)];
// how the friends take the answer: win, when the closest turns gold; back, when the ornament sets off for the tree
export function reactions(view: View, win: number, back: number): Cue[] {
  const r = view.result, out: Cue[] = [];
  if (!r?.best) out.push(cue(win, "r3_aww")); // nobody answered
  else {
    out.push(...routine(win, 0.8));
    if (r.pittari === undefined) out.push(cue(win + 0.4, "r3_cheer")); // the ぴったり sounds bring their own applause
    if (r.pittari === undefined && r.worst && r.worst.miss !== r.best.miss && r.worst.miss > 12) out.push(cue(win + 1, "r3_aww", 1.1, 0.7)); // as the farthest one's tears come
  }
  if (!view.question?.practice) out.push(cue(back, "r3_grow"));
  return out;
}

// a free question: the right ones dance together, the snow comes down on the others
export function quizReactions(view: View): Cue[] {
  const right = view.tables.filter((t) => gotRight(view.result, t.n)).length, wrong = (view.answers ?? []).filter((a) => a.text).length - right, out: Cue[] = [cue(0, "r3_wait")];
  if (wrong) out.push(cue(FREE.done + 0.33, "r3_snow", 0.65, 3));
  if (right) out.push(cue(FREE.done + 0.6, "r3_cheer"), ...routine(FREE.done), ...(view.question?.practice ? [] : [cue(FREE.back, "r3_grow")]));
  else out.push(cue(FREE.done + 1, "r3_aww"));
  return out;
}

// The AI concierge's scenes and Santa (three/friends.ts), in seconds from the start of their loop
const S = SCENES;
const AROUND: [number, Sfx, number?][] = [
  [S.peek[0] + 3.05, "r3_snow"], [S.peek[0] + 8, "r3_hup"], [S.peek[0] + 10.4, "r3_snow", 0.9],
  [S.skate[0] + 0.3, "r3_skate"], [S.skate[0] + 5.9, "r3_hup", 1.2], [S.skate[0] + 9.7, "r3_skate", 1.1],
  [S.roof[0] + 0.15, "r3_snow", 1.1], [S.roof[0] + 1.1, "r3_hup"], [S.roof[0] + 2, "r3_snow", 1.2], [S.roof[0] + 4, "r3_skate", 1.4], [S.roof[0] + 5.7, "r3_hup", 1.2], [S.roof[0] + 7.2, "r3_snow", 0.75], [S.roof[0] + 10.4, "r3_hup"], [S.roof[0] + 11, "r3_snow", 0.85],
  ...[0.9, 2.2, 3.6, 5, 6.5, 7.8, 8.9].flatMap((t, i): [number, Sfx, number?][] => [[S.treetops[0] + t, "r3_snow", 1.1], [S.treetops[0] + t + 0.16, "r3_hup", 0.9 + 0.08 * i]]).slice(0, -1),
  ...[3, 6.7, 9].map((t): [number, Sfx, number?] => [S.snowman[0] + t, "r3_snow", 0.8]), [S.snowman[0] + 9.7, "r3_hup"], [S.snowman[0] + 10.5, "r3_hup", 1.1], [S.snowman[0] + 13.1, "r3_snow"],
  [S.snowman[0] + 15.4, "r3_hup", 1.3], [S.snowman[0] + 16.1, "r3_snow", 1.3], [S.snowman[0] + 18.7, "r3_hup", 0.9], [S.snowman[0] + 19.85, "r3_snow", 1.1], [S.snowman[0] + 20.9, "r3_hup", 1.3], [S.snowman[0] + 21.6, "r3_snow", 0.7], [S.snowman[0] + 23.4, "r3_hup", 1.1], [S.snowman[0] + 24.2, "r3_hup", 1.2], [S.snowman[0] + 27.2, "r3_snow"],
];

for (let t = CHICKS_AT; t < LOOP; t += EVERY) AROUND.push([t + 7.6, "r3_skate", 1.2], [t + BUMP, "r3_hup", 1.4], [t + BUMP + 1.3, "r3_snow", 1.2]);
for (const [from, till] of [[RABBITS_FROM[0], S.snowman[0]], [RABBITS_FROM[1], LOOP + S.skate[0]]]) for (let t = from + TUMBLE; t < till - 2; t += 20) AROUND.push([(t + 0.6) % LOOP, "r3_snow", 1.1]);

const run = (cues: Cue[]) => { const timers = cues.map(([t, f]) => setTimeout(f, t * 1000)); return () => timers.forEach(clearTimeout); };
const pops = (at: number[], vol: number): Cue[] => at.filter((t, i) => i === 0 || t - at[i - 1] > 0.12).map((t, i) => cue(t, "r3_pop", 0.8 + 0.09 * ((i * 3) % 5), vol));

// higher with every answer: whole tones when there are few tables, half tones when there are many
const climb = (k: number, n: number) => 0.72 * 2 ** (((k - 1) * Math.min(2, 22 / Math.max(1, n - 1))) / 12);
export function useMoveSounds(view: View | null, isDialRound: (v: View) => boolean) {
  const was = useRef<{ view: View; answered: Set<number>; online: Set<number> } | null>(null);
  const free = useRef(0); // when the next bell may ring
  useEffect(() => {
    if (!view) return;
    const p = was.current, answered = new Set(view.tables.filter((t) => t.answered).map((t) => t.n)), online = new Set(view.tables.filter((t) => t.online).map((t) => t.n));
    was.current = { view, answered, online };
    if (!p) return; // the page has just opened
    const moved = view.phase !== p.view.phase, now = performance.now();
    if (view.phase === "open" && p.view.phase === "open" && p.view.qid === view.qid) {
      const fresh = [...answered].filter((n) => !p.answered.has(n)).length;
      // many at once ring one after another, and past three waiting the rest go without
      for (let i = 0; i < fresh && free.current < now + 330; i++) {
        const at = Math.max(now, free.current);
        free.current = at + 110;
        const rate = climb(answered.size - fresh + i + 1, view.tables.length);
        setTimeout(() => play("r3_answer", rate), at - now);
      }
    }
    // one wakes up in the lobby, just after the bell of 「参加！」
    if (view.phase === "lobby" && !moved) for (const n of [...online].filter((n) => !p.online.has(n)).slice(0, 2)) setTimeout(() => play("r3_hello", 0.85 + 0.07 * (n % 6)), 180);
    if (moved && view.phase === "finale") play("r3_tree");
    else if (moved && p.view.phase === "finale" && view.phase !== "lobby") play("r3_home");
    else if (moved && p.view.phase === "reveal" && isDialRound(p.view) && p.view.answers?.length && (view.phase === "open" || view.phase === "scores")) play("r3_down");
  }, [view]);

  // 途中経過: those in front crow, those far behind despair (gap_show is the sound of them landing)
  const gaps = !!view && view.phase === "scores" && view.secret && !!view.spread, had = useRef<boolean | null>(null);
  useEffect(() => {
    if (!view) return;
    const opened = had.current === null; had.current = gaps;
    if (!gaps || opened) return;
    return run([cue(0.3, "r3_snow", 0.9, 1.4), cue(GAPS.feel + 0.25, "r3_cheer", 1.05, 0.8), cue(GAPS.feel + 0.1, "r3_trick", 1, 0.8), ...(view.spread!.bands.length > 1 ? [cue(GAPS.feel + 1.5, "r3_aww", 0.95)] : [])]);
  }, [!view, gaps]);

  // the 表彰式: what goes on after the name is out (the podium_* and sp_* sounds are the moment itself)
  const f = view?.phase === "finale" ? view.finale : undefined, sp = view?.special;
  const act = !f || view!.shima ? "" : sp ? `sp${sp.step}${sp.drumming}` : `${f.shown}${f.drumming}`, before = useRef("");
  useEffect(() => {
    const p = before.current; before.current = act;
    // several equally close for the 特別賞: they fly down to the stage and fight until the roll stops (three/duel.ts)
    if (sp?.duel && sp.drumming && p && p !== act)
      return run([cue(0.25, "r3_trick"), cue(0.45, "r3_trick", 1.12, 0.8), cue(DUEL.land - 0.05, "r3_snow", 1.2), cue(DUEL.bell - 0.1, "r3_bell"), ...Array.from({ length: 120 }, (_, i) => cue(DUEL.bell + 0.2 + i * DUEL.bout, "r3_scuffle", [1, 1.06, 0.95, 1.1][i % 4]))]);
    if (!act || !p.endsWith("true") || p.slice(0, -4) !== act.slice(0, -5) || !act.endsWith("false")) return; // only as a drumroll stops
    if (sp) {
      const late = sp.duel ? DUEL.end : 0;
      return run([...(late ? [cue(0, "r3_blow")] : []), ...pops(CASTLE_BURSTS.map((t) => t + late), 0.8), cue(3.1 + late, "r3_hup", 1, 1.6)]);
    }
    const rank = f!.places[f!.shown - 1]?.rank;
    if (rank !== 1) return run([cue(1.2, "r3_cheer", rank === 2 ? 1.05 : 1), cue(1.28, "r3_trick"), cue(3.68, "r3_trick", 1.1)]);
    return run([...pops(BURSTS, 0.9), cue(CROWN, "r3_crown"), [SANTA[0], () => play("r3_santa", 1, 1.3, 3)]]);
  }, [act]);

  // Santa's bells, while the tables talk; a question that opens as he is passing joins in from there
  const quiet = !!view && view.phase === "open";
  useEffect(() => {
    if (!quiet) return;
    const t = (((performance.now() / 1000 - FAR.from) % FAR.every) + FAR.every) % FAR.every, on = t < FAR.take - 1.5;
    const next: Cue[] = Array.from({ length: 12 }, (_, i) => [(i + 1) * FAR.every - t, () => play("r3_santa")]);
    return run(on ? [[0, () => play("r3_santa", 1, 1, t)], ...next] : next);
  }, [quiet]);

  // while the tables talk, the company round the lake is heard, softly; the world runs on this same clock
  const talking = !!view && view.phase === "open";
  useEffect(() => {
    if (!talking) return;
    const t = (performance.now() / 1000) % LOOP;
    return run(AROUND.map(([at, name, rate]) => cue((at - t + LOOP) % LOOP, name, rate)));
  }, [talking, view?.qid]);
}
