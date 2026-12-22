// What each question leaves on the big tree: its own kind of ornament (a star, a snowflake, a bell …), one large with
// the number of the closest table on it, and a scatter of small ones of the same kind all over the branches.
// At the 表彰式 every large one flies to its table's ball and stays there as a little gold star, one for each win.
// Everything is made at the start (instances, a fixed number of number plates), so nothing new is prepared mid-show.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { H, hooks, radius } from "./bigtree";
import { STAND, TREE, groundY } from "./places";
import type { Specks } from "./specks";

export type Win = { q: string; ns: number[] }; // a question and its closest tables

const MOST = 32, SMALL = 34, STARS = 160; // questions, small ones for each, stars at the 表彰式
const FLY = 1.7, POP = 0.5;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const pop = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2);
const hash = (n: number) => { const x = Math.sin(n * 91.7 + 3.1) * 43758.5453; return x - Math.floor(x); };

export function createOrnaments(scene: THREE.Scene) {
  const root = new THREE.Group(); scene.add(root);
  const gy = groundY(TREE.x, TREE.z), turn = Math.atan2(STAND.wide[0] - TREE.x, STAND.wide[2] - TREE.z), SIN = Math.sin(turn), COS = Math.cos(turn); // they face the question's camera
  const kinds = makeKinds(), PER = Math.ceil(MOST / kinds.length), uK = { value: 1 };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.3, envMapIntensity: 1.2 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uK = uK;
    s.fragmentShader = "uniform float uK;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=diffuseColor.rgb*uK*.55;");
  };
  const pool = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const im = new THREE.InstancedMesh(g, m, n); im.count = 0; im.frustumCulled = false; im.setColorAt(0, new THREE.Color(1, 1, 1)); root.add(im); return im; };
  const large = kinds.map((g) => pool(g, mat, PER)), small = kinds.map((g) => pool(g, mat, PER * SMALL));
  const starMat = new THREE.MeshBasicMaterial({ fog: false }), stars = pool(kinds[0].clone().deleteAttribute("color"), starMat, STARS);
  const plates = Array.from({ length: MOST }, () => {
    const c = document.createElement("canvas"); c.width = c.height = 192;
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false }), mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    mesh.visible = false; root.add(mesh); return { c, map, m, mesh, said: "" };
  });

  type Hung = { q: string; ns: number[]; at: number; from: THREE.Vector3; to: THREE.Vector3; k: number; bits: { m: THREE.Matrix4; p: THREE.Vector3; yaw: number; s: number; late: number }[] };
  let hung: Hung[] = [], total = 0, busy = 0; // busy: until when the small ones are still opening
  const tints = [[1, 1, 1], [0.75, 1, 1.5], [1.4, 0.85, 1.2], [0.9, 1.4, 0.9]].map(([r, g, b]) => new THREE.Color(r, g, b));

  const slot = (i: number, n: number, out: THREE.Vector3) => { const l = hooks(n, 2.3), h = l[Math.max(0, l.length - 1 - i)]; const s = h.s * 0.85 + 0.45; out.set(TREE.x + SIN * (h.d + 0.25) + COS * s, gy + h.y, TREE.z + COS * (h.d + 0.25) - SIN * s); return h.k; }; // from the foot up
  function write(p: (typeof plates)[number], ns: number[]) {
    const said = ns.length === 0 ? "★" : ns.length <= 2 ? ns.join("・") : `${ns.length}組`;
    if (said === p.said) return; p.said = said;
    const g = p.c.getContext("2d")!; g.clearRect(0, 0, 192, 192);
    g.fillStyle = "#ffd777"; g.beginPath(); g.arc(96, 96, 92, 0, 7); g.fill(); g.fillStyle = "#0b1f4c"; g.beginPath(); g.arc(96, 96, 80, 0, 7); g.fill();
    let size = 136; g.textAlign = "center"; g.textBaseline = "middle"; const font = () => (g.font = `900 ${size}px "Zen Maru Gothic",sans-serif`); font();
    const w = g.measureText(said).width; if (w > 150) { size *= 150 / w; font(); } g.fillStyle = "#fff3cf"; g.fillText(said, 96, 102); p.map.needsUpdate = true;
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(), D = new THREE.Vector3(), HID = new THREE.Matrix4().makeScale(0, 0, 0);

  // from: where the newest ones come flying from; null: they are simply there
  function set(wins: Win[], all: number, now: number, from: ((ns: number[]) => THREE.Vector3) | null) {
    const list = wins.slice(0, MOST), n = Math.min(MOST, Math.max(all, list.length, 1)), old = new Map(hung.map((h) => [h.q, h]));
    if (n === total && list.length === hung.length && list.every((w, i) => hung[i].q === w.q && hung[i].ns.join() === w.ns.join())) return;
    total = n;
    hung = list.map((w, i) => {
      const was = old.get(w.q), to = new THREE.Vector3(), k = slot(i, n, to), start = !from ? -1e4 : was && was.ns.join() === w.ns.join() ? was.at : now;
      const bits = Array.from({ length: SMALL }, (_, j) => {
        const f = 0.03 + 0.9 * (1 - Math.sqrt(1 - (j + hash(i + 0.5)) / SMALL)), a = j * 2.39996 + i * 1.13, r = radius(f) + 0.16, p = new THREE.Vector3(TREE.x + Math.sin(a) * r, gy + 0.6 + f * (H - 0.75), TREE.z + Math.cos(a) * r);
        return { m: new THREE.Matrix4(), p, yaw: a, s: (0.9 + 0.3 * hash(i * 31 + j)) * (1 - 0.3 * f), late: FLY + 0.15 + p.distanceTo(to) * 0.075 };
      });
      write(plates[i], w.ns);
      return { q: w.q, ns: w.ns, at: start, from: start === now ? from!(w.ns).clone() : to, to, k, bits };
    });
    busy = now + 5;
  }
  // redraw the numbers once their font is here
  const redraw = () => { plates.forEach((p, i) => { if (!hung[i]) return; p.said = ""; write(p, hung[i].ns); }); };

  // where a large one is at t seconds after it set off
  const way = (h: Hung, t: number, out: THREE.Vector3) => {
    const u = clamp(t / FLY), e = u * u * (3 - 2 * u), a = (1 - e) ** 2, b = 2 * e * (1 - e), c = e * e;
    return out.set(a * h.from.x + b * (h.from.x * 0.35 + h.to.x * 0.65) + c * h.to.x, a * h.from.y + b * (Math.max(h.from.y, h.to.y) + 6) + c * h.to.y, a * h.from.z + b * (Math.max(h.from.z, h.to.z) + 13) + c * h.to.z);
  };

  type Ball = { p: THREE.Vector3; s: number; glow: number; won: boolean } | null;
  // show: since when the 表彰式 has been going on, or null; ball: a table's ball now
  function update({ now, lit, show, ball, camera }: { now: number; lit: number; show: number | null; ball: (n: number) => Ball; camera: THREE.Camera }, specks: Specks) {
    uK.value = 0.1 + 0.9 * lit;
    const used = kinds.map(() => 0), opening = now < busy; let st = 0; const seen = new Map<number, number>(), sum = new Map<number, number>();
    for (const h of hung) for (const n of h.ns) sum.set(n, (sum.get(n) ?? 0) + 1);
    plates.forEach((p, i) => (p.mesh.visible = i < hung.length));
    const bits = kinds.map(() => 0);
    hung.forEach((h, i) => {
      const kind = i % kinds.length, t = now - h.at, tint = tints[Math.floor(i / kinds.length) % tints.length], leave = show === null ? 0 : ss(0, 1.5, now - show - 0.4 - (i % 12) * 0.06), plate = plates[i];
      way(h, t, P);
      const landed = t - FLY, big = h.k * 1.15 * (t < FLY ? 0.35 + 0.95 * ss(0, 1, t / FLY) : 1 + 0.3 * Math.exp(-landed * 5) * Math.cos(landed * 17)) * (1 - leave);
      if (t < FLY + 0.3) for (let n = 0; n < 46; n++) { const v = t - n * 0.013; if (v < 0 || v > FLY) continue; way(h, v, D); const f = (1 - n / 46) ** 1.4; specks.add(D.x + (hash(n + i) - 0.5) * n * 0.02, D.y + (hash(n * 3 + i) - 0.5) * n * 0.02, D.z, 0.9 * f + 0.15, 1.9 * f, 1.2 * f, 0.45 * f); }
      if (landed > 0 && landed < 1.4) for (let n = 0; n < 90; n++) { const a = n * 2.4, d = (1 + hash(n) * 3.4) * (1 - Math.exp(-landed * 3)), f = 1 - landed / 1.4; specks.add(h.to.x + Math.cos(a) * d, h.to.y + Math.sin(a) * d - landed * landed, h.to.z + 0.6, 0.3, 2.2 * f, 1.4 * f, 0.5 * f); }
      E.set(0, turn + 0.22 * Math.sin(now * 0.9 + i * 1.7) * (1 - leave) + (t < FLY ? (1 - t / FLY) * 7 : 0), 0.05 * Math.sin(now * 1.3 + i)); Q.setFromEuler(E);
      large[kind].setMatrixAt(used[kind], M.compose(P, Q, S.setScalar(Math.max(0.0001, big)))); large[kind].setColorAt(used[kind]++, tint);
      D.copy(camera.position).sub(P).normalize(); plate.mesh.position.copy(P).addScaledVector(D, 0.34 * big); plate.mesh.quaternion.copy(camera.quaternion); plate.mesh.scale.setScalar(Math.max(0.0001, big * 0.92)); plate.m.color.setScalar(0.1 + 0.95 * lit); if (leave >= 1) plate.mesh.visible = false;
      // the small ones, opening outwards from it
      if (opening) for (const b of h.bits) {
        const e = pop((t - b.late) / POP);
        if (e <= 0) b.m.copy(HID); else b.m.compose(b.p, Q.setFromEuler(E.set(-0.12, b.yaw, 0)), S.setScalar(b.s * e));
        small[kind].setMatrixAt(bits[kind], b.m); small[kind].setColorAt(bits[kind]++, tint);
      }
      // at the 表彰式: a star beside the table's ball
      if (show !== null) for (const n of h.ns.length <= 12 ? h.ns : []) {
        const o = ball(n); if (!o || st >= STARS) continue;
        const j = seen.get(n) ?? 0, m = sum.get(n)!; seen.set(n, j + 1);
        if (leave > 0 && leave < 1) { D.lerpVectors(h.to, o.p, leave); D.z += Math.sin(leave * Math.PI) * 3; specks.add(D.x, D.y, D.z, 1, 1.6, 1.05, 0.4); }
        const r = 0.46 * o.s, a = o.won ? now * 0.8 + (j / m) * 6.283 : 0; // on the podium they circle the ball, on the tree they sit over it
        const b = Math.PI / 2 + (j - (m - 1) / 2) * 0.52;
        if (o.won) P.set(o.p.x + Math.cos(a) * r * 1.5, o.p.y - Math.sin(a) * r * 1.15, o.p.z + Math.sin(a) * r * 1.5);
        else { D.copy(camera.position).sub(o.p).normalize(); P.set(Math.cos(b), Math.sin(b), 0).applyQuaternion(camera.quaternion).multiplyScalar(r * 1.18).add(o.p).addScaledVector(D, r * 0.5); }
        const e = pop((leave - 0.9) / 0.1), tw = 0.85 + 0.15 * Math.sin(now * 4 + st), k = clamp(0.12 + o.glow * 1.6, 0.1, 1.5) * tw;
        stars.setMatrixAt(st, M.compose(P, camera.quaternion, S.setScalar(Math.max(0.0001, r * (o.won ? 0.55 : 0.62) * e)))); stars.setColorAt(st++, C.setRGB(1.35 * k, 0.86 * k, 0.24 * k));
      }
    });
    large.forEach((m, i) => { m.count = used[i]; m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true; });
    if (opening) small.forEach((m, i) => { m.count = bits[i]; m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true; });
    stars.count = st; stars.instanceMatrix.needsUpdate = stars.instanceColor!.needsUpdate = true;
  }
  return { set, update, redraw };
}

// ---- the kinds: about 1 across, facing +z, coloured by vertex ----
function makeKinds(): THREE.BufferGeometry[] {
  const paint = (g: THREE.BufferGeometry, hex: number) => {
    const o = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), n = o.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    o.setAttribute("color", new THREE.BufferAttribute(a, 3)); o.deleteAttribute("uv"); return o;
  };
  const slab = (s: THREE.Shape, hex: number, deep = 0.12, z = 0, bevel = 0.035) => { const g = new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 6 }); g.translate(0, 0, z - deep / 2); return paint(g, hex); };
  const poly = (p: number[][]) => { const s = new THREE.Shape(); p.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
  const disc = (x: number, y: number, r: number, hex: number, z = 0, deep = 0.12) => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, 6.2832, false); const g = slab(s, hex, deep, z, 0.03); g.translate(x, y, 0); return g; };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, hex: number, turn = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateZ(turn); g.translate(x, y, z); return paint(g, hex); };
  const RED = 0xd21528, GOLD = 0xffb829, WHITE = 0xf2f6ff, GREEN = 0x158a48;

  const star = slab(poly(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * 6.2832, r = i % 2 ? 0.32 : 0.68; return [Math.sin(a) * r, Math.cos(a) * r]; })), GOLD);
  const flake = [disc(0, 0, 0.3, 0x7cc4ff)]; // six arms with twigs
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832, arm = [box(0, 0.36, 0, 0.09, 0.66, 0.1, 0xa6dcff), ...[-1, 1].map((s) => box(s * 0.09, 0.52, 0, 0.07, 0.26, 0.09, 0xa6dcff, -s * 0.8))]; for (const g of arm) { g.scale(1.25, 1.25, 1); g.rotateZ(a); flake.push(g); } }
  const heart = new THREE.Shape(); heart.moveTo(0, -0.62); heart.bezierCurveTo(-0.95, -0.05, -0.72, 0.62, -0.32, 0.6); heart.bezierCurveTo(-0.12, 0.58, 0, 0.44, 0, 0.34); heart.bezierCurveTo(0, 0.44, 0.12, 0.58, 0.32, 0.6); heart.bezierCurveTo(0.72, 0.62, 0.95, -0.05, 0, -0.62);
  const wreath: THREE.BufferGeometry[] = [paint(new THREE.TorusGeometry(0.46, 0.15, 7, 22), GREEN)];
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.2832, g = new THREE.SphereGeometry(0.065, 8, 6); g.translate(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.14); wreath.push(paint(g, i % 3 ? RED : GOLD)); }
  wreath.push(slab(poly([[0, -0.46], [0.3, -0.28], [0.3, -0.64]]), RED, 0.1, 0.14), slab(poly([[0, -0.46], [-0.3, -0.64], [-0.3, -0.28]]), RED, 0.1, 0.14));
  const bell = new THREE.Shape(); bell.moveTo(-0.62, -0.42); bell.bezierCurveTo(-0.42, -0.3, -0.46, 0.5, 0, 0.56); bell.bezierCurveTo(0.46, 0.5, 0.42, -0.3, 0.62, -0.42); bell.closePath();
  const ginger = [disc(0, 0.4, 0.27, 0xa75a1e), box(0, -0.02, 0, 0.42, 0.62, 0.17, 0xa75a1e), ...[-1, 1].flatMap((s) => [box(s * 0.32, 0.1, 0, 0.46, 0.2, 0.17, 0xa75a1e, s * 0.35), disc(s * 0.54, 0.19, 0.12, 0xa75a1e), box(s * 0.17, -0.43, 0, 0.22, 0.42, 0.17, 0xa75a1e, s * 0.25), disc(s * 0.23, -0.62, 0.13, 0xa75a1e), box(s * 0.46, 0.15, 0.1, 0.05, 0.2, 0.02, WHITE, s * 0.35), box(s * 0.21, -0.52, 0.1, 0.22, 0.05, 0.02, WHITE, s * 0.25)])];
  const sock = poly([[-0.2, 0.42], [0.3, 0.42], [0.3, -0.32], [0.1, -0.6], [-0.5, -0.6], [-0.62, -0.4], [-0.5, -0.22], [-0.2, -0.12]]);
  const gift = [box(0, -0.1, 0, 0.96, 0.8, 0.3, 0x7a35c8), box(0, -0.1, 0.02, 0.17, 0.83, 0.32, GOLD), box(0, -0.1, 0.02, 0.99, 0.15, 0.32, GOLD), ...[-1, 1].map((s) => { const g = new THREE.TorusGeometry(0.16, 0.055, 6, 12); g.scale(1.35, 0.8, 1); g.rotateZ(s * 0.5); g.translate(s * 0.2, 0.43, 0); return paint(g, GOLD); })];
  return [[star], flake, [slab(heart, RED)], wreath, [slab(bell, GOLD), disc(0, -0.52, 0.12, RED), box(0, -0.36, 0.09, 1.02, 0.08, 0.04, RED)], ginger, [slab(sock, GREEN), box(0.05, 0.5, 0, 0.64, 0.24, 0.24, WHITE)], gift].map((p) => mergeGeometries(p)!);
}
