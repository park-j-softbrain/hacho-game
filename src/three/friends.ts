// Life in the background: the company mascot (AI Concierge) in 3D, its little scenes round the lake,
// and Santa's sleigh. Everything shown follows from the time given, so any moment can be opened directly.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { STAND, fromCabin, fromTree, groundY } from "./places";
import type { Specks } from "./specks";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const mod = (a: number, b: number) => ((a % b) + b) % b;

// ---- building ----
// One material for everything painted: colour, roughness and own light are stored per vertex, so a whole figure is
// one mesh. A cool light along the edges lifts it off the dark forest.
export function paintMaterial(fog: boolean) {
  const lit = { value: 1 }, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.5, fog });
  mat.onBeforeCompile = (s) => {
    s.uniforms.lit = lit;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 finish;varying vec2 vF;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvF=finish;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vF;uniform float lit;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=vF.x;")
      .replace("#include <emissivemap_fragment>", "float edge=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);totalEmissiveRadiance+=diffuseColor.rgb*(vF.y+.16*lit)+vec3(.35,.6,1.)*edge*.3*lit;");
  };
  return { mat, lit };
}
const col = new THREE.Color();
export function tint(g: THREE.BufferGeometry, color: number, rough = 0.6, glow = 0): THREE.BufferGeometry {
  const o = g.index ? g.toNonIndexed() : g, n = o.attributes.position.count, c = new Float32Array(n * 3), f = new Float32Array(n * 2);
  for (const k of Object.keys(o.attributes)) if (k !== "position" && k !== "normal") o.deleteAttribute(k);
  col.setHex(color);
  for (let i = 0; i < n; i++) { c.set([col.r, col.g, col.b], i * 3); f.set([rough, glow], i * 2); }
  o.setAttribute("color", new THREE.BufferAttribute(c, 3)); o.setAttribute("finish", new THREE.BufferAttribute(f, 2));
  return o;
}
export const merge = (list: THREE.BufferGeometry[]) => mergeGeometries(list)!;
export const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
export const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, seg = 20) => at(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)).scale(sx, sy, sz), x, y, z);
export const tube = (pts: number[][], r: number, seg = 16, round = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V(x, y, z))), seg, r, round);
export const rod = (a: number[], b: number[], r: number, r2 = r, seg = 8) => {
  const A = V(a[0], a[1], a[2]), B = V(b[0], b[1], b[2]), d = B.clone().sub(A), l = d.length();
  return new THREE.CylinderGeometry(r2, r, l, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
};
// a skin over rings of points, closed at both ends
export function skin(rings: THREE.Vector3[][]) {
  const n = rings[0].length, pos: number[] = [], idx: number[] = [];
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z);
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < n; j++) { const a = (i - 1) * n + j, b = (i - 1) * n + ((j + 1) % n), c = i * n + j, d = i * n + ((j + 1) % n); idx.push(a, c, b, b, c, d); }
  for (const [r, flip] of [[0, 1], [rings.length - 1, 0]]) {
    const m = rings[r].reduce((s, p) => s.add(p), V(0, 0, 0)).divideScalar(n), k = pos.length / 3; pos.push(m.x, m.y, m.z);
    for (let j = 0; j < n; j++) { const a = r * n + j, b = r * n + ((j + 1) % n); if (flip) idx.push(k, a, b); else idx.push(k, b, a); }
  }
  // whichever way the rings run, the outside faces out
  let vol = 0; const [A, B, D] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  for (let i = 0; i < idx.length; i += 3) vol += A.fromArray(pos, idx[i] * 3).dot(B.fromArray(pos, idx[i + 1] * 3).cross(D.fromArray(pos, idx[i + 2] * 3)));
  if (vol < 0) idx.reverse();
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// a body along a curve in one plane: each point is x y z, then its half widths in the plane and across it (along `across`)
export function sweep(pts: number[][], across: THREE.Vector3, steps = 24, seg = 20) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2])), false, "catmullrom", 0.5), rings: THREE.Vector3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, f = t * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(f)), u = f - k, e = u * u * (3 - 2 * u);
    const p = c.getPoint(t), T = c.getTangent(t), side = across.clone().cross(T).normalize(), a = mix(pts[k][3], pts[k + 1][3], e), b = mix(pts[k][4], pts[k + 1][4], e);
    rings.push(Array.from({ length: seg }, (_, j) => p.clone().addScaledVector(side, Math.cos((j / seg) * TAU) * a).addScaledVector(across, Math.sin((j / seg) * TAU) * b)));
  }
  return skin(rings);
}

// ---- the mascot, in the units of src/Mascot.tsx's drawing (120 × 138; x 60 is its middle, y goes down) ----
const U = 1 / 60, GROUND = 122;
const C = { sky: 0x33b6ee, navy: 0x0d2c54, lapel: 0x1d4c88, blue: 0x1e88e5, pale: 0x64b5f6, pink: 0xf0457f, white: 0xffffff, red: 0xc9142e };
const px = (x: number) => (x - 60) * U, py = (y: number) => (GROUND - y) * U;
const HEAD = { x: 60, y: 43.5, a: 30, b: 23.5, c: 24, n: 3.3 };
const BODY = { a: (y: number) => mix(22.5, 17, clamp((y - 69) / 35)), c: (y: number) => mix(14, 12, clamp((y - 69) / 35)) };
const headZ = (x: number, y: number) => HEAD.c * Math.max(0, 1 - Math.abs((x - HEAD.x) / HEAD.a) ** HEAD.n - Math.abs((y - HEAD.y) / HEAD.b) ** HEAD.n) ** (1 / HEAD.n);
const bodyZ = (x: number, y: number) => BODY.c(y) * Math.max(0, 1 - Math.abs((x - 60) / BODY.a(y)) ** 2.6) ** (1 / 2.6);
// a flat shape laid onto a curved front
function onto(tri: number[][], z: (x: number, y: number) => number, lift: number) {
  const N = 10, pos: number[] = [], P = (i: number, j: number) => { const u = i / N, v = j / N, w = 1 - u - v, x = tri[0][0] * w + tri[1][0] * u + tri[2][0] * v, y = tri[0][1] * w + tri[1][1] * u + tri[2][1] * v; return [px(x), py(y), (z(x, y) + lift) * U]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < N - i; j++) { pos.push(...P(i, j), ...P(i, j + 1), ...P(i + 1, j)); if (i + j < N - 1) pos.push(...P(i + 1, j), ...P(i, j + 1), ...P(i + 1, j + 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  if (g.attributes.normal.getZ(0) < 0) { for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) [pos[i + k], pos[i + 3 + k]] = [pos[i + 3 + k], pos[i + k]]; g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); }
  return g;
}

const NECK = 68; // the head turns about this height
const SHOULDER = [81, 74];
function buildConcierge() {
  const Z = V(0, 0, 1);
  const head: THREE.BufferGeometry[] = [], body: THREE.BufferGeometry[] = [], arm: THREE.BufferGeometry[] = [];
  // head
  const h = new THREE.SphereGeometry(1, 56, 40), p = h.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (Math.abs(x) ** HEAD.n + Math.abs(y) ** HEAD.n + Math.abs(z) ** HEAD.n) ** (-1 / HEAD.n); p.setXYZ(i, x * k * HEAD.a * U, y * k * HEAD.b * U + py(HEAD.y), z * k * HEAD.c * U); }
  h.computeVertexNormals(); head.push(tint(h, C.sky, 0.28));
  for (const s of [-1, 1]) {
    const cup = (r: number, x: number, w: number, c: number, rough: number) => head.push(tint(at(new THREE.CylinderGeometry(r * 0.86 * U, r * U, w * U, 28), s * x * U, py(45), 0, 0, 0, s * -Math.PI / 2), c, rough));
    cup(12, 32, 7, C.navy, 0.35); cup(7.5, 36.5, 4, C.blue, 0.3);
  }
  head.push(tint(tube([[px(91), py(38), 0], [px(91.5), py(26), 0], [px(91), py(17), 0]], 1.7 * U, 8), C.sky, 0.3));
  // the hat, leaning to its right as in the drawing
  const rim: THREE.Vector3[][] = [], N = 72, M = 12;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU, ring: THREE.Vector3[] = [];
    for (let j = 0; j < M; j++) {
      const b = (j / M) * TAU, f = 5 + 0.35 * Math.sin(a * 13 + j) + 0.3 * Math.sin(a * 23 + j * 2.3), r = Math.cos(b) * f * 0.85, up = Math.sin(b) * f;
      const q = V(Math.cos(a) * (27.5 + r), up, Math.sin(a) * (20 + r)).applyEuler(new THREE.Euler(-0.2, 0, 0.1));
      ring.push(V((q.x - 1.5) * U, py(25.5) + q.y * U, q.z * U));
    }
    rim.push(ring);
  }
  head.push(tint(skin(rim), C.white, 1, 0.06));
  head.push(tint(sweep([[px(58.5), py(29), 0, 27.5 * U, 21 * U], [px(58), py(17), 0, 24.5 * U, 18.5 * U], [px(54), py(6), 0, 16.5 * U, 13 * U], [px(45), py(-1), 0, 9 * U, 8 * U], [px(35), py(1), 0, 5 * U, 5 * U], [px(29), py(8), 0, 2.5 * U, 2.5 * U]], Z, 36, 32), C.red, 0.85));
  head.push(tint(ball(6 * U, px(27), py(12), 0), C.white, 1, 0.06));
  // body: from under the head to the waist, then the floating base
  const ring = (y: number, a: number, c: number) => Array.from({ length: 40 }, (_, j) => { const t = (j / 40) * TAU, x = Math.cos(t), z = Math.sin(t), k = (Math.abs(x) ** 2.6 + Math.abs(z) ** 2.6) ** (-1 / 2.6); return V(x * k * a * U, py(y), z * k * c * U); });
  body.push(tint(skin([[65, 8, 6], [66, 14, 10], [67.2, 19, 12.4], [69, 22, 13.8], ...[72, 78, 86, 95, 103].map((y) => [y, BODY.a(y), BODY.c(y)]), [104.2, 16, 11]].map(([y, a, c]) => ring(y, a, c))), C.navy, 0.62));
  body.push(tint(skin([[103, 15.6, 11.6], [107, 14.6, 11.4], [111, 12.4, 10], [115, 9, 7.6], [118, 5, 4.4], [119.4, 1.5, 1.4]].map(([y, a, c]) => ring(y, a, c))), C.sky, 0.28, 0.25));
  body.push(tint(at(new THREE.TorusGeometry(10.6 * U, 1 * U, 8, 40).scale(1, 0.82, 1), 0, py(112.6), 0, Math.PI / 2), 0xe0f7fa, 0.4, 1.6));
  body.push(tint(onto([[48.5, 68], [71.5, 68], [60, 93]], bodyZ, 0.35), C.white, 0.7, 0.05));
  for (const s of [-1, 1]) body.push(tint(onto([[60 + s * 11.5, 67.8], [60 + s * 3.4, 86], [60 + s * 17, 79.5]], bodyZ, 0.8), C.lapel, 0.5));
  const bz = bodyZ(60, 71) + 2.4;
  for (const s of [-1, 1]) body.push(tint(at(new THREE.ConeGeometry(5.8 * U, 11 * U, 20).scale(1, 1, 0.5), s * 6 * U, py(71), bz * U, 0, 0, s * Math.PI / 2), C.blue, 0.35));
  body.push(tint(ball(3.2 * U, 0, py(71), (bz + 0.6) * U), C.pale, 0.3));
  for (const y of [94, 99]) body.push(tint(ball(1.2 * U, 0, py(y), (bodyZ(60, y) + 0.2) * U, 1, 1, 0.6, 10), 0xffd38a, 0.3, 0.2));
  // the arm that holds the tablet
  body.push(tint(tube([[px(41), py(74), 0], [px(33), py(81), 3 * U], [px(31.5), py(90), 10 * U], [px(38), py(96), 17 * U]], 4.1 * U, 20, 12), C.navy, 0.62));
  body.push(tint(ball(6 * U, px(40.5), py(96.5), 20.5 * U, 1.05, 0.85, 0.8), C.sky, 0.3));
  // the waving arm, about its shoulder
  const [sx, sy] = SHOULDER, q = (x: number, y: number, z = 0) => [(x - sx) * U, (sy - y) * U, z * U];
  arm.push(tint(tube([q(79, 75), q(87, 75), q(94.5, 70.5), q(100, 63), q(102.5, 57.5)], 4.1 * U, 20, 12), C.navy, 0.62));
  arm.push(tint(at(new THREE.TorusGeometry(4 * U, 1.1 * U, 8, 20), ...(q(101.7, 60) as [number, number, number]), Math.PI / 2, -0.35), C.white, 0.7));
  arm.push(tint(ball(6.7 * U, ...(q(104, 53) as [number, number, number]), 1, 1, 0.8), C.sky, 0.3));
  for (const [a, b] of [[[101, 50], [98, 43.5]], [[104.5, 48], [105, 40]], [[108, 50], [112, 44.5]]]) { arm.push(tint(rod(q(a[0], a[1]), q(b[0], b[1]), 2 * U, 1.7 * U, 10), C.sky, 0.3), tint(ball(1.7 * U, ...(q(b[0], b[1]) as [number, number, number]), 1, 1, 1, 10), C.sky, 0.3)); }
  // the face screen, bent to the head
  const face = new THREE.PlaneGeometry(50, 36, 30, 22), fp = face.attributes.position;
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i) + 60, y = 44 - fp.getY(i); fp.setXYZ(i, px(x), py(y), (headZ(x, y) + 0.45) * U); }
  const tablet = new THREE.PlaneGeometry(34 * U, 28 * U);
  return { head: merge(head).translate(0, -py(NECK), 0), face: face.translate(0, -py(NECK), 0), body: merge(body), arm: merge(arm), ball: new THREE.SphereGeometry(5.6 * U, 20, 14), tablet, pool: new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2) };
}

const picture = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
type Look = "normal" | "happy" | "think" | "blink" | "thinkblink";
function facePicture(look: Look) {
  return picture(1000, 720, (g) => {
    g.scale(20, 20); g.translate(-35, -26); // the drawing's units, x 35–85, y 26–62
    g.lineCap = "round"; g.beginPath(); g.roundRect(36, 27, 48, 34, 13); g.save(); g.clip();
    const b = g.createRadialGradient(60, 40, 4, 60, 44, 32); b.addColorStop(0, "#86e2ff"); b.addColorStop(0.6, "#62d0fb"); b.addColorStop(1, "#3fb8f0"); g.fillStyle = b; g.fillRect(30, 20, 60, 50);
    g.globalAlpha = 0.16; g.fillStyle = "#fff"; g.beginPath(); g.moveTo(66, 26); g.lineTo(77, 26); g.lineTo(63, 62); g.lineTo(52, 62); g.fill(); g.restore();
    g.strokeStyle = "#1590da"; g.lineWidth = 1.6; g.beginPath(); g.roundRect(36, 27, 48, 34, 13); g.stroke();
    const line = (d: string, c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(new Path2D(d)); };
    const eye = (x: number, gx: number, gy: number) => { g.fillStyle = C2.navy; g.beginPath(); g.roundRect(x, 35.4, 6.2, 12, 3.1); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(gx, gy, 1.6, 0, 7); g.fill(); };
    const C2 = { navy: "#0D2C54" };
    if (look === "happy") {
      line("M44 43 Q48.5 36 53 43", C2.navy, 3.2); line("M67 43 Q71.5 36 76 43", C2.navy, 3.2); line("M52 50 Q60 58 68 50", "#fff", 3);
      g.globalAlpha = 0.65; g.fillStyle = "#F06292"; for (const x of [43.5, 76.5]) { g.beginPath(); g.ellipse(x, 49, 3.5, 2, 0, 0, 7); g.fill(); }
    } else if (look === "blink" || look === "thinkblink") {
      const o = look === "blink" ? 0 : 3; line(`M${46 + o} 42.5 L${51.5 + o} 42.5`, C2.navy, 2.6); line(`M${68.5 + o} 42.5 L${74 + o} 42.5`, C2.navy, 2.6);
      line(o ? "M56 53 Q62 51 67 53" : "M53 51 Q60 56.5 67 51", "#fff", 2.8);
    } else if (look === "think") { eye(49, 53, 38.5); eye(71, 75, 38.5); line("M56 53 Q62 51 67 53", "#fff", 2.8); }
    else { eye(45.7, 48, 39); eye(68.2, 70.5, 39); line("M53 51 Q60 56.5 67 51", "#fff", 2.8); }
  });
}
const tabletPicture = () => picture(680, 560, (g) => {
  g.scale(20, 20); g.translate(1, 1); g.lineCap = "round";
  const b = g.createLinearGradient(0, 0, 32, 26); b.addColorStop(0, "rgba(224,247,250,.95)"); b.addColorStop(1, "rgba(56,189,248,.72)");
  g.fillStyle = b; g.beginPath(); g.roundRect(0, 0, 32, 26, 4); g.fill(); g.strokeStyle = "#7fdcff"; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = "rgba(13,44,84,.25)"; g.beginPath(); g.arc(22, 9, 5, 0, 7); g.fill();
  g.fillStyle = "#0284C7"; g.beginPath(); g.moveTo(22, 9); g.arc(22, 9, 5, -Math.PI / 2, 0); g.fill();
  g.strokeStyle = "rgba(13,44,84,.65)"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(5, 7); g.lineTo(14, 7); g.moveTo(5, 11); g.lineTo(12, 11); g.stroke();
  for (const [x, y, h, c] of [[6, 18, 5, "#0284C7"], [11, 15, 8, "#3d567a"], [16, 17, 6, "#F06292"], [21, 14, 9, "#0284C7"]] as [number, number, number, string][]) { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, 3, h, 1); g.fill(); }
});
const glowPicture = () => picture(256, 256, (g) => { const b = g.createRadialGradient(128, 128, 0, 128, 128, 128); b.addColorStop(0, "rgba(150,232,255,1)"); b.addColorStop(0.28, "rgba(50,180,250,.8)"); b.addColorStop(0.6, "rgba(20,130,235,.28)"); b.addColorStop(1, "rgba(20,120,230,0)"); g.fillStyle = b; g.fillRect(0, 0, 256, 256); });

// built once, shared by every concierge
let shared: ReturnType<typeof makeShared> | undefined;
const makeShared = () => ({
  geo: buildConcierge(), paint: paintMaterial(true),
  faces: Object.fromEntries((["normal", "happy", "think", "blink", "thinkblink"] as Look[]).map((k) => [k, facePicture(k)])) as unknown as Record<Look, THREE.Texture>,
  tablet: new THREE.MeshBasicMaterial({ map: tabletPicture(), transparent: true, side: THREE.DoubleSide, depthWrite: false }),
  glow: new THREE.MeshBasicMaterial({ map: glowPicture(), transparent: true, depthWrite: false }),
});

export type Pose = {
  x: number; y: number; z: number; yaw: number; tilt?: number; scale?: number; mood?: "normal" | "happy" | "think"; wave?: number; squash?: number;
  lean?: number; // forward (+) or back, radians; tilt leans it to the side
  arm?: number; // turns the free arm away from its raised place, radians (−2.1 hangs down); by default it follows wave
  look?: number; // turns the head only, radians
  flat?: boolean; // no glow under it
};
export function createConcierge(scene: THREE.Scene): { set(p: Pose | null, now: number, lit: number): void } {
  shared ??= makeShared();
  const { geo, paint, faces, tablet, glow } = shared, id = scene.children.length;
  const root = new THREE.Group(), fig = new THREE.Group(), head = new THREE.Group(), arm = new THREE.Mesh(geo.arm, paint.mat);
  const face = new THREE.MeshBasicMaterial({ map: faces.normal, transparent: true }), tip = new THREE.MeshStandardMaterial({ color: C.pink, emissive: C.pink, roughness: 0.25, envMapIntensity: 0.6 });
  const pink = new THREE.Mesh(geo.ball, tip), tab = new THREE.Mesh(geo.tablet, tablet), light = new THREE.Mesh(geo.pool, glow);
  head.position.y = py(NECK); pink.position.set(px(91), py(12.5) - py(NECK), 0);
  arm.position.set(px(SHOULDER[0]), py(SHOULDER[1]), 0);
  tab.position.set(px(52), py(91), 19.5 * U); tab.rotation.set(-0.12, 0.1, 0); tab.renderOrder = 2;
  light.position.y = 0.03; light.renderOrder = 1;
  head.add(new THREE.Mesh(geo.head, paint.mat), new THREE.Mesh(geo.face, face), pink);
  fig.add(head, new THREE.Mesh(geo.body, paint.mat), arm, tab); root.add(fig, light); root.rotation.order = "YXZ"; root.visible = false; scene.add(root);
  return {
    set(p, now, lit) {
      root.visible = !!p; if (!p) return;
      const mood = p.mood ?? "normal", wave = p.wave ?? (mood === "think" ? 0 : 1), s = p.scale ?? 1, q = p.squash ?? 1, t = now + id * 1.7;
      root.position.set(p.x, p.y, p.z); root.rotation.set(p.lean ?? 0, p.yaw, p.tilt ?? 0); root.scale.setScalar(s);
      fig.position.y = 0.035 + 0.035 * Math.sin(t * 2.1); fig.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q));
      head.rotation.set(mood === "happy" ? -0.06 : 0, p.look ?? 0, 0.05 * Math.sin(t * 1.3) + (mood === "think" ? 0.1 : 0));
      arm.rotation.set(0, 0, p.arm ?? mix(-2.1, 0.1 + 0.3 * Math.sin(now * 7.5), clamp(wave)));
      const shut = mod(t, 3.7) < 0.13;
      face.map = faces[mood === "happy" ? "happy" : shut ? (mood === "think" ? "thinkblink" : "blink") : mood];
      const k = 0.2 + 0.8 * lit; face.color.setScalar(k * 1.18); tablet.color.setScalar(k); paint.lit.value = lit;
      tip.emissiveIntensity = k * (0.5 + 1.1 * Math.max(0, Math.sin(t * 3)) ** 4);
      light.visible = !p.flat; glow.color.setScalar(0.4 + 0.75 * lit);
    },
  };
}

// ---- little helpers for the scenes ----
const [EX, , EZ] = STAND.wide;
const toEye = (x: number, z: number) => Math.atan2(EX - x, EZ - z); // turned to the question camera
const G = 9;
// flying snow: n flakes thrown up from a point `age` seconds ago
export function puff(specks: Specks, x: number, y: number, z: number, age: number, n = 40, wide = 1.6, seed = 0, lit = 1, size = 0.3) {
  if (age < 0 || age > 1.5) return;
  const k = (1 - age / 1.5) * 0.75 * lit;
  for (let i = 0; i < n; i++) {
    const a = hash(i + seed) * TAU, r = (0.25 + hash(i * 3 + seed) * 0.75) * wide, up = (0.5 + hash(i * 7 + seed)) * wide * 1.7, e = 1 - Math.exp(-age * 3.2);
    specks.add(x + Math.cos(a) * r * (0.25 + e), Math.max(y - 0.2, y + (hash(i * 13 + seed) - 0.5) * wide * 0.5 + up * age - 3.4 * age * age), z + Math.sin(a) * r * e * 0.6, size * (0.5 + hash(i * 5 + seed)), 0.75 * k, 0.9 * k, 1.1 * k);
  }
}
// snow coming loose from a treetop
function shed(specks: Specks, x: number, y: number, z: number, age: number, seed: number, lit: number) {
  if (age < 0 || age > 2.4) return;
  for (let i = 0; i < 46; i++) {
    const late = hash(i + seed) * 0.5, t = age - late; if (t < 0) continue;
    const a = hash(i * 3 + seed) * TAU, r = 0.3 + hash(i * 5 + seed) * 1.3, k = (1 - age / 2.4) * lit * 0.8;
    specks.add(x + Math.cos(a) * r * (0.5 + t * 0.5), y - hash(i * 7 + seed) * 1.6 - 1.7 * t * t, z + 0.6 + Math.sin(a) * r * 0.4, 0.2 + 0.24 * hash(i * 11 + seed), 0.8 * k, 0.95 * k, 1.15 * k);
  }
}

// ---- the mascot's little scenes ----
// The loop is 150 s. Santa comes by at 2, 52 and 102 (createSanta), so nothing plays then.
export const LOOP = 150;
export const SCENES = { peek: [17, 12], skate: [33, 14], roof: [67, 13], treetops: [85, 13], snowman: [116, 29] } as const; // start, length
const S = 1.35; // how big it is out there
const ON_TREES: [number, number, number][] = [[-22.6, -24.5, 10.6], [-29, -26.5, 12], [-35.2, -25, 10.4]]; // its own pines behind the cabin: x, z, height

export function createPlay(scene: THREE.Scene, specks: Specks): { update(o: { now: number; lit: number; place: "lake" | "none" }): void } {
  const one = createConcierge(scene), two = createConcierge(scene), { mat, lit: glow } = paintMaterial(true), M = new THREE.Matrix4();
  // its pines
  const pine = new THREE.MeshBasicMaterial({ map: null, alphaTest: 0.45, side: THREE.DoubleSide, color: 0xffffff });
  const quad = new THREE.PlaneGeometry(2 / 3, 1).translate(0, 0.5, 0), trees = new THREE.InstancedMesh(quad, pine, ON_TREES.length); trees.frustumCulled = false; trees.visible = false; scene.add(trees);
  new THREE.TextureLoader().load("/world3d/pine-1.webp", (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; pine.map = t; pine.needsUpdate = true; trees.visible = true; });
  const foot = ON_TREES.map(([x, z]) => groundY(x, z) - 0.25), top = ON_TREES.map(([, , h], i) => foot[i] + h * 0.9);
  // snowballs, and what makes a snowman of three of them
  const snow = new THREE.InstancedMesh(tint(new THREE.SphereGeometry(1, 28, 20), 0xeaf3ff, 0.95, 0.04), mat, 6); snow.frustumCulled = false; scene.add(snow);
  const faceParts = [tint(at(new THREE.ConeGeometry(0.07, 0.4, 10), 0, 0, 0.5, Math.PI / 2), 0xf0802a, 0.7, 0.1), tint(at(new THREE.CylinderGeometry(0.24, 0.27, 0.36, 20), 0, 0.5, -0.02, -0.08, 0, 0.12), 0x1c2a4a, 0.6), tint(at(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 24), 0.02, 0.33, 0, -0.08, 0, 0.12), 0x1c2a4a, 0.6), tint(at(new THREE.CylinderGeometry(0.275, 0.28, 0.1, 20), 0.01, 0.39, -0.01, -0.08, 0, 0.12), C.red, 0.7), tint(at(new THREE.TorusGeometry(0.31, 0.1, 10, 24), 0, -0.32, 0, Math.PI / 2), C.red, 0.9), tint(at(new THREE.BoxGeometry(0.17, 0.5, 0.08), 0.17, -0.55, 0.44, -0.15, 0, 0.1), C.red, 0.9)];
  for (const s of [-1, 1]) faceParts.push(tint(ball(0.05, s * 0.14, 0.1, 0.33, 1, 1, 0.7, 10), 0x10182c, 0.3));
  for (let i = -2; i <= 2; i++) faceParts.push(tint(ball(0.028, i * 0.06, -0.15 + Math.abs(i) * 0.02, 0.34, 1, 1, 0.7, 8), 0x10182c, 0.3));
  const trim = new THREE.Mesh(merge(faceParts), mat); trim.visible = false; scene.add(trim);

  const zero = new THREE.Matrix4().makeScale(0, 0, 0), Q = new THREE.Quaternion(), axis = V(0, 0, 1);
  const putBall = (i: number, x: number, y: number, z: number, r: number, turn = 0) => snow.setMatrixAt(i, M.compose(V(x, y, z), Q.setFromAxisAngle(axis, turn), V(r, r * 0.96, r)));

  // -- 1: it peeks out from behind the Christmas tree beside the cabin --
  const [tx, tz] = fromCabin(7.6, 7.4);
  function peek(t: number, lit: number) {
    const k = 1 + 1.3 / (EZ - tz), x0 = tx * k, z0 = tz - 1.3, y0 = groundY(tx, tz);
    const side = ss(0.6, 1.2, t) - ss(3, 3.25, t) + ss(4.4, 4.9, t) - ss(6.8, 7.05, t), hop = clamp((t - 8) / 2.6), up = hop > 0 && hop < 1 ? Math.sin(hop * Math.PI) : 0;
    if (side < 0.01 && up <= 0) return null;
    puff(specks, tx - 0.6, y0 + 3.4, tz + 0.3, t - 3.05, 22, 0.8, 3, lit); shed(specks, tx, y0 + 5, tz, t - 8.3, 11, lit); shed(specks, tx, y0 + 4, tz, t - 10.2, 17, lit);
    if (up > 0) return { x: x0, y: y0 - 1.6 + up * 6.7, z: z0, yaw: toEye(x0, z0) + ss(0.25, 0.75, hop) * TAU, scale: S, mood: "happy" as const, wave: 1 };
    const second = t > 4;
    return { x: x0 - side * 2.35, y: y0 - 0.5 + 0.5 * side + (second ? 0.12 * Math.abs(Math.sin(t * 6)) : 0), z: z0, yaw: toEye(x0, z0), tilt: 0.32 * side, scale: S, mood: second ? "happy" as const : "normal" as const, wave: second ? 1 : 0, look: second ? 0 : 0.35 * Math.sin(t * 3) };
  }

  // -- 2: it skates on the lake, right of the dial --
  const track = new THREE.CatmullRomCurve3([[31, 0, 1.5], [24, 0, 3.5], [17, 0, 3.2], [14.9, 0, 0.4], [16.6, 0, -1.4], [18.8, 0, 0.6], [17, 0, 2.4]].map(([x, y, z]) => V(x, y, z)));
  const track2 = new THREE.CatmullRomCurve3([[17, 0, 2.4], [15.6, 0, 1], [19, 0, -0.6], [24, 0, 1.5], [32, 0, 3.5]].map(([x, y, z]) => V(x, y, z)));
  function skate(t: number, now: number, lit: number): Pose | null {
    const spinFrom = 5.6, wait = 9.6, out = t > wait, u = out ? clamp((t - wait) / 3.6) ** 1.5 : 1 - (1 - clamp(t / spinFrom)) ** 1.35;
    const c = out ? track2 : track, p = c.getPointAt(u), d = c.getTangentAt(u), d2 = c.getTangentAt(Math.min(1, u + 0.03)), moving = out ? ss(0, 0.6, t - wait) : 1 - ss(spinFrom - 0.7, spinFrom, t);
    const spin = ss(5.3, 7.4, t) * TAU * 3, turn = Math.atan2(d.x * d2.z - d.z * d2.x, d.x * d2.x + d.z * d2.z);
    const along = Math.atan2(d.x, d.z), eye = toEye(p.x, p.z), diff = mod(along - eye + Math.PI, TAU) - Math.PI, y = Math.max(0, groundY(p.x, p.z)) + 0.04;
    // shaved ice behind it
    for (let i = 0; i < 34; i++) { const b = i / 34, uu = u - b * 0.12; if (moving < 0.05 || uu <= 0) break; const q = c.getPointAt(uu), kk = (1 - b) * 0.7 * lit * moving; specks.add(q.x + (hash(i) - 0.5) * 0.5, 0.08 + hash(i * 3 + Math.floor(now * 20)) * 0.35 * (1 - b), q.z, 0.16, 0.6 * kk, 0.9 * kk, 1.2 * kk); }
    if (t > 5.4 && t < 7.6) for (let i = 0; i < 40; i++) { const a = i * 2.4 + now * 9, r = 0.7 + 0.5 * hash(i), h = hash(i * 7) * 2.6, kk = 0.8 * lit * Math.sin(((t - 5.4) / 2.2) * Math.PI); specks.add(p.x + Math.cos(a) * r, h, p.z + Math.sin(a) * r, 0.13, 0.7 * kk, 0.95 * kk, 1.3 * kk); }
    const jump = t > 6 && t < 7 ? Math.sin((t - 6) * Math.PI) * 1.1 : 0, wave = ss(7.3, 7.6, t) - ss(9.4, 9.8, t);
    return { x: p.x, y: y + jump, z: p.z, yaw: eye + diff * moving * 0.8 + spin, tilt: Math.max(-0.35, Math.min(0.35, -turn * 2.2)) * moving, lean: 0.16 * moving, scale: S, mood: t > 5.4 ? "happy" : "normal", wave, arm: wave < 0.02 ? -0.75 : undefined };
  }

  // -- 3: out of the cabin's chimney, down the snowy roof --
  const roof = (x: number, y: number, z: number) => { const [X, Z] = fromCabin(z * 1.3, x * 1.3); return V(X, 0.62 + y * 1.3, Z); };
  function slide(t: number, now: number, lit: number): Pose | null {
    
    const pot = roof(-0.25, 6.1, -2.5), ridge = roof(0, 5.02, 0.15), edge = roof(5.1, 2.62, 0.15), [lx, lz] = fromCabin(11.2, 5.4), land = V(lx, groundY(lx, lz), lz), slope = Math.atan2(edge.y - ridge.y, Math.hypot(edge.x - ridge.x, edge.z - ridge.z));
    const p = V(0, 0, 0), base = { scale: S, mood: "happy" as const };
    puff(specks, pot.x, pot.y + 0.2, pot.z, t - 0.15, 34, 1.1, 5, lit); puff(specks, ridge.x, ridge.y, ridge.z, t - 2, 24, 1, 9, lit); puff(specks, land.x, land.y + 0.1, land.z + 0.3, t - 7.2, 70, 2.2, 21, lit, 0.36);
    if (t > 11.45) return null;
    if (t < 1.1) { const e = ss(0, 1, t); return { ...base, x: pot.x, y: pot.y - 2.4 + 2.5 * e, z: pot.z - 0.1, yaw: toEye(pot.x, pot.z), scale: S * mix(0.45, 0.9, e), wave: 1, flat: true, squash: 1 + 0.2 * Math.sin(e * Math.PI) }; }
    if (t < 2) { const u = (t - 1.1) / 0.9; p.lerpVectors(pot, ridge, u); p.y += Math.sin(u * Math.PI) * 1.5; return { ...base, x: p.x, y: p.y, z: p.z, yaw: toEye(p.x, p.z), scale: S * mix(0.9, 1, u), wave: 1 }; }
    if (t < 4) { const sq = 1 - 0.22 * Math.exp(-(t - 2) * 6) * Math.cos((t - 2) * 16); return { ...base, x: ridge.x, y: ridge.y, z: ridge.z, yaw: toEye(ridge.x, ridge.z), wave: 1 - ss(3.5, 3.9, t), squash: sq, look: 0.6 * ss(3.4, 3.8, t) }; }
    if (t < 5.7) {
      const u = ((t - 4) / 1.7) ** 1.8; p.lerpVectors(ridge, edge, u);
      for (let i = 0; i < 60; i++) { const b = hash(i) * 0.5, uu = ((t - 4 - b) / 1.7); if (uu < 0) continue; const q = ridge.clone().lerp(edge, uu ** 1.8), k = (1 - b * 2) * 0.9 * lit; specks.add(q.x + (hash(i * 3) - 0.5) * 0.4, q.y + b * (1 + 4 * hash(i * 5)) - 3 * b * b, q.z + 0.4, 0.26, 0.75 * k, 0.9 * k, 1.1 * k); }
      return { ...base, x: p.x, y: p.y, z: p.z, yaw: toEye(p.x, p.z) + 0.45, tilt: slope, arm: 0.35 + 0.2 * Math.sin(now * 14), lean: -0.12 };
    }
    if (t < 7.2) { const u = (t - 5.7) / 1.5; p.lerpVectors(edge, land, u); p.y += Math.sin(u * Math.PI) * 2.6; return { ...base, x: p.x, y: p.y, z: p.z, yaw: toEye(p.x, p.z) + mix(0.45, TAU, ss(0, 1, u)), tilt: slope * (1 - ss(0, 0.4, u)), arm: 0.3 }; }
    // then it dives into the snow
    const s = t - 7.2, dive = clamp((t - 10.4) / 1); puff(specks, land.x, land.y + 0.1, land.z + 0.3, t - 11, 44, 1.6, 33, lit);
    return { ...base, x: land.x, y: land.y + Math.sin(dive * Math.PI) * 1.4 - dive ** 3 * 3.2, z: land.z, yaw: toEye(land.x, land.z) + dive * 2.5, squash: 1 - 0.45 * Math.exp(-s * 4.5) * Math.cos(s * 13), wave: ss(0.7, 1, s), flat: dive > 0.3 };
  }

  // -- 4: from treetop to treetop behind the cabin --
  const HOPS: [number, number, number][] = [[0, 0.9, 1], [1, 2.2, 3.3], [2, 3.6, 2.6], [1, 5, 4.2], [0, 6.5, 2.6], [1, 7.8, 3], [1, 8.9, 1.2]]; // tree, when it lands on it, how high the hop before was
  function treetops(t: number, lit: number): Pose | null {
    let i = -1; while (i + 1 < HOPS.length && t >= HOPS[i + 1][1]) i++;
    for (const [k, when] of HOPS) shed(specks, ON_TREES[k][0], top[k], ON_TREES[k][1], t - when, k * 31 + when, lit);
    const spot = (k: number) => V(ON_TREES[k][0], top[k] - 0.35, ON_TREES[k][1] + 0.5), last = HOPS.length - 1;
    if (i < 0) { const u = clamp(t / HOPS[0][1]), p = spot(0); return { x: p.x, y: p.y - 5 * (1 - u) ** 2 + Math.sin(u * Math.PI) * 2.4, z: p.z - 1.4 * (1 - u), yaw: toEye(p.x, p.z), scale: S * 1.15, mood: "happy", wave: 1 }; }
    const [k, when] = HOPS[i], a = spot(k), s = t - when, dip = 0.55 * Math.exp(-s * 5) * Math.cos(s * 11);
    if (i === last) { const go = clamp((t - 11.2) / 0.9); if (go >= 1) return null; return { x: a.x, y: a.y - dip + Math.sin(go * Math.PI) * 1.2 - go * go * 6, z: a.z - 1.6 * go, yaw: toEye(a.x, a.z), scale: S * 1.15, mood: "happy", wave: 1, squash: 1 - dip * 0.5 }; }
    const [k2, w2, h] = HOPS[i + 1], b = spot(k2), dur = w2 - when, u = clamp((s - 0.16) / (dur - 0.16)), p = a.clone().lerp(b, u), dir = Math.sign(b.x - a.x);
    p.y += 4 * u * (1 - u) * h - dip * (1 - u);
    return { x: p.x, y: p.y, z: p.z, yaw: toEye(p.x, p.z) + 0.5 * dir * Math.sin(u * Math.PI) + (i === 2 ? ss(0.15, 0.85, u) * TAU : 0), tilt: -0.28 * dir * Math.cos(u * Math.PI), scale: S * 1.15, mood: "happy", wave: 0, arm: 0.25, squash: u <= 0 ? 0.74 : 1 + 0.12 * Math.cos(u * TAU) };
  }

  // -- 5: a snowman, then a snowball fight, on the shore right of the dial --
  const [mx, mz] = [19.6, -3.6], my = groundY(mx, mz), R = [0.74, 0.54, 0.4], H = [0.62, 1.68, 2.48];
  const two0 = V(15.9, 0, -6.6); two0.y = groundY(two0.x, two0.z);
  const throwAt = (i: number, from: THREE.Vector3, to: THREE.Vector3, u: number, arc = 1.1) => { if (u < 0 || u > 1) return; const p = from.clone().lerp(to, u); putBall(i, p.x, p.y + 4 * u * (1 - u) * arc, p.z, 0.2); };
  function snowman(t: number, lit: number): [Pose | null, Pose | null] {
    const hitOne = 16.1, dodge = 19.4, burst = 21.6, pop = (when: number) => ss(when, when + 0.45, t), g = (x: number, z: number) => Math.max(0.02, groundY(x, z));
    // the three balls: rolled in from the right, growing; the upper two are lifted on
    const roll = (i: number, a: number, b: number, up: number) => {
      const u = ss(a, b, t), r = i === 2 ? R[2] * mix(0.6, 1, u) : R[i] * mix(0.25, 1, u), x0 = i === 0 ? 25.5 : 23.2, xe = i === 0 ? mx : mx + 1.35, x = mix(x0, xe, u), l = ss(b, up, t), z = mz + 0.25 * (1 - l) * i;
      if (t < a || t > burst) return;
      putBall(i, mix(x, mx, l), mix(g(x, z) + r * 0.9, my + H[i], l) + Math.sin(l * Math.PI) * 0.7, z, r * (1 + 0.08 * Math.sin(clamp((t - up) * 4) * Math.PI)), (x - xe) / -r);
      return x;
    };
    const x1 = roll(0, 0.2, 3, 3), x2 = roll(1, 4.4, 6, 6.7), x3 = roll(2, 7.4, 8.3, 9);
    const dressed = pop(9.5);
    trim.visible = dressed > 0 && t < burst; trim.position.set(mx, my + H[2] + (1 - dressed) * 1.6, mz); trim.rotation.y = toEye(mx, mz); trim.scale.setScalar(Math.max(0.01, dressed));
    for (const i of [0, 1, 2]) puff(specks, mx, my + H[i], mz + 0.4, t - burst - (2 - i) * 0.05, 60, 2, i * 77 + 4, lit, 0.4);
    // number one builds
    const push = 1.25; let x = 24.4, yaw = 0, mood: Pose["mood"] = "normal", y = 0, squash = 1, wave = 0, arm: number | undefined = undefined, tilt = 0, lean = 0;
    const left = -Math.PI / 2 + 0.55, eye = toEye(21.4, mz);
    if (t < 3) { x = (x1 ?? 25.5) + push; yaw = left; arm = -1.7; lean = 0.2; }
    else if (t < 4.4) { x = mix(mx + push, 23.2 + push, ss(3, 4.2, t)); yaw = Math.PI / 2 - 0.55; arm = -1.6; }
    else if (t < 6.7) { x = (x2 ?? 23.2) + push; yaw = left; arm = mix(-1.7, 0.1, ss(6, 6.6, t)); y = 0.5 * ss(6, 6.6, t); }
    else if (t < 7.4) { x = mix(mx + 1.35 + push, 23.2 + push, ss(6.7, 7.3, t)); yaw = left; y = 0.5 * (1 - ss(6.7, 7.1, t)); }
    else if (t < 9.3) { x = (x3 ?? 23.2) + push; yaw = left; arm = mix(-1.7, 0.3, ss(8.3, 8.9, t)); y = 1.1 * (ss(8.2, 8.8, t) - ss(9, 9.3, t)); }
    else {
      x = mix(mx + 1.35 + push, 22, ss(9.3, 9.9, t)); yaw = mix(left, eye, ss(9.5, 10, t));
      if (t < hitOne) { mood = "happy"; wave = ss(10.6, 10.9, t); y = t > 9.7 && t < 11.3 ? 0.6 * Math.abs(Math.sin(((t - 9.7) / 0.8) * Math.PI)) : 0; }
      else if (t < 18) { const s = t - hitOne; mood = "think"; squash = 1 - 0.3 * Math.exp(-s * 5) * Math.cos(s * 14); tilt = -0.35 * Math.exp(-s * 2.5); yaw = mix(eye, left + 0.35, ss(0.7, 1.1, s)); }
      else if (t < burst) { yaw = left + 0.35; const s = t - 18.7; arm = s < 0 ? 0.9 * ss(-0.7, -0.1, s) : mix(0.9, -1.4, ss(0, 0.18, s)) - 0.7 * ss(0.8, 1.2, s); mood = "normal"; }
      else if (t < 23.4) { yaw = left; mood = "think"; }
      else { mood = "happy"; yaw = eye; wave = ss(23.5, 23.8, t); y = t < 25.8 ? 0.7 * Math.abs(Math.sin(((t - 23.4) / 0.8) * Math.PI)) : 0; const go = ss(26, 28.6, t); x += go * 9; if (go > 0) { yaw = mix(eye, Math.PI / 2 - 0.3, ss(26, 26.4, t)); wave = 1 - go; } }
    }
    const pz = mz + 0.15, a: Pose | null = t < 28.7 ? { x, y: g(x, pz) + y, z: pz, yaw, mood, squash, wave, arm, tilt, lean, scale: S } : null;
    // number two comes up out of the snow and throws
    const under = 1 - (ss(13, 13.5, t) - ss(dodge - 0.45, dodge - 0.2, t) + ss(dodge + 0.4, dodge + 0.7, t) - ss(27, 27.5, t)), at2 = Math.atan2(22 - two0.x, mz - two0.z);
    for (const w of [13.1, dodge + 0.45, 27.2]) puff(specks, two0.x, two0.y + 0.1, two0.z + 0.4, t - w, 36, 1.3, w, lit);
    let b: Pose | null = null;
    if (t > 13 && under < 0.98) {
      const swing = (when: number) => (t < when - 1 || t > when + 0.9 ? null : t < when ? 0.9 * ss(when - 0.8, when - 0.1, t) : mix(0.9, -1.5, ss(when, when + 0.18, t))), arm2 = swing(15.4) ?? swing(20.9);
      const laugh = (t > hitOne && t < 18.4) || t > 23.4, shock = t > burst && t < 23.4;
      b = { x: two0.x, y: two0.y - under * 3 + (laugh ? 0.4 * Math.abs(Math.sin(t * 5)) : 0), z: two0.z, yaw: laugh || t < 14.2 ? toEye(two0.x, two0.z) : mix(toEye(two0.x, two0.z), at2, 0.75), mood: shock ? "think" : laugh || t < 14.2 ? "happy" : "normal", wave: laugh ? 1 : 0, arm: arm2 ?? undefined, scale: S, flat: under > 0.3 };
    }
    const hand2 = V(two0.x + 0.6, two0.y + 2.2, two0.z + 0.7), faceOne = V(21.7, g(22, pz) + 1.9, pz + 0.6), hand1 = V(21, g(22, pz) + 2.2, pz + 0.7);
    throwAt(3, hand2, faceOne, (t - 15.4) / (hitOne - 15.4)); puff(specks, faceOne.x, faceOne.y, faceOne.z, t - hitOne, 55, 1.2, 40, lit);
    throwAt(4, hand1, V(9, 1.4, -11), (t - 18.7) / 1.2, 1.6);
    throwAt(5, hand2, V(mx - 0.2, my + H[2], mz + 0.3), (t - 20.9) / (burst - 20.9));
    return [a, b];
  }

  return {
    update({ now, lit, place }) {
      glow.value = lit; const t = mod(now, LOOP), when = (k: keyof typeof SCENES) => { const u = t - SCENES[k][0]; return place === "lake" && u >= 0 && u < SCENES[k][1] ? u : -1; };
      pine.color.setScalar(1.25 * (0.1 + 0.9 * lit));
      for (let i = 0; i < 6; i++) snow.setMatrixAt(i, zero);
      trim.visible = false;
      let a: Pose | null = null, b: Pose | null = null, u: number;
      if ((u = when("peek")) >= 0) a = peek(u, lit);
      else if ((u = when("skate")) >= 0) a = skate(u, now, lit);
      else if ((u = when("roof")) >= 0) a = slide(u, now, lit);
      else if ((u = when("treetops")) >= 0) a = treetops(u, lit);
      else if ((u = when("snowman")) >= 0) [a, b] = snowman(u, lit);
      one.set(a, now, lit); two.set(b, now, lit); snow.instanceMatrix.needsUpdate = true; snow.visible = when("snowman") >= 0;
      // the treetops give under it
      const tt = when("treetops");
      ON_TREES.forEach(([x, z, h], i) => {
        let give = 0; if (tt >= 0) for (const [k, w] of HOPS) if (k === i && tt > w) give += 0.06 * Math.exp(-(tt - w) * 3) * Math.cos((tt - w) * 11);
        const yaw = Math.atan2(-x, 34 - z); M.makeRotationY(yaw).scale(V(h * (1 + give), h * (1 - give), 1)).setPosition(x, foot[i], z); trees.setMatrixAt(i, M);
      });
      trees.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---- Santa ----
const X = V(1, 0, 0);
const GOLD = 0xf2b544;
export function buildDeer() {
  const fur = 0x9a6238, dark = 0x5b3720, cream = 0xe9d3b4, L: THREE.BufferGeometry[] = [];
  L.push(tint(sweep([[0, 1.02, -0.72, 0.06, 0.06], [0, 1.08, -0.58, 0.25, 0.21], [0, 1.03, -0.15, 0.25, 0.22], [0, 1.05, 0.3, 0.29, 0.23], [0, 1.22, 0.55, 0.22, 0.17], [0, 1.5, 0.72, 0.14, 0.12], [0, 1.72, 0.8, 0.12, 0.11]], X, 30, 18), fur, 0.85));
  L.push(tint(sweep([[0, 1.76, 0.72, 0.06, 0.06], [0, 1.78, 0.82, 0.14, 0.13], [0, 1.72, 1, 0.12, 0.11], [0, 1.65, 1.17, 0.085, 0.085], [0, 1.62, 1.27, 0.04, 0.05]], X, 18, 14), fur, 0.85));
  L.push(tint(ball(0.13, 0, 0.99, 0.62, 1.1, 1.5, 0.9, 12), cream, 0.9), tint(ball(0.09, 0, 1.17, -0.78, 0.8, 1.5, 0.8, 10), 0xffffff, 0.95));
  for (const s of [-1, 1]) {
    L.push(tint(ball(0.075, s * 0.2, 1.84, 0.74, 1.7, 0.75, 0.45, 10), fur, 0.85), tint(ball(0.026, s * 0.11, 1.79, 0.95, 1, 1.2, 1, 8), 0x120a08, 0.2));
    const p = (x: number, y: number, z: number) => [s * x, y, z];
    L.push(tint(tube([p(0.06, 1.86, 0.76), p(0.2, 2.06, 0.62), p(0.32, 2.3, 0.62), p(0.34, 2.56, 0.78)], 0.028, 12, 6), cream, 0.6, 0.1));
    for (const [a, b] of [[p(0.17, 2.02, 0.64), p(0.16, 2.2, 0.86)], [p(0.29, 2.22, 0.61), p(0.46, 2.42, 0.5)], [p(0.33, 2.4, 0.67), p(0.24, 2.62, 0.62)]]) L.push(tint(rod(a, b, 0.026, 0.012, 6), cream, 0.6, 0.1));
  }
  // harness: collar with bells, a saddle cloth
  L.push(tint(at(new THREE.TorusGeometry(0.225, 0.045, 8, 22).scale(0.95, 1.12, 1), 0, 1.27, 0.55, 0.75), C.red, 0.6, 0.1));
  for (const a of [-0.8, 0, 0.8]) L.push(tint(ball(0.05, Math.sin(a) * 0.2, 1.1 + 0.06 * Math.abs(a), 0.76, 1, 1, 1, 8), GOLD, 0.25, 0.5));
  L.push(tint(at(new THREE.CylinderGeometry(0.262, 0.262, 0.42, 22, 1, true, -1.7, 3.4).rotateX(-Math.PI / 2).rotateZ(0), 0, 1.05, -0.12), C.red, 0.7, 0.06));
  for (const z of [-0.33, 0.09]) L.push(tint(at(new THREE.TorusGeometry(0.268, 0.018, 6, 26), 0, 1.05, z), GOLD, 0.3, 0.3));
  const upper = tint(sweep([[0, 0.1, 0, 0.1, 0.08], [0, -0.1, 0, 0.12, 0.09], [0, -0.45, 0.02, 0.055, 0.05]], X, 8, 10), fur, 0.85);
  const lower = merge([tint(rod([0, 0.02, 0], [0, -0.42, 0], 0.05, 0.034), fur, 0.85), tint(rod([0, -0.42, 0], [0, -0.54, 0.02], 0.04, 0.062), dark, 0.5)]);
  return { body: merge(L), upper, lower };
}
function buildSleigh() {
  const L: THREE.BufferGeometry[] = [], sh = new THREE.Shape(), W = 1.24;
  // side view, front to the right (z)
  sh.moveTo(-1.28, 1.98); sh.bezierCurveTo(-1.5, 1.2, -1.3, 0.55, -0.7, 0.42); sh.lineTo(0.75, 0.42); sh.bezierCurveTo(1.25, 0.46, 1.5, 0.85, 1.42, 1.42); sh.bezierCurveTo(1.25, 1.05, 0.95, 0.98, 0.65, 1); sh.bezierCurveTo(0.2, 1, -0.1, 0.98, -0.35, 1.14); sh.bezierCurveTo(-0.75, 1.4, -0.85, 1.9, -1.28, 1.98);
  const shell = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 14 });
  shell.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0))).translate(W / 2, 0, 0); L.push(tint(shell, 0xb5122a, 0.32, 0.05));
  const line = sh.getPoints(10).map((p) => [p.x, p.y]);
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 0.05);
    L.push(tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line.slice(0, -1).map(([z, y]) => V(x, y, z)), true, "catmullrom", 0.3), 90, 0.04, 6, true), GOLD, 0.25, 0.35));
    L.push(tint(tube([[x, 0.12, -1.35], [x, 0.06, -0.6], [x, 0.06, 0.8], [x, 0.16, 1.45], [x, 0.5, 1.85], [x, 0.85, 1.75], [x, 0.85, 1.58]], 0.05, 40, 8), GOLD, 0.25, 0.35));
    for (const z of [-0.75, 0, 0.75]) L.push(tint(rod([x, 0.07, z], [x * 0.96, 0.46, z], 0.035), GOLD, 0.25, 0.35));
    // a star and scrolls on the side
    const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, r = i % 2 ? 0.075 : 0.18; st[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    L.push(tint(at(new THREE.ExtrudeGeometry(st, { depth: 0.03, bevelEnabled: false }), s * (W / 2 + (s > 0 ? 0.05 : 0.08)), 0.72, 0.1, 0, Math.PI / 2, 0), GOLD, 0.25, 0.7));
  }
  // the lantern at the front
  L.push(tint(ball(0.11, 0, 1.6, 1.42, 1, 1.2, 1, 12), 0xffc46a, 0.4, 4), tint(rod([0, 1.38, 1.42], [0, 1.5, 1.42], 0.05), GOLD, 0.3, 0.3));
  // sack and presents
  L.push(tint(ball(0.66, 0, 1.55, -0.72, 0.95, 1.05, 0.85, 26), 0x7a4a26, 0.95, 0.06), tint(ball(0.3, 0.05, 2.22, -0.8, 1, 0.8, 1, 16), 0x7a4a26, 0.95, 0.06), tint(at(new THREE.TorusGeometry(0.24, 0.05, 8, 20), 0.03, 2.1, -0.78, Math.PI / 2), GOLD, 0.4, 0.3));
  for (const [x, y, z, s, c, r] of [[-0.42, 2, -0.55, 0.36, 0x1f7a4d, 0.4], [0.45, 1.95, -0.6, 0.34, 0x2f6fd0, -0.3], [-0.1, 2.42, -0.85, 0.3, 0xf0e6d8, 0.7], [0.36, 2.28, -0.98, 0.26, 0xc9142e, 0.2]]) { L.push(tint(at(new THREE.BoxGeometry(s, s, s), x, y, z, 0.2, r, 0.2), c, 0.5, 0.08), tint(at(new THREE.BoxGeometry(s * 1.03, s * 1.03, s * 0.22), x, y, z, 0.2, r, 0.2), GOLD, 0.3, 0.3), tint(at(new THREE.BoxGeometry(s * 0.22, s * 1.03, s * 1.03), x, y, z, 0.2, r, 0.2), GOLD, 0.3, 0.3)); }
  // Santa
  const suit = 0xd0162f, skinC = 0xf0b48e, w = 0xffffff;
  L.push(tint(ball(0.5, 0, 1.4, 0.12, 0.98, 1.12, 0.92, 26), suit, 0.85, 0.08), tint(at(new THREE.TorusGeometry(0.475, 0.055, 8, 30).scale(1, 0.94, 1.3), 0, 1.28, 0.12, Math.PI / 2), 0x1a1414, 0.5), tint(at(new THREE.BoxGeometry(0.19, 0.15, 0.06), 0, 1.28, 0.6), GOLD, 0.25, 0.4), tint(at(new THREE.CapsuleGeometry(0.055, 0.42, 4, 10), 0, 1.62, 0.53, -0.42), w, 1, 0.08));
  L.push(tint(ball(0.29, 0, 2.12, 0.2, 1, 1, 0.95, 22), skinC, 0.7, 0.08), tint(ball(0.065, 0, 2.11, 0.5, 1, 0.9, 1, 10), 0xe58a70, 0.6, 0.1));
  L.push(tint(ball(0.3, 0, 1.93, 0.3, 1.02, 1.05, 0.75, 22), w, 1, 0.1), tint(ball(0.16, 0, 1.68, 0.42, 1, 1.3, 0.7, 14), w, 1, 0.1), tint(ball(0.2, 0, 2.18, 0.04, 1.5, 1.2, 0.9, 16), w, 1, 0.08));
  for (const s of [-1, 1]) L.push(tint(ball(0.11, s * 0.1, 2.04, 0.49, 1.25, 0.6, 0.7, 12), w, 1, 0.1), tint(ball(0.032, s * 0.105, 2.2, 0.465, 1, 1.2, 0.7, 8), 0x141018, 0.2), tint(ball(0.05, s * 0.1, 2.28, 0.46, 1.3, 0.45, 0.6, 8), w, 1, 0.1), tint(ball(0.2, s * 0.24, 1.12, 0.6, 1, 0.95, 1.7, 14), suit, 0.85, 0.08));
  L.push(tint(at(new THREE.TorusGeometry(0.265, 0.075, 10, 26), 0, 2.34, 0.17, Math.PI / 2 - 0.2), w, 1, 0.1), tint(sweep([[0, 2.33, 0.18, 0.27, 0.27], [0, 2.52, 0.12, 0.22, 0.22], [0, 2.68, -0.02, 0.14, 0.14], [0, 2.7, -0.2, 0.08, 0.08], [0, 2.6, -0.34, 0.03, 0.03]], X, 18, 18), suit, 0.85, 0.08), tint(ball(0.1, 0, 2.56, -0.38, 1, 1, 1, 12), w, 1, 0.1));
  // the arm with the reins
  L.push(tint(tube([[-0.42, 1.75, 0.1], [-0.58, 1.5, 0.3], [-0.3, 1.42, 0.68]], 0.125, 14, 10), suit, 0.85, 0.08), tint(at(new THREE.TorusGeometry(0.115, 0.055, 8, 16), -0.36, 1.425, 0.62, 0, -1), w, 1, 0.1), tint(ball(0.12, -0.24, 1.43, 0.74, 1, 1, 1, 12), 0x23180f, 0.7));
  // the waving one, about its shoulder
  const arm = merge([tint(tube([[0, 0, 0], [0.24, 0.08, 0.04], [0.36, 0.42, 0.06]], 0.125, 14, 10), suit, 0.85, 0.08), tint(at(new THREE.TorusGeometry(0.115, 0.055, 8, 16), 0.36, 0.43, 0.06, Math.PI / 2), w, 1, 0.1), tint(ball(0.135, 0.37, 0.6, 0.06, 0.95, 1.15, 0.8, 12), 0x23180f, 0.7), tint(ball(0.06, 0.25, 0.56, 0.08, 1.3, 0.8, 0.9, 8), 0x23180f, 0.7)]);
  return { sleigh: merge(L), arm };
}
const TEAM = [[-0.52, 3], [0.52, 3], [-0.52, 5.1], [0.52, 5.1], [0, 7.2]]; // each reindeer: to the side, ahead of the sleigh; the last one leads
export const FAR = { every: 50, from: 2, take: 11 }; // seconds
export const PASS_SECONDS = 7; // how long pass 0 → 1 is meant to take

// the far one: in low from the right, over the dial, up across the moon as the question camera sees it
const moonward = V(-0.46, 0.262, -0.848).normalize().multiplyScalar(245).sub(V(STAND.wide[0], STAND.wide[1], STAND.wide[2]));
const beforeMoon = V(STAND.wide[0], STAND.wide[1], STAND.wide[2]).addScaledVector(moonward, 70 / -moonward.z);
const FAR_PATH = new THREE.CatmullRomCurve3([V(76, 22, -33), V(48, 19.6, -35), V(22, 18.6, -36), V(0, 18.9, -36), V(-19, 20, -36), V(beforeMoon.x, beforeMoon.y - 1.7, beforeMoon.z), V(-48, 26, -34), V(-68, 33, -30)]);
const T3 = (d: number, s: number, y: number) => { const [x, z] = fromTree(d, s); return V(x, y, z); };
const NEAR_PATH = new THREE.CatmullRomCurve3([T3(-22, 38, 23), T3(-13, 26, 18.5), T3(-3.5, 15.5, 14.2), T3(4.5, 7, 10.4), T3(8, -1, 8.5), T3(12, -8, 7.9), T3(18, -13, 8.6), T3(24, -19, 11), T3(31, -27, 15)]);
FAR_PATH.arcLengthDivisions = NEAR_PATH.arcLengthDivisions = 400;

export function createSanta(scene: THREE.Scene, specks: Specks): { update(o: { now: number; lit: number; pass?: number | null; away?: boolean }): void } {
  const { mat, lit: glow } = paintMaterial(false), deer = buildDeer(), { sleigh, arm } = buildSleigh();
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const add = <T extends THREE.Object3D>(m: T) => { m.frustumCulled = false; m.matrixAutoUpdate = false; root.add(m); return m; };
  const car = add(new THREE.Mesh(sleigh, mat)), hand = add(new THREE.Mesh(arm, mat)), nose = add(new THREE.Mesh(tint(ball(0.085, 0, 1.64, 1.3, 1, 1, 1, 14), 0xff2418, 0.3, 5), mat));
  const bodies = add(new THREE.InstancedMesh(deer.body, mat, 5)), uppers = add(new THREE.InstancedMesh(deer.upper, mat, 20)), lowers = add(new THREE.InstancedMesh(deer.lower, mat, 20));
  const reins = add(new THREE.InstancedMesh(tint(new THREE.CylinderGeometry(1, 1, 1, 5), 0x7a3b1a, 0.6, 0.15), mat, 8));
  const boxes = add(new THREE.InstancedMesh(merge([tint(new THREE.BoxGeometry(1, 1, 1), 0xffffff, 0.5, 0.15), ...[[1.04, 1.04, 0.2], [0.2, 1.04, 1.04]].map(([a, b, c]) => tint(new THREE.BoxGeometry(a, b, c), 0xffd070, 0.3, 0.3)), ...[-1, 1].map((s) => tint(at(new THREE.TorusGeometry(0.17, 0.06, 6, 14), s * 0.16, 0.62, 0, 0, 0, s * 0.5), 0xffd070, 0.3, 0.3))]), mat, 22));
  [0xd0162f, 0x1f8a55, 0x2f6fd0, 0xf4ead8, 0x8a3fb0].forEach((c, k) => { for (let i = k; i < 22; i += 5) boxes.setColorAt(i, new THREE.Color(c)); });

  const M = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4(), up = V(0, 1, 0), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  // a place on the path, `m` metres along it; beyond its ends it goes straight on
  const along = (c: THREE.CatmullRomCurve3, m: number) => { const L = c.getLength(), u = clamp(m / L), t = c.getTangentAt(u); return { p: c.getPointAt(u).addScaledVector(t, m - u * L), t }; };
  const frame = (c: THREE.CatmullRomCurve3, m: number, side: number, lift: number, scale: number, pitch = 0) => {
    const { p, t } = along(c, m), t2 = along(c, m + 4).t, roll = Math.max(-0.4, Math.min(0.4, (t.x * t2.z - t.z * t2.x) * 1.6)), x = V(0, 0, 0).crossVectors(up, t).normalize(), y = V(0, 0, 0).crossVectors(t, x);
    return new THREE.Matrix4().makeBasis(x, y, t).setPosition(p).multiply(A.makeRotationZ(roll)).multiply(B.makeTranslation(side * scale, lift * scale, 0)).multiply(A.makeRotationX(pitch)).multiply(B.makeScale(scale, scale, scale));
  };
  function draw(c: THREE.CatmullRomCurve3, m: number, scale: number, now: number) {
    const bob = Math.sin(now * 3.1), S0 = frame(c, m, 0, 0.06 * bob, scale, 0.03 * Math.sin(now * 2.3));
    car.matrix.copy(S0); hand.matrix.copy(S0).multiply(A.makeTranslation(0.42, 1.76, 0.12)).multiply(B.makeRotationZ(-0.15 + 0.35 * Math.sin(now * 6.5)));
    const collar: THREE.Vector3[] = [], back: THREE.Vector3[] = [];
    TEAM.forEach(([side, ahead], i) => {
      const w = now * 9.4 - ahead * 0.55 + (side > 0 ? 0.7 : 0), D = frame(c, m + ahead * scale, side, 0.1 * Math.sin(w + 0.6) + 0.06 * bob, scale, -0.09 * Math.sin(w));
      bodies.setMatrixAt(i, D); if (i === 4) nose.matrix.copy(D);
      collar.push(V(0, 1.42, 0.5).applyMatrix4(D)); back.push(V(0, 1.3, -0.3).applyMatrix4(D));
      for (let k = 0; k < 4; k++) {
        const front = k > 1, s = k % 2 ? 1 : -1, ph = w + (front ? 0 : 2.5) + s * 0.32, swing = 0.72 * Math.sin(ph) + (front ? -0.12 : 0.12), bend = (front ? 0.95 : 0.75) * Math.max(0, Math.cos(ph)) + 0.12;
        M.copy(D).multiply(A.makeTranslation(s * 0.13, front ? 0.96 : 0.98, front ? 0.36 : -0.5)).multiply(B.makeRotationX(-swing)); uppers.setMatrixAt(i * 4 + k, M);
        M.multiply(A.makeTranslation(0, -0.44, 0.02)).multiply(B.makeRotationX(front ? bend : bend * 0.9)); lowers.setMatrixAt(i * 4 + k, M);
      }
    });
    const Lh = V(-0.24, 1.45, 0.78).applyMatrix4(S0), hook = (s: number) => V(s * 0.4, 1.0, 1.42).applyMatrix4(S0), seg = (i: number, a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const d = b.clone().sub(a), l = d.length(); reins.setMatrixAt(i, M.compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, d.divideScalar(l)), V(r * scale, l, r * scale)));
    };
    seg(0, Lh, collar[0], 0.014); seg(1, Lh, collar[1], 0.014); seg(2, collar[0], collar[2], 0.018); seg(3, collar[1], collar[3], 0.018); seg(4, collar[2], collar[4], 0.018); seg(5, collar[3], collar[4], 0.018); seg(6, hook(-1), back[0], 0.022); seg(7, hook(1), back[1], 0.022);
    for (const im of [bodies, uppers, lowers, reins]) im.instanceMatrix.needsUpdate = true;
    // the red nose and the lantern shine
    const n = V(0, 1.64, 1.36).applyMatrix4(nose.matrix), l = V(0, 1.6, 1.42).applyMatrix4(S0), tw = 0.8 + 0.2 * Math.sin(now * 5);
    specks.add(n.x, n.y, n.z, 1.15 * scale, 1.5 * tw, 0.12 * tw, 0.08 * tw); specks.add(l.x, l.y, l.z, 1.3 * scale, 0.9, 0.5, 0.16);
    return S0;
  }
  // gold dust left hanging along the way, `t` seconds into a flight of `v` metres a second
  const pos = V(0, 0, 0);
  function dust(c: THREE.CatmullRomCurve3, t: number, v: number, start: number, scale: number, n: number, life: number, size: number, k: number, now: number) {
    const rate = n / life, first = Math.floor(t * rate);
    for (let j = 0; j < n; j++) {
      const e = first - j; if (e < 0) break;
      const age = t - e / rate, f = 1 - age / life, { p, t: dir } = along(c, start + v * (e / rate) - (hash(e) * 2 + 1.1) * scale), wide = (0.35 + age * 0.55) * scale;
      pos.copy(p); pos.x += (hash(e * 3) - 0.5) * wide * 1.6; pos.z += (hash(e * 5) - 0.5) * wide * 1.6; pos.y += (0.2 + (hash(e * 7) - 0.4) * 1.1) * wide - age * age * 0.32 * scale; pos.addScaledVector(dir, -age * 0.4);
      const tw = f * f * k * (0.45 + 0.75 * Math.max(0, Math.sin(now * (5 + 7 * hash(e * 11)) + e)) ** 2);
      specks.add(pos.x, pos.y, pos.z, size * (0.45 + hash(e * 13) ** 3 * 1.5), 1.6 * tw, 0.78 * tw, 0.18 * tw);
    }
  }
  return {
    update({ now, lit, pass, away }) {
      if (away) { root.visible = false; return; } // no sleigh in the sky while the prizes are drummed in
      glow.value = 0.35 + 0.65 * lit; boxes.visible = false;
      if (pass != null) {
        const u = clamp(pass), t = u * PASS_SECONDS, scale = 1.2, L = NEAR_PATH.getLength(), v = L / PASS_SECONDS;
        root.visible = u > 0 && u < 1; if (!root.visible) return;
        draw(NEAR_PATH, v * t, scale, now); dust(NEAR_PATH, t, v, 0, scale, 700, 2.4, 0.3, 1.1, now);
        // presents tumble out and turn to gold dust before they reach the ground
        boxes.visible = true;
        for (let i = 0; i < 22; i++) {
          const t0 = PASS_SECONDS * (0.26 + (i / 22) * 0.36), s = t - t0, life = 1.75; boxes.setMatrixAt(i, hidden); if (s < 0 || s > life + 0.9) continue;
          const { p, t: d } = along(NEAR_PATH, v * t0 - 0.8 * scale), out = v * 0.3, vx = d.x * out + (hash(i) - 0.5) * 5, vz = d.z * out + (hash(i * 3) - 0.3) * 4, vy = 1 + 2.2 * hash(i * 5), e = Math.min(s, life);
          pos.set(p.x + vx * e, p.y + 1.6 * scale + vy * e - 0.5 * G * 0.75 * e * e, p.z + vz * e);
          if (s < life) { const r = (0.5 + 0.28 * hash(i * 7)) * ss(0, 0.15, s) * (1 - ss(life - 0.12, life, s)); boxes.setMatrixAt(i, M.makeRotationFromEuler(new THREE.Euler(s * (2 + 3 * hash(i)), s * 3 * hash(i * 9), i)).scale(V(r, r, r)).setPosition(pos)); }
          else { const a = s - life, f = 1 - a / 0.9; for (let j = 0; j < 22; j++) { const q = hash(j + i * 50) * TAU, y = hash(j * 3 + i) * 2 - 1, h = Math.sqrt(1 - y * y), r = 1.9 * (1 - Math.exp(-a * 5)) * (0.4 + 0.6 * hash(j * 7 + i)); specks.add(pos.x + Math.cos(q) * h * r, pos.y + y * r - a * a * 1.2, pos.z + Math.sin(q) * h * r, 0.26, 1.6 * f, 0.8 * f, 0.2 * f); } }
        }
        boxes.instanceMatrix.needsUpdate = true;
        return;
      }
      const t = mod(now - FAR.from, FAR.every), scale = 1.5, L = FAR_PATH.getLength(), v = L / FAR.take;
      root.visible = t < FAR.take; if (t > FAR.take + 3) return;
      if (root.visible) draw(FAR_PATH, v * t, scale, now);
      dust(FAR_PATH, t, v, 0, scale, 420, 3, 0.62, (0.25 + 0.75 * lit) * (1 - ss(FAR.take, FAR.take + 3, t)), now);
    },
  };
}
