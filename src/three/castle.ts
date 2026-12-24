// The 特別賞 (the park tickets), after 1位, at the far end of the world (valley.ts). In the dark 「…ですが、」, 「まだ終わりません！」:
// a star leaps off the big tree and the camera goes after it, the tables' balls racing beside it like comets: over the ice,
// over the forest and the cloud-hung saddle behind it, down a winding pass, out of a last bank of cloud, and there it stands.
// It is one land and one move without a cut: only the air and the sky change on the way (away()).
// The star runs up the castle and lights it from foot to top. The balls circle it like lanterns, faster during the
// drumroll, while stardust gathers over the highest spire; then the winner's ball comes out of that light to the camera.
// The cues after the flight are Finale.tsx's CUES (the sp_* sounds were made on them).
import * as THREE from "three";
import { GOLDEN, RING, type Shell, WILLOW, drawShell } from "./fireworks";
import type { Pose } from "./friends";
import type { Feel } from "./tokens";
import { createDuel } from "./duel";
import { createShowSpecks } from "./specks";
import { CASTLE_LEAD as LEAD, REVEAL, TAKEOFF } from "./timing";
import { BASE, FAR, TIP, U, createValley, passX, saddle } from "./valley";

export type CastleState = {
  step: number; drumming: boolean; // as in view.special
  winner: number | null; // the ball's index
  duel: number[] | null; // several equally close: the balls that fight for it during the drumroll (duel.ts)
};
type V6 = number[]; // camera: x y z, then the point it looks at
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const MAGIC = [[1.9, 1.2, 0.45], [1.7, 0.6, 1.4], [0.9, 0.7, 2.1], [0.5, 1.2, 2.1], [1.8, 1.7, 1.9]];

// ---- where the camera stands, measured from the gulf ----
const STAND: V6 = [-34, 12, 200, 0, 61, 0];
const ORB = V(0, TIP + 9, -4); // where the stardust gathers
const FIN = 3.9, NEAR = 17; // the winner's ball: its size, and how far before the camera it rests
const K = 7; // sparks and fireworks are this much larger here than at the lake

const shell = (y: number, r: number, c: number[], kind = 0, seed = 1): Shell => ({ y, r, c, kind, seed });
// [seconds after the drumroll stops, x, z, firework] in sevenths; .36 and .6 are the sound's two pickups, .86 its great chord
const SHOW: [number, number, number, Shell][] = [
  [0.36, -13, -6, shell(17, 5.5, MAGIC[1], 0, 3)], [0.6, 13, -6, shell(18, 5.5, MAGIC[3], 0, 5)],
  [0.86, -10, -9, shell(22, 7.5, GOLDEN, WILLOW, 7)], [0.9, 10, -9, shell(22.5, 7.5, GOLDEN, WILLOW, 9)], [1.5, -19, -8, shell(16, 6, MAGIC[2], RING, 11)], [1.9, 19, -8, shell(16.5, 6, MAGIC[1], RING, 13)],
  [2.5, -13, -9, shell(21, 6.5, MAGIC[4], 0, 15)], [2.9, 13, -9, shell(20, 6.5, MAGIC[0], 0, 17)], [3.5, -5, -12, shell(26, 8, MAGIC[1], 0, 19)], [4.2, -21, -8, shell(17, 6, MAGIC[3], 0, 21)], [4.6, 21, -8, shell(18, 6, MAGIC[2], 0, 23)],
  [5.4, -12, -10, shell(23, 8.5, GOLDEN, WILLOW, 25)], [5.5, 12, -10, shell(23, 8.5, GOLDEN, WILLOW, 27)], [6.5, -18, -8, shell(19, 6.5, MAGIC[1], RING, 29)], [7.1, 18, -8, shell(19, 6.5, MAGIC[4], 0, 31)],
];
export const BURSTS = SHOW.map((x) => x[0]); // for the sounds (moves3d.ts)
const CALM = 9; // from here one now and then

// ---- the way there: one unbroken line through the world, from the podium to before the castle ----
// through the keys without a wobble between them
function smooth(keys: number[][], x: number): number {
  let i = 0; while (i < keys.length - 2 && keys[i + 1][0] <= x) i++;
  const [a, b] = [keys[i], keys[i + 1]], h = b[0] - a[0], u = clamp((x - a[0]) / h), u2 = u * u, u3 = u2 * u;
  const slope = (n: number) => { const p = keys[n - 1], m = keys[n], q = keys[n + 1]; if (!p || !q) return 0; const s = (m[1] - p[1]) / (m[0] - p[0]), t = (q[1] - m[1]) / (q[0] - m[0]); return s * t <= 0 ? 0 : (2 * s * t) / (s + t); };
  return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * slope(i) + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * h * slope(i + 1);
}
const END = LEAD + 3; // it comes to rest, while the title is already on
// how fast, at seconds after TAKEOFF; only the shape counts, it is stretched to the length of the way
const SPEED = [[0, 0], [0.9, 46], [1.7, 88], [2.6, 190], [3.6, 330], [4.6, 350], [5.7, 235], [6.6, 120], [7.5, 46], [8.6, 12], [END - TAKEOFF, 0]];
const over = (z: number): number[] => [passX(z), saddle(z) + 21 + 7 * ss(700, 1050, z), z + FAR.z]; // through the pass, at this z of the gulf's
function layWay(x: number, y: number, z: number) {
  const line = [[x, y, z], [mix(x, 6, 0.45), mix(y, 2.6, 0.5), mix(z, 20, 0.6)], [-3, 2.1, 15], [-13, 2.8, 3], [-14, 9, -20], [-11, 20, -58], [-14, 37, -112], [-24, 60, -178]];
  for (let q = 1400; q > 560; q -= 60) line.push(over(q));
  for (const [a, b, c] of [[-9, 15, 480], [-22, 10, 385], [-39, 8, 300], [-43, 9.5, 240], [STAND[0], STAND[1], STAND[2]]]) line.push([a, b, c + FAR.z]);
  const N = 4000, curve = new THREE.CatmullRomCurve3(line.map(([a, b, c]) => V(a, b, c))); curve.arcLengthDivisions = 1600;
  const length = curve.getLength(), at = curve.getSpacedPoints(N), gone = [0], STEP = 0.01;
  for (let t = STEP; t <= END - TAKEOFF + STEP; t += STEP) gone.push(gone[gone.length - 1] + smooth(SPEED, t));
  const all = gone[gone.length - 1];
  // metres from the start at t seconds after the press; the place so many metres along
  const far = (t: number) => { const k = clamp((t - TAKEOFF) / STEP, 0, gone.length - 1.001), i = Math.floor(k); return (length * mix(gone[i], gone[i + 1], k - i)) / all; };
  const spot = (m: number, out: THREE.Vector3) => { const k = clamp((m / length) * N, 0, N - 0.001), i = Math.floor(k); return out.lerpVectors(at[i], at[i + 1], k - i); };
  return { far, spot, length };
}

export function createCastle(scene: THREE.Scene) {
  const place = createValley(scene), own = createShowSpecks(scene, 14000), raw = own.add;
  const dot = (x: number, y: number, z: number, s: number, r: number, g: number, b: number) => raw(x + FAR.x, y + FAR.y, z + FAR.z, s, r, g, b); // from the gulf
  const big = (cx: number, cz: number) => (x: number, y: number, z: number, s: number, r: number, g: number, b: number) => dot(cx * K + (x - cx) * K, 14 + y * K, cz * K + (z - cz) * K, s * K * 0.8, r, g, b);
  own.dots.renderOrder = 5;
  const front = new THREE.PointLight(0xffe2c0, 0, 90, 1.2); scene.add(front); // on the winner and the concierge
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, t: { value: 0 } },
    vertexShader: "varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "uniform float a,t;varying vec2 p;void main(){float d=length(p),g=atan(p.y,p.x);float s=pow(.5+.5*sin(g*9.+t*.35),3.)+.7*pow(.5+.5*sin(g*14.-t*.23),4.);float f=smoothstep(1.,.03,d);gl_FragColor=vec4(mix(vec3(1.,.72,.3),vec3(.9,.45,1.),d)*a*f*f*(s*.75+.35*f),1.);}",
  }));
  rays.renderOrder = 4; scene.add(rays);

  const duel = createDuel(scene, FAR);

  // ---- the state ----
  type Mode = "title" | "question" | "drum" | "win";
  let st: CastleState | null = null, mode: Mode = "title", since = 0, begun = 0, litWas = 0.3, litNow = 0.3, spin = 0, fresh = true, leftAt = -99, count = 1;
  let trip = layWay(4, 5, 14); const aimWas: V6 = [...STAND], aimNow: V6 = [...STAND], podium: V6 = [0, 5, 41, 0, 5, 0], gone = V(0, 0, 0); let goneK = 1;
  const starts: number[][] = []; // where each ball was when it set off, and its size
  const modeOf = (s: CastleState): Mode => (s.step <= 1 ? "title" : s.step === 2 ? "question" : s.drumming ? "drum" : "win");
  // live: false when the page was opened partway; lit: how lit the place was; cam, balls: where the camera and the balls are
  function set(s: CastleState | null, now: number, live: boolean, lit: number, cam: V6, balls: { at: THREE.Vector3; r: number }[]) {
    const was = st; st = s;
    if (!s) { duel.stop(); if (was && away(now) > 0) leftAt = now; return; }
    const m = modeOf(s); if (was && m === mode) return;
    if (m === "win" && was && duel.on() && s.winner !== null) { if (!duel.blowing()) duel.blow(s.winner, now); return; } // the last blow first: tick() goes on from there
    if (m === "drum" && s.duel) duel.start(s.duel, live || was ? now : now - 1000); else duel.stop();
    fresh = !was && !live; litWas = was ? litNow : lit; aimWas.splice(0, 6, ...(now - begun > LEAD ? aimNow : STAND)); // pressed on while still in the air: no way to glide from there
    if (m === "win" && s.winner !== null && was) goneK = seatAt(s.winner, count, gone, spin);
    // the show goes on from wherever it is, but anything after the title needs the flight to be over
    mode = m; since = live || was ? now : now - 1000;
    if (!was) {
      begun = live && m === "title" ? now : now - 1000; spin = 0; aimWas.splice(0, 6, ...STAND); podium.splice(0, 6, ...cam);
      starts.length = 0; for (const b of balls) starts.push([b.at.x, b.at.y, b.at.z, b.r / 0.46]);
      trip = layWay(cam[0], cam[1], cam[2]);
    } else if (m !== "title") begun = Math.min(begun, now - 1000);
  }
  // the fight is over: on to the winner's show, from where everything is now
  function tick(now: number) {
    if (mode !== "drum" || !duel.over(now) || st?.winner == null) return;
    const k = duel.ball(st.winner, now, P, 1, gone); goneK = k?.scale ?? 1; litWas = litNow; aimWas.splice(0, 6, ...aimNow); fresh = false; mode = "win"; since = now;
  }
  const p1 = V(0, 0, 0), p2 = V(0, 0, 0), P = V(0, 0, 0), Z = V(0, 0, 0);
  // the way the camera flies, in the world, t seconds after the press
  const way = (t: number, out: THREE.Vector3) => trip.spot(trip.far(t), out);
  // how far the lake's world has given way to the gulf's: 0 over the lake – 1 beyond the saddle
  const awayAt = (t: number) => ss(-18, -390, way(t, Z).z);
  const away = (now: number) => (st ? awayAt(now - begun) : 0);
  // for the sky (scenery.ts): e, how far it has come loose from the lake and goes along with the camera
  const leaving = (now: number) => (st && now - begun >= TAKEOFF ? { a: away(now), e: ss(TAKEOFF, TAKEOFF + 1.6, now - begun) } : null);

  // ---- the balls: a rising spiral round the castle ----
  function seatAt(i: number, n: number, out: THREE.Vector3, turn: number): number {
    const f = (i + 0.5) / n, a = f * Math.PI * 2 * 2.62 + turn, tall = 1 - f, r = mix(27, 66, tall ** 0.8);
    out.set(Math.cos(a) * r, BASE + 12 + 92 * f + 1.6 * Math.sin(turn * 3 + i), -4 + Math.sin(a) * r * 0.86);
    return Math.min(4.6, 4.6 * Math.sqrt(26 / Math.max(26, n)));
  }
  // a ball as a comet: ahead of the camera, weaving, the first ones farthest; t: seconds since the press
  function comet(i: number, n: number, t: number, out: THREE.Vector3): number {
    const f = (i + 0.5) / n, side = i % 2 ? 1 : -1, late = 0.1 + 0.5 * hash(i + 0.4), go = ss(TAKEOFF - 0.35 + late * 0.5, TAKEOFF + 0.75 + late, t);
    const ahead = 0.045 + 0.13 * f + 0.02 * Math.sin(t * 2.3 + i), far = awayAt(t + ahead), wide = mix(0.55, 0.9, far) * (1 - 0.35 * f);
    way(t + ahead, out); const floor = saddle(out.z - FAR.z);
    const a = i * 2.39996 + side * t * (1.3 + hash(i)), r = mix(1.6 + 3.6 * hash(i + 0.7), 3 + 13 * hash(i + 0.7), far) * wide * 1.5 + 10 * ss(REVEAL - 0.7, REVEAL + 0.2, t) * (0.6 + 0.4 * hash(i)); // they part before the castle
    out.x += Math.cos(a) * r * 1.5; out.y = Math.max(out.y + Math.sin(a) * r * 0.75 + mix(0.8, 1.5, far), floor + mix(0.9, 1.6, far));
    const s = starts[i] ?? [out.x, out.y, out.z, 1], size = mix(0.95, 2.2, far);
    if (go < 1) { P.set(s[0], s[1], s[2]); out.lerpVectors(P, out, go); out.y += Math.sin(go * Math.PI) * 2.5; return mix(s[3], size, go); }
    const land = ss(REVEAL + 0.15 + 0.5 * f, LEAD + 0.55 + 0.4 * f, t); // on to its place round the castle
    if (land > 0) { const k = seatAt(i, n, P, spin); P.add(FAR); out.lerp(P, land); return mix(size, k, land); }
    return size;
  }
  const u0 = V(0, 0, 0), u1 = V(0, 0, 0), UP = V(0, 1, 0);
  // where the winner rests: before the camera, wherever the show has it stand
  function prize(t: number, out: THREE.Vector3): THREE.Vector3 {
    const c = winShot(t); u0.set(c[3] - c[0], c[4] - c[1], c[5] - c[2]).normalize(); u1.crossVectors(u0, UP).normalize();
    return out.set(c[0], c[1], c[2]).addScaledVector(u0, NEAR).addScaledVector(p2.crossVectors(u1, u0), 1).addScaledVector(u1, -6.1); // on the left, so that the castle stays in sight
  }
  // the winner's ball: up into the gathered light, and out of it to the camera
  function path(u: number, t: number, out: THREE.Vector3) { prize(t, p1); const g = fresh ? p1 : gone, v = u < 0.5 ? ss(0, 1, u * 2) : 1; if (u < 0.5) return out.lerpVectors(g, ORB, v); const w = (u - 0.5) * 2, e = w * w * (2.2 - 1.2 * w); out.lerpVectors(ORB, p1, e); out.y += Math.sin(e * Math.PI) * 14; return out; }
  type Look = { scale: number; gold: number; glow: number; feel?: Feel; turn?: number };
  function ball(i: number, n: number, now: number, out: THREE.Vector3): Look {
    tick(now); count = n; const t = now - since, all = now - begun;
    if (mode === "title" && all < LEAD + 1) { const scale = comet(i, n, all, out); return { scale, gold: 0, glow: 0.5 + 1.1 * ss(TAKEOFF, TAKEOFF + 0.5, all) * (1 - ss(REVEAL, LEAD + 0.6, all)) }; }
    const scale = seatAt(i, n, out, spin);
    if (mode === "win" && st?.winner === i) {
      const u = clamp(t / 0.86), g = t - 0.86;
      path(u, t, out); if (g > 0) out.y += 0.1 * Math.sin(now * 1.4); out.add(FAR);
      return { scale: mix(goneK, FIN, ss(0.6, 1, u)) * (g > 0 ? 1 + 0.35 * Math.exp(-g * 6) * Math.cos(g * 20) : 1), gold: ss(0.2, 0.8, u), glow: g < 0 ? 1.8 : 0.42 + 0.05 * Math.sin(now * 3) + 2 * Math.exp(-g * 3) };
    }
    if (mode === "drum") { const f = duel.ball(i, now, Z.copy(out), scale, out); if (f) { out.add(FAR); return f; } }
    out.add(FAR);
    if (mode === "drum") { const k = ss(0.2, 1.2, t); return { scale, gold: 0, glow: mix(0.7, 0.3 + 1.8 * Math.max(0, Math.sin(t * 9 - (i / n) * 19)) ** 6, k) }; }
    return { scale, gold: 0, glow: mode === "win" ? 0.2 + 0.5 * ss(1.5, 4, t) : 0.7 };
  }

  // ---- the camera ----
  // win: close under the castle, then far back and up until the whole gulf is in the picture
  const UPCLOSE: V6 = [-26, 13, 188, 0, 62, 0], BACK: V6 = [-62, 46, 268, 0, 55, 0];
  function winShot(t: number): V6 { const b = ss(3.2, 8.2, t), s = 2.4 * Math.sin(t * 0.15) * ss(8, 12, t); return UPCLOSE.map((x, j) => mix(x, BACK[j], b) + (j === 0 ? s : 0)); }
  function shot(now: number): V6 {
    const t = now - since, sway = Math.sin(now * 0.16);
    if (mode === "title") { const d = ss(0, 14, now - begun - LEAD - 2.5); return [STAND[0] + 7 * d + sway * 0.8 * d, STAND[1] + 6 * d, STAND[2] - 9 * d, 0, STAND[4], 0]; }
    if (mode === "question") return [-40 + sway * 1.4, 20, 204, 0, 60, 0];
    if (mode === "drum" && duel.on()) return duel.shot(now);
    if (mode === "drum") { const k = 1 - Math.exp(-t / 6); return [-15 + Math.cos(t * 0.2) * 7, 12, mix(166, 146, k), 0, mix(76, 87, k), 0]; }
    return winShot(t);
  }
  const q1 = V(0, 0, 0), q2 = V(0, 0, 0);
  // in the world; also sets how the lens stands
  const lens = { wide: 1, roll: 0, near: 0.1, far: 400 };
  function aim(now: number): V6 {
    tick(now);
    const t = now - since, all = now - begun, gone = all < TAKEOFF ? 0 : away(now); lens.roll = 0; lens.near = mix(0.1, 0.6, gone); lens.far = all < TAKEOFF ? 400 : 3400;
    if (all < END) { // the flight
      const g = Math.max(0, all - TAKEOFF), m = trip.far(all), pace = (trip.far(all + 0.1) - trip.far(all - 0.1)) / 0.2; trip.spot(m, q1); trip.spot(m + Math.max(mix(16, 5, ss(0.6, 1.6, g)), pace * 0.4), q2);
      const c = [q1.x, q1.y, q1.z], target = [FAR.x, FAR.y + mix(34, STAND[4], ss(REVEAL + 0.2, LEAD + 1.2, all)), FAR.z]; // the castle's foot, then up to its top
      const see = ss(REVEAL - 0.6, REVEAL + 0.7, all), turn = ss(0, 1.15, g), dir = (p: number[]) => { const l = Math.max(0.01, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])); return p.map((x, j) => (x - c[j]) / l); };
      // turn the direction, not the point: they are at very different distances
      const d0 = dir([podium[3], podium[4], podium[5]]), d1 = dir([q2.x, q2.y, q2.z]), d2 = dir(target), out = [...c, ...c.map((x, j) => x + mix(mix(d0[j], d1[j], turn), d2[j], see) * 100)];
      // banks into its turns
      const head = (from: number) => { trip.spot(from, p1); trip.spot(from + 3, p2); return Math.atan2(p2.x - p1.x, p1.z - p2.z); }, h0 = head(trip.far(all - 0.18)), h1 = head(trip.far(all + 0.18)), yaw = Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0)) / 0.36;
      const speed = ss(TAKEOFF + 0.2, TAKEOFF + 1.8, all) * (1 - ss(REVEAL, LEAD + 1, all));
      lens.roll = -0.4 * Math.tanh(yaw * 0.55) * speed; lens.wide = mix(1, 1.28, ss(TAKEOFF, REVEAL, all)) + 0.5 * speed;
      const k = 0.05 * speed * mix(1, 4, gone); out[1] += k * Math.sin(now * 47); out[0] += k * Math.sin(now * 39 + 1);
      aimNow.splice(0, 6, out[0] - FAR.x, out[1] - FAR.y, out[2] - FAR.z, out[3] - FAR.x, out[4] - FAR.y, out[5] - FAR.z);
      return out;
    }
    lens.wide = 1.28 + (mode === "win" ? 0.12 * Math.exp(-((t - 0.86) ** 2) * 6) : 0);
    const v = shot(now), u = fresh || (mode === "title" && t > LEAD) ? 1 : mode === "win" ? ss(0, 0.8, t) : ss(0, duel.on() ? 1.7 : 2.6, t);
    for (let j = 0; j < 6; j++) aimNow[j] = mix(aimWas[j], v[j], u);
    const k = mode === "win" && t > 0.86 ? 0.5 * Math.exp(-(t - 0.86) * 4) : 0, f = [FAR.x, FAR.y, FAR.z];
    return aimNow.map((x, j) => x + f[j % 3] + (j === 0 ? k * Math.sin(now * 71) : j === 1 ? k * Math.sin(now * 83) : 0));
  }

  function room(now: number): { lit: number; tree: number; star: number; blaze: number; santa: number | null; bot: Pose | null } {
    const t = now - since, all = now - begun; let lit: number;
    if (mode === "title") lit = mix(mix(mix(litWas, 0.1, ss(0, 0.7, all)), 0.8, ss(TAKEOFF - 0.3, TAKEOFF + 0.9, all)) + 0.25 * (all > 1 ? Math.exp(-(all - 1) * 3) : 0), 0.55, away(now));
    else if (mode === "question") lit = mix(litWas, 0.5, ss(0, 1, t));
    else if (mode === "drum") lit = mix(litWas, duel.on() ? 0.5 : 0.16, ss(0, 1.4, t));
    else lit = mix(litWas, 0.5, ss(0.7, 1.6, t)) + 0.4 * (t > 0.86 ? Math.exp(-(t - 0.86) * 2.2) : 0);
    litNow = lit;
    return { lit, tree: 1, star: 0.6 + 1.2 * Math.exp(-Math.abs(all - 1.1) * 4), blaze: 0, santa: null, bot: mode === "win" && t > 1.6 ? botPose(now, t) : null };
  }
  // the concierge flies in from the left and stays beside the winner, waving
  function botPose(now: number, t: number): Pose {
    prize(t, P); const u = ss(0, 1, (t - 1.6) / 1.7), a = (1 - u) ** 2, b = 2 * u * (1 - u), c = u * u, air = 1 - ss(0.85, 1, u); // u1: the camera's right
    const x = a * -13 - b * 9 - c * 3.6, y = a * 7 + b * 5 - c * 1 + 0.2 * Math.sin(now * 2.2);
    const eye = winShot(t), px = P.x + u1.x * x, pz = P.z + u1.z * x + b * 3; // turned to the camera, and from the picture's edge a little inwards, to the winner
    return { x: FAR.x + P.x + u1.x * x, y: FAR.y + P.y + y, z: FAR.z + P.z + u1.z * x + b * 3, yaw: Math.atan2(eye[0] - px, eye[2] - pz) + 0.2 + 0.4 * air, scale: 1.5, mood: "happy", wave: 1, tilt: 0.3 * air, lean: 0.3 * air, squash: 1, flat: true };
  }

  // ---- one frame ----
  const A = new THREE.Color(), B = new THREE.Color(), VIOLET = new THREE.Color(0.92, 0.52, 1.35), AZURE = new THREE.Color(0.2, 0.72, 1.55), ROSE = new THREE.Color(1.5, 0.62, 0.62), PURPLE = new THREE.Color(0.95, 0.35, 1.4);
  const sparks = Array.from({ length: 700 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 700, a = i * 2.39996, r = Math.sqrt(1 - y * y), k = 2 + 13 * hash(i); return [Math.cos(a) * r * k, y * k, Math.sin(a) * r * k, 1 + 2 * hash(i + 0.5), 0.1 + 0.2 * hash(i + 0.7)]; });
  // the star that leads the way (in the world); s: seconds after LEAD
  function starAt(all: number, out: THREE.Vector3): THREE.Vector3 {
    const s = all - LEAD;
    if (all < TAKEOFF + 0.7) { const u = ss(0.95, TAKEOFF + 0.7, all); way(all + 0.2, P); return out.set(mix(20, P.x, u), mix(17.5, P.y + 1.5, u) + Math.sin(u * Math.PI) * 4, mix(-13, P.z, u)); }
    way(Math.min(all, REVEAL + 0.5) + 0.22, out); out.y += mix(1.5, 4, awayAt(all)); if (all < REVEAL + 0.35) return out;
    out.sub(FAR);
    // over the ice to the castle's foot, then up round it in a tightening turn
    const go = ss(REVEAL + 0.35, LEAD, all); out.lerp(P.set(-62, BASE - 22, 38), go); out.y += Math.sin(go * Math.PI) * 10;
    if (s > 0) { const u = clamp(s / 0.95), a = -2.55 + u * 9.6, r = mix(73, 4, u ** 0.8), y = mix(BASE - 22, TIP + 3, ss(0, 1, u) * 0.35 + u * 0.65); out.set(Math.sin(a + 1.55) * r, y, -4 + Math.cos(a + 1.55) * r * 0.9); if (u >= 1) out.y += (s - 0.95) * 130; }
    return out.add(FAR);
  }
  const S = V(0, 0, 0), vel = V(0, 0, 0);
  function update(now: number, dt: number, camera: THREE.Camera) {
    const all = now - begun, gone = away(now), far = gone > 0, after = now - leftAt; place.root.visible = !!st && all > TAKEOFF; own.dots.visible = !!st;
    const veil = place.veil.material.uniforms, streak = place.streaks.material.uniforms, here = camera.position.z - FAR.z;
    U.uLake.value = 1 - gone; U.uLit.value = litNow; U.uC.value.copy(camera.position).multiplyScalar(1 - ss(TAKEOFF, TAKEOFF + 1.6, all));
    place.gulf.visible = here < 900; // a mirror draws everything twice: only once the ice can be seen
    // clouds are flown through, thickest on the saddle and before the castle; there is always something to be seen through them. A whole one only on leaving
    const flying = !!st && mode === "title", c1 = flying ? 0.41 * ss(1500, 1420, here) * (1 - ss(1370, 1230, here)) : 0, c2 = flying ? 0.4 * ss(660, 590, here) * (1 - ss(550, 440, here)) : 0, c3 = !st && after < 1.4 ? 1 - ss(0.05, 1.4, after) : 0;
    veil.a.value = Math.max(c1, c2, c3); place.veil.visible = veil.a.value > 0; veil.z.value = (now * 1.6) % 1000; veil.k.value = c3 > 0 ? 0.7 : 0.62; veil.r.value = (camera as THREE.PerspectiveCamera).aspect;
    const fast = flying && all > TAKEOFF && all < LEAD + 1 ? ss(TAKEOFF + 0.2, TAKEOFF + 1.4, all) * (1 - ss(REVEAL + 0.4, LEAD + 0.7, all)) : 0;
    place.streaks.visible = fast > 0;
    if (fast > 0) { const h = 0.03; way(all, p1); way(all + h, p2); vel.subVectors(p2, p1).divideScalar(h); const l = vel.length(); vel.multiplyScalar(Math.min(9, l * 0.028) / Math.max(1, l)); streak.v.value.copy(vel).negate(); streak.a.value = fast * 0.5; }
    if (!st) { rays.visible = false; front.intensity = 0; duel.update(now, camera, dot, 1); return; }
    own.begin();
    const t = now - since, s = all - LEAD, w = mode === "win" ? t : -1, h = w - 0.86;
    spin += dt * (mode === "drum" ? 0.16 + 1.25 * ss(0, 4, t) : mode === "win" ? 0.14 + 1.2 * Math.exp(-t * 1.6) : 0.14);
    place.dome.position.copy(camera.position).sub(FAR);

    // the light on it: violet and blue for the title, dark with lights running up for the drumroll, rose and gold with moving colours for the winner
    const up = s < 1.1 ? mix(-12, TIP + 12, clamp(s / 0.95) * 0.65 + 0.35 * ss(0, 0.95, s)) : 999, pulse = mode === "question" && t > 1.3 ? Math.exp(-(t - 1.3) * 2.5) : 0;
    U.uT.value = now % 1000; U.uY.value = s < 0 ? -99 : up;
    U.uRun.value = mode === "drum" ? ss(0.4, 2, t) : mode === "win" ? 1 - ss(0, 0.5, t) : 0; U.uMap.value = mode === "win" ? ss(0.86, 1.4, t) : 0;
    U.uK.value = mode === "drum" ? mix(1, 0.3, ss(0, 1.2, t)) : mode === "win" ? mix(0.3, 1, ss(0.8, 1, t)) + 0.9 * (h > 0 ? Math.exp(-h * 2.4) : 0) : 1 + 0.6 * pulse + (s > 0.9 ? 0.8 * Math.exp(-(s - 0.95) * 2.5) : 0);
    U.uWave.value = s > 0 && s < 1.6 ? up : h > 0 && h < 1.6 ? mix(BASE - 30, TIP + 60, h / 1.1) : h > 4 ? BASE - 40 + ((h * 55) % 420) : -99;
    U.uNight.value = mode === "drum" ? mix(1, 0.55, ss(0, 1.4, t)) : mode === "win" ? mix(0.55, 1, ss(0.8, 1.4, t)) : 1;
    U.uAur.value = mode === "drum" ? mix(0.6, 0.3, ss(0, 1.4, t)) : mode === "win" ? mix(0.3, 0.95, ss(0.86, 3, t)) : 0.6 + 0.25 * (s > 0 ? Math.exp(-s * 0.5) : 0);
    A.copy(VIOLET); B.copy(AZURE); if (mode === "win") { const k = ss(0.86, 1.6, t); A.lerp(ROSE, k); B.lerp(PURPLE, k); }
    U.uA.value.copy(A); U.uB.value.copy(B); const how = s > 0 ? ss(0, 1, s) * U.uK.value : 0.03; U.uGlow.value.copy(A).lerp(B, 0.3).multiplyScalar(0.62 * how);
    const bu = place.beam.material.uniforms.a; bu.value = mode === "win" && h > 0 ? 0.55 * ss(0.55, 1.1, h) + 0.7 * Math.exp(-(((h - 1.2) * 1.6) ** 2)) : s > 0.9 && mode === "title" ? 0.5 * Math.exp(-(s - 0.95) * 1.6) : 0;
    place.beam.visible = bu.value > 0.004; place.beam.rotation.y = Math.atan2(camera.position.x - FAR.x, camera.position.z - FAR.z);

    // the comets' tails, and the star's
    if (flying && all > TAKEOFF - 0.3 && all < LEAD + 1.3) for (let i = 0; i < count; i++) {
      const near0 = mix(5, 14, gone), near1 = mix(19, 60, gone), n = 40, gap = mix(0.0062, 0.0032, gone), fade = ss(TAKEOFF - 0.3, TAKEOFF + 0.5, all) * mix(1, 0.55, ss(REVEAL, REVEAL + 0.6, all)) * (1 - ss(LEAD + 0.2, LEAD + 1.3, all)), c = MAGIC[i % 5];
      for (let k = 1; k < n; k++) { const b = all - k * gap; const z = comet(i, count, b, p1), f = (1 - k / n) ** 1.6 * fade * ss(near0, near1, p1.distanceTo(camera.position)); raw(p1.x, p1.y, p1.z, z * (1.05 * (1 - k / n) + 0.12), 0.34 * (0.35 + c[0] * 0.5) * f, 0.34 * (0.6 + c[1] * 0.4) * f, 0.34 * (1 + c[2] * 0.4) * f); }
    }
    if (flying && all > 0.95 && s < 3.2) { // seen from behind, the star's tail is one blinding heap: short until the castle
      if (s < 1.6) { starAt(all, S); const g = mix(1.6, 5, gone), f = s > 0.95 ? 1 - ss(0.95, 1.6, s) : 1; const e = s < -0.9 ? 0.55 : 1; raw(S.x, S.y, S.z, 6 * g * e, 1.1 * f * e, 0.85 * f * e, 0.6 * f * e); raw(S.x, S.y, S.z, 1.7 * g * e, 3 * f, 2.6 * f, 2 * f); }
      const calm = 1 - ss(-1.2, -0.2, s) * 1, back = mix(1.5, 0.5, calm), n = Math.round(mix(640, 220, calm)), clear = mix(9, 34, gone);  for (let i = 0; i < n; i++) { const age = ((i + 0.5) / n) ** 1.5 * back, b = all - age; if (b < 0.95 || b > LEAD + 1.4) continue; starAt(b, S); const c = MAGIC[i % 5], g = mix(1.4, 5, gone), f = mix(1, 0.4 * ss(clear * 0.5, clear * 1.4, S.distanceTo(camera.position)), calm) * (1 - age / back) * (0.4 + 0.6 * Math.sin(now * 20 + i) ** 2), d = age * 1.1 * g; raw(S.x + (hash(i) - 0.5) * d * 2.4, S.y + (hash(i + 0.3) - 0.5) * d * 2.4 - age * age * 1.6 * g * 0.5, S.z + (hash(i + 0.6) - 0.5) * d * 2, (0.2 + 0.45 * (1 - age / back)) * g, c[0] * f, c[1] * f, c[2] * f); }
    }
    if (far) {
      // the lamps on the bridge and along the shore, the crystals' points, sparkles that come and go
      const lit = Math.min(1.7, U.uK.value), on = s > 0 ? ss(0, 0.5, s) : 0;
      place.lamps.forEach(([x, y, z], i) => { const f = 0.8 + 0.2 * Math.sin(now * 3 + i * 1.9); dot(x, y, z, 2.6, 0.34 * f, 0.2 * f, 0.07 * f); dot(x, y, z, 0.9, 2.2 * f, 1.35 * f, 0.5 * f); });
      if (on < 1) { const f = (1 - on) * (0.9 + 0.1 * Math.sin(now * 2.6)); dot(0, BASE + 9, 34, 30, 0.42 * f, 0.27 * f, 0.11 * f); dot(0, BASE + 9, 34, 8, 1.5 * f, 1 * f, 0.45 * f); } // a light at the gate: somebody is waiting there
      if (on > 0) place.points.forEach(([x, y, z, tip], i) => { if (y > U.uY.value) return; if (tip) { const f = lit * (0.7 + 0.5 * Math.sin(now * 1.7 + i)); dot(x, y, z, 4.5, 0.5 * f, 0.42 * f, 0.6 * f); dot(x, y, z, 1.3, 2.4 * f, 2 * f, 2.2 * f); return; } if (i % 3) return; const run = mode === "drum" ? 0.15 + 2.6 * Math.max(0, Math.sin(y * 0.085 - now * 8)) ** 7 : 0.45 + 0.35 * Math.sin(now * 2.4 + i * 1.9), f = run * lit; dot(x, y, z, 1.25, 1.5 * f, 1.05 * f, 0.7 * f); });
      if (s > 0.9) for (let i = 0; i < 110; i++) { const p = now * 0.7 + i * 0.618, n = Math.floor(p), e = Math.sin((p - n) * Math.PI) ** 3, q = place.points[Math.floor(hash(n * 3.1 + i) * place.points.length)], c = MAGIC[i % 5]; dot(q[0] + (hash(n + i) - 0.5) * 12, q[1] + (hash(n + i * 2) - 0.3) * 12, q[2] + 4, 3.4 * e, c[0] * e, c[1] * e, c[2] * e); }
      // snow in the air
      const cx = camera.position.x - FAR.x, cy = camera.position.y, cz = camera.position.z - FAR.z, wrap = (a: number, c: number, r: number) => c + ((((a - c) % r) + 1.5 * r) % r) - r / 2;
      for (let i = 0; i < 1100; i++) { const r = i < 600 ? 44 : 170, x = wrap(hash(i) * r + Math.sin(now * 0.4 + i) * 1.2 + now * 0.7, cx, r), y = wrap(hash(i + 0.3) * r - (now % 4000) * (1 + hash(i + 0.6)), cy, r), z = wrap(hash(i + 0.8) * r, cz, r); if (y < 0.2) continue; const f = 0.5 * gone * U.uNight.value * ss(r * 0.5, r * 0.3, Math.hypot(x - cx, y - cy, z - cz)); dot(x, y, z, r > 100 ? 0.6 : 0.13 + 0.12 * hash(i + 0.9), 0.75 * f, 0.9 * f, 1.15 * f); }
    }
    // the 正解: fireworks beside the towers
    if (mode === "question" && t > 1.3 && t < 5) { const q = t - 1.3; for (const [d, x, k] of [[0, -11, 0], [0.35, 12, 1], [0.6, -17, 3]]) drawShell(big(x, -6), shell(x === -11 ? 21 : 17, 5.5, MAGIC[k], 0, x + 40), x, -6, q - d, now, 0.85); }

    // stardust gathers over the highest spire; the light it makes bursts into the winner
    const orb = mode === "drum" ? ss(0, 3.8, t) : w >= 0 ? Math.exp(-w * 7) : 0;
    if (mode === "drum") for (let i = 0; i < 900; i++) {
      if (hash(i * 2.2) > 0.2 + 0.8 * orb) continue;
      const u = (hash(i) + now * (0.4 + 0.3 * hash(i + 0.4))) % 1, r = 105 * (1 - u) ** 1.5, a = i * 2.39996 + u * 5 + now * 0.3, c = MAGIC[i % 5], f = Math.sin(u * Math.PI) * 1.2 * ss(0, 0.8, t);
      dot(ORB.x + Math.cos(a) * r, ORB.y + (hash(i + 0.8) - 0.72) * r * 1.1, ORB.z + Math.sin(a) * r * 0.7, 1.4 + 1.2 * u, c[0] * f, c[1] * f, c[2] * f);
    }
    if (orb > 0.01) { const k = orb * (0.85 + 0.15 * Math.sin(now * 11)); dot(ORB.x, ORB.y, ORB.z, 62 * k, 0.55 * k, 0.4 * k, 0.28 * k); dot(ORB.x, ORB.y, ORB.z, 20 * k, 2.2 * k, 1.7 * k, 1.1 * k); }
    if (w >= 0) prize(w, p1); const at = h > 0 ? p1 : ORB;
    front.position.copy(at).add(FAR); front.position.z += 7; front.position.y += 3; front.intensity = h > 0 ? 10 + 40 * Math.exp(-h * 3) : 0;
    if (mode === "drum" && duel.on()) { front.position.copy(duel.light).add(FAR); front.intensity = 26 * ss(0.3, 1.2, t); }
    duel.update(now, camera, dot, mode === "win" ? ss(0, 0.5, t) : 0);
    rays.visible = h > 0 || orb > 0.3; if (rays.visible) { rays.position.copy(at).add(FAR); if (h > 0) rays.position.addScaledVector(u0, 3); rays.scale.setScalar(h > 0 ? 30 : 200); rays.lookAt(camera.position); rays.material.uniforms.a.value = h > 0 ? 0.07 + 0.08 * (1 - ss(3, 6, h)) + 0.4 * Math.exp(-h * 3) : 0.16 * orb; rays.material.uniforms.t.value = now % 1000; }

    // the winner
    if (w >= 0) {
      const W = p1.clone();
      for (const [when, k, o, z] of [[0.36, 0.9, ORB, K], [0.86, 0.9, W, 1]] as [number, number, THREE.Vector3, number][]) { const g = w - when; if (g < 0 || g > 3) continue; for (let i = 0; i < 700; i++) { const [x, y, q, life, z2] = sparks[i]; if (g > life) continue; const d = ((k * (1 - Math.exp(-g * 1.9))) / 1.9) * 1.4 * z, f = (1 - g / life) * (0.6 + 0.4 * Math.sin(now * 28 + i)), c = MAGIC[i % 5]; dot(o.x + x * d, o.y + y * d - g * g * 1.2 * z, o.z + q * d, z2 * 1.5 * z, 1.4 * c[0] * f, 1.4 * c[1] * f, 1.4 * c[2] * f); } const f = Math.exp(-g * 5) * k; dot(o.x, o.y, o.z, 12 * z, 1.2 * f, 0.95 * f, 0.8 * f); }
      if (st.winner !== null && w < 1.1) for (let k = 0; k < 90; k++) { const v = w - k * 0.005; if (v < 0) break; path(clamp(v / 0.86), v, S); const f = 1 - k / 90, near = ss(60, 200, S.distanceTo(p2.copy(camera.position).sub(FAR))); dot(S.x, S.y, S.z, (1.6 * f + 0.1) * mix(1, 6, near), 1.9 * f, 1.2 * f, 0.6 * f); }
      if (h > 0) {
        const a0 = ss(0, 0.8, h); for (let k = 0; k < 170; k++) { const a = k * 2.4 + now * (0.5 + (k % 5) * 0.1), r = FIN * 0.46 * (1.25 + 0.5 * hash(k)), tw = 0.5 + 0.5 * Math.sin(now * 7 + k * 3.1), c = MAGIC[k % 5], f = a0 * tw; dot(W.x + Math.cos(a) * r, W.y + Math.sin(a) * r, W.z + Math.sin(k), 0.16 + 0.24 * tw, c[0] * f, c[1] * f, c[2] * f); }
        // starfall over everything
        const cx = camera.position.x - FAR.x, cy = camera.position.y - FAR.y, cz = camera.position.z - FAR.z, n = Math.floor(900 * ss(0, 1, h) * mix(1, 0.4, ss(9, 14, h)));
        for (let i = 0; i < n; i++) { const c = i % 3 ? GOLDEN : MAGIC[i % 5], r = i % 2 ? 40 : 150, y = (((hash(i) * r - (h % 5000) * (1.4 + 1.6 * hash(i + 0.4)) * (r / 40)) % r) + r) % r, tw = 0.2 + 0.8 * Math.abs(Math.sin(now * 3.4 + i)), k = r / 40; dot(cx + (hash(i + 0.1) - 0.5) * 2 * r, cy - r * 0.4 + y, cz - r * (0.25 + 1.1 * hash(i + 0.2)), (0.12 + 0.18 * hash(i + 0.9)) * k * 0.8, 0.85 * c[0] * tw, 0.85 * c[1] * tw, 0.85 * c[2] * tw); }
      }
      for (const [when, x, z, f] of SHOW) if (w > when - 1 && w < when + 4) drawShell(big(x, z), f, x, z, w - when, now);
      for (let k = Math.max(0, Math.floor((w - CALM - 4) / 2.6)); k <= (w - CALM + 1) / 2.6; k++) { const x = (k % 2 ? 1 : -1) * (9 + 13 * hash(k + 0.6)); drawShell(big(x, -8), shell(16 + 7 * hash(k), 5 + 2.5 * hash(k + 0.2), k % 3 ? MAGIC[k % 5] : GOLDEN, k % 4 === 0 ? WILLOW : k % 5 === 0 ? RING : 0, k), x, -8, w - CALM - k * 2.6, now, 0.8); }
    }
    own.end();
  }
  own.dots.visible = rays.visible = false;
  // the lake's mirror need not show the mountains: they are still lost in its sky
  function notIn(mirror: THREE.Object3D) {
    const draw = mirror.onBeforeRender, was: boolean[] = [];
    mirror.onBeforeRender = function (...a) { place.root.children.forEach((o, i) => { was[i] = o.visible; if (o !== place.dome) o.visible = false; }); draw.apply(this, a); place.root.children.forEach((o, i) => (o.visible = was[i])); };
  }
  // away, leaving: how far the lake's air and sky have given way to the gulf's; lens: how wide, how tilted, how far it sees
  return { set, aim, room, ball, update, away, leaving, notIn, lens };
}
