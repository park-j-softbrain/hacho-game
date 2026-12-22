// The mascot's scenes, Santa and close-ups (node scripts/shoot-lab.mjs friends outdir 12,20,…):
//   0–150     the question camera, in the real loop: Santa 2–13, 52–63, 102–113; behind the tree 17–29; skating 33–47;
//             the roof 67–80; the treetops 85–98; the snowman and the snowball fight 116–145
//   150–158   the mascot close up: normal, happy, think, from the side (2 s each)
//   160–167   Santa's pass before the big tree, from the 表彰式's camera
//   170–181   Santa close beside, flying (to look at the models)
import type { Lab } from "./index";
import { STAND, TREE, fromTree, groundY } from "../places";
import { PASS_SECONDS, createConcierge, createPlay, createSanta } from "../friends";

export default function (lab: Lab) {
  const play = createPlay(lab.scene, lab.specks), santa = createSanta(lab.scene, lab.specks), me = createConcierge(lab.scene);
  const [cx, cz] = fromTree(8), cy = groundY(cx, cz) + 0.05, [ex, ez] = fromTree(30);
  return {
    length: 182,
    at(t: number) {
      const { lit } = lab, close = t >= 150 && t < 160, pass = t >= 160 && t < 170 ? (t - 160) / PASS_SECONDS : null, model = t >= 170;
      play.update({ now: t, lit, place: t < 150 ? "lake" : "none" });
      santa.update({ now: model ? 58 + (t - 170) * 0.1 : close ? 20 : t, lit, pass });
      const k = Math.floor((t - 150) / 2);
      me.set(close ? { x: cx, y: cy, z: cz, yaw: [0.25, -0.25, 0.1, 1.25, 2.6][k] ?? 0, mood: (["normal", "happy", "think"] as const)[k] ?? "normal" } : null, t, lit);
      if (close) lab.look([cx, cy + 1.35, cz + 4, cx, cy + 1.03, cz]);
      else if (model) lab.look([-14, 21, -20, -13, 21, -36]);
      else if (pass !== null) lab.look([ex, 4, ez, TREE.x, 7, TREE.z]);
      else lab.look(STAND.wide);
    },
  };
}
