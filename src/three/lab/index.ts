// /lab3d?part=room shows one piece of the 3D world alone in the real night scene, without a game.
// A piece is three/lab/<part>.ts, whose default export builds it and returns what to do at t seconds.
// Pictures of chosen moments: node scripts/shoot-lab.mjs room outdir 0,1.5,3
import * as THREE from "three";
import { FOG, createFinish, createRenderer, lightScene } from "../look";
import { type Scenery, createScenery } from "../scenery";
import { type Specks, createSpecks } from "../specks";

export type Lab = {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; scenery: Scenery; specks: Specks;
  hemi: THREE.HemisphereLight; moon: THREE.DirectionalLight;
  lit: number; // how lit the night is, 0–1: a piece may change it in at()
  look(v: number[]): void; // camera: x y z, then the point it looks at
};
export type Piece = { at(t: number, dt: number): void; length?: number };

export async function startLab(host: HTMLElement) {
  const part = new URLSearchParams(location.search).get("part") ?? "";
  const parts = import.meta.glob<{ default: (lab: Lab) => Piece | Promise<Piece> }>("./*.ts");
  const renderer = createRenderer(), scene = new THREE.Scene(), fog = new THREE.FogExp2(FOG, 0.0095); scene.fog = fog;
  const W = innerWidth, H = innerHeight, camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 400);
  host.append(renderer.domElement); renderer.setSize(W, H);
  const lights = lightScene(renderer, scene), scenery = createScenery(scene), specks = createSpecks(scene, 12000);
  const composer = createFinish(renderer, scene, camera); composer.setSize(W, H);
  specks.scale(H / (2 * Math.tan(Math.PI / 9)));
  const lab: Lab = { scene, camera, renderer, scenery, specks, ...lights, lit: 0.95, look(v) { camera.position.set(v[0], v[1], v[2]); camera.lookAt(v[3], v[4], v[5]); } };
  const piece = await (await parts[`./${part}.ts`]()).default(lab);
  await document.fonts.ready;
  let last = 0;
  const show = (t: number) => {
    specks.begin(); piece.at(t, Math.max(0, Math.min(0.1, t - last))); last = t;
    lights.hemi.intensity = lab.lit; lights.moon.intensity = 1.6 * lab.lit; scene.environmentIntensity = 0.12 + 0.88 * lab.lit;
    fog.color.setHex(FOG).multiplyScalar(0.1 + 0.9 * lab.lit); scenery.update(lab.lit, t, true, fog); specks.end(); composer.render();
  };
  let held = false;
  // for shoot-lab.mjs: runs up to t in steps (so that anything that builds up over time is right) and returns the picture
  (window as unknown as Record<string, unknown>).labShot = (t: number) => { held = true; if (t < last) last = 0; for (let x = last + 1 / 30; x < t; x += 1 / 30) piece.at(x, 1 / 30); show(t); return renderer.domElement.toDataURL("image/jpeg", 0.9); };
  const t0 = performance.now(), tick = () => { if (held) return; requestAnimationFrame(tick); show(((performance.now() - t0) / 1000) % (piece.length ?? 1e9)); };
  setTimeout(tick, 500);
}
