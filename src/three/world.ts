// The 3D projector's world: one night (scenery.ts) with a giant gold and glass dial on a frozen lake, that every
// phase is filmed in; going on to the next phase is the camera travelling to another part of it (places.ts). Screen3D.tsx tells it what the game shows (set); it runs its own clock and camera.
// Each table is one ball: it rests on the ice, lights when the table joins or answers, flies onto the dial when
// answering closes, and turns gold if it was the closest.
import * as THREE from "three";
import { bandColor } from "../../shared/color";
import { createBigTree } from "./bigtree";
import { type CastleState, createCastle } from "./castle";
import { type CeremonyState, createCeremony } from "./ceremony";
import { type GiftState, createGift } from "./gift";
import { createConcierge, createPlay, createSanta } from "./friends";
import { createCritters } from "./critters";
import { type DialKind, dressDial } from "./dials";
import { createNobodies } from "./tokens/buddy";
import { type Win, createOrnaments } from "./ornaments";
import { OUTSIDE, PATH, STAND, fromTree } from "./places";
import { ROOM_EXIT, ROOM_STAND, createRoom, exitBall, exitOpen, inRoom, roomExit } from "./room";
import { FOG, createFinish, createRenderer, lightScene } from "./look";
import { createScenery } from "./scenery";
import { createSpecks } from "./specks";
import { type Feel, MOOD_OF, type TokenPose, type TokenSet } from "./tokens";
import { SKINS, type Skin } from "./skins";
import { CALL, type Cut, CUTS, ENDING, FREE, LAST_CARD, GAPS, FLY, DOWN, LANDED, LAUNCH, ROUTINE, SKIM, endingStep, flyGap } from "./timing";

export type Shot = "lobby" | "flight" | "howto" | "kickoff" | "open" | "closed" | "reveal" | "free" | "scores" | "finale" | "castle";
export type Round3D = {
  key: string; // a new key lights the dial afresh
  left: string;
  right: string;
  marks: [number, string][]; // values written around the rim: [0–1 along the dial, text]
  band?: string[]; // a colour question's dial
  answers: [number, number][]; // [table index, 0–1 along the dial], once the round is closed
  target: number | null; // 0–1, once revealed
  targetText: string;
  best: number[]; // the closest tables' indexes
  exact: boolean; // ぴったり or EXCELLENT: gold falls
};
// あそびかた: what the example dial is doing. All of it optional; places are 0–1 along the dial.
export type Demo = {
  needle?: number;
  ball?: number; // 0–1: the first table's ball on its way to the needle
  target?: number; sweep?: number; label?: string; // the 正解: 0–1 of the light's run along the rim, then its words
  gap?: number; // 0–1 of the ズレ filled in, from the needle to the 正解
  small?: string; text?: string; hurry?: boolean; // in the dial's hollow
};
// how far behind the top each table is, without saying which: 0 is the top, 1 the last; and how it feels about it
export type Gaps3D = { live: boolean; list: { f: number; mood: "boast" | "listen" | "missed" | "gloom" }[]; band: number; ticks: [number, string][] };
export type WorldState = {
  grow: number; // the big tree: questions played / all of them
  wins: Win[]; // the closest tables of each question so far: what hangs on the tree
  questions: number; // how many there will be
  award: CastleState | null; // the 特別賞, at the castle
  gift: GiftState | null; // the 賞品 being shown, over whatever else is
  finale: Pick<CeremonyState, "ranks" | "shown" | "drumming" | "places"> | null;
  ending: { at: number } | null; // the names roll beside the tree since then (performance.now() ms)
  demo?: (() => Demo) | null;
  shot: Shot;
  names: number[]; // the number on each ball
  lit: boolean[];
  here: boolean[]; // the table's phone is connected
  round: Round3D | null;
  closedAt: number; // performance.now() times; -Infinity when it was over before the page opened
  revealAt: number;
  cut: Cut;
  secondsLeft: (() => number) | null; // the countdown in the dial's hollow
  gaps: Gaps3D | null; // 途中経過 without the names
  called: { n: number; name: string; at: number; stay: number; look: number } | null; // the lobby: this table has just sent its team name (timing.ts CALL)
  titles: string[]; // the lobby: each table's team name, "" until it has sent one
  last?: boolean; // the last question is on, whichever kind it is
  quiz: { key: string; phase: "open" | "closed" | "reveal"; right: number[] } | null; // a free question (shot "free"): the indexes of those who had it right, once revealed
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const SERIF = '"Shippori Mincho B1","Hiragino Mincho ProN",serif';

const CY = 1.75, RO = 10, RI = 4.9; // the dial: height of its centre, outer and inner radius
const ang = (f: number) => Math.PI * (1 - f);
const at = (f: number, r: number, z = 0) => V(Math.cos(ang(f)) * r, CY + Math.sin(ang(f)) * r, z);
const MAX_SPECKS = 10000;
export const FLIGHT = ROOM_EXIT + OUTSIDE; // seconds from the lobby to あそびかた

type Ball = {
  at: THREE.Vector3; r: number; glow: number; // where it was drawn last, its radius and its light
  feel: Feel; feltAt: number; moodAt: number; fly: number; speed: number;
  up: boolean; downAt: number; downFrom: THREE.Vector3; // on the dial in the last frame; when and from where it left it
  home: THREE.Vector3; size: number; tight: number; litAt: number; spin: number;
  f: number; p: THREE.Vector3; mid: THREE.Vector3; order: number; // on the dial, when on is true
  on: boolean;
};
type Key = { t: number; v: number[] };

export function createWorld(host: HTMLElement, onLost: () => void) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const R = (a: number, b: number) => a + (b - a) * rnd();

  const renderer = createRenderer(); // throws without WebGL
  host.prepend(renderer.domElement);
  const lost = (e: Event) => { e.preventDefault(); onLost(); };
  renderer.domElement.addEventListener("webglcontextlost", lost);
  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(FOG, 0.0095);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 400);

// the other designs: /screen3d?dial=b, c or old (dials.ts), &home=old, &light=old
const wish = new URLSearchParams(location.search), DIAL = wish.get("dial") ?? "a", KIND = DIAL === "old" ? null : ((/^[abc]$/.test(DIAL) ? DIAL : "a") as DialKind), SHOW = wish.get("light") !== "old";
const scenery = createScenery(scene, wish.get("home") !== "old"), room = createRoom(scene), tree = createBigTree(scene), ceremony = createCeremony(scene, tree), bot = createConcierge(scene), ornaments = createOrnaments(scene), castle = createCastle(scene); castle.notIn(scenery.lake);
const dims: [THREE.MeshBasicMaterial, THREE.Color][] = []; // [material, base colour] for things without lights, so the room can go dark
// ---- lights ----
const { hemi, moon } = lightScene(renderer, scene);
const warmL = new THREE.PointLight(0xffb45e, 0, 40, 1.6), warmR = warmL.clone();
warmL.position.set(-13, 4, 6); warmR.position.set(13, 4, 6);
const hit = new THREE.PointLight(0xffdf9a, 0, 60, 1.3);
const goldL = new THREE.PointLight(0xffc24d, 0, 14, 1.5);
scene.add(warmL, warmR, hit, goldL);

// ---- the dial ----
const gold = new THREE.MeshStandardMaterial({ color: 0xf2b84b, metalness: 1, roughness: 0.2, envMapIntensity: 1.25 });
const halfRing = (r1: number, r2: number) => { const s = new THREE.Shape(); s.absarc(0, 0, r2, 0, Math.PI, false); s.absarc(0, 0, r1, Math.PI, 0, true); s.closePath(); return s; };
const stand3 = new THREE.Group(); scene.add(stand3); // the dial with its base: it can sink into the lake (castle.ts)
const dial = new THREE.Group(); dial.position.y = CY; stand3.add(dial);
const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b2a66, metalness: 0.15, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.86, envMapIntensity: 0.7, emissive: 0x0a2c70, emissiveIntensity: 0.35 });
{
  const g = new THREE.ExtrudeGeometry(halfRing(RI, RO), { depth: 0.5, bevelEnabled: false, curveSegments: 120 }); g.translate(0, 0, -0.35);
  dial.add(new THREE.Mesh(g, glass));
}
const dressed = KIND ? dressDial(KIND, { dial, stand: stand3, gold, RI, RO }) : null;
if (!dressed) {
  for (const [r, w] of [[RO, 0.24], [RI, 0.17], [RO - 0.55, 0.04]]) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, w, 20, 180, Math.PI), gold); if (w < 0.1) m.position.z = 0.16; dial.add(m);
  }
  const tick = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.07), gold, 61);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  for (let i = 0; i <= 60; i++) {
    const a = ang(i / 60), big = i % 10 === 0, len = big ? 1.0 : i % 5 === 0 ? 0.6 : 0.32, r = RI + 0.25 + len / 2;
    tick.setMatrixAt(i, M.compose(V(Math.cos(a) * r, Math.sin(a) * r, 0.18), Q.setFromAxisAngle(V(0, 0, 1), a), V(len, big ? 0.09 : 0.045, 1)));
  }
  dial.add(tick);
  // the base it stands on
  const stone = new THREE.MeshStandardMaterial({ color: 0x0e2247, roughness: 0.35, metalness: 0.3 });
  const box = (w: number, h: number, d: number, y: number, mat: THREE.Material) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.y = y; stand3.add(m); };
  box(22.4, 1.35, 2, 0.75, stone); box(22.8, 0.14, 2.3, 1.48, gold); box(23.4, 0.22, 2.7, 0.11, gold);
  // snow that has settled on it and against it
  const heap = new THREE.MeshStandardMaterial({ color: 0xd8e8ff, roughness: 0.9, envMapIntensity: 0.2 }), ball = new THREE.SphereGeometry(1, 20, 12);
  for (const [x, y, z, w, h, d] of [[-11.1, 1.5, 0.1, 0.75, 0.3, 1], [11.1, 1.5, 0.1, 0.7, 0.27, 1], [-10.9, 0.1, 1.2, 1.9, 0.5, 0.9], [11.3, 0.1, 1.1, 2.2, 0.62, 1], [-12, 0.05, 0, 1.3, 0.75, 1.7], [12.1, 0.05, -0.2, 1.2, 0.6, 1.6], [0.5, 0.05, 1.5, 1.6, 0.2, 0.5]]) { const m = new THREE.Mesh(ball, heap); m.position.set(x, y, z); m.scale.set(w, h, d); stand3.add(m); }
}
// bulbs along the rim
const REST = 1.3; // a ball on the ice is a little larger than on the dial, to be read from the back of the room
const BULBS = 64;
const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshBasicMaterial({ fog: false }), BULBS);
{ const M = new THREE.Matrix4(); for (let i = 0; i < BULBS; i++) { const p = at((i + 0.5) / BULBS, dressed?.bulbAt[0] ?? RO + 0.34, dressed?.bulbAt[1] ?? 0.12); bulbs.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)); bulbs.setColorAt(i, new THREE.Color(1, 1, 1)); } }
stand3.add(bulbs);

// a colour question's band, on the face of the glass
const bandMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
const bandMesh = new THREE.Mesh(new THREE.BufferGeometry(), bandMat);
bandMesh.position.z = 0.17; bandMesh.visible = false; dial.add(bandMesh);
function setBand(band?: string[]) {
  bandMesh.visible = !!band;
  if (!band) return;
  const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), N = 160;
  for (let i = 0; i <= N; i++) {
    const a = ang(i / N); c.set(bandColor(band, (i / N) * 100));
    for (const r of [RI + 1.4, RO - 0.7]) { pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); col.push(c.r, c.g, c.b); }
    if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  }
  bandMesh.geometry.dispose(); const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  bandMesh.geometry = g;
}

// ---- text in the scene: a plane with a canvas on it, redrawn when its words change ----
const goldInk = (x: CanvasRenderingContext2D, y0: number, y1: number) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, "#fff3c9"); g.addColorStop(0.5, "#ffd26a"); g.addColorStop(1, "#e39a2c"); return g; };
// the largest size up to `size` at which the text fits the width
function fitFont(g: CanvasRenderingContext2D, txt: string, size: number, width: number, font = SERIF, weight = 800) {
  g.font = `${weight} ${size}px ${font}`;
  const w = g.measureText(txt).width;
  if (w > width) g.font = `${weight} ${(size * width) / w}px ${font}`;
}
class Sign {
  c = document.createElement("canvas"); g = this.c.getContext("2d")!; tex: THREE.CanvasTexture; mat: THREE.MeshBasicMaterial; mesh: THREE.Mesh; said = "";
  constructor(w: number, h: number, px: number) {
    this.c.width = w * px; this.c.height = h * px;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, fog: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mat); scene.add(this.mesh);
  }
  write(key: string, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void) {
    if (key === this.said) return;
    this.said = key; const { width: W, height: H } = this.c;
    this.g.clearRect(0, 0, W, H); this.g.textAlign = "center"; this.g.textBaseline = "middle"; draw(this.g, W, H); this.tex.needsUpdate = true;
  }
  gold(txt: string, size = 0.78) {
    this.write(txt, (g, W, H) => { fitFont(g, txt, H * size, W * 0.96); g.fillStyle = goldInk(g, H * 0.2, H * 0.8); g.fillText(txt, W / 2, H * 0.53); });
  }
  // the scale's numbers: pale with a dark edge, so they still read on a washed-out projector
  pale(txt: string, size = 0.78) {
    this.write(txt, (g, W, H) => { fitFont(g, txt, H * size, W * 0.92); g.lineJoin = "round"; g.lineWidth = H * 0.14; g.strokeStyle = "#03102e"; g.strokeText(txt, W / 2, H * 0.53); g.fillStyle = "#fff0c4"; g.fillText(txt, W / 2, H * 0.53); });
  }
}
const ends = [-6.6, 6.6].map((x) => { const s = new Sign(8.2, 1.3, 100); s.mesh.position.set(x, dressed?.endsY ?? 0.78, dressed ? 1.06 : 1.02); dims.push([s.mat, new THREE.Color(0.95, 0.95, 0.95)]); return s; });
const marks = Array.from({ length: 6 }, () => { const s = new Sign(3.4, 0.95, 90); s.mesh.visible = false; dims.push([s.mat, new THREE.Color(0.95, 0.95, 0.95)]); return s; });
const hollow = new Sign(9, 4.6, 150); // inside the arch: the countdown, then the 正解
// the lobby: a board with a team's name, which its friend stands on
const BOARD_W = 3, BOARD_H = 0.6, BOARD_Y = 0.13, BOARD_D = 4.4, board = new Sign(BOARD_W, BOARD_H, 360); board.mesh.visible = false; board.mesh.renderOrder = 4;
const BOARDS = [["#7a4322", "#5c2f16", "#43200e"], ["#23508f", "#143766", "#0b2247"], ["#c02a34", "#8f1620", "#600b13"], ["#27704a", "#164f31", "#0b341e"], ["#8a4a9e", "#5f2b74", "#3c174c"]]; // wood, and painted wood
function writeBoard(n: number, name: string, look: number) {
  const paint = BOARDS[look];
  board.write(`${n}|${name}|${look}`, (g, W, H) => {
    const e = H * 0.05, r = H * 0.2, w = W - e * 2, h = H - e * 2;
    const wood = g.createLinearGradient(0, 0, 0, H); wood.addColorStop(0, paint[0]); wood.addColorStop(0.5, paint[1]); wood.addColorStop(1, paint[2]);
    g.beginPath(); g.roundRect(e, e, w, h, r); g.fillStyle = wood; g.fill(); g.save(); g.clip(); g.strokeStyle = "#12060444"; g.lineWidth = H * 0.012;
    for (let i = 1; i < 9; i++) { g.beginPath(); for (let x = 0; x <= W; x += W / 24) g.lineTo(x, (i / 9) * H + Math.sin(x * 0.006 + i * 1.9) * H * 0.018); g.stroke(); } g.restore();
    g.strokeStyle = goldInk(g, 0, H); g.lineWidth = H * 0.055; g.beginPath(); g.roundRect(e, e, w, h, r); g.stroke();
    g.lineWidth = H * 0.012; g.beginPath(); g.roundRect(e * 2.3, e * 2.3, W - e * 4.6, H - e * 4.6, r * 0.75); g.stroke();
    g.fillStyle = "#ffe9bd"; g.font = `800 ${H * 0.15}px ${SERIF}`; if (name !== `テーブル${n}`) g.fillText(`テーブル${n}`, W / 2, H * 0.25);
    fitFont(g, name, H * 0.44, W * 0.88); g.fillStyle = goldInk(g, H * 0.35, H * 0.85); g.shadowColor = "#1c0a02"; g.shadowBlur = H * 0.05; g.fillText(name, W / 2, H * (name === `テーブル${n}` ? 0.52 : 0.61)); g.shadowBlur = 0;
  });
}
// and a place card with the name in front of each table's seat, from then on
const CARD_W = 0.43, CARD_H = 0.15, cards: { sign: Sign; since: number }[] = [];
function card(i: number, name: string, now: number, s: number, seat: THREE.Vector3) {
  while (cards.length <= i) { const sign = new Sign(CARD_W, CARD_H, 700); sign.mesh.visible = false; sign.mesh.renderOrder = 2; cards.push({ sign, since: -1 }); }
  const c = cards[i], m = c.sign.mesh; m.visible = !!name; if (!name) { c.since = -1; return; } if (c.since < 0) c.since = now;
  c.sign.write(name, (g, W, H) => {
    const e = H * 0.05; g.beginPath(); g.roundRect(e, e, W - e * 2, H - e * 2, H * 0.16); g.fillStyle = "#fff4d8"; g.fill(); g.strokeStyle = goldInk(g, 0, H); g.lineWidth = H * 0.08; g.stroke(); g.fillStyle = "#4a1c10";
    const all = [...name]; if (all.length <= 8) { fitFont(g, name, H * 0.5, W * 0.88); g.fillText(name, W / 2, H * 0.53); return; }
    const cut = Math.ceil(all.length / 2), two = [all.slice(0, cut).join("").trim(), all.slice(cut).join("").trim()];
    g.font = `800 ${H * 0.36}px ${SERIF}`; const w = Math.max(...two.map((x) => g.measureText(x).width)); g.font = `800 ${H * 0.36 * Math.min(1, (W * 0.88) / w)}px ${SERIF}`; two.forEach((x, k) => g.fillText(x, W / 2, H * (0.32 + 0.38 * k)));
  });
  const a = now - c.since, k = ss(0, 0.25, a) * (1 + 0.35 * Math.exp(-a * 5) * Math.sin(a * 18));
  m.position.copy(seat).applyMatrix4(camera.matrixWorldInverse); m.position.y -= R0 * s * 1.12; m.position.z += R0 * s * 1.5; m.position.applyMatrix4(camera.matrixWorld); m.quaternion.copy(camera.quaternion); m.scale.setScalar(Math.max(0.001, k * Math.min(1, s / 0.4)));
}
const answerSign = new Sign(5.4, 1.15, 100); // あそびかた: 正解 at the rim
answerSign.mesh.visible = false;
// あそびかた: the ズレ, a glowing slice between the answer and the 正解
const gapMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.42, 0.2), transparent: true, opacity: 0.72, depthWrite: false, fog: false }));
gapMesh.position.z = 0.24; gapMesh.visible = false; dial.add(gapMesh); let gapKey = "";
function drawGap(a: number, b: number) {
  const key = `${a.toFixed(3)}|${b.toFixed(3)}`; gapMesh.visible = b > a; if (key === gapKey || b <= a) return;
  gapKey = key; gapMesh.geometry.dispose(); gapMesh.geometry = new THREE.RingGeometry(RI + 0.2, RO - 0.25, 40, 1, ang(b), ang(a) - ang(b));
}
const veil = (g: CanvasRenderingContext2D, W: number, H: number) => {
  const bg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, H / 2); bg.addColorStop(0, "#03102ef5"); bg.addColorStop(0.6, "#03102ed0"); bg.addColorStop(1, "#03102e00");
  g.save(); g.translate(W / 2, H / 2); g.scale(W / H, 1); g.translate(-W / 2, -H / 2); g.fillStyle = bg; g.fillRect(0, 0, W, H); g.restore();
};
function writeHollow(d: Demo | null) {
  const r = st.round;
  if (d) {
    if (d.text) hollow.write(`d|${d.small}|${d.text}|${d.hurry}`, (g, W, H) => {
      veil(g, W, H); g.font = `800 ${H * 0.17}px ${SERIF}`; g.fillStyle = "#fff"; if (d.small) g.fillText(d.small, W / 2, H * 0.17);
      fitFont(g, d.text!, H * (d.text!.length < 3 ? 0.72 : 0.42), W * 0.9); g.fillStyle = d.hurry ? "#ff8d7a" : goldInk(g, H * 0.35, H * 0.95); g.fillText(d.text!, W / 2, H * 0.62);
    });
    return;
  }
  if (st.shot === "reveal" && r) {
    const hex = r.band ? /#[0-9A-F]{6}/i.exec(r.targetText)?.[0] : undefined;
    hollow.write(`a|${r.key}|${r.targetText}`, (g, W, H) => {
      veil(g, W, H); g.font = `800 ${H * 0.2}px ${SERIF}`; g.fillStyle = "#fff"; g.fillText("正解", W / 2, H * 0.2);
      fitFont(g, r.targetText, H * 0.52, W * (hex ? 0.62 : 0.9)); g.fillStyle = goldInk(g, H * 0.4, H * 0.9); g.fillText(r.targetText, W * (hex ? 0.6 : 0.5), H * 0.65);
      if (hex) { g.fillStyle = hex; g.strokeStyle = "#fff"; g.lineWidth = 6; g.beginPath(); g.arc(W * 0.16, H * 0.64, H * 0.17, 0, 7); g.fill(); g.stroke(); }
    });
  } else if (st.secondsLeft) {
    const s = Math.max(0, Math.ceil(st.secondsLeft()));
    hollow.write(`c|${s}`, (g, W, H) => {
      veil(g, W, H); g.font = `800 ${H * 0.17}px ${SERIF}`; g.fillStyle = "#fff"; g.fillText("残り時間", W / 2, H * 0.17);
      g.font = `800 ${H * 0.72}px ${SERIF}`; g.fillStyle = s <= 10 ? "#ff7259" : goldInk(g, H * 0.35, H * 0.95); g.fillText(String(s), W / 2, H * 0.62);
    });
  }
}

// the needle: a gold blade with a star at its tip
let needleMat!: THREE.MeshStandardMaterial;
const needle = new THREE.Group(); scene.add(needle);
{
  const s = new THREE.Shape(); s.moveTo(RI - 0.5, 0); s.lineTo(RI + 0.4, 0.17); s.lineTo(RO + 0.1, 0.035); s.lineTo(RO + 0.1, -0.035); s.lineTo(RI + 0.4, -0.17); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.05, bevelSegments: 2 });
  const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.26 : 0.62; st[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } st.closePath();
  const sg = new THREE.ExtrudeGeometry(st, { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.1, bevelSegments: 2 }); sg.translate(RO + 0.6, 0, 0);
  const hot = gold.clone(); hot.emissive.set(0xffa322); hot.emissiveIntensity = 0.5; needleMat = hot;
  if (dressed?.cool) hot.color.set(0xeaf6ff);
  needle.add(new THREE.Mesh(g, hot), ...(dressed ? dressed.tip(hot) : [new THREE.Mesh(sg, hot)])); needle.position.set(0, CY, 1.5);
}

// ---- the balls, one per table ----
const CALL_R = 0.25; // the radius of the one on the board in the lobby
const R0 = 0.46; // a ball's radius at scale 1
let balls: Ball[] = [];
let skin: Skin = "buddy", tokens: TokenSet | null = null, nobodies: TokenSet | null = null; // what draws them (skins.ts)
function dress(names: number[]) { nobodies?.dispose(); nobodies = createNobodies(scene, names.length); tokens?.dispose(); tokens = SKINS[skin](scene, names); warmed = -1; }
function makeBalls(names: number[]) {
  dress(names);
  const n = names.length, per = n <= 14 ? Math.max(1, n) : n <= 36 ? Math.ceil(n / 2) : Math.ceil(n / Math.ceil(n / 20));
  const size = n <= 26 ? 1 : Math.max(0.5, Math.sqrt(26 / n));
  balls = names.map((_, i) => {
    const row = Math.floor(i / per), inRow = Math.min(per, n - row * per), k = i - row * per - (inRow - 1) / 2, gap = Math.min(2.1, 25 / per);
    const home = V(k * gap, 0.44 * size * REST, 6.6 + row * (n > 36 ? 3.5 : 6) + Math.abs(k * gap) * -0.06);
    return { at: home.clone(), r: R0, glow: 0, feel: "sleep", feltAt: -99, moodAt: -99, fly: 0, speed: 0, up: false, downAt: -99, downFrom: home.clone(), home, size, tight: 1, litAt: -1, spin: R(0, 6), f: 0, p: home.clone(), mid: home.clone(), order: 0, on: false };
  });
}
// Where each answer sits: as near the rim and to its own place as it can without touching another. A crowd on the same
// answer spreads to both sides along the dial, a little smaller if that isn't enough; only when even that is full does one
// stand clear in front of the others. Two at the same depth must never overlap: they would cut into each other.
function placeAnswers(answers: [number, number][]) {
  for (const b of balls) b.on = false;
  const size = balls[0]?.size ?? 1, list = answers.filter(([i]) => balls[i]).sort((a, b) => a[1] - b[1]);
  const fill = (s: number) => {
    const rows = Array.from({ length: Math.floor(3.3 / (1.1 * s)) + 1 }, (_, i) => 8.75 - i * 1.1 * s), put: { a: number; p: THREE.Vector3 }[] = []; let far = 0;
    for (const [, f] of list) {
      let best: { a: number; p: THREE.Vector3 } | null = null, cost = 1e9, off = 0;
      for (let layer = 0; layer < 8 && !best; layer++) for (const [n, r] of rows.entries()) {
        const low = Math.asin((0.6 * s) / r); // their feet stay above the base
        for (let k = -20; k <= 20; k++) {
          const d = k * 0.16 * s, a = clamp(ang(f) - d / r, low, Math.PI - low), c = Math.abs(d) + n * 0.12 * s; if (c >= cost) continue;
          const q = V(Math.cos(a) * r, CY + Math.sin(a) * r, 0.75 + layer * s * 1.02);
          if (put.every((o) => Math.hypot(o.p.x - q.x, o.p.y - q.y) >= (Math.abs(o.p.z - q.z) < 0.1 ? 1.08 : 0.7) * s)) { best = { a, p: q }; cost = c; off = Math.abs(d); }
        }
      }
      best ??= { a: ang(f), p: at(f, rows[0], 0.75 + 8 * s) }; put.push(best); far = Math.max(far, off + (best.p.z > 0.8 ? 9 : 0));
    }
    return { put, far };
  };
  let tight = 1, { put, far } = fill(size);
  for (const t of [0.9, 0.8, 0.72]) { if (far <= 0.9) break; const next = fill(size * t); if (next.far < far) { tight = t; put = next.put; far = next.far; } }
  put.sort((x, y) => y.a - x.a); // whoever answered further left stands further left
  list.forEach(([i, f], k) => { const o = balls[i], p = put[k].p; o.on = true; o.f = f; o.tight = tight; o.p = p; o.mid = V(p.x * 0.4 + R(-10, 10), R(11, 19), R(13, 21)); });
  const seq = list.map(([i]) => i);
  for (let i = seq.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [seq[i], seq[j]] = [seq[j], seq[i]]; }
  seq.forEach((n, k) => (balls[n].order = k));
}
const bez = (b: Ball, u: number, o: THREE.Vector3) => { const a = (1 - u) ** 2, m = 2 * u * (1 - u), c = u * u; return o.set(a * b.home.x + m * b.mid.x + c * b.p.x, a * b.home.y + m * b.mid.y + c * b.p.y, a * b.home.z + m * b.mid.z + c * b.p.z); };

// ---- 途中経過: where the nameless ones stand. Left is the top; those with the same gap stand behind each other ----
const gapX = (f: number) => -10.6 + 21.2 * f;
type Slot = { x: number; z: number; land: number; mood: Feel; first: boolean };
let slots: Slot[] = [], gapsAt = -99, gapsOff = -99;
function line(g: Gaps3D): Slot[] {
  const n = g.list.length, r = n <= 26 ? 1 : Math.sqrt(26 / n), out: Slot[] = [], order = g.list.map((_, i) => i).sort((a, b) => g.list[a].f - g.list[b].f); // the top chooses first, and lands last
  order.forEach((i, k) => {
    let best = { x: gapX(g.list[i].f), z: 12, cost: 1e9 };
    for (let row = 0; row < 5; row++) for (let d = -8; d <= 8; d++) { // as near its place as there is room
      const x = gapX(g.list[i].f) + d * 0.3, z = 12.4 - row * 1.9 * r, cost = Math.abs(d) * 0.55 + row;
      if (cost < best.cost && x >= gapX(0) - 0.01 && out.every((o) => Math.hypot((o.x - x) / 1.4, (o.z - z) / 1.7) >= r * 0.99)) best = { x, z, cost };
    }
    out.push({ x: best.x, z: best.z, land: GAPS.drop + (n > 1 ? (1 - k / (n - 1)) * GAPS.over : 0) + GAPS.fall, mood: g.list[i].mood, first: g.list[i].f === 0 });
  });
  return out;
}
const gapSigns = Array.from({ length: 8 }, () => { const s = new Sign(3, 0.95, 90); s.mesh.position.set(0, 0.55, 14.9); s.mesh.visible = false; return s; });
// the line they stand on, and the light over those near the top
const gapFloor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { grow: { value: 0 }, band: { value: 0 }, to: { value: 0 } },
  vertexShader: "varying vec2 p;void main(){p=(modelMatrix*vec4(position,1.)).xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader: `uniform float grow,band,to;varying vec2 p;void main(){float w=fwidth(p.x)+.02,x=p.x+11.6;
    float line=smoothstep(.13,.05,abs(p.y-13.9))*step(x,23.2*grow)*step(0.,x);
    float in1=smoothstep(-.9,-.7,p.x+10.6)*(1.-smoothstep(to-.1,to+.1,p.x));
    float edge=smoothstep(.16,.04,abs(p.x-to))+smoothstep(.16,.04,abs(p.x+11.4));
    float on=band*smoothstep(3.2,5.,p.y)*step(p.y,13.9);
    gl_FragColor=vec4(vec3(.75,.9,1.2)*line+vec3(1.,.68,.2)*(in1*.1+edge*.45*step(-11.56,p.x)*step(p.x,to+.16))*on,1.);}`,
}));
gapFloor.scale.set(30, 1, 13); gapFloor.position.set(0, 0.06, 9.5); gapFloor.renderOrder = 2; gapFloor.visible = false; scene.add(gapFloor);

// ---- the pillar of light ----
const hitP = at(0.5, RO + 0.1, 0.4);
const beamMat = (pow: number, k: number) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { a: { value: 0 }, t: { value: 0 }, k: { value: k }, p: { value: pow } },
  vertexShader: "varying vec2 q;varying vec3 n,e;void main(){q=uv;vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-m.xyz);gl_Position=projectionMatrix*m;}",
  fragmentShader: `uniform float a,t,k,p;varying vec2 q;varying vec3 n,e;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),p);
    float s=.8+.2*sin(q.x*50.+t*1.5)*sin(q.y*18.-t*5.);gl_FragColor=vec4(vec3(1.,.83,.48)*k*f*s*a*(1.-q.y*.75),1.);}`,
});
const pillars = [[0.26, 2.2, 3.2], [1.3, 2.6, 0.3]].map(([r, p, k]) => { const g = new THREE.CylinderGeometry(r * 1.5, r, 60, 40, 1, true); g.translate(0, 30, 0); const m = new THREE.Mesh(g, beamMat(p, k)); m.position.copy(hitP); scene.add(m); return m; });
const ring = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { r: { value: 0 }, a: { value: 0 } },
  vertexShader: "varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader: "uniform float r,a;varying vec2 p;void main(){float d=length(p)-r;gl_FragColor=vec4(vec3(1.,.78,.4)*a*(exp(-d*d*1.2)+.35*exp(-max(0.,-d)*.35)*step(d,0.)),1.);}",
}));
ring.rotation.x = -Math.PI / 2; scene.add(ring);

// ---- light specks: snow, trails, sparks. Refilled every frame from t alone, so the show can be scrubbed ----
const specks = createSpecks(scene, MAX_SPECKS), speck = specks.add;
const play = createPlay(scene, specks), santa = createSanta(scene, specks), critters = createCritters(scene, specks);
const flakes = Array.from({ length: 1300 }, () => [R(-34, 34), R(0, 24), R(-22, 26), R(0.5, 1.2), R(0, 6), R(0.05, 0.13)]);
const sparks = Array.from({ length: 900 }, () => { const a = R(0, 6.283), u = R(-0.35, 1), k = R(2, 15), c = Math.sqrt(1 - u * u); return [Math.cos(a) * c * k, u * k + 2, Math.sin(a) * c * k * 0.8, R(1.2, 3.6), R(0.08, 0.26), rnd()]; });
const dust = Array.from({ length: 700 }, () => { const a = R(0, 6.283); return [Math.cos(a), Math.sin(a), R(8, 24), R(0.5, 4), R(0.2, 0.7)]; });

// ---- what the game shows ----
let st: WorldState = { shot: "lobby", grow: 0, wins: [], questions: 1, award: null, gift: null, ending: null, finale: null, names: [], lit: [], here: [], round: null, closedAt: -Infinity, revealAt: -Infinity, cut: "short", secondsLeft: null, gaps: null, quiz: null, called: null, titles: [] };
let roundKey = "", answersKey = "", namesKey = "", openAt = -99, shotAt = -99;
let revealKeys: Key[] = [];
const from = [...ROOM_STAND], cam = [...from];
let glide = 2.4; // seconds the camera takes to its next place
// where the balls wait: on the table in the cabin, on the lake, or hung on the big tree
type Base = "room" | "lake" | "tree";
const baseOf = (s: Shot): Base => (s === "lobby" ? "room" : s === "finale" || s === "castle" ? "tree" : "lake");
let base: Base = "room", left: Base = "room", movedAt = -99, moveTime = 2.6, first = true; // since when, and from where
// heaps of snow for a free question's wrong answers: a lumpy dome each
const HEAPS = 64, heapM = new THREE.Matrix4(); let heapsMoved = false;
const heaps = (() => {
  const g = new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.07 * Math.sin(x * 5 + 1) * Math.sin(z * 6) + 0.05 * Math.sin(y * 9 + x * 4); p.setXYZ(i, x * f, y * f, z * f); }
  g.computeVertexNormals();
  const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xeaf3ff, roughness: 0.9, emissive: 0x2a4a80, emissiveIntensity: 0.25 }), HEAPS); m.frustumCulled = false; scene.add(m);
  for (let i = 0; i < HEAPS; i++) m.setMatrixAt(i, heapM.makeScale(0.0001, 0.0001, 0.0001)); return m;
})();
let warmed = 0; // how many things warmUp has seen
let grown = -1, growFrom = 0, growAt = -99; // the big tree's growth, eased
let actKey = "", act: CeremonyState | null = null, showAt: number | null = null; // showAt: since when the 表彰式 is on
const clock = () => performance.now() / 1000;

function writeRound(r: Round3D) {
  ends[0].pale(r.left); ends[1].pale(r.right);
  marks.forEach((s, i) => { const m = r.marks[i]; s.mesh.visible = !!m; if (m) { s.pale(m[1], 0.74); s.mesh.scale.setScalar(1.2); s.mesh.position.copy(at(m[0], RO + (dressed ? 1.75 : 1.6), dressed ? 0.9 : 0)); } });
}
function set(next: WorldState) {
  const now = clock(), was = st; st = next;
  const nk = next.names.join();
  if (nk !== namesKey) { namesKey = nk; makeBalls(next.names); answersKey = ""; }
  next.lit.forEach((on, i) => { const b = balls[i]; if (on && b.litAt < 0) b.litAt = now; else if (!on) b.litAt = -1; });
  const r = next.round;
  if (r) {
    if (r.key !== roundKey) { roundKey = r.key; openAt = now; writeRound(r); setBand(r.band); }
    const ak = `${r.key}|${r.answers.join(";")}`;
    if (ak !== answersKey) { answersKey = ak; placeAnswers(r.answers); }
    if (r.target !== null) hitP.copy(at(r.target, RO + 0.1, 0.4));
  }
  if (next.quiz && next.quiz.key !== was.quiz?.key) openAt = now;
  if (next.gaps && !was.gaps) { gapsAt = next.gaps.live ? now : now - 1000; slots = line(next.gaps); gapSigns.forEach((s, i) => { const t = next.gaps!.ticks[i]; s.mesh.visible = !!t; if (t) { s.pale(t[1], 0.8); s.mesh.position.x = gapX(t[0]); } }); }
  if (!next.gaps && was.gaps) gapsOff = now;
  if (next.grow !== grown) { growFrom = grown < 0 ? next.grow : treeAt(now); growAt = now; grown = next.grow; }
  const f = next.finale, fk = f ? `${f.shown}|${f.drumming}` : "";
  if (fk !== actKey) {
    act = f && { ...f, tables: next.names, since: now, live: actKey !== "" };
    actKey = fk; ceremony.set(act);
  }
  if (!next.ending) endFrom = null;
  const onShow = next.shot === "finale" || next.shot === "castle";
  if (!onShow) showAt = null; else if (showAt === null) showAt = first ? now - 1000 : now;
  castle.set(next.shot === "castle" ? next.award : null, now, !first, lit, cam, balls); gift.set(next.gift, now, !first);
  // a new ornament sets off from the ball of the table it is for
  ornaments.set(next.wins, next.questions, now, first ? null : (ns) => { const o = balls[next.names.indexOf(ns[0])]; return o?.on ? o.p : o && next.quiz ? o.at : V(0, CY + 6, 2); });
  if (first) { first = false; base = left = baseOf(next.shot); was.shot = next.shot; if (next.shot === "reveal") revealKeys = keysForReveal(); } // opened mid-game: already there
  else if (next.shot !== was.shot || next.revealAt !== was.revealAt) {
    if (next.shot === "reveal") revealKeys = keysForReveal(); // before anything asks where the camera goes
    if (next.shot !== was.shot) {
      shotAt = now; from.splice(0, 6, ...cam);
      const to = shotAim(now); glide = clamp(1.6 + Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / 16, 2.2, 4);
      const b = baseOf(next.shot); if (b !== base) { left = base; base = b; movedAt = now; moveTime = next.shot === "flight" ? FLIGHT : 2.6; }
      if (next.shot === "castle" || was.shot === "castle") { shotAt = movedAt = -99; left = base; } // castle.ts flies there itself, starting from here, without a cut; only back is one, behind a cloud
      if (next.shot === "lobby" || (was.shot === "lobby" && next.shot !== "flight")) { shotAt = movedAt = -99; left = base; } // through the cabin's wall: cut, don't glide
    }
  }
}

const treeAt = (now: number) => mix(growFrom, grown, ss(0, 2.4, now - growAt));

// ---- camera: where each shot stands; a change of shot glides from wherever the camera is ----
const WIDE = STAND.wide;
const k = (t: number, ...v: number[]): Key => ({ t, v });
const SKIM_KEYS = [
  k(LAUNCH + 1.2, ...WIDE), k(SKIM, 0, 5, 27, 0, 6, 0), k(SKIM + 1.4, -13.5, 3.2, 8.5, -8.2, 5, 0.6), k(SKIM + 2.2, -8.4, 9.2, 6.4, -3.4, 9, 0.6),
  k(SKIM + 3, 1, 12, 6.2, 4, 8.6, 0.6), k(SKIM + 3.8, 9.5, 8.6, 8, 7.5, 5.2, 0.5), k(SKIM + 5.6, 0, 3.4, 24, 0, 5.8, 0),
];
const CLOSED_KEYS = [k(LAUNCH + 1.2, ...WIDE), k(LANDED + 2, 0, 3.4, 24, 0, 5.8, 0)];
const FREE_KEYS = [k(0, ...WIDE), k(1.7, 0, 4.5, 32, 0, 4.7, 0), k(FREE.back, 0, 4.3, 31.4, 0, 4.6, 0), k(FREE.back + 1.6, ...WIDE)];
function keysForReveal(): Key[] {
  const T = CUTS[st.cut], w = st.round?.best.map((i) => balls[i]).filter((b) => b?.on) ?? [];
  const out = [k(0, 0, 3.4, 24, 0, 5.8, 0), k(T.needle, 0, 3.2, 24, 0, 6, 0), k(T.dark, 0, 1.6, 21, 0, 6.6, 0), k(T.boom - 0.02, 0, 1.3, 19, hitP.x * 0.4, 7.2, 0), k(T.boom + 0.8, 0, 3.6, 28, 0, 6.4, 0)];
  if (w.length > 0 && w.length <= 3) {
    // go and look at the closest table's ball
    const p = w[0].p;
    out.push(k(T.win - 0.5, 0.3, 3.8, 27.5, 0, 6.3, 0), k(T.win + 0.55, p.x * 0.75 - 1.2, Math.max(1.4, p.y - 0.8), 11.4, p.x * 0.9, p.y - 0.5, 0.5), k(T.win + ROUTINE.spin + 1.2, p.x * 0.8 + 0.6, Math.max(1.4, p.y - 0.9), 9.6, p.x * 0.95, p.y - 0.55, 0.5), k(T.back - 0.3, p.x * 0.75 - 0.4, Math.max(1.4, p.y - 0.7), 10.6, p.x * 0.9, p.y - 0.5, 0.5));
  }
  out.push(k(T.back + 1.2, ...WIDE));
  return out;
}
function along(keys: Key[], t: number): number[] {
  let i = 0; while (i < keys.length - 2 && keys[i + 1].t <= t) i++;
  const a = keys[i], b = keys[i + 1], h = b.t - a.t, u = clamp((t - a.t) / h), u2 = u * u, u3 = u2 * u;
  const slope = (n: number, j: number) => { const p = keys[n - 1], q = keys[n + 1], m = keys[n]; if (!p || !q) return 0; const s1 = (m.v[j] - p.v[j]) / (m.t - p.t), s2 = (q.v[j] - m.v[j]) / (q.t - m.t); return s1 * s2 <= 0 ? 0 : (2 * s1 * s2) / (s1 + s2); };
  return a.v.map((_, j) => (2 * u3 - 3 * u2 + 1) * a.v[j] + (u3 - 2 * u2 + u) * h * slope(i, j) + (3 * u2 - 2 * u3) * b.v[j] + (u3 - u2) * h * slope(i + 1, j));
}
// The opening flight: out through the cabin's door, round through the trees behind the balls, out over the lake.
const wayAt = (t: number) => { const x = clamp(t / OUTSIDE); return 1.08 * x + 0.84 * x * x - 0.92 * x ** 3; }; // 0–1 of the way along PATH, setting off at the speed of the exit
const pathP = V(0, 0, 0), pathQ = V(0, 0, 0);
function flightAim(all: number): number[] {
  if (all < ROOM_EXIT) return roomExit(all);
  const t = all - ROOM_EXIT, u = wayAt(t), a = ss(0, 1.5, t), z = ss(OUTSIDE - 3.4, OUTSIDE - 0.2, t);
  PATH.getPointAt(u, pathP); PATH.getPointAt(Math.min(1, u + 0.11), pathQ);
  const c = roomExit(ROOM_EXIT), h = STAND.howto, d = (j: number) => c[j + 3] + pathP.getComponent(j) - c[j]; // looking on the way the exit did, at first
  return [pathP.x, pathP.y, pathP.z, mix(mix(d(0), pathQ.x, a), h[3], z), mix(mix(d(1), pathQ.y + 0.5, a), h[4], z), mix(mix(d(2), pathQ.z, a), h[5], z)];
}
// The ending: the tree and the podium stand on the left of the names, the camera rises a little, then comes to the middle.
const byTree = (s: number, y: number, d: number, ls: number, ly: number, ld: number) => { const a = fromTree(d, s), b = fromTree(ld, ls); return [a[0], y, a[1], b[0], ly, b[1]]; };
const LAST = byTree(-5, 4.2, 33, 0, 8.6, 0);
let endFrom: number[] | null = null;
function endingAim(now: number, before: number[]): number[] {
  const t = now - st.ending!.at / 1000, over = ENDING.head + balls.length * endingStep(balls.length);
  endFrom ??= [...before];
  const sway = Math.sin(now * 0.16), last = LAST.map((v, j) => v + (j === 0 ? sway * 1.5 : 0)), mixed = (a: number[], b: number[], u: number) => a.map((v, j) => mix(v, b[j], u));
  const u = ss(0, over, t), roll = byTree(7.4 + sway * 0.6, mix(2.8, 6.5, u), mix(35, 32.5, u), 7.6, mix(6.4, 7.8, u), 0);
  return mixed(mixed(endFrom, roll, ss(0, ENDING.head, t)), last, ss(over - 1, over + 4, t));
}
function shotAim(now: number): number[] {
  const sway = Math.sin(now * 0.16), rest = (v: number[], x: number, y = 0) => [v[0] + sway * x, v[1] + y * Math.sin(now * 0.11), v[2], v[3], v[4], v[5]];
  switch (st.shot) {
    case "lobby": return rest(ROOM_STAND, 0.25, 0.05);
    case "finale": { const c = ceremony.aim(now); return st.ending ? endingAim(now, c) : c; }
    case "castle": return castle.aim(now);
    case "flight": return flightAim(now - shotAt);
    case "howto": return rest(STAND.howto, 0.5);
    case "free": return st.quiz?.phase === "reveal" ? along(FREE_KEYS, now - st.revealAt / 1000) : rest(WIDE, 0.9);
    case "scores": return st.gaps ? rest(STAND.gaps, 0.4) : rest(STAND.sky, 3);
    case "kickoff": return [0, 2.2, 21 - ss(0, 3, now - shotAt) * 3, 0, 6.2, 0];
    case "open": return rest(WIDE, 0.9);
    case "closed": return along(st.cut === "full" ? SKIM_KEYS : CLOSED_KEYS, now - st.closedAt / 1000);
    case "reveal": return along(revealKeys, now - st.revealAt / 1000);
  }
}
// Where a ball waits, or is on its way to; returns its scale.
function spot(b: Base, o: Ball, i: number, out: THREE.Vector3): number {
  if (b === "room") return room.seat(i, balls.length, out);
  if (b === "tree") return tree.hook(i, balls.length, out);
  out.copy(o.home); return o.size * REST;
}
function stand(o: Ball, i: number, now: number, out: THREE.Vector3): number {
  const t = now - movedAt, late = (i % 9) * 0.05;
  if (t > moveTime + 0.6 || left === base) return spot(base, o, i, out);
  if (moveTime !== FLIGHT) {
    const u = ss(0, 1, (t - late) / moveTime), s0 = spot(left, o, i, tmp2), s1 = spot(base, o, i, out);
    out.lerpVectors(tmp2, out, u); out.y += Math.sin(u * Math.PI) * (5 + (i % 5) * 0.7); return mix(s0, s1, u);
  }
  const n = balls.length;
  if (t < ROOM_EXIT) return exitBall(i, n, t, out);
  // leading the camera through the trees, in a loose swarm
  const f = t - ROOM_EXIT, lead = 0.075 + (i % 8) * 0.013, a = i * 2.4 + f * 1.1, r = 0.5 + ((i * 7) % 10) * 0.13, small = 0.62;
  PATH.getPointAt(Math.min(1, wayAt(f + 0.3) + lead), out);
  out.x += Math.cos(a) * r * 1.5; out.y += 0.1 + Math.sin(a) * r * 0.75; out.z += Math.sin(a * 0.7 + i) * r * 1.4;
  if (f < 1.4) { // from where the exit left it, still going at that speed
    exitBall(i, n, ROOM_EXIT - 0.05, tmp3); exitBall(i, n, ROOM_EXIT, tmp2); tmp2.addScaledVector(tmp3.sub(tmp2), -f * 20); out.lerpVectors(tmp2, out, ss(0, 1.4, f));
  }
  const land = ss(OUTSIDE - 3.2 + late, OUTSIDE - 0.7 + late, f), y = out.y;
  out.lerp(o.home, land).setY(mix(y, o.home.y, land) + Math.sin(land * Math.PI) * 2.2);
  return mix(small, o.size * REST, land);
}
const tmp3 = V(0, 0, 0);
const tmp2 = V(0, 0, 0);
const look = V(0, 0, 0);
function placeCamera(now: number) {
  const aim = shotAim(now), blend = st.shot === "reveal" ? 0.8 : st.shot === "closed" ? 1 : st.shot === "flight" ? 0.3 : glide, u = ss(0, blend, now - shotAt);
  for (let j = 0; j < 6; j++) cam[j] = mix(from[j], aim[j], u);
  const d = st.shot === "reveal" ? now - st.revealAt / 1000 - CUTS[st.cut].boom : -1, sh = d > 0 && d < 3 ? 0.55 * Math.exp(-d * 3.5) : 0;
  camera.position.set(cam[0] + sh * Math.sin(d * 71), cam[1] + sh * Math.sin(d * 83 + 1), cam[2]);
  look.set(cam[3] + sh * Math.sin(d * 67 + 2), cam[4], cam[5]); camera.lookAt(look);
  // the flight to the castle widens and tilts the lens, and the far place needs a longer sight
  const l = st.shot === "castle" ? castle.lens : LENS; camera.rotateZ(l.roll);
  if (l.wide !== lensNow.wide || l.far !== lensNow.far) { lensNow = { ...l }; focus(); }
}

// Every point light costs time on every pixel, lit or not, and a change in how many there are makes the graphics card
// prepare everything anew. So always exactly this many are on: the ones that matter most from where the camera is.
const LAMPS = 8;
const lamps: THREE.PointLight[] = []; scene.traverse((o) => { if (o instanceof THREE.PointLight) lamps.push(o); });
const lampAt = V(0, 0, 0), weight = new Map<THREE.PointLight, number>();
// a lamp in something hidden gives no light and does not count
const hidden = (l: THREE.Object3D) => { for (let o = l.parent; o; o = o.parent) if (!o.visible) return true; return false; };
function pickLights() {
  for (const l of lamps) weight.set(l, hidden(l) ? -1 : l.intensity / (120 + l.getWorldPosition(lampAt).distanceToSquared(camera.position)));
  lamps.sort((a, b) => weight.get(b)! - weight.get(a)!).forEach((l, i) => (l.visible = i < LAMPS));
}

// ---- 途中経過, one frame of it ----
const nobody = {} as TokenPose;
function snowBurst(x: number, y: number, z: number, age: number, big: number, n: number) {
  if (age < 0 || age > 0.8) return;
  for (let j = 0; j < n; j++) { const a = j * 2.4, d = big * (0.4 + 0.6 * ((j * 0.37) % 1)) * (1 - Math.exp(-age * 6)), f = (1 - age / 0.8) * lit * 0.8; speck(x + Math.cos(a) * d, Math.max(0.1, y + Math.abs(Math.sin(a * 1.7)) * d * 0.8 - age * age), z + Math.sin(a) * d * 0.4 + 0.5, 0.4, 0.8 * f, 0.95 * f, 1.15 * f); }
}
function showGaps(now: number, t: number, back: number) {
  const g = st.gaps, shown = !!g || back < 0.4; gapFloor.visible = shown;
  if (!g) for (const s of gapSigns) s.mesh.visible = false;
  if (g && t < 1.2) for (const o of balls) snowBurst(o.at.x, o.at.y - 0.3, o.at.z, t - 0.3, 1.3, 16);
  if (!g && back < 1) for (const o of balls) snowBurst(o.at.x, 0.2, o.at.z, back - 0.2, 1.2, 12);
  if (!shown) return;
  const u = gapFloor.material.uniforms, off = g ? 1 : 1 - ss(0, 0.3, back); if (g) u.to.value = gapX(g.band) + 0.75;
  u.grow.value = g ? ss(0.4, 1.1, t) * off : off; u.band.value = (g ? ss(GAPS.feel, GAPS.feel + 0.4, t) * (1 + 2.5 * Math.exp(-Math.max(0, t - GAPS.feel) * 2.5)) : 1) * off * (0.85 + 0.15 * Math.sin(now * 2));
  for (const s of gapSigns) s.mat.opacity = ss(0.8, 1.3, t);
  const size = R0 * REST * (balls[0]?.size ?? 1);
  slots.forEach((o, i) => {
    const d = g ? t - o.land : 9, fell = clamp(1 + d / GAPS.fall); if (fell <= 0) return;
    const felt = g ? t - GAPS.feel - (i % 7) * 0.05 : 99, on = felt >= 0, feel: Feel = on ? o.mood : d < 0 ? "whee" : "listen", y = size * 0.96 + (1 - fell * fell) * 13, squash = d > 0 && d < 0.6 ? 1 - 0.25 * Math.exp(-d * 8) * Math.cos(d * 22) : 1;
    const gilt = o.first && on ? ss(0, 0.5, felt) : 0, glow = !on ? 0.55 : o.mood === "boast" ? 0.62 + 1.2 * Math.exp(-felt * 3) : o.mood === "gloom" ? mix(0.55, 0.2, ss(0, 0.8, felt)) : 0.45;
    Object.assign(nobody, { x: o.x, y: y * squash, z: o.z + gilt * 0.3, r: size * off * (1 + 0.25 * gilt), glow, gilt, dull: 0, lit, fade: 1, mood: MOOD_OF[feel], since: on ? felt : 9, feel, felt: on ? felt : Math.max(0, d), near: 0, fly: 0, crown: false });
    nobodies!.put(i, nobody); snowBurst(o.x, 0.1, o.z, d, 1.1, 12);
    if (gilt) for (let n = 0; n < 40; n++) { const a = n * 2.4 + now * 0.9, e = size * (1.6 + (n % 7) * 0.16), tw = (0.5 + 0.5 * Math.sin(now * 7 + n * 3.1)) * gilt; speck(o.x + Math.cos(a) * e, y + Math.sin(a) * e + 0.2, o.z + 0.4, 0.1 + 0.12 * tw, 2 * tw, 1.25 * tw, 0.35 * tw); }
  });
}

// ---- the reveal's lighting (as before with ?light=old): the engraving lights up where the needle passes, while the face glows and
// beats faster and faster; at the answer a wave of gold runs out over the ice, the snow and the forest, and a glow stays ----
const T3 = dressed?.tint ?? [1, 1, 1];
function showLight(now: number, v: number, b: number, on: boolean, revealing: boolean) {
  const T = CUTS[st.cut]; let power = 0;
  if (SHOW && revealing && !on) {
    const u = ss(0, T.needle + 0.5, v), left = Math.max(0.05, -b), beat = Math.pow(0.5 + 0.5 * Math.sin(9 * Math.log(1 + 6 / left) * 1.6), 3); // the beats crowd together towards the answer
    power = u * (v > T.dark ? 0.05 + 0.2 * beat : 0.22 + 0.12 * beat);
  } else if (SHOW && on) power = 0.3 * ss(0, 0.4, b) * Math.exp(-b * 1.1) + 0.1;
  dressed?.update(now, lit, power, needleAt(v), SHOW && revealing && !on ? ss(T.needle, T.needle + 0.4, v) * (v > T.dark ? 0.35 : 1) : 0, gild); if (!dressed && SHOW) glass.emissiveIntensity += power * 1.6;
  const w = scenery.wave; if (SHOW && on) w.set(80 * (1 - Math.exp(-b * 0.5)), 2.2 * ss(0.1, 0.5, b) * Math.exp(-b * 0.4), 0.12 + 0.75 * ss(0, 0.6, b) * Math.exp(-b * 0.28)); else w.set(0, 0, 0);
  if (SHOW && on && b < 4.5) for (let n = 0; n < 420; n++) { // glitter thrown up along the wave's front
    const a = n * 2.39996, r = w.x * (0.86 + 0.14 * ((n * 0.618) % 1)), x = Math.cos(a) * r, z = 1 + Math.sin(a) * r * 0.62, tw = 0.35 + 0.65 * Math.abs(Math.sin(now * 9 + n * 2.7)), f = ss(0.15, 0.6, b) * Math.exp(-b * 0.6) * tw;
    speck(x, 0.25 + ((n * 0.37) % 1) * (1 + b * 1.3), z, 0.34 + 0.2 * tw, 2 * f, 1.25 * f, 0.4 * f);
  }
}

// ---- one frame ----
const needleAt = (t: number) => { const T = CUTS[st.cut], u = clamp((t - T.needle) / (T.dark - T.needle)); return 0.5 - 0.47 * Math.cos(u * Math.PI * (st.cut === "full" ? 3.2 : 2.35)); };
const pose = {} as TokenPose; // filled anew for every ball
const tmp = V(0, 0, 0), C = new THREE.Color();
let lit = 0.5;
let dusk = -1, aurora = 0, gild = 0; // how much evening is left, the great aurora, and how far along the dial the gold has come
const EVE_SKY = new THREE.Color(0xb79ae6), EVE_SNOW = new THREE.Color(0x5b4680), EVE_MOON = new THREE.Color(0xffd3c0), EVE_FOG = new THREE.Color(0x46305f), AURORA = new THREE.Color(0x6fe0c0);
const NIGHT_SKY = hemi.color.clone(), NIGHT_SNOW = hemi.groundColor.clone(), NIGHT_MOON = moon.color.clone(), NIGHT_FOG = new THREE.Color(FOG);
function show(now: number, dt: number) {
  const T = CUTS[st.cut], r = st.round, revealing = st.shot === "reveal" && r?.target != null;
  const inRound = st.shot === "closed" || revealing;
  const c = inRound ? now - st.closedAt / 1000 : -1; // since answering closed
  const v = revealing ? now - st.revealAt / 1000 : -1; // since 正解発表
  const b = v - T.boom, on = revealing && b >= 0, target = r?.target ?? 0.5;
  const dark = revealing && !on ? ss(T.dark - 0.05, T.dark + 0.25, v) : 0;

  const d = st.shot === "howto" ? st.demo?.() ?? null : null;

  const inside = st.shot === "lobby" || (st.shot === "flight" && now - shotAt < ROOM_EXIT), out = st.shot === "flight" ? now - shotAt : 99;
  const magic = st.shot === "castle", stage = st.shot === "finale" ? ceremony.room(now) : magic ? castle.room(now) : null;

  // a free question: seconds since 正解発表, and since the answer came up
  const quiz = st.shot === "free" ? st.quiz : null, quizV = quiz?.phase === "reveal" ? now - st.revealAt / 1000 : -1, quizzed = quizV - FREE.done;

  // how lit the place is: full, half once closed, nearly none just before the answer, then warm
  const want = on ? mix(0.3, 0.6, ss(0, 1.2, b)) : inRound ? mix(0.42, 0.035, dark) : quizzed > 0 ? 0.95 : quiz && quiz.phase !== "open" ? mix(0.5, 0.16, ss(0, 1.2, quizV)) : st.shot === "scores" && !st.gaps ? 0.7 : 0.95;
  lit += (want - lit) * (1 - Math.exp(-dt * (inRound ? 9 : 2.2)));
  if (stage) lit = magic ? stage.lit : mix(lit, stage.lit, ss(0, 1.5, now - shotAt)); // the show keeps its own time
  // the evening goes with the questions: a violet dusk at the first, deep night well before the last, and always night for the show
  const eve = stage ? 0 : clamp(1 - Math.max(0, treeAt(now)) * 1.6), go = 1 - Math.exp(-dt * 0.6);
  if (dusk < 0 || magic) dusk = eve; dusk += (eve - dusk) * go;
  if (magic) aurora = 0; else aurora += ((st.last ? 1 : 0) - aurora) * go;
  if (dusk < 0.002) dusk = 0; if (aurora < 0.002) aurora = 0;
  gild = clamp(gild + dt * (st.last && r && now - openAt > 0.5 ? 0.6 : st.last && r ? 0 : -0.9));
  hemi.color.copy(NIGHT_SKY).lerp(EVE_SKY, dusk).lerp(AURORA, aurora * 0.35); hemi.groundColor.copy(NIGHT_SNOW).lerp(EVE_SNOW, dusk); moon.color.copy(NIGHT_MOON).lerp(EVE_MOON, dusk);
  hemi.intensity = lit; moon.intensity = 1.6 * lit; scene.environmentIntensity = 0.12 + 0.88 * lit;
  glass.emissiveIntensity = 0.4 * lit; glass.clearcoat = st.shot === "kickoff" ? 0.05 : 1; glass.roughness = st.shot === "kickoff" ? 0.6 : 0.16; // no window-like shine behind ここから本番！
  const far = castle.away(now); fog.density = mix(0.0095, 0.0012, far); scenery.leave(castle.leaving(now), camera.position);
  fog.color.copy(NIGHT_FOG).lerp(EVE_FOG, dusk).multiplyScalar(0.1 + 0.9 * lit);
  for (const [m, base] of dims) m.color.copy(base).multiplyScalar(0.05 + 0.95 * lit);
  scenery.cabin.visible = !inside; scenery.update(lit, now, st.shot === "flight", fog, inside ? mix(0.12, 1, ss(2.4, ROOM_EXIT, st.shot === "flight" ? out : 0)) : 1, dusk, aurora);
  bandMat.color.setScalar(0.06 + 0.8 * lit);
  for (const s of ends) s.mesh.visible = !!r; bandMesh.visible = !!r?.band; if (!r) for (const s of marks) s.mesh.visible = false;

  // the chain of bulbs: lights up along the dial for a new question, goes out at the close, lit again outwards from the answer
  let sum = 0;
  // the last ten seconds: a beat with every tick, and the rim reddens
  const leftNow = st.secondsLeft?.() ?? 99, late = leftNow > 0 && leftNow <= 10, thump = late ? Math.exp(-(Math.ceil(leftNow) - leftNow) * 5.5) : 0, red = late ? 0.88 + 0.12 * thump : 0;
  for (let i = 0; i < BULBS; i++) {
    const f = (i + 0.5) / BULBS;
    let e = st.shot === "open" ? ss(0, 0.15, now - openAt - 0.5 - f * 0.9) : 1;
    e *= 0.8 + 0.2 * Math.sin(now * 3 + i * 1.7);
    if (st.shot === "kickoff") e *= 0.35 + 1.1 * Math.max(0, Math.sin(now * 9 - i * 0.6));
    if (inRound) e *= 1 - ss(0, 0.15, c - Math.abs(f - 0.5) * 1.1);
    if (on) { const d = b - Math.abs(f - target) * 1.5; e = ss(0, 0.1, d) * (0.6 + 0.12 * Math.sin(now * 5 + i * 1.7) + 1.4 * Math.exp(-Math.max(0, d) * 4)); }
    e *= 1 + 0.7 * thump; sum += e; bulbs.setColorAt(i, C.setRGB(0.05 + 2.4 * e * mix(T3[0], 1, red), 0.035 + 1.3 * e * mix(T3[1], 0.05, red), 0.02 + 0.42 * e * mix(T3[2], 0.1, red)));
  }
  bulbs.instanceColor!.needsUpdate = true; warmL.intensity = warmR.intensity = (sum / BULBS) * 75;

  specks.begin(); showLight(now, v, b, on, revealing);
  if (gild > 0 && gild < 1 && st.last) for (let n = 0; n < 130; n++) { const p = at(gild - ((n * 0.618) % 1) * 0.07, RI + (RO - RI) * ((n * 0.37) % 1), 0.5), tw = 0.3 + 0.7 * Math.abs(Math.sin(now * 11 + n * 2.3)); speck(p.x, p.y, p.z, 0.3 + 0.3 * tw, 1.6 * tw, 0.95 * tw, 0.25 * tw); }
  if (thump > 0.03) speck(0, CY + 2, 0.4, 13, 0.75 * thump, 0.1 * thump, 0.05 * thump);
  // the snow's glints, and the lanterns' glow
  if (!inside && !magic) {
    for (const [x, y, z, ph, sp] of scenery.glints) { const s = Math.sin(now * sp + ph); if (s < 0.8) continue; const a = ((s - 0.8) / 0.2) ** 2 * lit; speck(x, y, z, 0.17, 1.5 * a, 1.75 * a, 2.1 * a); }
    for (const l of scenery.lanterns) { const a = 0.15 + 0.85 * lit; speck(l.x, l.y, l.z, 3.6, 0.5 * a, 0.27 * a, 0.09 * a); }
  }
  const fl = 0.12 + 0.5 * lit, wt = now % 5000;
  // the snowfall is the same few cubic metres, repeated around wherever the camera is
  const cx = camera.position.x, cz = camera.position.z - 6, wrap = (a: number, c: number, w: number) => c + ((((a - c) % w) + 1.5 * w) % w) - w / 2;
  for (const [x, y, z, s, ph, size] of flakes) {
    const fx = wrap(x + Math.sin(wt * 0.5 + ph) * 0.8, cx, 68), fy = (((y - wt * s) % 24) + 24) % 24, fz = wrap(z, cz, 48);
    if (!inside || !inRoom(fx, fy, fz)) speck(fx, fy, fz, size, fl * 0.75, fl * 0.9, fl);
  }

  // the cabin's little lights and its chimney
  const fk = 0.2 + 0.8 * lit;
  if (!inside) scenery.fairy.forEach(([p, c], i) => { const a = fk * (0.6 + 0.4 * Math.sin(now * 2 + i * 2.1)); speck(p.x, p.y, p.z, 0.5, c.r * a, c.g * a, c.b * a); });
  if (!stage) speck(-34, 33, -176, 1.5 + 0.5 * Math.sin(now * 1.3), 0.5 * fk, 0.42 * fk, 0.62 * fk); // a small light far off on the mountains: the castle, where the last award is given
  speck(scenery.star.x, scenery.star.y, scenery.star.z, 2.6, 1.5 * fk, 1.1 * fk, 0.5 * fk);
  for (let i = 0; i < 26; i++) { const a = (now * 0.09 + i / 26) % 1, f = 0.05 * lit * ss(0, 0.12, a) * (1 - a); speck(scenery.chimney.x + a * 3.4 + Math.sin(i * 5 + a * 6) * 0.3 * a, scenery.chimney.y + a * 6.5, scenery.chimney.z - a, 1 + a * 3.4, f * 0.8, f * 0.95, f * 1.2); }

  // the room, the big tree, the show before it, and the company in the background
  room.update({ now, shown: inside, open: st.shot === "flight" ? exitOpen(out) : 0, lit: 1 }, specks);
  const g0 = Math.max(0, treeAt(now)), since = now - growAt;
  tree.update({ now, lit, grow: stage ? mix(g0, stage.tree, magic ? 1 : ss(0, 1.5, now - shotAt)) : g0, star: stage?.star ?? 0, blaze: stage?.blaze ?? (SHOW && on ? 0.9 * ss(0.4, 0.9, b) * Math.exp(-Math.max(0, b - 0.9) * 0.6) : 0) }, specks);
  if (grown > growFrom && since < 2.6 && !stage) for (let n = 0; n < 240; n++) { // gold dust flies from the dial to the tree that it makes grow
    const u = (since - (n % 60) * 0.018) / 1.5; if (u <= 0 || u >= 1) continue;
    const a = n * 2.4, w2 = 1.6 * Math.sin(u * Math.PI), e2 = 1 - (1 - u) ** 2, v2 = Math.sin(u * Math.PI);
    speck(mix(hitP.x, tree.top.x + Math.cos(a) * 3, e2) + Math.cos(a) * w2, mix(hitP.y, 2 + (n % 12), e2) + Math.sin(u * Math.PI) * 5 + Math.sin(a) * w2, mix(hitP.z, tree.top.z + 3, e2), 0.42, 1.9 * v2, 1.15 * v2, 0.35 * v2);
  }
  if (magic) ceremony.hush(); else ceremony.update(now, dt, specks);
  castle.update(now, dt, camera); bot.set(stage?.bot ?? null, now, Math.max(0.5, lit));
  critters.update({ now, lit, on: !stage && !inside && st.shot !== "flight" });
  play.update({ now, lit, place: stage || inside || st.shot === "flight" ? "none" : "lake" });
  santa.update({ now, lit, pass: stage?.santa, away: !!stage && stage.santa === null });

  // the needle searches, dies with the lights, then stands on the answer
  const nIn = revealing ? ss(T.needle - 0.3, T.needle + 0.3, v) : 0, nf = on ? target : needleAt(v);
  needle.visible = nIn > 0; needle.scale.setScalar(Math.max(0.001, nIn)); needle.rotation.z = ang(nf);
  needleMat.emissiveIntensity = on ? 1.1 + 2 * Math.exp(-b * 2) : v > T.dark ? 0.03 : 0.6;
  if (d?.needle !== undefined) { needle.visible = true; needle.scale.setScalar(1); needle.rotation.z = ang(d.needle); needleMat.emissiveIntensity = 0.7; }
  if (nIn > 0 && !on && v < T.dark + 0.1) for (let i = 0; i < 160; i++) { const p = at(needleAt(Math.max(T.needle, v - i * 0.003)), RO + 0.6, 1.5), a = (1 - i / 160) * nIn; speck(p.x, p.y, p.z, 1.1 * a, 0.3 * a, 0.16 * a, 0.045 * a); }

  // the balls
  const w = revealing && r!.best.length ? ss(T.win, T.win + 0.5, v) : 0, gap = flyGap(r?.answers.length ?? 1);
  // 正解発表 pressed while some are still in the air: they hurry
  const air = c + Math.max(0, v) * 5;
  const winners: Ball[] = [];
  const call = st.shot === "lobby" ? st.called : null, callT = call ? now - call.at / 1000 : -1, callI = call ? st.names.indexOf(call.n) : -1;
  const callEnd = call ? CALL.up + call.stay : 0, callUp = call ? ss(0, CALL.up, callT) * (1 - ss(callEnd, callEnd + CALL.back, callT)) : 0;
  board.mesh.visible = callI >= 0 && callT > CALL.up * 0.55 && callT < callEnd + CALL.back * 0.7;
  if (board.mesh.visible) { // it springs open under the friend's feet, and swings a little as it lands
    writeBoard(call!.n, call!.name, call!.look); const a = callT - CALL.up * 0.55, b = callT - CALL.up, land = b > 0 ? Math.exp(-b * 5) : 0;
    const k = ss(0, 0.2, a) * (1 + 0.12 * Math.exp(-a * 6) * Math.sin(a * 22)) * (1 - ss(callEnd, callEnd + CALL.back * 0.6, callT));
    board.mesh.position.set(0, BOARD_Y - 0.09 * land * Math.cos(b * 16), -BOARD_D).applyMatrix4(camera.matrixWorld); board.mesh.quaternion.copy(camera.quaternion); board.mesh.rotateZ(0.035 * land * Math.sin(b * 19) + 0.008 * Math.sin(now * 1.7)); board.mesh.scale.setScalar(Math.max(0.001, k));
    const look = call!.look, room3 = (x: number, y: number, size: number, r: number, g: number, bl: number) => { tmp.set(x, y, -BOARD_D - 0.15).applyMatrix4(camera.matrixWorld); speck(tmp.x, tmp.y, tmp.z, size, r, g, bl); };
    if (b > 0 && b < 1.8) for (let n = 0; n < 90; n++) {
      const w1 = n * 2.4, h1 = (n * 0.618) % 1, sp = 0.5 + h1, tw = 0.5 + 0.5 * Math.sin(now * 20 + n * 2), f = (1 - b / 1.8) * tw, d = (1 - Math.exp(-b * 3)) * sp;
      if (look === 1) { const u = b * (0.5 + 0.5 * h1), fall = Math.min(1, b * 5) * (1 - b / 1.8); room3((((n * 0.37) % 1) - 0.5) * 3.4 + 0.08 * Math.sin(now * 3 + n), BOARD_Y + 1.05 - u * 0.95 - 0.5 * ((n * 0.73) % 1), 0.06 + 0.06 * h1, 1.1 * fall, 1.5 * fall, 2.1 * fall); } // snow
      else if (look === 2) { const c = n % 3, side = n % 2 ? 1 : -1; room3(side * (1.5 - d * 0.95), BOARD_Y + 0.2 + d * 1.0 - 0.55 * b * b, 0.07 + 0.05 * sp, (c === 1 ? 0.3 : 2.2) * f, (c === 2 ? 0.25 : 1.5) * f, 0.35 * f); } // two fountains in the colours of Christmas
      else if (look === 3) { const a1 = n * 0.0698 + now * 2.4, k1 = Math.min(1, b * 4) * (1 - b / 1.8) * (0.4 + 0.6 * tw); room3(Math.cos(a1) * 1.72, BOARD_Y + 0.12 + Math.sin(a1) * 0.62 + 0.08 * Math.sin(a1 * 5), 0.08, 1.9 * k1, 1.7 * k1, 0.5 * k1); } // a ring of light running round it
      else if (look === 4) room3(Math.cos(w1) * d * 1.5, BOARD_Y + 0.5 + Math.sin(w1) * d * 0.6 + 0.12 * b, 0.07 + 0.06 * sp, 2.2 * f, 0.8 * f, 1.5 * f); // rose
      else { const red = n % 3 === 0 ? 0.3 : 1; room3(Math.cos(w1) * d * 1.7, BOARD_Y + 0.2 + Math.sin(w1) * d * 0.62 - 0.22 * b * b, 0.07 + 0.05 * sp, 2.2 * f, 1.4 * f * red, 0.5 * f * red); } // gold bursts out from behind it and rains down
    }
  }
  tokens?.begin(now, camera); nobodies?.begin(now, camera);
  // 途中経過: gone in a puff while the nameless ones are there
  const gapT = st.gaps ? now - gapsAt : -1, back = now - gapsOff, seen = st.gaps ? 1 - ss(0.25, 0.55, gapT) : ss(0.2, 0.75, back);
  const hailed = stage && balls.some((_, i) => ceremony.ball(i, now, tmp)?.won), drums = magic ? st.award?.drumming : st.finale?.drumming;
  let farMiss = 0, nearMiss = 9; // among those who weren't the closest
  if (revealing) for (const [i, o] of balls.entries()) if (o.on && !r!.best.includes(i)) { const m = Math.abs(o.f - target); farMiss = Math.max(farMiss, m); nearMiss = Math.min(nearMiss, m); }
  for (const [i, o] of balls.entries()) {
    const flown = inRound && o.on, t0 = LAUNCH + o.order * gap, u = flown ? clamp((air - t0) / FLY) : 0, e = 1 - (1 - u) ** 2.2;
    const since = flown ? air - t0 - FLY : -1, best = w > 0 && r!.best.includes(i), mine = best ? w : 0;
    if (best) winners.push(o);
    let up = 0, base1 = 1; const prize = magic ? { won: false, crown: false, ...castle.ball(i, balls.length, now, tmp) } as { won: boolean; crown: boolean; scale: number; gold: number; glow: number; feel?: Feel; turn?: number } : !stage || now - movedAt <= moveTime + 0.6 ? null : ceremony.ball(i, now, tmp);
    if (flown) bez(o, e, tmp); else if (prize) base1 = prize.scale; else {
    base1 = stand(o, i, now, tmp);
    if (st.shot === "lobby" && st.titles.length) card(i, st.titles[i] ?? "", now, base1, tmp); else if (cards[i]) cards[i].sign.mesh.visible = false;
    if (i === callI && callUp > 0) { const seatX = tmp3.copy(tmp).applyMatrix4(camera.matrixWorldInverse).x; // to the middle of the room, in front of the camera
      tmp2.set(0, BOARD_Y + BOARD_H / 2 + CALL_R * 0.93, -BOARD_D - 0.06).applyMatrix4(camera.matrixWorld); tmp.lerp(tmp2, callUp); 
      // on the way: a plain arc, up high and down from above, in from the side, winding round, or right past the audience's noses
      const bend = Math.sin(callUp * Math.PI), way = call!.look, wind = callUp * Math.PI * 4, swing = seatX > 0 ? -1 : 1;
      tmp3.set(way === 2 ? callT < CALL.up ? swing * 1.3 * bend : 0 : way === 3 ? 0.75 * bend * Math.sin(wind) : 0, way === 1 ? 1.05 * bend : way === 3 ? 0.45 * bend * Math.cos(wind) : way === 4 ? 0.1 * bend : 0.5 * bend, way === 4 ? 1.7 * bend : 0).applyQuaternion(camera.quaternion); tmp.add(tmp3); base1 = mix(base1, CALL_R / R0, callUp);
    }
    up = i === 0 && d?.ball && d.needle !== undefined ? ss(0, 1, d.ball) : 0; // あそびかた: the first table's answer
    if (up > 0) { tmp2.copy(at(d!.needle!, 8.3, 0.95)); tmp.lerp(tmp2, up); tmp.z += Math.sin(up * Math.PI) * 5; }
    }
    // the question is over: down from the dial again, one after another, to wherever they go next
    if (o.up && !flown) { o.downAt = inside || magic ? -99 : now; o.downFrom.copy(o.at); } o.up = flown && u >= 1;
    if (!flown && now - o.downAt < DOWN + 0.4) { const k = ss(0, 1, (now - o.downAt - (i % 9) * 0.04) / DOWN); tmp.lerpVectors(o.downFrom, tmp, k); tmp.y += Math.sin(k * Math.PI) * 1.4; tmp.z += Math.sin(k * Math.PI) * 2; }
    const lightUp = o.litAt >= 0 ? now - o.litAt : st.shot === "flight" || up > 0 ? 9 : -1;
    let pop = since > 0 ? 1 + 0.45 * Math.exp(-since * 7) * Math.cos(since * 20) : 1;
    let glow: number, dull = 0;
    if (flown && u > 0) {
      glow = since > 0 ? 0.62 + 2 * Math.exp(-since * 5) : 1.6;
      glow *= mix(1, 0.1, dark);
      if (revealing && !on && v > T.needle && v < T.dark) glow += 1.6 * Math.exp(-(((o.f - nf) * 26) ** 2));
      if (on) glow = mix(0.42, best ? 0.6 : 0.16, w);
    } else if (lightUp >= 0 || flown || st.shot === "flight" || up > 0) {
      glow = (0.6 + 0.08 * Math.sin(now * 1.7 + o.spin) + 2.2 * Math.exp(-Math.max(0, lightUp) * 3)) * mix(1, 0.15, dark) * (inside ? 0.75 : 1);
      pop = 1 + 0.6 * Math.exp(-lightUp * 5) * Math.cos(lightUp * 16);
      if (lightUp < 1.2) for (let n = 0; n < 22; n++) { const a = n * 0.2856 + o.spin, d = 0.5 + 2.2 * (1 - Math.exp(-lightUp * 3)), f = 1 - lightUp / 1.2; const near = inside ? base1 * 0.55 : 1; speck(tmp.x + Math.cos(a) * d * near, tmp.y + Math.abs(Math.sin(a)) * d * near, tmp.z, 0.24 * near, 0.8 * f, 1.1 * f, 1.6 * f); }
    } else { glow = 0.03; dull = 1; }
    if (i === callI) glow *= mix(1, 0.55, callUp);
    if (stage) { glow = prize ? prize.glow : Math.max(0.5, glow * 0.8); dull = 0; }
    const gilt = Math.max(mine, prize?.gold ?? 0, quizzed > 0 && quiz!.right.includes(i) ? ss(0, 0.5, quizzed) : 0);
    const s = (flown ? o.size * mix(REST, o.tight, e) : base1) * (prize ? 1 : pop) * (1 + mine * (0.85 + 0.05 * Math.sin(now * 5)));
    tmp.z += mine * 2.2;
    const won = quizzed > 0 && quiz!.right.includes(i) ? ss(0, 0.5, quizzed) : 0, lost = quizzed > 0 && !quiz!.right.includes(i) && !dull; // of a free question
    tmp.z += won * 0.9; tmp.y += won * 0.1;
    // how it feels, and how fast it is going
    const miss = revealing && o.on ? Math.abs(o.f - target) : 0, shown = v - T.win;
    const fight = magic ? (prize as { feel?: Feel; turn?: number } | null) : null;
    const feel: Feel = st.shot === "flight" ? "soar"
      : magic ? (gilt > 0.5 ? "joy" : fight?.feel ?? (st.award?.duel && drums ? "clap" : drums ? "pray" : st.award?.winner != null ? "clap" : st.award!.step <= 1 && o.speed > (o.feel === "soar" ? 12 : 40) ? "soar" : "awe"))
      : st.ending && now - st.ending.at / 1000 > ENDING.head ? "joy"
      : stage ? (prize?.won ? (prize.crown ? "joy" : prize.gold > 0.6 ? "awe" : "glad") : drums ? "pray" : hailed ? "clap" : "listen")
      : st.shot === "lobby" ? (i === callI && callUp > 0 ? "named" : dull ? "sleep" : "join")
      : st.shot === "open" ? (!dull ? "done" : !st.here[i] ? "sleep" : (st.secondsLeft?.() ?? 99) <= 10 ? "hurry" : "think")
      : quiz ? (quiz.phase === "open" ? (!dull ? "done" : !st.here[i] ? "sleep" : (st.secondsLeft?.() ?? 99) <= 10 ? "hurry" : "think") : dull ? (st.here[i] ? "missed" : "sleep") : won ? "joy" : lost ? "buried" : quizV >= 0 ? "pray" : "nervous")
      : inRound && !o.on ? (dull && st.here[i] ? "missed" : dull ? "sleep" : "listen")
      : st.shot === "closed" || (revealing && !on && v <= T.needle) ? (u <= 0 ? "done" : since > 0 ? "nervous" : "whee")
      : revealing && !on ? "tense"
      : revealing && w > 0 ? (best ? "joy" : miss === farMiss && miss > 0.12 && shown < 7 ? "last" : miss === nearMiss && miss < 0.15 ? "close" : "clap")
      : revealing ? "nervous" : dull ? "sleep" : st.shot === "kickoff" ? "pump" : "listen";
    const from1 = o.feel; if (feel !== o.feel) { if (MOOD_OF[feel] !== MOOD_OF[o.feel]) o.moodAt = now; o.feel = feel; o.feltAt = feel === "nervous" && since < 0 || (from1 === "named" && feel === "join") ? now - 9 : now; } // dizzy only from a landing
    o.speed += (o.at.distanceTo(tmp) / Math.max(dt, 0.004) - o.speed) * (1 - Math.exp(-dt * 10));
    const rush = clamp((o.at.distanceTo(tmp) / Math.max(dt, 0.004) - 2) / 8); o.fly += (rush - o.fly) * (1 - Math.exp(-dt * 10));
    o.at.copy(tmp); o.r = R0 * s; o.glow = glow;
    Object.assign(pose, { x: tmp.x, y: tmp.y, z: tmp.z, r: o.r, glow, gilt, dull, lit, look: i === callI ? call!.look : 0, team: st.shot === "lobby" ? !!st.titles[i] : undefined, fade: glow < 0.08 && prize ? 0.25 : mix(1, 0.25, dark), mood: MOOD_OF[feel], since: now - o.moodAt, feel, felt: now - o.feltAt, near: feel === "tense" ? Math.exp(-(((o.f - nf) * 16) ** 2)) * nIn : 0, fly: magic && feel !== "soar" ? 0 : o.fly, crown: !!prize?.crown, turn: fight?.feel ? fight.turn : magic && st.award?.winner === i ? 0.12 : undefined });
    if (seen < 0.02) continue;
    pose.r *= seen; tokens?.put(i, pose);
    const g = Math.min(1.4, glow) * (inside || out < FLIGHT ? 0.12 : 0.45);
    speck(tmp.x, tmp.y, tmp.z - 0.3, 3.1 * s * seen, mix(0.3, 1.1, gilt) * g, mix(0.55, 0.62, gilt) * g, mix(1, 0.12, gilt) * g);
    // the snow comes down on it, and thaws a little later on
    if (i < HEAPS) {
      const u = lost ? clamp(quizzed / 0.33) : 0, thaw = 1 - 0.45 * ss(3.4, 4.4, quizzed), k = u > 0 ? o.r * thaw : 0.0001, hit = quizzed - 0.33;
      heaps.setMatrixAt(i, heapM.makeScale(k * 1.45, k * (1.2 + (hit > 0 ? 0.5 * Math.exp(-hit * 9) * -Math.cos(hit * 20) : 0.3)), k * 1.3).setPosition(tmp.x, tmp.y - o.r * 0.98 + (1 - u * u) * 8, tmp.z + o.r * 0.22)); heapsMoved = true;
      if (lost && hit > 0 && hit < 0.9) for (let n = 0; n < 26; n++) { const a = n * 2.4 + i, d = (0.7 + 1.5 * (1 - Math.exp(-hit * 5))) * o.r * (0.8 + 0.5 * ((n * 0.37) % 1)), f = (1 - hit / 0.9) * lit; speck(tmp.x + Math.cos(a) * d, tmp.y - o.r * 0.5 + Math.abs(Math.sin(a)) * d + hit * 0.7 - hit * hit * 1.6, tmp.z + 0.8, 0.34, 0.8 * f, 0.95 * f, 1.15 * f); }
    }
    const going = now - movedAt;
    if (!flown && left !== base && going > 0.9 && going < moveTime + 0.4) for (let n = 1; n < 26; n++) { stand(o, i, now - n * 0.022, tmp); const a = (1 - n / 26) ** 1.5 * (moveTime === FLIGHT ? 0.34 * ss(0.9, 1.6, going) : 0.8), thick = moveTime === FLIGHT ? 0.5 : 1; speck(tmp.x, tmp.y, tmp.z, (0.6 * (1 - n / 26) + 0.1) * thick, 0.4 * a, 0.62 * a, 1 * a); }
    if (flown && u > 0 && since < 0.5) for (let n = 1; n < 46; n++) {
      const uu = clamp((air - t0 - n * 0.011) / FLY); if (uu <= 0 || uu >= 1) continue;
      bez(o, 1 - (1 - uu) ** 2.2, tmp); const a = (1 - n / 46) ** 1.5; speck(tmp.x, tmp.y, tmp.z, 0.75 * a + 0.12, 0.35 * a, 0.62 * a, 1.1 * a);
    }
    if (since > 0 && since < 0.6) for (let n = 0; n < 14; n++) { const a = n * 0.449 + o.spin, d = 0.5 + 1.6 * (1 - Math.exp(-since * 5)), f = 1 - since / 0.6; speck(o.p.x + Math.cos(a) * d, o.p.y + Math.sin(a) * d, 0.9, 0.22, 0.6 * f, 0.9 * f, 1.4 * f); }
  }
  tokens?.end();
  showGaps(now, gapT, back); nobodies?.end();
  heaps.count = Math.min(HEAPS, balls.length); if (heapsMoved) heaps.instanceMatrix.needsUpdate = true; heapsMoved = false;

  ornaments.update({ now, lit, show: showAt, camera, ball: (n) => { const i = st.names.indexOf(n), o = balls[i]; return o ? { p: o.at, s: o.r / R0, glow: o.glow, won: magic || !!(stage && ceremony.ball(i, now, tmp)?.won) } : null; } }, specks);

  // the answer lands
  const fall = revealing ? ss(-0.16, 0, b) : 0, hold = on ? 0.4 + 1.3 * Math.exp(-b * 2.6) : fall;
  pillars.forEach((m, n) => {
    m.visible = revealing && b > -0.16; m.material.uniforms.a.value = hold * (n ? 1 : 0.8) * mix(1, 0.3, ss(T.win, T.win + 0.6, v)); m.material.uniforms.t.value = now % 1000;
    m.position.set(hitP.x, hitP.y + (1 - fall) * 60, hitP.z); m.scale.x = m.scale.z = on ? 1 + 1.3 * Math.exp(-b * 5) : 0.5;
  });
  hit.position.set(hitP.x, hitP.y - 1, 5); hit.intensity = on ? 14 + 170 * Math.exp(-b * 2.6) : 0;
  ring.visible = on && b < 3; ring.position.set(hitP.x, 0.08, 1); ring.material.uniforms.r.value = 34 * (1 - Math.exp(-b * 1.5)); ring.material.uniforms.a.value = 1.5 * Math.exp(-b * 1.7);
  if (on && b < 4) {
    for (const [x, y, z, life, s, tw] of sparks) { if (b > life) continue; const d = (1 - Math.exp(-b * 1.8)) / 1.8, f = (1 - b / life) * (0.7 + 0.3 * Math.sin(now * 30 + tw * 40)); speck(hitP.x + x * d, Math.max(0.1, hitP.y + y * d - 1.5 * b * b), hitP.z + z * d, s * 0.75, 2 * f, (1.1 + tw * 0.7) * f, (0.25 + tw * 0.8) * f); }
    for (const [x, z, sp, y, s] of dust) { const d = sp * (1 - Math.exp(-b * 1.3)) + 1, f = 0.09 * Math.exp(-b * 1.3); speck(hitP.x + x * d, 0.2 + y * (1 - Math.exp(-b * 2)) * 0.7, 1 + z * d * 0.6, s * (1 + b), f, f * 0.85, f * 0.65); }
  }
  // あそびかた: the light runs along the rim, stands on the 正解, and the ズレ fills in
  const run = d?.target !== undefined ? d.sweep ?? 0 : 0;
  answerSign.mesh.visible = run >= 1; drawGap(d?.needle ?? 0, run >= 1 ? mix(d!.needle!, d!.target!, d!.gap ?? 0) : 0);
  if (run > 0) {
    const f = d!.target! * ss(0, 1, run);
    for (let n = 0; n < 60; n++) { const p = at(Math.max(0, f - n * 0.004 * (1.2 - run)), RO + 0.1, 0.5), a = 1 - n / 60; speck(p.x, p.y, p.z, 1.3 * a, 0.9 * a, 0.55 * a, 0.16 * a); }
    if (run >= 1) {
      const p = at(f, RO + 0.1, 0.4); pillars.forEach((m, n) => { m.visible = true; m.position.copy(p); m.scale.x = m.scale.z = 0.8; m.material.uniforms.a.value = n ? 0.45 : 0.32; m.material.uniforms.t.value = now % 1000; });
      if (d!.label) answerSign.gold(d!.label); answerSign.mesh.position.copy(at(f, RO + 1.5, 0.8)).setX(at(f, RO + 1.5).x + 1.9); answerSign.mesh.scale.setScalar(0.8);
    }
  }
  st.round?.marks.forEach((m, i) => { if (st.shot === "howto") marks[i].mesh.visible = !(run >= 1 && Math.abs(m[0] - d!.target!) < 0.1); });

  // the hollow of the dial: the countdown, then the 正解 flying in; out of the way while the camera is on the closest table
  writeHollow(d);
  let ap = 0;
  if (d?.text) { ap = 1; hollow.mesh.position.set(0, CY + 2.25, 0.6); hollow.mesh.scale.setScalar(0.92); hollow.mat.color.setScalar(0.92); hollow.mat.opacity = 1; }
  else if (st.secondsLeft) { ap = ss(0.8, 1.4, now - openAt - (st.last ? LAST_CARD : 0)); hollow.mesh.position.set(0, CY + 2.25, 0.6); hollow.mesh.scale.setScalar(0.92 * (1 + 0.26 * thump)); hollow.mat.color.setScalar(0.92 + 0.5 * thump); hollow.mat.opacity = ap; }
  else if (on) {
    ap = ss(0.35, 0.8, b); const closeUp = r!.best.length > 0 && r!.best.length <= 3;
    hollow.mesh.position.set(0, CY + 2.25, 0.6 + (1 - ap) * 2.5); hollow.mesh.scale.setScalar(0.92 * (1 + 0.35 * (1 - ap)));
    hollow.mat.opacity = ap * (closeUp ? 1 - ss(T.win - 0.4, T.win + 0.1, v) + ss(T.back + 0.1, T.back + 0.8, v) : 1); hollow.mat.color.setScalar(0.92 + 1.2 * Math.exp(-Math.max(0, b - 0.4) * 3));
  }
  hollow.mesh.visible = ap > 0;

  // the closest tables: gold, with sparks that keep circling; ぴったり rains gold over everything
  const o = winners[0]; if (o) goldL.position.set(o.p.x, o.p.y, 4); goldL.intensity = w * 7;
  for (const x of winners.slice(0, 5)) for (let n = 0; n < 150; n++) {
    const a = n * 2.4 + now * (0.7 + (n % 5) * 0.16), d = (0.95 + (n % 9) * 0.13) * x.size * (1 + 1.6 * Math.exp(-(v - T.win) * 2.2)), tw = 0.5 + 0.5 * Math.sin(now * 7 + n * 3.1);
    speck(x.p.x + Math.cos(a) * d, x.p.y + Math.sin(a) * d, 2 + Math.sin(n) * 0.4, 0.11 + 0.13 * tw, 2.2 * tw * w, 1.35 * tw * w, 0.4 * tw * w);
  }
  if (revealing && r!.exact && v > T.win && v < T.win + 9) {
    const q = v - T.win, fade = ss(0, 0.4, q) * (1 - ss(7, 9, q));
    for (const [n, [x, y, z, , ph, s]] of flakes.slice(0, 700).entries()) { const tw = 0.4 + 0.6 * Math.abs(Math.sin(now * 4 + n)); speck(x * 0.7 + Math.sin(now + ph) * 0.6, (((y - q * (2.5 + (n % 5) * 0.4)) % 24) + 24) % 24, z * 0.5 + 6, s * 2, 2 * tw * fade, 1.2 * tw * fade, 0.3 * tw * fade); }
  }
  specks.end(); scenery.lake.visible = st.shot !== "lobby" && far < 0.3; // not seen from inside, and it draws everything twice
  pickLights();
}

// ---- picture finishing ----
const gift = createGift(scene), composer = createFinish(renderer, scene, camera, gift);
const LEVELS = [[1, 2], [0.8, 2], [0.65, 2], [0.5, 0]]; // pixels across, samples for smooth edges
let level = 0, quality = 1, tried: { at: number; fps: number } | null = null, pause = clock() + 10; // the first seconds, while everything loads, say nothing about this PC
function setLevel(n: number) {
  level = n; quality = LEVELS[n][0];
  for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== LEVELS[n][1]) { t.samples = LEVELS[n][1]; t.dispose(); }
  resize();
}
let lensNow = { wide: 1, roll: 0, near: 0.1, far: 400 }; const LENS = { ...lensNow };
function focus() {
  // the words sit on a 16:9 stage in the middle of the window: a narrower window sees more above and below, never less at the sides
  camera.fov = (Math.atan(Math.tan(Math.PI / 9) * lensNow.wide * Math.max(1, 16 / 9 / camera.aspect)) * 360) / Math.PI; camera.near = lensNow.near; camera.far = lensNow.far; camera.updateProjectionMatrix();
  specks.scale((host.clientHeight * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360)));
}
function resize() {
  const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
  const r = Math.min(devicePixelRatio, 1920 / w, 2) * quality;
  camera.aspect = w / h;
  renderer.setPixelRatio(r); composer.setPixelRatio(r); renderer.setSize(w, h); composer.setSize(w, h);
  focus();
}
const ro = new ResizeObserver(resize); ro.observe(host); resize();

// Everything that will ever be shown is drawn once while the page loads (and again once the real pines have come):
// the graphics card prepares each thing the first time it is drawn, which would freeze the show for seconds.
function warmUp() {
  warmed = scene.children.length;
  const was: [THREE.Object3D, boolean, boolean][] = [];
  scene.traverse((o) => { if (o instanceof THREE.PointLight) return; was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
  gift.scene.traverse((o) => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); composer.top!.enabled = true;
  composer.render();
  for (const [o, v, c] of was) { o.visible = v; o.frustumCulled = c; }
}

let raf = 0, prev = clock(), worst = 0, frames = 0, since = 0, slow = 0;
function tick() {
  raf = requestAnimationFrame(tick);
  const now = clock(), dt = clamp(now - prev, 0, 0.1); worst = Math.max(worst, now - prev); prev = now;
  placeCamera(now); show(now, dt);
  if (scene.children.length !== warmed) warmUp();
  composer.top!.enabled = gift.update(now, camera.aspect);
  composer.render();
  // too slow for this PC: draw it a little coarser, and keep that only if it helped (a 30 Hz projector never gets faster)
  frames++;
  if (now - since > 1) {
    const fps = frames / (now - since), whole = now - since < 1.5; frames = 0; since = now;
    host.dataset.fps = `${fps.toFixed(0)}, longest frame ${(worst * 1000).toFixed(0)} ms, quality ${level}`; worst = 0;
    slow = fps < 47 && whole ? slow + 1 : 0;
    if (tried && now - tried.at > 2.5) { if (fps < tried.fps * 1.1) { setLevel(level - 1); pause = now + 600; } tried = null; slow = 0; }
    else if (!tried && slow >= 2 && now > pause && level < LEVELS.length - 1) { tried = { at: now, fps }; setLevel(level + 1); }
  }
}
raf = requestAnimationFrame(tick);

// the fonts may come after the first words were drawn: write them again (numbers: the tables' numbers too, which makes the friends anew)
function redraw(numbers: boolean) {
  for (const s of [...ends, ...marks, ...gapSigns, hollow, answerSign, board, ...cards.map((c) => c.sign)]) s.said = "";
  if (st.round) writeRound(st.round);
  if (numbers) { namesKey = ""; ornaments.redraw(); } if (!first) set({ ...st }); // before the game has said anything there is nothing to redraw, and the page must not count as opened
}
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).world3d = { scene, renderer, composer, scenery, camera, show, placeCamera, clock }; // for measuring
return {
  set,
  redraw,
  // another design for the balls, at once
  wear(next: Skin) { if (next === skin) return; skin = next; if (st.names.length) dress(st.names); },
  brighten(n: number) { composer.lift.value = 1 + n * 0.12; },
  dispose() {
    cancelAnimationFrame(raf); ro.disconnect(); renderer.domElement.removeEventListener("webglcontextlost", lost);
    composer.dispose(); scenery.lake.dispose(); renderer.dispose(); renderer.domElement.remove();
  },
};
}
export type World = ReturnType<typeof createWorld>;
