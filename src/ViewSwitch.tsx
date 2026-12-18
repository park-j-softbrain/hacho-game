import { useEffect, useState } from "preact/hooks";
import { setMuted, useSound } from "./sound";

// The projector's sound switch: shows while the mouse moves and fades out after a few seconds, so it
// never sits on the projected picture. (It used to switch between the tables band and an equalizer
// band of totals too; the equalizer is gone.)
export function ViewSwitch() {
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    let timer = setTimeout(() => setAwake(false), 4000);
    const wake = () => {
      setAwake(true);
      clearTimeout(timer);
      timer = setTimeout(() => setAwake(false), 3000);
    };
    window.addEventListener("pointermove", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
    };
  }, []);
  return (
    <div class={`view-switch${awake ? "" : " asleep"}`} role="group" aria-label="音">
      <SoundButton />
    </div>
  );
}

function SoundButton() {
  const { muted } = useSound([]);
  return (
    <button class="view-switch-sound" aria-pressed={!muted} onClick={() => setMuted(!muted)}>
      {muted ? "音オフ" : "音オン"}
    </button>
  );
}

// Browsers keep a page silent until someone clicks it: say so on the projector.
export function SoundHint() {
  return <div class="sound-hint">管理画面かこの画面をクリックすると音が出ます</div>;
}
