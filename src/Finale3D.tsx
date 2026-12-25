import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Place, View } from "../shared/game";
import { fmt } from "./Dial";
import { Ending } from "./Ending";
import { Finale, Special } from "./Finale";
import { useFitText } from "./fit";
import { GiftWords } from "./GiftWords";
import { type Sfx, play, startLoop, stopLoop } from "./sound";
import "./three/finale3d.css";

// The words and sounds of the 表彰式 on /screen3d; the picture is three/ceremony.ts. The steps and the cue times
// are Finale.tsx's. The waiting text and the 島耕作特別賞 are shown by Finale itself; the 特別賞 is its words and
// sounds over the castle (three/castle.ts).
export function Finale3D({ view }: { view: View }) {
  const f = view.finale!;
  const opened = useRef({ shown: f.shown, special: view.special?.step ?? 0, shima: view.shima?.step ?? 0 }).current;
  if (view.credits) return <Ending view={view} />;
  if (view.special) return <Special key="special" sp={view.special} from={opened.special} over />;
  if (view.shima) return <Award key="shima" view={view} fresh={view.shima.step > opened.shima} />;
  if (f.shown === 0) return <Finale view={view} />;
  return (
    <>
      <Words view={view} live={f.shown > opened.shown} />
      {f.gift && <GiftWords key={f.gift.rank} rank={f.gift.rank} text={f.gift.text} />}
    </>
  );
}

// Finale plays only the award steps that come after it was mounted, so a new award is mounted one step early.
function Award({ view, fresh }: { view: View; fresh: boolean }) {
  const [early, setEarly] = useState(fresh);
  useLayoutEffect(() => setEarly(false), []);
  return <Finale view={early ? { ...view, special: undefined, shima: undefined, finale: { ...view.finale!, shown: 0 } } : view} />;
}

const NAME_AT: Record<number, [number, number]> = { 3: [0, 0.55], 2: [0.5, 0.8], 1: [2.3, 3] }; // the title, the names
const ALL_AT = 7.6; // after 1位, as the camera draws back: all the places together
type Now = { mode: "none" | "drum" | "place" | "all"; title: boolean; names: boolean };

function Words({ view, live }: { view: View; live: boolean }) {
  const f = view.finale!;
  const p = f.places[f.shown - 1];
  const seen = useRef({ shown: live ? f.shown - 1 : f.shown, drumming: live ? false : f.drumming });
  const timers = useRef<number[]>([]);
  const [now, setNow] = useState<Now>({ mode: "none", title: false, names: false });
  const at = (sec: number, fn: () => void) => timers.current.push(window.setTimeout(fn, sec * 1000));
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => {
    const was = seen.current;
    seen.current = { shown: f.shown, drumming: f.drumming };
    clear();
    const roll = () => startLoop(p.rank === 1 ? "podium_roll1" : "podium_roll");
    const drum: Now = { mode: "drum", title: true, names: false };
    if (f.drumming) {
      if (f.shown === was.shown + 1) {
        const held = was.shown > 0;
        if (!held) play("podium_down");
        setNow({ mode: "none", title: false, names: false });
        at(held ? 0.45 : 0.1, () => setNow(drum));
        at(held ? 1 : 1.3, roll);
      } else {
        setNow(drum);
        roll();
      }
    } else if (f.shown === was.shown && was.drumming) {
      stopLoop(0.03);
      play(`podium_hit${p.rank}` as Sfx);
      const [title, names] = NAME_AT[p.rank];
      setNow({ mode: "place", title: title === 0, names: false });
      if (title) at(title, () => setNow({ mode: "place", title: true, names: false }));
      at(names, () => setNow({ mode: "place", title: true, names: true }));
      if (p.rank === 1) {
        at(3.2, () => play("bot_fly"));
        at(ALL_AT, () => setNow({ mode: "all", title: true, names: true }));
      }
    } else {
      stopLoop();
      setNow({ mode: p.rank === 1 ? "all" : "place", title: true, names: true });
    }
  }, [f.shown, f.drumming]);
  useEffect(() => () => {
    clear();
    stopLoop();
  }, []);

  const many = p.tables.length;
  return (
    <div class="f3" aria-live="polite">
      {now.mode === "drum" && (
        <p class="f3-drum" key={`d${p.rank}`}>
          {p.rank === 1 && "そして、"}第{p.rank}位は{many > 1 && `${many}チーム`}…
        </p>
      )}
      {now.mode === "place" && !f.drumming && (
        <div class={`f3-place f3-r${p.rank}`} key={`p${p.rank}`}>
          {now.title && <p class="f3-title">{p.rank === 1 ? "優勝！" : `第${p.rank}位`}</p>}
          {now.names && <Teams p={p} />}
        </div>
      )}
      {now.mode === "all" && (
        <div class="f3-all">
          {[2, 1, 3].map((rank) => {
            const x = f.places.find((q) => q.rank === rank);
            return x ? <Column p={x} key={rank} /> : null;
          })}
        </div>
      )}
    </div>
  );
}

// the place just named, large. Tied tables have the same total, so it is said once
function Teams({ p }: { p: Place }) {
  const n = p.tables.length;
  const long = p.tables.some((t) => t.name.length > 9);
  return (
    <>
      <div class={`f3-teams ${n === 1 ? "one" : n <= 3 ? "few" : n <= 8 ? "some" : "lots"}${long ? " long" : ""}`}>
        {p.tables.map((t) => <Name key={t.n} name={t.name} />)}
      </div>
      <p class="f3-pts">合計のズレ {fmt(p.tables[0].score)}点</p>
    </>
  );
}

function Name({ name }: { name: string }) {
  const fit = useFitText<HTMLElement>(name);
  return <b class="f3-name" ref={fit}>{name}</b>;
}

// at the end: the three places side by side, in the order they stand
function Column({ p }: { p: Place }) {
  const n = p.tables.length;
  const fit = useFitText<HTMLDivElement>(p.tables.map((t) => t.name).join("\n"), "height", 0.2);
  return (
    <section class={`f3-col f3-r${p.rank}`}>
      <h3>{p.rank === 1 ? "優勝" : `第${p.rank}位`}</h3>
      {n === 1 ? <Name name={p.tables[0].name} /> : <div class="f3-ties" ref={fit}>{p.tables.map((t) => <span key={t.n}>{t.name}</span>)}</div>}
      <p>合計のズレ {fmt(p.tables[0].score)}点</p>
    </section>
  );
}
