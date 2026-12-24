import type { ComponentChildren } from "preact";
import { Friend } from "./Friend";

// Fewer points win: 0点, with the crown, is the goal, and a miss (ズレ) moves a table away from it. The same ruler in
// あそびかた 3, under each question's result on the projector, and on the phones.
export type Stood = { n: number; miss: number; text?: string; far?: boolean; yay?: boolean; pop?: boolean };

export function MissScale({ top, list, right, children }: { top: number; list: Stood[]; right?: string; children?: ComponentChildren }) {
  return (
    <div class="miss-scale">
      <div class="miss-friends">
        {list.map((f) => {
          const at = 4 + (Math.min(f.miss, top) / top) * 90;
          return (
            <span key={f.n} class={`miss-friend${f.far ? " far" : " mine"}${f.pop ? " pop" : ""}`} style={{ left: `${at}%` }}>
              <Friend n={f.n} yay={f.yay} instead={<b class="miss-no">{f.n}</b>} />
              {f.text && <b class={`miss-now display${at > 55 ? " before" : ""}`}>{f.text}</b>}
            </span>
          );
        })}
      </div>
      <i class="miss-bar" aria-hidden="true" />
      <p class="miss-ends">
        <b>
          <svg viewBox="-30 -26 60 48" aria-hidden="true"><path d="M-22,10 L-26,-14 L-11,-2 L0,-20 L11,-2 L26,-14 L22,10 Z" /><rect x={-22} y={12} width={44} height={8} rx={2} /></svg>
          0点
        </b>
        <span>{children}</span>
        {right && <span>{right}</span>}
      </p>
    </div>
  );
}

// How far the ruler goes: to the farthest table, but never so short that a small miss looks like a large one
export const scaleTop = (worst: number | undefined) => Math.max(20, worst ?? 0);

// The closest and the farthest table of a question, and a few between that have room to stand
export function sample(points: Record<number, number>, answered: number[]): Stood[] {
  const all = answered.map((n) => ({ n, miss: points[n] ?? 0 })).sort((a, b) => a.miss - b.miss || a.n - b.n);
  if (!all.length) return [];
  const best = all[0], worst = all[all.length - 1], room = scaleTop(worst.miss) * 0.13, out = [best];
  for (const x of all) if (x.miss - out[out.length - 1].miss >= room * (out.length === 1 ? 1.9 : 1) && worst.miss - x.miss >= room * 1.9 && out.length < 4) out.push(x);
  if (worst.miss - best.miss >= room) out.push(worst);
  return out.map((x) => ({ ...x, far: x !== best, yay: x === best }));
}
