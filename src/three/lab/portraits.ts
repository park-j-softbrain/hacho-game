// A still of each table's friend on nothing, for the phones (public/friends/1.webp …), which never draw in 3D themselves:
// node scripts/make-friends.mjs. Drawn on black and on white; the difference between the two is how see-through it is.
import * as THREE from "three";
import type { Feel, TokenPose } from "../tokens";
import { createBuddies } from "../tokens/buddy";
import { lightScene } from "../look";
import type { Lab } from "./index";

export default async function (lab: Lab) {
  const COUNT = 40, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
  // the fonts' stylesheet comes in late (index.html); without it the numbers would be drawn in another font
  for (let i = 0; i < 100 && ![...document.fonts].some((f) => /Zen Maru/.test(f.family)); i++) await new Promise((r) => setTimeout(r, 100));
  await Promise.all(["900 80px 'Zen Maru Gothic'", "800 80px 'Shippori Mincho B1'"].map((f) => document.fonts.load(f, "0123456789"))).catch(() => {});
  const { hemi, moon } = lightScene(lab.renderer, scene); hemi.intensity = 1.25; moon.intensity = 1.5; moon.position.set(-6, 9, 14);
  const set = createBuddies(scene, Array.from({ length: COUNT }, (_, i) => i + 1));
  camera.position.set(0, 0.45, 8.6); camera.lookAt(0, 0.22, 0); camera.updateMatrixWorld();
  const pose: TokenPose = { x: 0, y: 0, z: 0, r: 1, glow: 0.35, gilt: 0, dull: 0, lit: 0.95, fade: 1, mood: "clap", since: 5, feel: "clap", felt: 5, near: 0, fly: 0, crown: false };
  (window as unknown as Record<string, unknown>).portrait = (n: number, felt: number, feel: Feel, OUT = 360) => {
    const r = lab.renderer, shot = (bg: number) => {
      scene.background = new THREE.Color(bg); r.setPixelRatio(1); r.setSize(OUT * 2, OUT * 2);
      set.begin(felt, camera); set.put(n - 1, { ...pose, feel, felt, since: felt }); set.end(); r.setRenderTarget(null); r.toneMapping = THREE.ACESFilmicToneMapping; r.render(scene, camera);
      const c = document.createElement("canvas"); c.width = c.height = OUT; const g = c.getContext("2d", { willReadFrequently: true })!; g.imageSmoothingQuality = "high"; g.drawImage(r.domElement, 0, 0, OUT, OUT);
      return { c, g, d: g.getImageData(0, 0, OUT, OUT) };
    };
    const b = shot(0), w = shot(0xffffff), back = w.d.data[1]; // white comes out of the film curve a little grey
    for (let i = 0; i < b.d.data.length; i += 4) {
      const a = Math.min(1, Math.max(0, 1 - (w.d.data[i + 1] - b.d.data[i + 1]) / back));
      for (let j = 0; j < 3; j++) b.d.data[i + j] = a > 0.004 ? Math.min(255, b.d.data[i + j] / a) : 0;
      b.d.data[i + 3] = 255 * a;
    }
    b.d.data.fill(0, 0, Math.round(OUT * 0.06) * OUT * 4); // a stray speck far above the head
    b.g.putImageData(b.d, 0, 0); return b.c.toDataURL("image/webp", 0.86);
  };
  return { at() {} };
}
