// More life round the lake while the tables talk: Rudolph on the snow by the cabin, three penguin chicks on the ice, and
// snow rabbits (the 雪うさぎ of a tray, leaf ears and red berries for eyes) before the big tree. All our own designs.
// Everything follows from the time given. Each kind is one or two draws, so they cost next to nothing.
import * as THREE from "three";
import { LOOP, SCENES, at, ball, buildDeer, merge, paintMaterial, puff, sweep, tint, tube } from "./friends";
import { STAND, groundY } from "./places";
import type { Specks } from "./specks";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, clamp = (x: number) => Math.min(1, Math.max(0, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mod = (a: number, b: number) => ((a % b) + b) % b;
const toEye = (x: number, z: number) => Math.atan2(STAND.wide[0] - x, STAND.wide[2] - z);
const floor = (x: number, z: number) => Math.max(0.02, groundY(x, z));

// when each comes, in seconds of the background's 150 s loop (friends.ts); moves3d.ts has their sounds
export const EVERY = 50, RUDOLPH_AT = 42, CHICKS_AT = 16, BUMP = 9.2, TUMBLE = 15;
const BUSY = [[SCENES.skate[0] - 1.5, SCENES.skate[0] + SCENES.skate[1] + 1], [SCENES.snowman[0] - 1.5, SCENES.snowman[0] + SCENES.snowman[1] + 1]]; // the concierge needs the rabbits' place
export const RABBITS_FROM = [BUSY[0][1], BUSY[1][1]]; // they come out again

const X = V(1, 0, 0), RED = 0xd0162f, WHITE = 0xffffff, INK = 0x10142a;
function buildChick() {
  const L = [tint(ball(0.5, 0, 0.52, 0, 1, 1.04, 0.92, 22), 0x7f93bb, 0.9), tint(ball(0.44, 0, 0.48, 0.1, 0.92, 1, 0.94, 20), WHITE, 0.9, 0.06), tint(ball(0.41, 0, 1.13, 0, 1.06, 0.95, 0.96, 22), 0x39486f, 0.85)];
  for (const s of [-1, 1]) L.push(tint(ball(0.23, s * 0.15, 1.12, 0.2, 1, 1.12, 0.92, 16), WHITE, 0.9, 0.08), tint(ball(0.052, s * 0.155, 1.15, 0.405, 1, 1.3, 0.6, 10), INK, 0.2), tint(ball(0.018, s * 0.155 + 0.018, 1.18, 0.436, 1, 1, 1, 6), WHITE, 0.3, 0.8), tint(ball(0.055, s * 0.27, 1.04, 0.33, 1, 0.65, 0.6, 8), 0xff8fa8, 0.9, 0.1), tint(ball(0.15, s * 0.2, 0.05, 0.16, 1, 0.42, 1.4, 10), 0xf59a2c, 0.6, 0.06));
  L.push(tint(at(new THREE.ConeGeometry(0.075, 0.17, 10).scale(1.25, 1, 0.75), 0, 1.05, 0.46, Math.PI / 2), 0xf59a2c, 0.5, 0.08));
  L.push(tint(at(new THREE.TorusGeometry(0.36, 0.085, 8, 26), 0, 0.84, 0.02, Math.PI / 2), RED, 0.9, 0.06), tint(at(new THREE.CapsuleGeometry(0.075, 0.24, 4, 8), 0.2, 0.66, 0.41, -0.1, 0, 0.25), RED, 0.9, 0.06));
  L.push(tint(at(new THREE.TorusGeometry(0.3, 0.075, 8, 24), 0, 1.39, -0.02, Math.PI / 2 - 0.1), WHITE, 1, 0.1), tint(sweep([[0, 1.38, -0.02, 0.3, 0.3], [0, 1.58, -0.05, 0.23, 0.23], [0, 1.74, -0.17, 0.13, 0.13], [0, 1.72, -0.34, 0.05, 0.05]], X, 12, 14), RED, 0.85, 0.06), tint(ball(0.095, 0, 1.67, -0.4, 1, 1, 1, 10), WHITE, 1, 0.1));
  return { body: merge(L), wing: tint(ball(0.25, 0, -0.2, 0, 0.36, 1.1, 0.75, 12), 0x5b6d99, 0.85) }; // the wing hangs from its shoulder
}
function buildRabbit() {
  const g = new THREE.SphereGeometry(0.62, 26, 18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * 0.95, y < 0 ? y * 0.5 : y * 0.95, p.getZ(i) * 1.22); } // a dome, flat below
  g.computeVertexNormals(); g.translate(0, 0.31, 0);
  const L = [tint(g, 0xf4f8ff, 0.95, 0.1), tint(ball(0.17, 0, 0.36, -0.76, 1, 1, 1, 12), WHITE, 1, 0.12), tint(ball(0.035, 0, 0.47, 0.755, 1.3, 0.8, 0.6, 8), 0xff7f9c, 0.6, 0.15), // and a red ribbon, or they are lost on the snow
    tint(ball(0.08, 0, 0.9, 0.34, 1, 1, 1, 10), RED, 0.8, 0.1), ...[-1, 1].map((s) => tint(at(new THREE.SphereGeometry(0.17, 12, 9).scale(1.15, 0.75, 0.5), s * 0.2, 0.92, 0.32, 0, 0, s * 0.35), RED, 0.8, 0.1))];
  for (const s of [-1, 1]) {
    L.push(tint(at(new THREE.SphereGeometry(0.4, 14, 10).scale(0.34, 0.1, 1), s * 0.21, 1.07, -0.02, 1.05, s * 0.2, s * -0.25), 0x2f9a4a, 0.45, 0.1), tint(tube([[s * 0.19, 0.78, 0.18], [s * 0.21, 1.1, 0.02], [s * 0.23, 1.36, -0.13]], 0.022, 8, 5), 0xa9e08a, 0.6, 0.1));
    L.push(tint(ball(0.085, s * 0.25, 0.6, 0.6, 1, 1.1, 0.75, 12), 0xe01530, 0.18, 0.35), tint(ball(0.024, s * 0.25 + 0.03, 0.64, 0.66, 1, 1, 1, 6), WHITE, 0.3, 0.9), tint(ball(0.07, s * 0.36, 0.45, 0.58, 1, 0.6, 0.6, 8), 0xffb3c4, 0.9, 0.1));
  }
  return merge(L);
}

export function createCritters(scene: THREE.Scene, specks: Specks) {
  const { mat, lit: glow } = paintMaterial(true), root = new THREE.Group(); root.name = "critters"; scene.add(root);
  const many = (g: THREE.BufferGeometry, n: number) => { const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.count = 0; root.add(m); return m; };
  const deer = buildDeer(), chick = buildChick();
  const body = many(merge([deer.body, tint(ball(0.11, 0, 1.64, 1.3, 1, 1, 1, 14), 0xff2418, 0.3, 3)]), 1), uppers = many(deer.upper, 4), lowers = many(deer.lower, 4), chicks = many(chick.body, 3), wings = many(chick.wing, 6), rabbits = many(buildRabbit(), 4);
  const all = [body, uppers, lowers, chicks, wings, rabbits], M = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, "YXZ");
  const put = (x: number, y: number, z: number, yaw: number, pitch: number, roll: number, s: number, tall = 1) => M.compose(V(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll)), V(s / Math.sqrt(tall), s * tall, s / Math.sqrt(tall)));
  const add = (m: THREE.InstancedMesh, q: THREE.Matrix4) => m.setMatrixAt(m.count++, q);

  // Rudolph trots in, looks at everybody with his nose alight, rears up, and trots off again
  function rudolph(t: number, now: number, lit: number) {
    if (t < 0 || t > 24) return;
    const s = 1.5, go = ss(0, 7, t) - ss(17, 24, t), x = mix(-29, -15.6, go), z = mix(-5.6, -3.4, go), moving = t < 7 ? 1 - ss(6, 7, t) : ss(17, 17.8, t), eye = toEye(x, z) - 0.55;
    const yaw = t < 12 ? mix(Math.PI / 2, eye, ss(6, 7.4, t)) : mix(eye, -Math.PI / 2 - 0.1, ss(16.2, 17.4, t)), up = ss(11.4, 11.9, t) - ss(13, 13.4, t), w = x * 1.9, y = floor(x, z);
    const D = put(x, y + 0.12 * Math.abs(Math.sin(w)) * moving, z, yaw, -0.06 * Math.sin(w * 2) * moving, 0, s).clone();
    if (up > 0) D.multiply(A.makeTranslation(0, 0.5 * up, -0.5)).multiply(B.makeRotationX(-0.62 * up)).multiply(A.makeTranslation(0, -0.5 * up, 0.5)); // on his hind legs
    add(body, D);
    for (let k = 0; k < 4; k++) {
      const front = k > 1, side = k % 2 ? 1 : -1, ph = w + (front === side > 0 ? 0 : Math.PI), paw = front ? up * (0.9 + 0.35 * Math.sin(now * 13 + side)) : -0.62 * up, swing = 0.5 * Math.sin(ph) * moving + paw, bend = 0.75 * Math.max(0, Math.cos(ph)) * moving + (front ? 1.2 * up : 0);
      M.copy(D).multiply(A.makeTranslation(side * 0.13, front ? 0.96 : 0.98, front ? 0.36 : -0.5)).multiply(B.makeRotationX(-swing)); add(uppers, M);
      M.multiply(A.makeTranslation(0, -0.44, 0.02)).multiply(B.makeRotationX(bend)); add(lowers, M);
    }
    const n = V(0, 1.64, 1.42).applyMatrix4(D), blink = t > 7.4 && t < 17 ? 0.75 + 0.6 * Math.max(0, Math.sin((t - 7.4) * 4.2)) : 0.75;
    specks.add(n.x, n.y, n.z, 2.3 * blink, 1.5 * blink, 0.14 * blink, 0.09 * blink);
    for (const k of [13.4]) puff(specks, x + 0.4, y + 0.1, z + 0.6, t - k, 30, 1.2, 61, lit);
    if (moving > 0.3) for (let i = 0; i < 14; i++) { const a = mod(now * 1.6 + i / 14, 1), k = (1 - a) * 0.6 * lit; specks.add(x - Math.sin(yaw) * (0.6 + a * 1.4) + Math.sin(i * 7) * 0.3, y + 0.1 + a * 0.5, z + Math.cos(i * 5) * 0.3, 0.2 + 0.2 * a, 0.75 * k, 0.9 * k, 1.1 * k); }
  }

  // Three chicks in a row; the last one slips, slides into the others on its belly, and all are delighted
  function troop(t: number, now: number, lit: number) {
    if (t < 0 || t > 25) return;
    const s = 1.35, away = ss(17, 25, t) * 14, z0 = 3.2;
    for (let i = 0; i < 3; i++) {
      const last = i === 2, stop = -13.4 - i * 1.75, slid = last ? clamp((t - 7.6) / (BUMP - 7.6)) : 0, late = last ? 3.2 : 0;
      let x = mix(stop - 14 - late, stop - late, clamp(t / 7.6)) + late * (1 - (1 - slid) ** 1.4), y = 0.03, pitch = 0, roll = 0, tall = 1, flap = 0.25;
      const walking = t < 7.6 || t > 17, step = now * 8 + i * 1.3; let yaw = Math.PI / 2 - 0.35;
      if (walking) { roll = 0.17 * Math.sin(step); y += 0.07 * Math.abs(Math.cos(step)); flap = 0.55 + 0.2 * Math.sin(step); }
      const b = t - BUMP;
      if (last && t > 7.2 && b < 1.6) { pitch = 1.45 * (ss(7.2, 7.6, t) - ss(0.9, 1.5, b)); flap = 1.3; y += 0.35 * (pitch / 1.45); if (slid < 1) for (let k = 0; k < 24; k++) { const a = k / 24, f = 0.7 * (1 - a) * lit; specks.add(x - a * 2.2, 0.1 + 0.3 * a * Math.abs(Math.sin(k * 9)), z0 + Math.sin(k * 5) * 0.4, 0.18, 0.7 * f, 0.95 * f, 1.2 * f); } }
      if (!last && b > 0 && b < 1.3) { const u = b / 1.3; y += 4 * u * (1 - u) * (1.1 + 0.3 * i); roll = (i ? 1 : -1) * TAU * ss(0, 1, u); flap = 1.9; }
      if (!walking) yaw = mix(yaw, toEye(x, z0), ss(1.3, 1.9, b));
      if (b > 2 && t < 16.6) { const h = Math.abs(Math.sin((t - BUMP - 2) * 4.4 - i * 0.7)); y += 0.55 * h; tall = 0.92 + 0.14 * h; flap = 1.7 + 0.5 * Math.sin(now * 16 + i); }
      if (t > 16.4) yaw = mix(toEye(x, z0), -Math.PI / 2 + 0.35, ss(16.4, 17, t)); x -= away;
      const D = put(x, y, z0 + 0.25 * Math.sin(i * 2), yaw, pitch, roll, s, tall).clone(); add(chicks, D);
      for (const d of [-1, 1]) add(wings, M.copy(D).multiply(A.makeTranslation(d * 0.45, 0.76, 0)).multiply(B.makeRotationZ(d * flap)));
    }
    puff(specks, -15.6, 0.3, z0 + 0.4, t - BUMP, 46, 1.5, 88, lit);
  }

  // Snow rabbits chase each other in a ring, pile up into a tower, and tumble. 20 s, over and over
  function warren(now: number, lit: number) {
    const loop = mod(now, LOOP); if (BUSY.some(([a, b]) => loop > a && loop < b)) return;
    const from = RABBITS_FROM.filter((b) => b <= loop).at(-1) ?? RABBITS_FROM[1] - LOOP, till = (BUSY.find(([a]) => a > loop)?.[0] ?? BUSY[0][0] + LOOP) - loop, age = loop - from, t = age % 20, cx = 16.4, cz = -3.6, s = 1.25;
    for (let i = 0; i < 4; i++) {
      const out = ss(0.2 * i, 0.2 * i + 0.5, age) * ss(0.2 * i, 0.2 * i + 0.5, till);
      const run = Math.min(t, 8) + Math.max(0, t - 17), hop = run * 1.5 + i * 0.25, k = Math.floor(hop), u = hop - k, a = ((k + ss(0.15, 0.85, u)) / 10) * TAU + i * 1.5, r = 2.1, chase = t < 8 || t > 17;
      let x = cx + Math.cos(a) * r * 1.25, z = cz + Math.sin(a) * r * 0.7, h = chase ? 0.75 * Math.sin(clamp((u - 0.15) / 0.7) * Math.PI) : 0, yaw = Math.atan2(-Math.sin(a) * 1.25, Math.cos(a) * 0.7), pitch = chase ? -0.35 * Math.cos(clamp((u - 0.15) / 0.7) * Math.PI) * (h > 0.02 ? 1 : 0) : 0, roll = 0, tall = 1 + 0.16 * h - (chase && h < 0.02 ? 0.12 : 0);
      const upon = 8.3 + i * 0.9, j = clamp((t - upon) / 0.7), fall = clamp((t - TUMBLE - (3 - i) * 0.08) / 0.8), eye = toEye(cx, cz);
      if (!chase) { yaw = mix(yaw, eye, ss(8, 8.4, t)); // one after another onto the others' backs, swaying, and down in all directions
        const X0 = x, Z0 = z, sway = 0.1 * i * Math.sin(now * 3.1) * ss(11, 12, t) * (1 + ss(13, TUMBLE, t) * 1.6), high = i * 0.98 * s * 0.74;
        x = mix(X0, cx + sway * 1.6, j * (1 - fall)); z = mix(Z0, cz, j * (1 - fall)); h = mix(0, high, j) * (1 - fall * fall) + Math.sin(j * Math.PI) * 1.1 + Math.sin(fall * Math.PI) * 0.5; roll = -sway * 0.8 + (i % 2 ? 1 : -1) * TAU * ss(0, 1, fall) * (i ? 1 : 0); tall = 1 - 0.1 * (t > 9.5 && t < TUMBLE && i < 3 ? 1 : 0) * j; pitch = 0; }
      const y = floor(x, z);
      add(rabbits, put(x, y + h - (1 - out) * 1.7, z, yaw, pitch, roll, s, Math.max(0.6, tall)));
      puff(specks, x, y + 0.1, z + 0.3, age - 0.2 * i - 0.1, 26, 0.9, i * 9, lit); puff(specks, x, y + 0.1, z + 0.3, 0.5 - till + 0.2 * i, 26, 0.9, i * 13, lit);
    }
    puff(specks, cx, floor(cx, cz) + 0.2, cz + 0.5, t - TUMBLE - 0.6, 54, 1.8, 140, lit);
  }

  return {
    update({ now, lit, on }: { now: number; lit: number; on: boolean }) {
      root.visible = on; for (const m of all) m.count = 0;
      if (!on) return;
      glow.value = lit; const loop = mod(now, LOOP);
      rudolph(mod(loop - RUDOLPH_AT, EVERY), now, lit); troop(mod(loop - CHICKS_AT, EVERY), now, lit); warren(now, lit);
      for (const m of all) m.instanceMatrix.needsUpdate = true;
    },
  };
}
