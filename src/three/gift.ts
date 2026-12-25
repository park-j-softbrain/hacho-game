// The 賞品 at the 表彰式: a present drops onto a small gold stand, shakes, and opens; the prize rises out of it. A scene of its
// own with its own lens and lights, drawn over the big one (look.ts createFinish), so it needs nothing from the place it is
// shown at. Everything follows from the time since it was asked for (timing.ts GIFT).
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { createShowSpecks } from "./specks";
import { GIFT } from "./timing";

// key: another one starts the show again. x, y: where, −1〜1 of the 16:9 picture; size: 1 fills about half its height
export type GiftState = { key: string; look: 1 | 2 | 3 | "special"; item: Item; films: number; x: number; y: number; size: number };

// What rises out of the box follows the prize's name; one that says nothing we can draw gets a 目録.
export type Item = "ticket" | "warmer" | "cup" | "book" | "list";
const ITEMS: [RegExp, Item][] = [[/チケット|券/, "ticket"], [/カイロ|ウォーマー/, "warmer"], [/カタログ/, "book"], [/カフェ|コーヒー|珈琲|スタバ|スターバックス/, "cup"]];
// how many 映画チケット come with it: 「＋映画チケット4枚」
export const filmsOf = (text: string): number => Math.min(6, Number(/[＋+].*映画.*?(\d+)/.exec(text.normalize("NFKC"))?.[1] ?? 0));
export const itemOf = (text: string): Item => ITEMS.find(([re]) => re.test(text))?.[1] ?? "list";

const FAR = 10, TAN = Math.tan(Math.PI / 9), SERIF = '"Shippori Mincho B1","Hiragino Mincho ProN","Yu Mincho",serif';
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const PAPER = { 1: 0xb80d20, 2: 0x1747a8, 3: 0x0f6a3c, special: 0x6a2bc4 }, RIBBON = { 1: 0xffc24a, 2: 0xdfe9ff, 3: 0xffb070, special: 0xffc84e };
const W = 1.7, H = 1.15; // the box

export function createGift(world: THREE.Scene) {
  const scene = new THREE.Scene(); scene.environment = world.environment; scene.environmentIntensity = 1.1;
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 60);
  const key = new THREE.DirectionalLight(0xfff0d8, 2.6); key.position.set(-4, 7, 9);
  const inside = new THREE.PointLight(0xffd27a, 0, 9, 1.4);
  scene.add(new THREE.HemisphereLight(0x9cc4ff, 0x40306a, 1.5), key);
  const all = new THREE.Group(); scene.add(all); all.add(inside);
  const own = createShowSpecks(scene, 900);

  const gold = new THREE.MeshStandardMaterial({ color: 0xffb93c, metalness: 1, roughness: 0.24 });
  const paper = new THREE.MeshPhysicalMaterial({ color: 0xb80d20, roughness: 0.42, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const ribbon = new THREE.MeshStandardMaterial({ color: 0xffc24a, metalness: 0.85, roughness: 0.3 });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D) => { const o = new THREE.Mesh(g, m); to.add(o); return o; };
  const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, r).translate(x, y, z);

  // the stand, like a step of the podium
  const stand = new THREE.Group(); all.add(stand);
  mesh(new THREE.CylinderGeometry(1.42, 1.52, 0.3, 64).translate(0, -0.17, 0), new THREE.MeshStandardMaterial({ color: 0x10193f, metalness: 0.5, roughness: 0.35 }), stand);
  mesh(mergeGeometries([[1.43, -0.02], [1.53, -0.32]].map(([r, y]) => new THREE.TorusGeometry(r, 0.055, 12, 72).rotateX(Math.PI / 2).translate(0, y, 0)))!, gold, stand);

  // the box, its lid and the bow
  const body = new THREE.Group(); all.add(body);
  mesh(box(W, H, W, 0, H / 2), paper, body);
  mesh(mergeGeometries([box(0.3, H + 0.012, W + 0.03, 0, H / 2), box(W + 0.03, H + 0.012, 0.3, 0, H / 2)])!, ribbon, body);
  const mouth = mesh(new THREE.PlaneGeometry(W * 0.93, W * 0.93).rotateX(-Math.PI / 2).translate(0, H + 0.012, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.1, 0.8) }), body);
  const lid = new THREE.Group(); body.add(lid);
  mesh(box(W + 0.16, 0.34, W + 0.16, 0, 0.06, 0, 0.05), paper, lid);
  mesh(mergeGeometries([box(0.32, 0.36, W + 0.19, 0, 0.06), box(W + 0.19, 0.36, 0.32, 0, 0.06)])!, ribbon, lid);
  const loop = (a: number, tilt: number, k: number) => new THREE.TorusGeometry(0.3 * k, 0.05, 10, 32).scale(1.35, 0.85, 3.1).translate(0.38 * k, 0, 0).rotateZ(tilt).rotateY(a).translate(0, 0.32, 0);
  mesh(mergeGeometries([loop(0.25, 0.5, 1), loop(Math.PI + 0.25, 0.5, 1), loop(Math.PI / 2 + 0.25, 0.62, 0.82), loop(-Math.PI / 2 + 0.25, 0.62, 0.82), new THREE.SphereGeometry(0.17, 20, 14).scale(1, 0.8, 1).translate(0, 0.36, 0)].map((g) => g.index ? g : mergeGeometries([g])!))!, ribbon, lid);

  // the light that comes out
  const ray = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, t: { value: 0 } },
    vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "uniform float a,t;varying vec2 u;void main(){vec2 p=(u-.5)*2.;float d=length(p),q=atan(p.y,p.x);float r=.55+.45*sin(q*9.+t*.5)*sin(q*5.-t*.35);float k=pow(max(0.,1.-d),1.7);gl_FragColor=vec4(vec3(1.,.72,.3)*(r*k*.8+pow(max(0.,1.-d*1.25),3.)*.8)*a,1.);}",
  });
  const rays = mesh(new THREE.PlaneGeometry(9, 9).translate(0, 0, -1.6), ray, all);

  // ---- what is inside ----
  const drawn = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    return { map, draw() { const g = c.getContext("2d")!; g.clearRect(0, 0, w, h); draw(g); map.needsUpdate = true; } };
  };
  const star = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
  // 目録: the paper with a red and gold cord, for a prize that has no picture of its own
  const list = drawn(384, 640, (g) => {
    g.fillStyle = "#fffaf0"; g.fillRect(0, 0, 384, 640); g.strokeStyle = "#d9ac45"; g.lineWidth = 10; g.strokeRect(14, 14, 356, 612);
    g.fillStyle = "#2a1604"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 112px ${SERIF}`; g.fillText("賞", 192, 118); g.fillText("品", 192, 236);
    for (const [y, c] of [[366, "#c9142c"], [382, "#e8b64c"], [398, "#c9142c"]] as [number, string][]) { g.fillStyle = c; g.fillRect(14, y, 356, 11); }
  });
  const ticket = drawn(768, 360, (g) => {
    const f = g.createLinearGradient(0, 0, 768, 360); f.addColorStop(0, "#fff3c4"); f.addColorStop(0.5, "#ffd05a"); f.addColorStop(1, "#f0a02c"); g.fillStyle = f; g.fillRect(0, 0, 768, 360);
    g.strokeStyle = "#7b3fd0"; g.lineWidth = 8; g.strokeRect(34, 34, 700, 292); g.setLineDash([16, 14]); g.beginPath(); g.moveTo(560, 40); g.lineTo(560, 320); g.stroke(); g.setLineDash([]);
    g.fillStyle = "#5a27ad"; star(g, 296, 128, 62); star(g, 158, 146, 30); star(g, 434, 146, 30); g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 64px ${SERIF}`; g.fillText("PAIR TICKET", 296, 252); star(g, 648, 180, 48);
  });
  // k: how much of the light it takes; white paper would glow like a lamp
  const paperOf = (map: THREE.Texture, k: number) => new THREE.MeshStandardMaterial({ map, color: new THREE.Color(k, k, k), roughness: 0.75, metalness: 0, envMapIntensity: 0.4 });
  const film = drawn(640, 300, (g) => {
    const f = g.createLinearGradient(0, 0, 640, 300); f.addColorStop(0, "#e2404d"); f.addColorStop(1, "#a3142a"); g.fillStyle = f; g.fillRect(0, 0, 640, 300);
    g.fillStyle = "#fff0d2"; for (let x = 22; x < 640; x += 52) { g.fillRect(x, 14, 28, 22); g.fillRect(x, 264, 28, 22); }
    g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 84px ${SERIF}`; g.fillText("映画", 236, 116); g.font = `800 50px ${SERIF}`; g.fillText("MOVIE TICKET", 236, 206);
    g.strokeStyle = "#fff0d2"; g.lineWidth = 6; g.setLineDash([14, 12]); g.beginPath(); g.moveTo(468, 48); g.lineTo(468, 252); g.stroke(); g.setLineDash([]); star(g, 554, 150, 46);
  });
  // the catalogue: a black cover with gold print
  const cover = drawn(480, 640, (g) => {
    const f = g.createLinearGradient(0, 0, 480, 640); f.addColorStop(0, "#2c2a33"); f.addColorStop(0.5, "#15141b"); f.addColorStop(1, "#26242d"); g.fillStyle = f; g.fillRect(0, 0, 480, 640);
    const au = g.createLinearGradient(0, 100, 480, 540); au.addColorStop(0, "#fff0b0"); au.addColorStop(0.5, "#e2a93c"); au.addColorStop(1, "#ffe69a"); g.fillStyle = g.strokeStyle = au;
    g.lineWidth = 7; g.strokeRect(28, 28, 424, 584); g.lineWidth = 2; g.strokeRect(42, 42, 396, 556);
    g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 58px ${SERIF}`; g.fillText("CATALOG", 240, 150); g.fillText("GIFT", 240, 222); g.font = `800 44px ${SERIF}`; g.fillText("カタログギフト", 240, 530);
    g.lineWidth = 9; g.strokeRect(166, 338, 148, 104); g.strokeRect(154, 308, 172, 34); g.beginPath(); g.moveTo(240, 308); g.lineTo(240, 442); g.ellipse(208, 288, 34, 18, 0.4, 0, 7); g.moveTo(306, 288); g.ellipse(272, 288, 34, 18, -0.4, 0, 7); g.stroke();
  });
  const items: Record<Item, THREE.Group> = { list: new THREE.Group(), ticket: new THREE.Group(), warmer: new THREE.Group(), cup: new THREE.Group(), book: new THREE.Group() }, { list: listing, ticket: tickets } = items, prize = new THREE.Group(); all.add(prize); prize.add(...Object.values(items));
  const LIFT: Record<Item, number> = { list: 1.12, ticket: 0.98, warmer: 1, cup: 1.05, book: 1.14 }; // how far its middle stands above the box
  // the hand warmer: two halves held together by a magnet, one for each hand; their rims glow
  const films: THREE.Mesh[] = [];
  const halves = [-1, 1].map((k) => {
    const h = new THREE.Group(); items.warmer.add(h);
    const s = new THREE.Shape(), r = 0.62; s.moveTo(0, -r); s.absarc(k * 0.2, 0, r, -Math.PI / 2, Math.PI / 2, k < 0); s.lineTo(0, r); s.closePath();
    mesh(new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.1, bevelSegments: 8, curveSegments: 40 }).translate(0, 0, -0.11), new THREE.MeshPhysicalMaterial({ color: k < 0 ? 0xc9b8a4 : 0xb5545a, roughness: 0.5, clearcoat: 0.35, envMapIntensity: 0.6 }), h);
    const glow = new THREE.MeshBasicMaterial(); mesh(new THREE.TorusGeometry(0.2, 0.026, 10, 40).translate(k * 0.42, 0.02, 0.215), glow, h);
    mesh(mergeGeometries([-1, 0, 1].map((n) => new THREE.SphereGeometry(0.026, 10, 8).translate(k * 0.42 + n * 0.09, -0.36, 0.21)))!, glow, h);
    return { h, k, glow };
  });
  // a cup of coffee to go
  {
    const o = items.cup, matt = (c: number, r = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness: r, envMapIntensity: 0.5 });
    mesh(new THREE.CylinderGeometry(0.56, 0.4, 1.4, 56).translate(0, -0.12, 0), matt(0xa9a296), o);
    mesh(new THREE.CylinderGeometry(0.545, 0.465, 0.62, 56, 1, true).translate(0, -0.12, 0), new THREE.MeshStandardMaterial({ color: 0x6b3f1f, roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.4 }), o);
    mesh(new THREE.LatheGeometry([[0, 0.72], [0.44, 0.72], [0.47, 0.76], [0.5, 0.75], [0.53, 0.6], [0.6, 0.59], [0.61, 0.53], [0.56, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 56), matt(0x3a2416, 0.4), o);
    const heart = new THREE.Shape(); heart.moveTo(0, -0.17); heart.bezierCurveTo(-0.3, 0.03, -0.15, 0.24, 0, 0.09); heart.bezierCurveTo(0.15, 0.24, 0.3, 0.03, 0, -0.17);
    mesh(new THREE.ExtrudeGeometry(heart, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 }).rotateX(-0.12).translate(0, -0.12, 0.5), gold, o);
  }
  {
    const o = items.book; mesh(new THREE.BoxGeometry(1.34, 1.8, 0.24).translate(0.03, 0, 0), new THREE.MeshStandardMaterial({ color: 0x9c9384, roughness: 0.9 }), o);
    const board = paperOf(cover.map, 0.9); mesh(new THREE.BoxGeometry(1.44, 1.92, 0.045).translate(0, 0, 0.14), board, o); mesh(new THREE.BoxGeometry(1.44, 1.92, 0.045).translate(0, 0, -0.14), board, o);
    mesh(new THREE.BoxGeometry(0.05, 1.92, 0.3).translate(-0.7, 0, 0), new THREE.MeshStandardMaterial({ color: 0x1a1920, roughness: 0.5 }), o);
  }
  mesh(new THREE.BoxGeometry(1.14, 1.9, 0.07), paperOf(list.map, 0.3), listing);
  {
    const g = new THREE.TorusGeometry(0.2, 0.026, 10, 40).scale(1.25, 0.72, 1), cord = (s: number, r: number) => g.clone().rotateZ(s * 0.42).scale(r, r, 1).translate(s * 0.25 * r, -0.2, 0.09);
    mesh(mergeGeometries([cord(1, 1), cord(-1, 1), cord(1, 0.7), cord(-1, 0.7), new THREE.SphereGeometry(0.07, 14, 10).translate(0, -0.2, 0.1)])!, gold, listing);
  }
  {
    const s = new THREE.Shape(), w = 1.05, h = 0.49, r = 0.13; s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, -r); s.absarc(w, 0, r, -Math.PI / 2, Math.PI / 2, true); s.lineTo(w, h); s.lineTo(-w, h); s.lineTo(-w, r); s.absarc(-w, 0, r, Math.PI / 2, -Math.PI / 2, true);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 16 }), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (g.attributes.position.getX(i) + w) / (2 * w), (g.attributes.position.getY(i) + h) / (2 * h));
    const m = paperOf(ticket.map, 0.45), red = paperOf(film.map, 0.7);
    for (let i = 0; i < 6; i++) { const t = mesh(g, red, all); t.scale.set(0.86, 0.86, 1); films.push(t); }
    for (const [x, y, z, a] of [[-0.1, 0.36, -0.14, 0.26], [0.1, -0.34, 0.12, -0.12]]) { const t = mesh(g, m, tickets); t.position.set(x, y, z); t.rotation.z = a; }
  }

  let st: GiftState | null = null, last: GiftState | null = null, at = -99, gone = -99;
  function set(next: GiftState | null, now: number, live: boolean) {
    if (next?.key === st?.key) { st = next; if (next) last = next; return; }
    if (next) { last = next; at = live ? now : now - 99; paper.color.set(PAPER[next.look]); ribbon.color.set(RIBBON[next.look]); const page = { ticket, book: cover, list, warmer: null, cup: null }[next.item]; page?.draw(); if (next.films) film.draw(); } else gone = now;
    st = next;
  }

  const DROPS = Array.from({ length: 260 }, (_, i) => { const a = i * 2.39996, up = 0.25 + hash(i + 0.2); return [Math.cos(a) * (0.5 + 1.6 * hash(i)), up * 5.2, Math.sin(a) * (0.5 + 1.2 * hash(i + 0.5)), 0.7 + 1.5 * hash(i + 0.7), hash(i + 0.9)]; });
  // false: nothing to draw
  function update(now: number, aspect: number): boolean {
    const s = st ?? last, out = st ? 0 : ss(0, 0.3, now - gone); if (!s || out >= 1) return false;
    const t = now - at, { land, open } = GIFT, o = t - open;
    camera.aspect = aspect; camera.fov = (Math.atan(TAN * Math.max(1, 16 / 9 / aspect)) * 360) / Math.PI; camera.updateProjectionMatrix();
    all.position.set((s.x * FAR * TAN * 16) / 9, s.y * FAR * TAN - 1.5 * s.size, -FAR); all.scale.setScalar(s.size * (1 - out)); all.rotation.x = 0.2;
    const up = ss(0, 0.4, t), g = t - land; stand.scale.setScalar(Math.max(0.001, up * (1 + 0.14 * Math.sin(up * Math.PI)))); stand.position.y = -0.02 - (g > 0 ? 0.13 * Math.exp(-g * 9) * Math.cos(g * 30) : 0);
    // it falls, squashes, shakes twice, each time more, and springs open
    const f = clamp((t - 0.15) / (land - 0.15)), sq = g > 0 ? 0.2 * Math.exp(-g * 7) * Math.cos(g * 24) : -0.1 * f, wait = clamp((t - land - 0.25) / (open - land - 0.25)), shake = o < 0 ? Math.sin(wait * 34) * 0.085 * wait * wait : 0, pop = o > 0 ? 0.16 * Math.exp(-o * 6) * Math.cos(o * 20) : 0.1 * ss(0.8, 1, wait);
    const small = 1 - 0.2 * ss(open + 0.2, open + 0.9, t);
    body.visible = t > 0.15; body.position.y = (1 - f * f) * 8; body.rotation.set(0, -0.6 + 0.25 * (1 - f), shake + (1 - f) * 0.35); body.scale.set((1 + sq * 0.7 + pop * 0.5) * small, (1 - sq - pop) * small, (1 + sq * 0.7 + pop * 0.5) * small);
    const l = Math.max(0, o); lid.visible = l < 1.1; lid.position.set(l * 2.2, H + 0.06 + (o < 0 ? 0.03 * Math.abs(shake) * 10 : l * 6.4 - 4.2 * l * l), -l * 3.2); lid.rotation.set(-l * 4.4, l * 1.5, -l * 3.6); lid.scale.setScalar(1 - ss(0.65, 1.1, l));
    mouth.visible = o > 0; inside.position.set(0, H + 0.7, 0.4); inside.intensity = o > 0 ? 1.2 + 30 * Math.exp(-o * 3.4) : 0;
    const r = ss(0, 0.75, o), over = o > 0 ? Math.sin(Math.min(1, o / 0.95) * Math.PI) * 0.45 : 0;
    prize.visible = o > 0; for (const k in items) items[k as Item].visible = k === s.item;
    const high = H * small + LIFT[s.item]; prize.position.set(0, mix(0.4, high, r) + over + 0.05 * Math.sin(now * 1.7) * r, 0.25 * r); prize.scale.setScalar(mix(0.12, 1.06, r)); prize.rotation.set(-0.16, (1 - ss(0, 1.5, o)) * -7 + 0.3 * Math.sin(now * 0.9) * r, 0.03 * Math.sin(now * 1.3));
    rays.visible = o > -0.25; rays.position.set(0, prize.position.y, 0); ray.uniforms.t.value = now % 1000; ray.uniforms.a.value = (1 - out) * (o > 0 ? 0.55 * r + 1.1 * Math.exp(-o * 3.5) : 0.3 * ss(-0.25, 0, o));
    // the 映画チケット follow, one after another, to both sides of it
    films.forEach((m, i) => {
      const q = t - GIFT.more - i * 0.16; m.visible = i < s.films && q > 0; if (!m.visible) return;
      const side = i % 2 ? 1 : -1, row = i >> 1, rows = Math.ceil(s.films / 2), u = ss(0, 0.6, q), y = (row - (rows - 1) / 2) * -1.12;
      m.position.set(side * mix(0, 2.75 + 0.12 * (row % 2), u), mix(H * small, prize.position.y + y - 0.1, u) + Math.sin(u * Math.PI) * 0.9 + 0.05 * Math.sin(now * 1.5 + i * 1.3), mix(0.1, 0.35, u));
      m.scale.setScalar(mix(0.15, 0.86, u)); m.rotation.set(-0.16, (1 - ss(0, 1.1, q)) * side * 6.28 - side * 0.22 + 0.12 * Math.sin(now * 0.9 + i), side * (0.16 - 0.3 * row) * u);
    });
    // the warmer comes apart, and together again
    if (s.item === "warmer") { const e = o - 1.7, part = e < 0 ? 0 : ss(0, 0.45, e % 4) * (1 - ss(2.2, 2.55, e % 4)), heat = 0.75 + 0.25 * Math.sin(now * 2.6); for (const { h, k, glow } of halves) { h.position.x = k * (0.02 + 0.3 * part); h.rotation.set(0, -k * 0.22 * part, -k * 0.16 * part); glow.color.setRGB(3 * heat, 1.05 * heat, 0.25 * heat); } }
    // sparkles: out of the box when it opens, then some that keep coming and going round the prize; a puff where it lands
    own.begin(); const z = s.size * (1 - out), dot = (x: number, y: number, d: number, k: number, a: number, c = 0) => own.add(all.position.x + x * z, all.position.y + y * z, -FAR + d * z, k * z, 2.3 * a, (1.45 + 0.6 * c) * a, (0.55 + 1.3 * c) * a);
    if (g > 0 && g < 0.7) for (let i = 0; i < 90; i++) { const a = i * 2.4, d = 1.2 + (1.1 + hash(i)) * (1 - Math.exp(-g * 5)); dot(Math.cos(a) * d, 0.1 + 0.5 * hash(i + 0.3) * g * 2, Math.sin(a) * d * 0.6, 0.12, 0.7 * (1 - g / 0.7), hash(i + 0.6)); }
    if (o > 0 && o < 2.3) for (const [vx, vy, vz, life, c] of DROPS) { if (o > life) continue; const d = (1 - Math.exp(-o * 1.8)) / 1.8; dot(vx * d * 2.4, H + vy * d - 1.5 * o * o, vz * d * 1.6, 0.1 + 0.1 * c, (1 - o / life) * (0.6 + 0.4 * Math.sin(now * 26 + c * 40)), c * c); }
    if (o > 0.4) for (let i = 0; i < 60; i++) { const p = now * 0.6 + i * 0.618, n = Math.floor(p), a = hash(n + i) * 6.28, d = 0.7 + 0.95 * hash(n * 1.7 + i); const e = Math.sin((p - n) * Math.PI) ** 3 * r; dot(Math.cos(a) * d, prize.position.y + Math.sin(a) * d * 0.95, 0.5, 0.2 * e, 0.8 * e, hash(i)); }
    // warmth rising from the cup
    if (s.item === "cup" && o > 0.9) for (let i = 0; i < 70; i++) { const u = (hash(i) + now * 0.32) % 1, a = Math.sin(u * Math.PI) * 0.16 * r, w = i % 3; own.add(all.position.x + ((w - 1) * 0.2 + Math.sin(u * 6 + w * 2 + now) * 0.09) * z, all.position.y + (prize.position.y + 0.85 + u * 0.75) * z, -FAR + 0.3, 0.32 * z, a, a, a); }
    own.end();
    return true;
  }
  return { scene, camera, set, update };
}
