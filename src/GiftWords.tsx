import { useEffect, useState } from "preact/hooks";
import { useFitText } from "./fit";
import { play } from "./sound";
import { GIFT } from "./three/timing";
import "./gift.css";

// 3位's step has room on its right, 2位's on its left; the present (three/gift.ts) and these words go there.
export const giftSide = (rank: number): 1 | -1 => (rank === 2 ? -1 : 1);

// A giver written as 「〇〇から頂いた」 runs on into the prize's name, so it goes above it; a plain name goes below, after 「ご提供」.
export const leadsIn = (giver: string) => /(から|より)(頂|いただ|贈)/.test(giver);

// true once the present is open; its sounds go with it
export function useGift(on: boolean): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!on) return setOpen(false);
    const t = [
      setTimeout(() => play("r3_land"), GIFT.land * 1000 - 60),
      setTimeout(() => play("r3_win"), GIFT.open * 1000),
      setTimeout(() => setOpen(true), GIFT.words * 1000),
    ];
    return () => t.forEach(clearTimeout);
  }, [on]);
  return open;
}

// What a podium place gets, under its present
export function GiftWords({ rank, text }: { rank: number; text: string }) {
  const open = useGift(true);
  const fit = useFitText<HTMLElement>(text, "height");
  return (
    <div class={`gw gw-${giftSide(rank) < 0 ? "left" : "right"}${open ? " on" : ""}`} aria-live="polite">
      <span>{rank}位の賞品</span>
      <b ref={fit} class={text.length > 16 ? "long" : ""}>{text}</b>
    </div>
  );
}
