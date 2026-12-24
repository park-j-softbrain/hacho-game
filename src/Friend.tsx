import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";

// The table's own friend, the one the 3D projector shows for it: a still picture (scripts/make-friends.mjs), since phones
// don't draw in 3D. Tables beyond the pictures there are, or a picture that didn't load, get what was there before.
const HAVE = 40;
const YAY = "yay/"; // the same ones with both hands up: node scripts/make-friends.mjs public/friends/yay with FEEL=glad FELT=0.5
export const loadYay = (n: number) => { if (n <= HAVE) new Image().src = `/friends/${YAY}${n}.webp`; };
// pose glare: fists up, for the 島耕作特別賞's fight: node scripts/make-friends.mjs public/friends/glare with FEEL=glare FELT=0.8
export function Friend({ n, say, class: cls, yay, pose, instead }: { n: number; say?: string; class?: string; yay?: boolean; pose?: "glare"; instead: ComponentChildren }) {
  const [gone, setGone] = useState(n > HAVE);
  if (gone) return <>{instead}</>;
  return (
    <div class={`friend${cls ? ` ${cls}` : ""}`} aria-hidden="true">
      {say && <span class="mascot-say">{say}</span>}
      <img src={`/friends/${pose ? `${pose}/` : yay ? YAY : ""}${n}.webp`} width={360} height={360} alt="" onError={() => setGone(true)} />
    </div>
  );
}
