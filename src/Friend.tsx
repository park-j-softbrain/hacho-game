import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";

// The table's own friend, the one the 3D projector shows for it: a still picture (scripts/make-friends.mjs), since phones
// don't draw in 3D. Tables beyond the pictures there are, or a picture that didn't load, get what was there before.
const HAVE = 40;
export function Friend({ n, say, class: cls, instead }: { n: number; say?: string; class?: string; instead: ComponentChildren }) {
  const [gone, setGone] = useState(n > HAVE);
  if (gone) return <>{instead}</>;
  return (
    <div class={`friend${cls ? ` ${cls}` : ""}`} aria-hidden="true">
      {say && <span class="mascot-say">{say}</span>}
      <img src={`/friends/${n}.webp`} width={360} height={360} alt="" onError={() => setGone(true)} />
    </div>
  );
}
