// The 表彰式 in 3D, at the foot of the big tree. Every table's ball hangs on the tree; during a drumroll the night
// goes dark and searchlights wander from ball to ball, then the winner's falls onto its step of the podium. The cues
// (HIT) are those the podium_* sounds were made on, see Finale.tsx. Everything follows from the state and the time.
// Places here are (s, y, d): metres to the right of the tree, up, and out from its trunk towards the lake.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Place } from "../../shared/game";
import type { Pose } from "./friends";
import { PODIUM_D, TREE, groundY, shore } from "./places";
import { GOLDEN, RING, WILLOW, drawShell } from "./fireworks";
import { type Specks, createShowSpecks } from "./specks";

export type CeremonyState = {
  ranks: number[]; shown: number; drumming: boolean; places: Place[]; // as in view.finale
  tables: number[]; // the number of each table, in the order the world's balls have
  since: number; // performance.now() / 1000 of the last change
  live: boolean; // false: the page was opened partway, show it at rest
};
type Tree = { top: THREE.Vector3; hook(i: number, n: number, out: THREE.Vector3): number };

// seconds after the second press: the ball leaves the tree, lands on its step
const HIT: Record<number, { go: number; land: number }> = { 3: { go: 0.03, land: 0.55 }, 2: { go: 0.02, land: 0.5 }, 1: { go: 2.3, land: 3 } };
export const CROWN = 5.1; // the crown settles on 1位, and the biggest fireworks
const BOT = [3.2, 4.8]; // the mascot's flight
export const SANTA = [6.4, 11.4];
const REST = 14; // from here the picture only breathes

const G0 = 0.75; // the snow round the tree
const BASE_H = 0.42;
type Step = { s: number; d: number; r: number; h: number; ink: [number, number, number] };
const STEPS: Record<number, Step> = {
  1: { s: 0, d: PODIUM_D - 0.3, r: 2.05, h: 2.75, ink: [1.25, 0.74, 0.2] },
  2: { s: -4.15, d: PODIUM_D, r: 1.8, h: 1.8, ink: [0.72, 0.9, 1.2] },
  3: { s: 4.15, d: PODIUM_D, r: 1.8, h: 1.15, ink: [1.15, 0.5, 0.2] },
};
const topOf = (rank: number) => G0 + BASE_H + STEPS[rank].h;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const fade = (t: number, k: number) => (t < 0 ? 0 : Math.exp(-t * k)); // 1 at 0, then dying away
const SIN = Math.sin(TREE.turn), COS = Math.cos(TREE.turn);
const wx = (s: number, d: number) => TREE.x + SIN * d + COS * s, wz = (s: number, d: number) => TREE.z + COS * d - SIN * s;
const world = (s: number, y: number, d: number, o = new THREE.Vector3()) => o.set(wx(s, d), y, wz(s, d));

type Key = [number, number[]];
// a smooth way through the keys that never overshoots
function along(keys: Key[], t: number): number[] {
  let i = 0; while (i < keys.length - 2 && keys[i + 1][0] <= t) i++;
  const [ta, a] = keys[i], [tb, b] = keys[i + 1], h = tb - ta, u = clamp((t - ta) / h), u2 = u * u, u3 = u2 * u;
  const slope = (n: number, j: number) => { const p = keys[n - 1], q = keys[n + 1], m = keys[n]; if (!p || !q) return 0; const s1 = (m[1][j] - p[1][j]) / (m[0] - p[0]), s2 = (q[1][j] - m[1][j]) / (q[0] - m[0]); return s1 * s2 <= 0 ? 0 : (2 * s1 * s2) / (s1 + s2); };
  return a.map((_, j) => (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * h * slope(i, j) + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * h * slope(i + 1, j));
}

// where the balls of a step stand: one large, or several side by side and in rows above each other
function seat(rank: number, j: number, n: number): { s: number; y: number; d: number; k: number } {
  const st = STEPS[rank], cols = n <= 4 ? Math.min(n, n === 4 ? 2 : 3) : Math.ceil(n / Math.ceil(n / 4)), row = Math.floor(j / cols), many = Math.min(cols, n - row * cols);
  const k = n === 1 ? (rank === 1 ? 2.5 : 2.1) : Math.min(1.75, 4.3 / cols, 6 / Math.ceil(n / cols)), r = 0.46 * k;
  return { s: st.s + (j - row * cols - (many - 1) / 2) * r * 2.12, y: topOf(rank) + r + 0.12 + row * r * 2.02, d: st.d + 0.2 - row * 0.25, k };
}

// ---- fireworks: [seconds after 1位's press, s, height, d, size, colour, kind] ----
type Shell = { t: number; s: number; y: number; d: number; r: number; c: number[]; kind: number; seed: number };
const COLOURS = [GOLDEN, [2.2, 0.45, 0.35], [0.5, 1.2, 2.4], [0.5, 1.9, 0.9], [2, 0.7, 1.7], [1.7, 1.8, 2.2]];
const shell = (t: number, s: number, y: number, r: number, c: number, kind = 0, d = -16): Shell => ({ t, s: s + 6, y, d, r: r * 1.25, c: COLOURS[c], kind, seed: t * 13.7 + s });
const SHOW: Shell[] = [
  shell(3.05, -13, 15, 5, 0), shell(3.15, 13, 15, 5, 0), shell(4.1, -10, 13, 5, 1), shell(4.6, 11, 13.5, 5, 2),
  shell(5.1, -13, 15, 7, 0, WILLOW), shell(5.15, 13, 15.5, 7, 0, WILLOW), shell(5.6, -20, 11, 5, 4), shell(6, 20, 12, 5, 3),
  shell(6.6, 12, 15, 6, 1), shell(7, -13, 15.5, 6.5, 2), shell(7.5, 19, 13, 5.5, 0, RING), shell(7.9, -20, 13, 5.5, 5),
  shell(8.4, -11, 16, 6, 0), shell(8.8, 14, 16, 6.5, 4), shell(9.3, -18, 12, 6, 3, RING), shell(9.7, 20, 13, 6, 1),
  shell(10.3, -13, 15, 8, 0, WILLOW), shell(10.5, 13, 15.5, 8, 0, WILLOW), shell(10.9, 21, 11, 5, 2), shell(11, -21, 11, 5, 1), shell(12, -12, 15, 6, 5), shell(12.7, 13, 14.5, 6, 0),
];
export const BURSTS = SHOW.map((x) => x.t); // for the sounds (moves3d.ts)
const BEAT = 3.4; // at rest, one every so many seconds
function shellsAt(t: number): Shell[] {
  const out = t < 17 ? SHOW.filter((x) => t > x.t - 1 && t < x.t + 4) : [];
  for (let k = Math.max(0, Math.floor((t - REST - 4) / BEAT)); k <= (t - REST + 1) / BEAT; k++) {
    if (hash(k + 0.3) < 0.2) continue;
    const side = k % 2 ? 1 : -1, kind = hash(k + 0.7);
    out.push(shell(REST + k * BEAT + hash(k) * 1.2, side * (10 + 11 * hash(k + 0.1)), 11.5 + 4 * hash(k + 0.2), 4.5 + 2 * hash(k + 0.4), Math.floor(hash(k + 0.5) * 6), kind < 0.25 ? WILLOW : kind < 0.4 ? RING : 0));
  }
  return out;
}

export function createCeremony(scene: THREE.Scene, tree: Tree) {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const R = (a: number, b: number) => a + (b - a) * rnd();
  const stage = new THREE.Group(); stage.position.set(TREE.x, 0, TREE.z); stage.rotation.y = TREE.turn; scene.add(stage);

  // its own dots; their size follows whatever they are drawn on (the window, or the ice's smaller picture)
  const own = createShowSpecks(scene, 8000), dots = own.dots;
  const dot = own.add;

  // ---- the podium ----
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2b84b, metalness: 1, roughness: 0.2, envMapIntensity: 1.25, emissive: 0xffa322, emissiveIntensity: 0.05 });
  const marble = new THREE.MeshPhysicalMaterial({ color: 0x0b1d40, metalness: 0.2, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.8 });
  const torus = (r: number, w: number, y: number) => { const g = new THREE.TorusGeometry(r, w, 14, 72); g.rotateX(Math.PI / 2); g.translate(0, y, 0); return g; };
  const steps = [1, 2, 3].map((rank) => {
    const st = STEPS[rank], g = new THREE.Group(); g.position.set(st.s, G0 + BASE_H, st.d); stage.add(g);
    const body = new THREE.CylinderGeometry(st.r - 0.06, st.r, st.h, 64); body.translate(0, st.h / 2, 0);
    g.add(new THREE.Mesh(body, marble));
    const metal: THREE.BufferGeometry[] = [torus(st.r, 0.1, st.h - 0.02), torus(st.r + 0.02, 0.055, st.h - 0.3), torus(st.r + 0.06, 0.12, 0.08), torus(st.r * 0.72, 0.025, st.h + 0.005)];
    // thin gold flutes, with a gap in front for the number
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2; if (Math.cos(a) > 0.78) continue;
      const f = new THREE.BoxGeometry(0.045, st.h - 0.42, 0.05); f.translate(0, st.h / 2 - 0.08, st.r - 0.01); f.rotateY(a); metal.push(f);
    }
    g.add(new THREE.Mesh(mergeGeometries(metal.map((m) => m.toNonIndexed())), gold));
    // the number, inlaid
    const ink = new THREE.MeshBasicMaterial({ map: numeral(rank, st.h), transparent: true, depthWrite: false, fog: false });
    const span = 1.24, front = new THREE.CylinderGeometry(st.r - 0.02, st.r + 0.02, st.h - 0.36, 32, 1, true, -span / 2, span); front.translate(0, st.h / 2 - 0.06, 0); g.add(new THREE.Mesh(front, ink));
    // light through the top, and the column of light over it
    const top = new THREE.MeshBasicMaterial({ map: rosette(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const disc = new THREE.CircleGeometry(st.r - 0.1, 48); disc.rotateX(-Math.PI / 2); disc.translate(0, st.h + 0.02, 0); g.add(new THREE.Mesh(disc, top));
    const shaft = new THREE.CylinderGeometry(st.r * 1.25, st.r * 0.94, 9, 48, 1, true); shaft.translate(0, st.h + 4.5, 0);
    const col = beamMat(1.4, st.ink); const column = new THREE.Mesh(shaft, col); g.add(column);
    return { rank, g, ink, top, col, column, light: 0 };
  });
  // the platform under it, with a chain of bulbs, and snow
  const BULBS = 72, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshBasicMaterial({ fog: false }), BULBS);
  {
    const L = 5.2, W = 2.6, shape = new THREE.Shape(); shape.absarc(L, 0, W, -Math.PI / 2, Math.PI / 2, false); shape.absarc(-L, 0, W, Math.PI / 2, Math.PI * 1.5, false); shape.closePath();
    const rim = (off: number, y: number, w: number) => { const pts = Array.from({ length: 120 }, (_, i) => { const p = edge(i / 120, L, W + off); return new THREE.Vector3(p[0], y, p[1]); }); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 200, w, 10, true); };
    const slab = new THREE.ExtrudeGeometry(shape, { depth: BASE_H, bevelEnabled: false, curveSegments: 40 }); slab.rotateX(-Math.PI / 2);
    const base = new THREE.Group(); base.position.set(0, G0, PODIUM_D - 0.1); stage.add(base);
    base.add(new THREE.Mesh(slab, marble), new THREE.Mesh(mergeGeometries([rim(0, BASE_H, 0.07), rim(0.1, 0.05, 0.1)]), gold));
    const M = new THREE.Matrix4();
    for (let i = 0; i < BULBS; i++) { const [x, z] = edge(i / BULBS, L, W + 0.06); bulbs.setMatrixAt(i, M.makeTranslation(x, BASE_H * 0.55, z)); bulbs.setColorAt(i, new THREE.Color(1, 1, 1)); }
    base.add(bulbs);
    const heaps: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 40; i++) { const f = i / 40, [x, z] = edge(f, L, W + 0.75 + 0.5 * rnd()), m = new THREE.SphereGeometry(1, 24, 12); if (z > 1.5 && Math.abs(x) < 3 && i % 2) continue; m.scale(R(0.9, 1.9), R(0.2, 0.42), R(0.6, 1)); m.translate(x, -0.08, z); heaps.push(m); }
    base.add(new THREE.Mesh(mergeGeometries(heaps), new THREE.MeshStandardMaterial({ color: 0xd8e8ff, roughness: 0.9, envMapIntensity: 0.2 })));
  }

  // ---- searchlights on the snow ----
  const LAMPS = [[-9.6, 10.5], [-7.6, 12.6], [7.6, 12.6], [9.6, 10.5]], UP = new THREE.Vector3(0, 1, 0);
  const beamGeo = new THREE.CylinderGeometry(1, 0.1, 1, 36, 1, true); beamGeo.translate(0, 0.5, 0);
  const beams = LAMPS.map(([s, d]) => {
    const mat = beamMat(2.2, [1, 0.8, 0.5]), mesh = new THREE.Mesh(beamGeo, mat); mesh.position.set(s, G0 + 0.45, d); stage.add(mesh);
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.7, 20, 1, true), gold), eye = new THREE.Mesh(new THREE.CircleGeometry(0.36, 20), new THREE.MeshBasicMaterial({ fog: false })); eye.rotation.x = -Math.PI / 2; eye.position.y = 0.2;
    const lamp = new THREE.Group(); lamp.position.copy(mesh.position); lamp.add(can, eye); stage.add(lamp);
    return { mat, mesh, lamp, eye: eye.material as THREE.MeshBasicMaterial, to: new THREE.Vector3(0, 9, 3), from: new THREE.Vector3(0, 9, 3), power: 0, was: 0 };
  });

  // ---- 1位: the pillar from the sky, the rays behind the ball, the wave over the snow, the crowns ----
  const pillars = ([[0.55, 2.2, 3], [2.1, 2.4, 0.42]]).map(([r, p, k]) => {
    const g = new THREE.CylinderGeometry(r * 1.4, r, 70, 40, 1, true); g.translate(0, 35, 0);
    const mat = beamMat(p, [k, k * 0.82, k * 0.46]), m = new THREE.Mesh(g, mat); m.position.set(0, topOf(1), STEPS[1].d - 1.5); stage.add(m); return { m, mat };
  });
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, t: { value: 0 } },
    vertexShader: "varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "uniform float a,t;varying vec2 p;void main(){float d=length(p),g=atan(p.y,p.x);float s=pow(.5+.5*sin(g*9.+t*.35),3.)+.7*pow(.5+.5*sin(g*14.-t*.23),4.);float f=smoothstep(1.,.05,d);gl_FragColor=vec4(vec3(1.,.72,.3)*a*f*f*(s*.75+.35*f),1.);}",
  }));
  scene.add(rays);
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { r: { value: 0 }, a: { value: 0 }, c: { value: new THREE.Color() } },
    vertexShader: "varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "uniform float r,a;uniform vec3 c;varying vec2 p;void main(){float d=length(p)-r;gl_FragColor=vec4(c*a*(exp(-d*d*.9)+.35*exp(-max(0.,-d)*.3)*step(d,0.))*smoothstep(85.,60.,length(p)),1.);}",
  }));
  wave.rotation.x = -Math.PI / 2; stage.add(wave);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffc84e, metalness: 1, roughness: 0.14, envMapIntensity: 1.6, emissive: 0xffa322, emissiveIntensity: 0.3, side: THREE.DoubleSide });
  const gemMat = new THREE.MeshStandardMaterial({ color: 0xff3048, metalness: 0.1, roughness: 0.05, envMapIntensity: 1.6, emissive: 0xff1c30, emissiveIntensity: 0.9 });
  const crowns = [crownGold(), crownGems()].map((g, i) => { const m = new THREE.InstancedMesh(g, i ? gemMat : crownMat, 24); m.frustumCulled = false; m.count = 0; stage.add(m); return m; });

  // at most three lights: on the step just named, over the winner, and the fireworks' flashes
  const stepL = new THREE.PointLight(0xffffff, 0, 26, 1.5), topL = new THREE.PointLight(0xffd68a, 0, 70, 1.25), skyL = new THREE.PointLight(0xffffff, 0, 120, 1);
  stage.add(stepL, topL, skyL); skyL.position.set(0, 17, 14);

  // ---- confetti: the first ones are 2位's, silver ----
  const SILVERS = 170, PAPERS = 760;
  const paper = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.13), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), PAPERS); paper.frustumCulled = false; stage.add(paper);
  const papers = Array.from({ length: PAPERS }, (_, i) => {
    const silver = i < SILVERS, side = i % 2 ? 1 : -1, a = R(-0.5, 0.5), up = R(9, silver ? 17 : 26), c = silver ? [[1, 1.1, 1.3], [0.55, 0.75, 1.2]][i % 4 ? 0 : 1] : [[1.5, 0.95, 0.25], [1.5, 0.95, 0.25], [1.3, 0.16, 0.16], [1.2, 1.2, 1.25], [0.2, 0.8, 0.45]][Math.floor(i / 2) % 5];
    return { s: silver ? STEPS[2].s + side * 2.6 : side * 7.4, d: 11, vs: -side * R(silver ? 0 : 1, silver ? 4 : 13), vd: Math.sin(a) * R(2, 9), up, fall: R(0.9, 1.9), late: silver ? R(0, 0.15) : i % 3 ? R(0, 0.5) : R(2.1, 2.7), c, ph: R(0, 6.28), sp: R(3, 8), axis: new THREE.Vector3(R(-1, 1), R(-0.3, 0.3), R(-1, 1)).normalize(), rest: -1 };
  });

  // little lights that come on in the forest as the wave passes
  const woods: number[][] = [];
  for (let i = 0; i < 9000 && woods.length < 950; i++) {
    const s = R(-52, 52), d = R(-50, 26), x = wx(s, d), z = wz(s, d);
    if (shore(x, z) < 1.2 || (d > -7 && Math.abs(s) < 10)) continue;
    const c = i % 7 === 0 ? [1.8, 0.35, 0.25] : i % 7 === 1 ? [0.5, 1, 1.9] : [1.7, 0.95, 0.32];
    woods.push([x, groundY(x, z) + 0.4 + rnd() ** 1.4 * 5.6, z, Math.hypot(s, d - PODIUM_D), ...c, R(0, 6.28)]);
  }
  const sparks = Array.from({ length: 800 }, () => { const a = R(0, 6.283), u = R(-0.2, 1), k = R(1.5, 13), c = Math.sqrt(1 - u * u); return [Math.cos(a) * c * k, u * k + 2.5, Math.sin(a) * c * k, R(1, 3.4), R(0.07, 0.24), rnd()]; });
  const rain = Array.from({ length: 1100 }, () => [R(-20, 20), R(0, 22), R(-3, 24), R(1.3, 3.2), R(0, 6.28), R(0.07, 0.2)]);

  // ---- the state ----
  let st: CeremonyState | null = null;
  let hits: number[] = []; // when each place was named
  let won = new Map<number, { rank: number; j: number; n: number; at: number }>();
  let left: number[] = []; // the balls still on the tree
  const aimWas = [0, 4, 30, 0, 7, 0], aimNow = [...aimWas]; let litWas = 0.8, litNow = 0.8, fresh = true;
  const named = () => (st ? (st.drumming ? st.shown - 1 : st.shown) : 0);
  const begun = () => (st!.live ? st!.since : st!.since - 1000); // opened partway: long since at rest

  function set(s: CeremonyState | null) {
    const was = st; st = s; stage.visible = dots.visible = !!s;
    if (!s) { rays.visible = false; hits = []; won.clear(); for (const l of [stepL, topL, skyL]) l.intensity = 0; fresh = true; return; }
    if (!was || was.shown !== s.shown || was.drumming !== s.drumming) {
      aimWas.splice(0, 6, ...aimNow); litWas = litNow; for (const b of beams) { b.from.copy(b.to); b.was = b.power; }
      if (!was) fresh = true; else fresh = false;
    }
    const n = named(); hits.length = Math.min(hits.length, n);
    for (let i = hits.length; i < n; i++) hits.push(s.live && i === n - 1 ? s.since : s.since - 1000);
    won = new Map();
    s.places.slice(0, n).forEach((p, i) => p.tables.forEach((t, j) => { const k = s.tables.indexOf(t.n); if (k >= 0) won.set(k, { rank: p.rank, j, n: p.tables.length, at: hits[i] }); }));
    left = s.tables.map((_, i) => i).filter((i) => !won.has(i));
    for (const x of steps) x.g.visible = !s.ranks.length || s.ranks.includes(x.rank);
  }

  // what is going on: the place concerned, the time in it, and 1位's own time (negative before it)
  function moment(now: number) {
    if (!st || st.shown === 0) return { mode: "wait" as const, rank: 0, t: st ? now - begun() : 0, champ: -1 };
    const p = st.places[st.shown - 1], i = st.places.findIndex((x) => x.rank === 1);
    const champ = i >= 0 && hits[i] !== undefined ? now - hits[i] : -1;
    return st.drumming ? { mode: "roll" as const, rank: p.rank, t: now - begun(), champ } : { mode: "hit" as const, rank: p.rank, t: now - (hits[st.shown - 1] ?? 0), champ };
  }

  // ---- the camera ----
  function shot(now: number): number[] {
    const { mode, rank, t } = moment(now), sway = Math.sin(now * 0.16);
    if (mode === "wait") return [-11 + sway * 1.4, 4, 29.5, 0, 6, 0];
    if (mode === "roll") { const e = Math.exp(-t / 8), s = rank === 1 ? 1.6 : 1; return [-6 * e + 3.2 * s * Math.sin(t * 0.15), 2.4 + 1.4 * e, 23.4 + 6 * e, 0, 6.3 + 0.2 * (1 - e), 3]; }
    if (rank !== 1) {
      const q = STEPS[rank], y = seat(rank, 0, 1).y, o = Math.sign(q.s);
      return along([[0, [0, 2.2, 23, 0, 7, 3]], [0.55, [q.s * 0.7, 2.3, 20.5, q.s * 0.9, y - 0.4, 9]], [1.3, [q.s + o * 1.6, y - 0.2, 18.4, q.s * 0.96, y - 1.5, 9]], [6, [q.s - o * 2.2, y + 0.1, 18.2, q.s * 0.96, y - 1.5, 9]], [9, [-7 + sway * 1.2, 3.4, 27, 0, 5, 3]]], t);
    }
    const y = seat(1, 0, 1).y;
    const v = along([
      [0, [0, 2.2, 22.5, 0, 6.9, 3]], [0.7, [0, 1.7, 21, 0, 4.4, 9]], [2.25, [0, 1.5, 18.8, 0, 4.3, 9]], [2.5, [0, 1.5, 21.5, 0, 7.4, 9]], [3, [0.6, 1.8, 21, 0, 6.6, 9]],
      [3.8, [2.6, y - 0.5, 20.2, 0, y - 1.5, 9]], [5.3, [-1.8, y + 0.1, 19.2, 0, y - 1.3, 9]], [6.5, [-8.5, 5.4, 20, 0, 5.6, 8]], [8.4, [-14.5, 4.6, 25, 0.6, 6.9, 3]], [REST, [-12, 4, 29.5, 0.6, 6, 0]],
    ], t);
    const beat = 0.8 * (fade(t - 0.8, 9) + fade(t - 1.5, 9)) * (t < 2.3 ? 1 : 0); // each heartbeat pushes in
    v[2] -= beat; v[0] += sway * 2 * ss(REST, 24, t);
    return v;
  }
  function aim(now: number): number[] {
    const { mode, rank, t } = moment(now), v = shot(now), u = fresh ? 1 : ss(0, mode === "hit" ? 0.35 : 2.6, t);
    for (let j = 0; j < 6; j++) aimNow[j] = mix(aimWas[j], v[j], u);
    const k = mode !== "hit" ? 0 : rank === 1 ? 0.3 * fade(t - 2.3, 5) + 0.6 * fade(t - 3, 3.6) + 0.25 * fade(t - CROWN, 4) : (rank === 2 ? 0.3 : 0.2) * fade(t - HIT[rank].land, 4.5);
    const [s, y, d, ls, ly, ld] = aimNow, a = Math.max(1.2, y + k * Math.sin(t * 83)), b = k * Math.sin(t * 71);
    return [wx(s + b, d), a, wz(s + b, d), wx(ls + b * 0.8, ld), ly, wz(ls + b * 0.8, ld)];
  }

  // ---- a winner's ball ----
  const A = new THREE.Vector3(), B = new THREE.Vector3(), H = new THREE.Vector3();
  function fly(i: number, t: number, out: THREE.Vector3): number { // its place at t after the press; returns its scale
    const w = won.get(i)!, q = HIT[w.rank], late = Math.min(0.05, 0.3 / w.n) * w.j, hs = tree.hook(i, st!.tables.length, H), e = seat(w.rank, w.j, w.n);
    world(e.s, e.y, e.d, B);
    const u = clamp((t - q.go - late) / (q.land - q.go));
    if (w.rank === 1) { // up into the sky, then down the pillar of light
      if (u < 0.45) { const a = u / 0.45; world(e.s, 27, STEPS[1].d, A); out.copy(H).lerp(A, a * a); } else { const a = (u - 0.45) / 0.55; out.copy(B); out.y += 23 * (1 - a * a); }
    } else {
      const a = u ** 1.6, x = (1 - a) ** 2, y = 2 * a * (1 - a), z = a * a; world(e.s * 1.3, Math.max(H.y, e.y) + 3.5, 12, A);
      out.set(H.x * x + A.x * y + B.x * z, H.y * x + A.y * y + B.y * z, H.z * x + A.z * y + B.z * z);
    }
    const g = t - q.land - late;
    if (g > 0) out.y += 0.55 * Math.abs(Math.sin(g * 8)) * Math.exp(-g * 4.2) + 0.07 * ss(1, 3, g) * (1 + Math.sin(t * 1.4 + w.j));
    return mix(hs, e.k, u) * (g > 0 ? 1 + 0.3 * Math.exp(-g * 7) * Math.cos(g * 22) : 1);
  }
  const tmp = new THREE.Vector3();
  function searched(p: THREE.Vector3) { // how strongly the searchlights are on this place
    let k = 0; for (const b of beams) { world(b.to.x, b.to.y, b.to.z, tmp); k += b.power * Math.exp(-((tmp.distanceTo(p) / 1.3) ** 2)); } return k;
  }
  function ballAt(i: number, now: number, out: THREE.Vector3): { scale: number; gold: number; glow: number; won?: boolean; crown?: boolean } | null {
    if (!st) return null;
    const w = won.get(i), { mode, rank, t } = moment(now);
    if (w) {
      const u = now - w.at, q = HIT[w.rank];
      if (u >= q.go) { const scale = fly(i, u, out), g = u - q.land, up = w.rank === 1 ? 1 : w.rank === 2 ? 0.12 : 0.55; return { scale, won: true, crown: w.rank === 1 && moment(now).champ > 3.7, gold: up * ss(q.go, q.land, u), glow: g < 0 ? 1.8 : (moment(now).champ >= 0 && moment(now).champ < 2.3 ? 0.06 : w.rank === 1 ? 0.42 : 0.5) + 0.05 * Math.sin(now * 3) + 2.2 * Math.exp(-g * 3) }; }
    }
    if (mode === "wait") return null;
    const scale = tree.hook(i, st.tables.length, out);
    if (mode === "roll") return { scale: scale * (1 + 0.25 * Math.min(1, searched(out))), gold: 0, glow: 0.05 + 0.5 * (1 - ss(0, 1, t)) + 1.6 * Math.min(1.3, searched(out)) };
    return { scale, gold: 0, glow: rank === 1 ? (t < 2.3 ? 0.03 : 0.4 * ss(3, 4, t)) : 0.15 + 0.25 * ss(1, 3, t) };
  }

  // ---- what the surroundings do ----
  function room(now: number): { lit: number; tree: number; star: number; blaze: number; santa: number | null; bot: Pose | null } {
    const { mode, rank, t } = moment(now);
    let lit = 0.8, glow = 0.85, star = 0, blaze = 0, santa: number | null = null, bot: Pose | null = null;
    if (mode === "roll") { const u = ss(0, 1.1, t); lit = mix(0.6, rank === 1 ? 0.03 : 0.06, u); glow = mix(0.7, rank === 1 ? 0.1 : 0.2, u); }
    if (mode === "hit" && rank !== 1) { const g = t - HIT[rank].land; lit = 0.06 + (rank === 2 ? 0.22 : 0.16) * ss(0, 0.5, g) + 0.14 * ss(5, 8, t); glow = 0.2 + 0.5 * ss(0, 2, g); }
    if (mode === "hit" && rank === 1) {
      lit = t < 2.3 ? 0.008 : 0.12 * ss(2.3, 2.6, t) + 0.1 * ss(3, 4, t) + 0.1 * ss(REST, REST + 6, t); glow = ss(2.9, 4.6, t); star = mix(1, 0.75, ss(8, 12, t)) * ss(2.3, 2.5, t); blaze = 0.08 * ss(3, 4, t) + 0.8 * fade(t - 3, 1.1) + 0.2 * fade(t - CROWN, 1);
      if (t > SANTA[0] && t < SANTA[1]) santa = (t - SANTA[0]) / (SANTA[1] - SANTA[0]);
      if (t > BOT[0]) bot = botPose(now, t);
    }
    litNow = fresh ? lit : mix(litWas, lit, ss(0, mode === "hit" ? 0.15 : 0.8, t));
    return { lit: litNow, tree: glow, star, blaze, santa, bot };
  }
  function botPose(now: number, t: number): Pose {
    // from above the tree on the left, round in front of the podium and up beside the winner
    const w = seat(1, 0, 1), end = new THREE.Vector3(2.75, w.y - 0.6, w.d + 1.1), u = ss(0, 1, (t - BOT[0]) / (BOT[1] - BOT[0])), a = (1 - u) ** 3, b = 3 * (1 - u) ** 2 * u, c = 3 * (1 - u) * u * u, d = u ** 3;
    const s = a * -16 + b * -6 + c * 7 + d * end.x, y = a * 17 + b * 2 + c * 2.5 + d * end.y + 0.12 * Math.sin(now * 2.2) * ss(BOT[1], BOT[1] + 1, t), z = a * 4 + b * 16 + c * 14 + d * end.z;
    const p = world(s, y, z);
    const air = 1 - ss(BOT[1] - 0.25, BOT[1], t), g = t - BOT[1], hop = g > 0 ? Math.abs(Math.sin(g * 5)) * (g < 4 ? 0.35 : 0.35 * ss(0.55, 0.8, Math.sin(now * 0.7))) : 0;
    return { x: p.x, y: p.y + hop, z: p.z, yaw: TREE.turn - 0.3 + 0.5 * air, scale: 1.25, mood: "happy", wave: 1, tilt: -0.35 * air * Math.sin(u * Math.PI * 2), lean: 0.3 * air, squash: g > 0 ? 1 - 0.18 * Math.exp(-g * 6) * Math.cos(g * 20) : 1.06, flat: true };
  }

  // ---- one frame ----
  const C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), D = new THREE.Vector3();
  function update(now: number, _dt: number, _shared: Specks) {
    if (!st) return;
    own.begin();
    const { mode, rank, t, champ } = moment(now), clock = now % 1000, rolling = mode === "roll" ? ss(0.9, 1.6, t) : 0;
    const dark = champ >= 0 && champ < 2.3, beat = dark ? fade(champ - 0.8, 5) + fade(champ - 1.5, 5) : 0;

    // the steps
    let bright = 0;
    for (const x of steps) {
      const i = st.places.findIndex((p) => p.rank === x.rank), since = i >= 0 && hits[i] !== undefined ? now - hits[i] - HIT[x.rank].land : -1, k = STEPS[x.rank].ink;
      const on = since > 0 ? 0.75 + (x.rank === 1 ? 3.4 : 2.4) * Math.exp(-since * 2.6) : 0, hush = x.rank !== 1 && champ >= 0 ? (dark ? 0.03 : mix(0.03, 1, ss(3.4, 6, champ))) : mode === "roll" && rank === 1 ? mix(1, 0.3, rolling) : 1;
      const v = (on * hush + (dark ? beat * 0.7 : on ? 0 : mode === "roll" && rank === x.rank ? 0.2 + 0.12 * Math.sin(t * 7) : 0.2)); x.light = v;
      x.ink.color.setRGB(k[0] * (0.08 + v), k[1] * (0.08 + v), k[2] * (0.08 + v)); x.top.color.setRGB(k[0] * v * 0.8, k[1] * v * 0.8, k[2] * v * 0.8);
      x.col.uniforms.a.value = since > 0 ? (0.16 + 0.9 * Math.exp(-since * 1.6)) * hush : 0; x.col.uniforms.t.value = clock; x.column.visible = x.col.uniforms.a.value > 0.003;
      bright = Math.max(bright, v);
    }
    gold.emissiveIntensity = dark ? 0.4 * beat : 0.06 + 0.05 * bright;
    const cur = mode === "hit" ? steps.find((x) => x.rank === rank)! : null, q = STEPS[rank || 1];
    stepL.position.set(q.s * 1.05, topOf(rank || 1) + 1.6, q.d + 4); stepL.color.setRGB(q.ink[0], q.ink[1], q.ink[2]); stepL.intensity = dark ? 26 * beat : cur ? 16 * cur.light : 9 * (mode === "wait" ? 1 : 0.6);

    // the chain of bulbs: runs during the drumroll
    for (let i = 0; i < BULBS; i++) {
      let e = 0.5 + 0.25 * Math.sin(now * 2 + i * 1.7);
      if (rolling) e = mix(e, 0.12 + 1.6 * Math.max(0, Math.sin(t * (rank === 1 ? 13 : 9) - (i / BULBS) * Math.PI * 12)) ** 3, rolling);
      if (mode === "hit") { const g = t - HIT[rank].land; e = dark ? beat * 0.6 : g < 0 ? 0.1 : e + 1.8 * Math.exp(-g * 2) * (0.6 + 0.4 * Math.sin(now * 25 + i * 2)); }
      bulbs.setColorAt(i, C.setRGB(0.05 + 2.2 * e, 0.035 + 1.2 * e, 0.02 + 0.4 * e));
    }
    bulbs.instanceColor!.needsUpdate = true;

    // the searchlights: over the tree, onto the winner's ball, along to its step, and after 1位 up into the sky
    const n = st.tables.length;
    beams.forEach((b, i) => {
      let power = 0, len = 0, wide = 0.05; P.set(0, 9, 3);
      const local = (v: THREE.Vector3) => { const x = v.x - TREE.x, z = v.z - TREE.z; return v.set(x * COS - z * SIN, v.y, x * SIN + z * COS); };
      if (mode === "roll" && left.length) {
        const beatLen = rank === 1 ? 0.5 : rank === 2 ? 0.62 : 0.74, k = t / beatLen + i * 0.37, a = Math.floor(k), pick = (m: number) => left[Math.floor(hash(m * 3.7 + i * 19.3 + rank) * left.length)];
        tree.hook(pick(a), n, P); tree.hook(pick(a + 1), n, D); P.lerp(D, ss(0.35, 1, k - a)); local(P); power = rolling * (rank === 3 && i % 3 ? 0.55 : 1);
      } else if (mode === "hit") {
        const lead = [...won].find(([, w]) => w.rank === rank && w.j === i % w.n);
        if (rank === 1) {
          const u = clock * 0.22, f = ss(3, 4.2, t); P.set(LAMPS[i][0] * (1.25 + 0.5 * Math.sin(u * 1.3 + i * 1.9)), 34, -4 + 6 * Math.sin(u + i * 2.4)); power = 0.5 * f; len = 34; wide = 0.045;
        } else if (lead) { fly(lead[0], t, P); local(P); power = 1.15 * (1 - ss(4, 8, t) * 0.6); wide = mix(0.05, 0.075, ss(0.5, 1, t)); }
      }
      const u = fresh ? 1 : ss(0, mode === "hit" ? (rank === 1 ? 0.01 : 0.1) : 0.8, t);
      b.to.copy(b.from).lerp(P, u); b.power = mix(b.was, power, u);
      D.copy(b.to).sub(b.mesh.position); const l = len || D.length() * 1.03; Q.setFromUnitVectors(UP, D.normalize());
      b.mesh.quaternion.copy(Q); b.lamp.quaternion.copy(Q); b.mesh.scale.set(l * wide, l, l * wide); b.mat.uniforms.a.value = b.power * 0.5; b.mat.uniforms.t.value = clock; b.mesh.visible = b.power > 0.004;
      b.eye.color.setRGB(0.05 + 3 * b.power, 0.05 + 2.5 * b.power, 0.05 + 1.6 * b.power);
      if (b.power > 0.02) { const [s, d] = LAMPS[i]; dot(wx(s, d), G0 + 0.8, wz(s, d), 2.2, 0.6 * b.power, 0.45 * b.power, 0.2 * b.power); if (!len) { world(b.to.x, b.to.y, b.to.z, tmp); dot(tmp.x, tmp.y, tmp.z, 4.2, 0.34 * b.power, 0.27 * b.power, 0.15 * b.power); } }
    });

    // each winner: the comet's tail, the burst as it lands, dust that keeps circling
    for (const [i, w] of won) {
      const u = now - w.at, h = HIT[w.rank], c = STEPS[w.rank].ink, few = 1 / Math.sqrt(w.n);
      if (u < h.go) continue;
      if (u < h.land + 0.6) for (let k = 0; k < 90; k++) { const v = u - k * 0.0055; if (v < h.go || v > h.land + 0.03) continue; fly(i, v, tmp); const a = (1 - k / 90) ** 1.4, z = hash(k + i) - 0.5; dot(tmp.x + z * k * 0.008, tmp.y + (hash(k * 1.7) - 0.5) * k * 0.008, tmp.z, 1.7 * a + 0.12, 1.5 * c[0] * a, 1.5 * c[1] * a, 1.5 * c[2] * a); }
      if (u < h.go + 0.5) { tree.hook(i, n, tmp); const f = 1 - (u - h.go) / 0.5; dot(tmp.x, tmp.y, tmp.z, 6 * f, 1.4 * c[0] * f, 1.4 * c[1] * f, 1.4 * c[2] * f); }
      fly(i, u, H); const g = u - h.land;
      if (g > 0 && g < 3.4) {
        const count = Math.floor((w.rank === 1 ? 800 : w.rank === 2 ? 480 : 300) * few * few), far = w.rank === 1 ? 1.15 : w.rank === 2 ? 0.75 : 0.55;
        const e = seat(w.rank, w.j, w.n), x0 = wx(e.s, e.d), z0 = wz(e.s, e.d);
        for (let k = 0; k < count; k++) { const [x, y, z, life, s, tw] = sparks[(k + w.j * 97) % 800]; if (g > life) continue; const d = (far * (1 - Math.exp(-g * 1.8))) / 1.8, f = (1 - g / life) * (0.7 + 0.3 * Math.sin(now * 30 + tw * 40)); dot(x0 + x * d, Math.max(G0, e.y - 0.6 + y * d - 1.5 * g * g), z0 + z * d, s, 1.8 * c[0] * f, (1.5 * c[1] + tw * 0.5) * f, (1.4 * c[2] + tw * 0.5) * f); }
        const f = Math.exp(-g * 5); dot(x0, e.y, z0, 11 * far, 1.1 * c[0] * f, 1.1 * c[1] * f, 1.1 * c[2] * f);
      }
      if (g > 0) {
        const m = Math.floor((w.rank === 1 ? 170 : 60) * few), a0 = ss(0, 1, g) * (dark && w.rank !== 1 ? 0.05 : 1), sc = seat(w.rank, w.j, w.n).k * 0.46;
        for (let k = 0; k < m; k++) { const f = (k / m + now * 0.11) % 1, a = k * 2.4 + now * (0.8 + (k % 5) * 0.12), r = sc * (1.35 + 0.35 * Math.sin(k * 1.9)), tw = 0.5 + 0.5 * Math.sin(now * 7 + k * 3.1), v = a0 * tw * Math.sin(f * Math.PI); dot(H.x + Math.cos(a) * r, H.y + (f - 0.55) * sc * 4.4, H.z + Math.sin(a) * r, 0.08 + 0.11 * tw, 1.7 * c[0] * v, 1.7 * c[1] * v, 1.7 * c[2] * v); }
      }
    }

    // the wave along the snow as a ball lands
    const g = mode === "hit" ? t - HIT[rank].land : -1; wave.visible = g > 0 && g < 4; wave.position.set(q.s, G0 + 0.12, q.d);
    if (wave.visible) { const big = rank === 1; wave.material.uniforms.r.value = (big ? 75 : 20) * (1 - Math.exp(-g * (big ? 0.75 : 1.6))); wave.material.uniforms.a.value = (big ? 1.5 : 0.8) * Math.exp(-g * (big ? 1.1 : 2)); wave.material.uniforms.c.value.setRGB(q.ink[0], q.ink[1], q.ink[2]); }

    // 1位
    const pillar = champ > 2.2 ? (champ < 2.3 ? ss(2.2, 2.3, champ) : 0.03 + 0.08 * ss(5.6, 7.5, champ) + 0.85 * (1 - ss(3, 3.7, champ)) + 1.2 * fade(champ - 2.3, 4) + 0.9 * fade(champ - 3, 4) + 0.12 * fade(champ - CROWN, 2)) : 0, fallen = ss(2.2, 2.34, champ);
    pillars.forEach(({ m, mat }) => { m.visible = pillar > 0; mat.uniforms.a.value = pillar * 0.8; mat.uniforms.t.value = clock; m.position.y = topOf(1) + 65 * (1 - fallen); m.scale.x = m.scale.z = 1 + 0.9 * fade(champ - 3, 4); });
    const w1 = seat(1, 0, [...won.values()].find((x) => x.rank === 1)?.n ?? 1), up = champ > 0 ? 1 : 0;
    rays.visible = champ > 3; if (rays.visible) { world(0, w1.y + 0.2, STEPS[1].d - 2.4, rays.position); const [s, y, d] = aimNow; rays.lookAt(world(s, y, d, tmp)); rays.material.uniforms.a.value = ss(3, 3.4, champ) * (0.1 + 0.14 * (1 - ss(5, 8, champ)) + 0.16 * fade(champ - CROWN, 2.2)); rays.material.uniforms.t.value = clock; }
    topL.position.set(0, w1.y + 3.4, STEPS[1].d + 3); topL.intensity = up * (champ < 2.3 ? 0 : 13 * ss(2.3, 2.5, champ) + 130 * fade(champ - 3, 4) + 16 * fade(champ - CROWN, 3));
    crownsAt(now, champ);

    if (champ > 2.3) {
      // the star catches fire
      const f = 0.5 + 1.6 * fade(champ - 2.3, 1.2); dot(tree.top.x, tree.top.y, tree.top.z, 9, 0.5 * f, 0.34 * f, 0.13 * f);
      // the forest lights up as the wave reaches it
      const reach = champ < 40 ? 62 * (1 - Math.exp(-(champ - 3) * 0.75)) : 99;
      if (champ > 3) for (const [x, y, z, far, r, g0, b, ph] of woods) { if (reach < far * 0.92) continue; const v = 0.35 + 0.35 * Math.sin(now * 1.6 + ph) + 1.6 * Math.exp(-Math.max(0, reach - far) * 0.12) * (champ < 12 ? 1 : 0); dot(x, y, z, 0.75, r * v, g0 * v, b * v); }
      // golden rain
      const k = ss(3, 3.8, champ) * mix(1, 0.24, ss(11, REST + 3, champ)), q0 = champ % 5000;
      for (let i = 0, m = Math.floor(rain.length * k); i < m; i++) { const [s, y, d, v, ph, z] = rain[i], s1 = s + Math.sin(now * 0.8 + ph) * 0.7, tw = 0.25 + 0.75 * Math.abs(Math.sin(now * 3.4 + ph * 9)); dot(wx(s1, d), (((y - q0 * v) % 22) + 22) % 22, wz(s1, d), z, 1.9 * tw, 1.15 * tw, 0.32 * tw); }
    }
    fireworks(now, champ);
    confetti(now);
    own.end();
  }

  const E = new THREE.Euler();
  function crownsAt(now: number, champ: number) {
    let m = 0;
    if (champ > 3.7) for (const [i, w] of won) {
      if (w.rank !== 1 || m >= 24) continue;
      // it gathers out of gold dust above the ball and comes down onto it
      const s = fly(i, champ, P) * 0.46, u = ss(3.7, 4.4, champ), down = clamp((champ - 4.3) / (CROWN - 4.3)) ** 2.2, x = P.x - TREE.x, z = P.z - TREE.z, y = P.y + s * 0.86 + (1 - down) * 2.2;
      const ls = x * COS - z * SIN, ld = x * SIN + z * COS;
      Q.setFromEuler(E.set(0.12, (1 - down) * 7 + Math.sin(now * 0.5) * 0.35, 0.1 * down)); const k = s * 0.74 * (0.2 + 0.8 * u) * (1 + 0.25 * fade(champ - CROWN, 6) * Math.cos((champ - CROWN) * 24));
      M.compose(D.set(ls + 0.05 * s, y, ld), Q, S.setScalar(k)); crowns.forEach((c) => c.setMatrixAt(m, M)); m++;
      const f = (1 - ss(4.6, CROWN, champ)) * ss(3.7, 3.9, champ);
      if (f > 0) for (let n = 0; n < 160; n++) { const a = n * 2.4 + now * 3, r = k * (1 + 3 * (1 - u) * hash(n)) , v = f * (0.5 + 0.5 * Math.sin(now * 20 + n)); dot(P.x + Math.cos(a) * r, y + hash(n + 0.5) * k * 1.2, P.z + Math.sin(a) * r, 0.17, 2 * v, 1.3 * v, 0.4 * v); }
      const b = champ - CROWN; if (b > 0 && b < 2.4) for (let n = 0; n < 260; n++) { const [x1, y1, z1, life, z2] = sparks[n]; if (b > life) continue; const d = (0.6 * (1 - Math.exp(-b * 2.2))) / 2.2, v = 1 - b / life; dot(P.x + x1 * d, y + y1 * d - b * b, P.z + z1 * d, z2, 2 * v, 1.3 * v, 0.45 * v); }
    }
    for (const c of crowns) { c.count = m; c.instanceMatrix.needsUpdate = true; }
    crownMat.emissiveIntensity = 0.28 + 2.4 * (1 - ss(4.2, 5, champ)) + 1.4 * fade(champ - CROWN, 3);
  }

  function fireworks(now: number, champ: number) {
    let flash = 0; C.setRGB(0, 0, 0);
    if (champ > 2) for (const x of shellsAt(champ)) {
      const f0 = drawShell(dot, x, wx(x.s, x.d), wz(x.s, x.d), champ - x.t, now, champ > REST + 1 ? 0.75 : 1);
      flash += f0; C.r += x.c[0] * f0; C.g += x.c[1] * f0; C.b += x.c[2] * f0;
    }
    const m = Math.max(C.r, C.g, C.b, 0.001); skyL.color.setRGB(C.r / m, C.g / m, C.b / m); skyL.intensity = 15 * Math.min(1.6, flash);
  }

  function confetti(now: number) {
    const when = (r: number) => { const i = st!.places.findIndex((p) => p.rank === r); return i >= 0 && hits[i] !== undefined ? now - hits[i] : -1; };
    const silver = when(2) - 0.8, golden = when(1) - 3, M0 = new THREE.Matrix4().makeScale(0, 0, 0);
    paper.visible = silver > 0 || golden > 0; if (!paper.visible) return;
    papers.forEach((x, i) => {
      const t = (i < SILVERS ? silver : golden) - x.late;
      if (t <= 0) { paper.setMatrixAt(i, M0); return; }
      const e = (1 - Math.exp(-t * 1.5)) / 1.5, s = x.s + x.vs * e, d = x.d + x.vd * e;
      if (x.rest < 0) { const gx = wx(x.s + x.vs / 1.5, x.d + x.vd / 1.5), gz = wz(x.s + x.vs / 1.5, x.d + x.vd / 1.5); x.rest = Math.max(0.02, groundY(gx, gz) + 0.03); }
      const y = G0 + 0.5 + (x.up + x.fall) * e - x.fall * t, down = y <= x.rest, sway = down ? 0 : Math.sin(now * 2 + x.ph) * 0.3;
      if (down) Q.setFromAxisAngle(E_X, -Math.PI / 2); else Q.setFromAxisAngle(x.axis, x.ph + t * x.sp);
      paper.setMatrixAt(i, M.compose(P.set(s + sway, down ? x.rest : y, d), Q, S.setScalar(1)));
      const k = (down ? 0.35 : 0.4 + 0.75 * Math.abs(Math.cos(x.ph + t * x.sp))) * (0.35 + 0.65 * Math.min(1, litNow * 2.4)); paper.setColorAt(i, C.setRGB(x.c[0] * k, x.c[1] * k, x.c[2] * k));
    });
    paper.instanceMatrix.needsUpdate = true; if (paper.instanceColor) paper.instanceColor.needsUpdate = true;
  }

  // the show has moved on to the castle: the podium stays where it is, its lights and sparks go
  function hush() {
    own.begin(); own.end(); wave.visible = rays.visible = paper.visible = false;
    for (const x of pillars) x.m.visible = false; for (const b of beams) b.mesh.visible = false; for (const x of steps) x.column.visible = false;
    for (const l of [stepL, topL, skyL]) l.intensity = 0;
  }

  set(null);
  return { set, aim, ball: ballAt, room, update, hush };
}
export type Ceremony = ReturnType<typeof createCeremony>;
const E_X = new THREE.Vector3(1, 0, 0);

// a point on the platform's edge: two half circles joined by straight lines
function edge(f: number, L: number, W: number): [number, number] {
  const arc = Math.PI * W, all = 4 * L + 2 * arc; let p = f * all;
  if (p < 2 * L) return [-L + p, W]; p -= 2 * L;
  if (p < arc) { const a = Math.PI / 2 - p / W; return [L + Math.cos(a) * W, Math.sin(a) * W]; } p -= arc;
  if (p < 2 * L) return [L - p, -W]; p -= 2 * L;
  const a = -Math.PI / 2 - p / W; return [-L + Math.cos(a) * W, Math.sin(a) * W];
}

// light in the shape of a tube: soft at its sides, fading along its length
function beamMat(pow: number, c: number[]) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { a: { value: 0 }, t: { value: 0 }, p: { value: pow }, c: { value: new THREE.Vector3(c[0], c[1], c[2]) } },
    vertexShader: "varying vec2 q;varying vec3 n,e;void main(){q=uv;vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-m.xyz);gl_Position=projectionMatrix*m;}",
    fragmentShader: `uniform float a,t,p;uniform vec3 c;varying vec2 q;varying vec3 n,e;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),p);
      float s=.86+.14*sin(q.x*44.+t*1.3)*sin(q.y*14.-t*4.);float y=1.-q.y;gl_FragColor=vec4(c*f*s*a*y*(.35+.65*y),1.);}`,
  });
}

function numeral(rank: number, h: number) {
  const W = 512, H = Math.round((W * (h - 0.36)) / 2.4), c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d")!, m = Math.min(W, H);
  const draw = () => {
    g.clearRect(0, 0, W, H); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.strokeStyle = "#fff"; g.lineCap = "round";
    g.font = `800 ${m * 0.86}px "Shippori Mincho B1","Hiragino Mincho ProN",serif`; g.fillText(String(rank), W / 2, H * 0.52);
    // laurels
    for (const sd of [-1, 1]) for (let i = 0; i < 8; i++) {
      const a = 0.95 - i * 0.25, r = m * 0.46, x = W / 2 + sd * Math.cos(a) * r, y = H * 0.5 + Math.sin(a) * r;
      for (const o of [-1, 1]) { g.save(); g.translate(x, y); g.rotate(sd * (-a - Math.PI / 2 + Math.PI) * -1 + o * 0.55 * sd + (sd > 0 ? 0 : Math.PI)); g.beginPath(); g.ellipse(m * 0.045, 0, m * 0.055, m * 0.02, 0, 0, 7); g.fill(); g.restore(); }
    }
    t.needsUpdate = true;
  };
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; draw();
  void document.fonts.load('800 80px "Shippori Mincho B1"', "123").then(draw).catch(() => {});
  return t;
}
function rosette() {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d")!; g.translate(128, 128);
  const b = g.createRadialGradient(0, 0, 0, 0, 0, 128); b.addColorStop(0, "#ffffff"); b.addColorStop(0.6, "#777777"); b.addColorStop(1, "#222222"); g.fillStyle = b; g.beginPath(); g.arc(0, 0, 126, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// a crown of radius 1 standing on y = 0
function crownGold() {
  const parts: THREE.BufferGeometry[] = [], N = 90, pos: number[] = [], idx: number[] = [], high = (f: number) => { const u = (f * 7) % 1, a = 1 - Math.abs(u * 2 - 1); return 0.34 + 0.72 * a ** 1.35; };
  for (let i = 0; i <= N * 2; i++) { const f = i / (N * 2), a = f * Math.PI * 2, y = high(f), r = 1 + 0.2 * y; pos.push(Math.sin(a), 0, Math.cos(a), Math.sin(a) * r, y, Math.cos(a) * r); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } }
  const band = new THREE.BufferGeometry(); band.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); band.setIndex(idx); band.computeVertexNormals(); band.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); parts.push(band);
  for (const [y, w] of [[0.02, 0.09], [0.27, 0.045]]) { const g = new THREE.TorusGeometry(1 + 0.2 * y, w, 12, 64); g.rotateX(Math.PI / 2); g.translate(0, y, 0); parts.push(g); }
  for (let i = 0; i < 7; i++) { const a = ((i + 0.5) / 7) * Math.PI * 2, g = new THREE.SphereGeometry(0.115, 14, 10); g.translate(Math.sin(a) * 1.21, 1.12, Math.cos(a) * 1.21); parts.push(g); }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}
function crownGems() {
  return mergeGeometries(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2, g = new THREE.OctahedronGeometry(i % 2 ? 0.12 : 0.075, 1); g.scale(1, 1, 0.6); g.translate(0, 0.15 + (i % 2 ? 0.24 : 0), 1.06 + (i % 2 ? 0.03 : 0)); g.rotateY(a); return g; }));
}
