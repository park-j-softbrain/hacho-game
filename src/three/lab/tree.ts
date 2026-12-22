// The big tree through the evening. Every 2 s the next step, grown during the first second of it:
//   0–12 s   from the ceremony's camera, grow 0, .15, .3, .5, .75, 1 (with stand-in balls and podium at 1)
//   12–24 s  the same from the question's camera
//   24–28 s  the ceremony, star 0 → 1 (25–26.5 s) · 28–32 s the winner's instant: blaze (peak 28.5–30 s)
//   32–34 s  grow 1 in the dark (lit .15) · ?n=60 sets the number of balls
import * as THREE from "three";
import { createBigTree } from "../bigtree";
import { PODIUM_D, STAND, TREE, fromTree, groundY } from "../places";
import type { Lab } from "./index";

export default function (lab: Lab) {
  const tree = createBigTree(lab.scene), G = [0, 0.15, 0.3, 0.5, 0.75, 1], n = Number(new URLSearchParams(location.search).get("n") ?? 23);
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const show = new THREE.Group(); lab.scene.add(show);
  const p = new THREE.Vector3(), [cx, cz] = fromTree(30), cam = new THREE.Vector3(cx, 4, cz), ball = new THREE.SphereGeometry(0.46, 32, 20), white = new THREE.MeshStandardMaterial({ color: 0xc4defc, roughness: 0.15, emissive: 0x9cc8f4, emissiveIntensity: 0.35 });
  for (let i = 0; i < n; i++) {
    const k = tree.hook(i, n, p), m = new THREE.Mesh(ball, white); m.position.copy(p); m.scale.setScalar(k); show.add(m);
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!; g.font = "bold 76px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#0a1c44"; g.fillText(String(i + 1), 64, 70);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) })); s.position.copy(p).add(cam.clone().sub(p).setLength(0.5 * k)); s.scale.setScalar(0.92 * k); show.add(s);
  }
  for (const [s, h] of [[-3.7, 2], [0, 3], [3.7, 1.5]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(3.6, h, 2.4), new THREE.MeshStandardMaterial({ color: 0x0b1c40, roughness: 0.4 })), [x, z] = fromTree(PODIUM_D, s); b.position.set(x, groundY(x, z) + h / 2, z); b.rotation.y = TREE.turn; show.add(b); }
  return {
    length: 34,
    at(t: number) {
      const i = Math.floor((t % 12) / 2), wide = t >= 12 && t < 24, u = (t % 12) - i * 2;
      const grow = t >= 24 ? 1 : i ? G[i - 1] + (G[i] - G[i - 1]) * ss(0, 1, u) : 0;
      if (wide) lab.look(STAND.wide); else lab.look([cx, 4, cz, TREE.x, 7, TREE.z]);
      show.visible = !wide && grow === 1; lab.lit = t >= 32 ? 0.15 : 0.95;
      tree.update({ now: t, lit: lab.lit, grow, star: ss(25, 26.5, t), blaze: ss(28, 28.5, t) * (1 - ss(30, 32, t)) }, lab.specks);
    },
  };
}
