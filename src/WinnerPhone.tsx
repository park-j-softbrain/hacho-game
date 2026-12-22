import { useFitText } from "./fit";
import "./winner-phone.css";

// The phones' part of 1位's announcement, in a darkened hall: every phone goes dark, then only the
// winning tables' phones blaze gold.

// Near black. off: it lifts slowly, showing the page underneath (and never comes in between until then).
export function Dim({ on }: { on: boolean }) {
  return (
    <div class={`dim${on ? "" : " dim-off"}`} aria-hidden={!on}>
      <p>スクリーンをご覧ください</p>
    </div>
  );
}

// [left %, top %, size in vmin, delay s]: kept off the middle, where the words are
const SPARKS = [
  [8, 8, 9, 0], [84, 6, 7, 0.7], [66, 14, 4, 1.5], [22, 19, 5, 1.1], [91, 27, 9, 0.3], [5, 36, 6, 1.8],
  [12, 62, 8, 0.9], [88, 58, 5, 1.3], [95, 77, 8, 0.1], [4, 84, 5, 0.5], [30, 92, 9, 1.6], [72, 89, 6, 1],
  [52, 95, 4, 0.2], [44, 5, 5, 1.9],
];

// enter: it has just been announced, so the light floods in (a page opened later is simply lit)
export function WinnerPhone({ n, name, enter }: { n: number; name: string; enter: boolean }) {
  const fit = useFitText<HTMLParagraphElement>(name);
  return (
    <div class={`winner${enter ? " winner-enter" : ""}`} role="status">
      <i class="winner-rays" aria-hidden="true" />
      <i class="winner-breath" aria-hidden="true" />
      {SPARKS.map(([x, y, size, delay]) => (
        <i class="winner-spark" aria-hidden="true" style={{ left: `${x}%`, top: `${y}%`, width: `${size}vmin`, height: `${size}vmin`, animationDelay: `${delay}s` }} />
      ))}
      <div class="winner-body">
        <svg class="winner-crown" viewBox="-30 -26 60 48" aria-hidden="true">
          <path d="M-22,10 L-26,-14 L-11,-2 L0,-20 L11,-2 L26,-14 L22,10 Z" />
          <rect x={-22} y={12} width={44} height={8} rx={2} />
          <circle cx={-26} cy={-15} r={3} />
          <circle cx={0} cy={-21} r={3.5} />
          <circle cx={26} cy={-15} r={3} />
        </svg>
        <p class="winner-title display">優勝！</p>
        <p class="winner-name display" ref={fit}>
          {name}
        </p>
        {name !== `テーブル${n}` && <p class="winner-no">テーブル{n}</p>}
        <p class="winner-ask">スマホを高くかかげて！</p>
      </div>
    </div>
  );
}
