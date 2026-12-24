// The 特別賞 when several tables are equally close: during its drumroll their friends fly down to a stage floating before
// the castle and fight in a cloud of dust that rolls about the stage, without a break; as the roll stops, one last scuffle, and all but the first
// to have answered are thrown out. Nothing tells who will win until then. The times are timing.ts DUEL.
// Places are measured from the gulf, as in castle.ts.
import * as THREE from "three";
import { DUEL } from "./timing";
import type { Feel } from "./tokens";
import { MARKS, Marks } from "./toykit";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const TAU = Math.PI * 2, PUFFS = 46;
const C = V(0, 46, 150); // the middle of the stage's floor
const BALL = 0.46; // a friend's radius at scale 1 (world.ts R0)
type Dot = (x: number, y: number, z: number, s: number, r: number, g: number, b: number) => void;
export type Fighter = { scale: number; gold: number; glow: number; feel: Feel; turn: number };

export function createDuel(scene: THREE.Scene, origin: THREE.Vector3) {
  const root = new THREE.Group(); root.position.copy(origin); root.visible = false; scene.add(root);
  // the stage: snow on top, a gold rim, and ice hanging below it
  const stage = new THREE.Group(); root.add(stage); stage.position.copy(C);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.09, 56), new THREE.MeshStandardMaterial({ color: 0xdfe8ff, roughness: 0.85, emissive: 0x5566a8, emissiveIntensity: 0.35 })); top.position.y = -0.045;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.01, 0.028, 10, 72), new THREE.MeshStandardMaterial({ color: 0xffc64a, metalness: 0.7, roughness: 0.3, emissive: 0xffa020, emissiveIntensity: 0.9 })); rim.rotation.x = Math.PI / 2; rim.position.y = -0.05;
  const under = new THREE.Mesh(new THREE.ConeGeometry(0.97, 0.62, 13, 3), new THREE.MeshStandardMaterial({ color: 0xa9c6ff, roughness: 0.4, flatShading: true, emissive: 0x4a68c8, emissiveIntensity: 0.45 })); under.rotation.x = Math.PI; under.position.y = -0.4;
  stage.add(top, rim, under);
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshStandardMaterial({ color: 0xf6f1ff, roughness: 1, emissive: 0x8d86bd, emissiveIntensity: 0.55 }), PUFFS);
  puffs.frustumCulled = false; root.add(puffs);
  const hits = new Marks(root, 24);

  let who: number[] = [], since = -1, blowAt = -1, winner = -1, rad = 2.2, ring = 6, cloud = 5;
  const from: THREE.Vector3[] = [], H = V(0, 0, 0), B = V(0, 0, 0), D = V(0, 0, 0), m = new THREE.Matrix4(), q0 = new THREE.Quaternion(), p = V(0, 0, 0), s = V(1, 1, 1);
  const on = () => since >= 0;
  function start(ns: number[], now: number) {
    who = [...ns].sort((a, b) => a - b); since = now; blowAt = winner = -1;
    const n = who.length; rad = 2.3 * Math.min(1, Math.sqrt(6 / n)); ring = Math.max(rad * 3.1, (n * rad * 2.5) / 5.2); cloud = rad * (1.35 + 0.42 * Math.sqrt(n));
    from.length = 0; for (const _ of who) from.push(V(0, 0, 0));
  }
  const blow = (w: number, now: number) => { winner = w; blowAt = now; };
  const stop = () => { since = blowAt = -1; };

  // where each stands: two face each other, more stand round the stage
  const angle = (j: number) => (j / who.length) * TAU + (who.length % 2 ? Math.PI / 2 / who.length : 0) + (who.length > 2 && who.length % 2 === 0 ? Math.PI / who.length : 0);
  function home(j: number, out: THREE.Vector3) { const a = angle(j); return out.set(C.x + Math.cos(a) * ring, C.y + rad, C.z + Math.sin(a) * ring * (who.length > 2 ? 0.62 : 0)); }
  // the scuffle rolls about the stage, and back to its middle for the last blow
  function drift(now: number) { const k = ss(0.3, 2, fought(now)) * (blowAt >= 0 ? 1 - ss(0, DUEL.boom - 0.3, now - blowAt) : 1); D.set(ring * 0.42 * Math.sin(now * 1.9) * k, 0.35 * cloud * Math.abs(Math.sin(now * 3.8)) ** 3 * k, ring * 0.16 * Math.sin(now * 2.7) * k); }
  // in the thick of it; each in turn is thrown up out of the cloud for a moment
  function brawl(j: number, now: number, out: THREE.Vector3) {
    drift(now); const n = who.length, a = now * 5.5 + (j * TAU) / n, pop = Math.max(0, Math.sin(now * 3.4 + (j * TAU) / n)) ** 3, r = cloud * mix(0.35, 0.92, pop), side = Math.cos(now * 1.1 + j * 2.4);
    return out.set(C.x + D.x + mix(Math.cos(a) * r, side * r * 1.05, pop), C.y + D.y + rad * 0.9 + cloud * (0.35 + 0.62 * pop) + rad * 0.3 * Math.sin(now * 13 + j), C.z + D.z + mix(Math.sin(a) * r * 0.6, cloud * 0.45, pop));
  }
  // seconds since the bell, below 0 before it
  const fought = (now: number) => now - since - DUEL.bell;

  // seat: where it belongs round the castle, and its size there
  function ball(i: number, now: number, seat: THREE.Vector3, seatScale: number, out: THREE.Vector3): Fighter | null {
    const j = on() ? who.indexOf(i) : -1; if (j < 0) return null;
    const t = now - since, size = rad / BALL, look: Fighter = { scale: size, gold: 0, glow: 0.6, feel: "glare", turn: 0 };
    home(j, H); look.turn = -0.75 * clamp((H.x - C.x) / ring, -1, 1);
    if (blowAt >= 0) {
      const b = now - blowAt, g = b - DUEL.boom;
      if (g < 0) { out.lerpVectors(from[j], brawl(j, now, B), ss(0, 0.35, b)); look.feel = b < 0.2 ? "glare" : "brawl"; look.turn = 0; return look; }
      brawl(j, blowAt + DUEL.boom, B); look.turn = 0;
      if (i === winner) { const u = ss(0, 0.3, g); out.lerpVectors(B, H.set(C.x, C.y + rad * 1.3, C.z), u); out.y += 1.2 * Math.abs(Math.sin(g * 6)) * u; return { ...look, scale: size * mix(1, 1.05, u), gold: ss(0, 0.3, g), glow: 0.6 + 1.5 * Math.exp(-g * 4), feel: "joy" }; }
      const u = clamp(g / (DUEL.end - DUEL.boom)), a = angle(j), arc = Math.sin(u * Math.PI);
      out.lerpVectors(B, seat, u ** 1.6); out.x += Math.cos(a) * 26 * arc; out.y += (12 + 9 * hash(j)) * arc; out.z += 9 * arc;
      return { ...look, scale: mix(size, seatScale, u), glow: 0.7, feel: "flung" };
    }
    const land = clamp((t - 0.25 - (0.3 * j) / who.length) / 1.1);
    if (land < 1) { out.lerpVectors(seat, H, ss(0, 1, land)); out.y += Math.sin(land * Math.PI) * 12; out.z += Math.sin(land * Math.PI) * 14; look.scale = mix(seatScale, size, land); look.feel = "flung"; look.turn = 0; from[j].copy(out); return look; }
    const r = fought(now); out.copy(H);
    if (r < 0) out.y += t < DUEL.land + 0.5 ? 0.5 * rad * Math.exp(-(t - DUEL.land) * 5) * Math.abs(Math.sin((t - DUEL.land) * 9)) : 0;
    else { const k = ss(0, DUEL.rush, r); out.lerp(brawl(j, now, B), k); if (k > 0.6) { look.feel = "brawl"; look.turn = 0; } }
    from[j].copy(out); return look;
  }

  // the camera, from the gulf: before the stage, a little above it, with the castle behind
  function shot(now: number): number[] {
    const t = now - since, far = Math.max(24, (ring + rad * 2) * 2.1), a = 0.16 * Math.sin(t * 0.32), push = blowAt >= 0 ? 1 - 0.12 * ss(0, DUEL.boom, now - blowAt) : 1;
    const g = blowAt >= 0 ? now - blowAt - DUEL.boom : -1, shake = g >= 0 ? 0.55 * Math.exp(-g * 5) : fought(now) > DUEL.rush ? 0.05 : 0;
    const d = far * push, look = C.y + rad * 0.7;
    return [C.x + Math.sin(a) * d + shake * Math.sin(now * 71), look + d * 0.17 + shake * Math.sin(now * 83), C.z + Math.cos(a) * d, C.x, look - d * 0.015, C.z];
  }

  // gone: 0–1, the stage goes once the winner has left it
  function update(now: number, camera: THREE.Camera, dot: Dot, gone: number) {
    root.visible = on() && gone < 1; hits.begin(); if (!root.visible) return;
    const t = now - since, b = blowAt >= 0 ? now - blowAt : -1, r = fought(now), wide = ring + rad * 1.7;
    stage.scale.setScalar(Math.max(0.001, wide * ss(0.55, 1.35, t) * (1 - gone))); stage.rotation.y = t * 0.06;
    for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU + now * 0.5, f = (0.5 + 0.5 * Math.sin(now * 6 + i * 1.7)) * ss(1, 1.4, t) * (1 - gone); dot(C.x + Math.cos(a) * wide * 1.01, C.y - 0.3, C.z + Math.sin(a) * wide * 1.01, 0.7, 1.7 * f, 1.1 * f, 0.4 * f); }
    // the cloud
    const k = ss(0.02, DUEL.rush, r) * (1 + 0.07 * Math.sin(now * 6.3)) * (b >= 0 ? (1 + 0.25 * ss(0.3, DUEL.boom, b)) * (1 - ss(DUEL.boom, DUEL.boom + 0.14, b)) : 1); drift(now);
    puffs.visible = k > 0.01;
    if (puffs.visible) {
      for (let i = 0; i < PUFFS; i++) {
        const y = 1 - (2 * (i + 0.5)) / PUFFS, a = i * 2.39996 + now * (2.2 + hash(i)), w = Math.sqrt(1 - y * y), d = cloud * k * (0.62 + 0.14 * Math.sin(now * 9 + i * 1.9));
        p.set(C.x + D.x + Math.cos(a) * w * d * 1.25, C.y + D.y + cloud * 0.55 + y * d * 0.72, C.z + D.z + Math.sin(a) * w * d * 0.8); if (p.y < C.y) p.y = C.y;
        puffs.setMatrixAt(i, m.compose(p, q0, s.setScalar(cloud * k * (0.27 + 0.09 * hash(i + 0.5) + 0.05 * Math.sin(now * 11 + i * 2.7)))));
      }
      puffs.instanceMatrix.needsUpdate = true;
      const EVERY = 0.13, LIFE = 0.42, slot = Math.floor(now / EVERY);
      for (let n = slot; n > slot - LIFE / EVERY; n--) {
        const u = (now - n * EVERY) / LIFE; if (u < 0 || u > 1) continue; const a = hash(n) * TAU, d = cloud * (0.95 + 0.35 * u) * k;
        p.set(C.x + D.x + Math.cos(a) * d * 1.2, C.y + rad + cloud * 0.55 + Math.sin(a) * d * (Math.sin(a) > 0 ? 0.8 : 0.35), C.z + cloud * 0.95);
        hits.add(m.compose(p, camera.quaternion, s.setScalar(rad * (1.1 + 0.7 * hash(n + 0.3)) * Math.min(1, u * 6) * (1 - ss(0.65, 1, u)))), [MARKS.star, MARKS.spark, MARKS.bang, MARKS.anger, MARKS.star][n % 5], 1);
      }
    }
    // it is decided: a flash, a ring going out, and stars everywhere
    const g = b - DUEL.boom;
    if (b >= 0 && g > 0 && g < 1.6) {
      const f = Math.exp(-g * 6); dot(C.x, C.y + rad * 1.5, C.z, 26, 1.6 * f, 1.3 * f, 0.9 * f);
      for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU, d = wide * (0.3 + 2.4 * (1 - Math.exp(-g * 3))), e = 1.5 * (1 - g / 1.6); dot(C.x + Math.cos(a) * d, C.y + 0.6, C.z + Math.sin(a) * d * 0.8, 1.1, 1.3 * e, 1 * e, 0.5 * e); }
      for (let i = 0; i < 260; i++) { const y = 1 - (2 * (i + 0.5)) / 260, a = i * 2.39996, w = Math.sqrt(1 - y * y), d = (5 + 16 * hash(i)) * (1 - Math.exp(-g * 3)), e = (1 - g / 1.6) * (0.5 + 0.5 * Math.sin(now * 25 + i)); dot(C.x + Math.cos(a) * w * d, C.y + rad * 1.5 + y * d - 3 * g * g, C.z + Math.sin(a) * w * d, 0.5 + 0.5 * hash(i + 0.4), 1.9 * e, (i % 3 ? 1.3 : 0.6) * e, (i % 3 ? 0.5 : 1.5) * e); }
    }
    hits.end();
  }
  return { on, start, blow, stop, ball, shot, update, light: V(C.x, C.y + 9, C.z + 13), blowing: () => blowAt >= 0, over: (now: number) => blowAt >= 0 && now - blowAt >= DUEL.end };
}
