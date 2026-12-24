// What the little figures among the tokens (tokens/buddy.ts, tokens/robot.ts) share: their colours, the toy-like material,
// drawing many at once, numbers, faces, and how each mood moves.
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { at, ball, merge, skin, sweep, tint } from "./friends";
import { ROUTINE } from "./timing";
import type { TokenPose } from "./tokens";

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };

// No yellow or orange: only the winner is gold. Neighbours are far apart, also with the row behind (12 further on)
const TAU = Math.PI * 2, clamp = (x: number) => Math.min(1, Math.max(0, x));
const TEAMS = [0xe80f1c, 0x0799ff, 0xd3deff, 0x0f9a30, 0xff2f8c, 0x6a26f0].map((c) => new THREE.Color(c));
const block = (i: number) => Math.floor(i / 12) % 2;
export const teamOf = (i: number) => TEAMS[(i + 3 * block(i)) % 6];
export const wearOf = (i: number) => (i + 2 * block(i)) % 4; // with teamOf: 24 different pairs

// A painted part. TEAM parts take the table's colour (and turn gold), `color` then only shades it; shine is light of its own
export const TEAM = -1;
export const part = (g: THREE.BufferGeometry, color: number, rough = 0.6, shine: number = 0) => tint(g, color, rough, shine === TEAM ? 1 : -shine);
export const join = (list: THREE.BufferGeometry[]) => mergeVertices(merge(list));

// The one material: glossy where smooth, woolly where rough. `paint` is GLSL that draws on the surface (numbers, faces):
// it may change c (colour), rough, coat, self (how strongly glow lights it) and reads P, the place on the model.
export function toyMaterial(paint = "", maps: Record<string, THREE.Texture> = {}) {
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.6 });
  mat.onBeforeCompile = (s) => {
    for (const [k, value] of Object.entries(maps)) s.uniforms[k] = { value };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 finish;attribute vec4 iTeam,iState,iPic;varying vec2 vF;varying vec3 P;varying vec4 vTeam,vState,vPic;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvF=finish;P=position;vTeam=iTeam;vState=iState;vPic=iPic;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec2 vF;varying vec3 P;varying vec4 vTeam,vState,vPic;${Object.keys(maps).map((k) => `uniform sampler2D ${k};`).join("")}
vec4 cell(sampler2D m,vec2 q,vec2 at,vec2 n){q=clamp(q,0.,1.);return texture2D(m,vec2((at.x+q.x)/n.x,1.-(at.y+1.-q.y)/n.y));}`)
      .replace("#include <color_fragment>", `// a faint glow goes out with the night, a strong one shines in the dark too
float glow=vState.x*mix(vState.w,1.,smoothstep(.05,.3,vState.x)),gilt=smoothstep(0.,1.,vState.y),dull=vState.z,aw=step(1.5,vState.z),lit=vState.w,fade=vTeam.a;
dull=min(dull,1.);
float rough=vF.x,own=max(0.,vF.y),shine=max(0.,-vF.y),coat=1.-smoothstep(.3,.6,rough),metal=gilt*own*.6,self=1.;
// light of its own is a shade purer than the paint, or strong colours wash out
vec3 c=vColor*mix(vec3(1.),mix(vTeam.rgb,vec3(1.,.46,.02),gilt),own);
c=mix(c,c*(.13+.12*aw)+vec3(.008,.022,.07),dull);
${paint}
diffuseColor.rgb=c;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=rough;").replace("#include <metalnessmap_fragment>", "float metalnessFactor=metal;")
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.clearcoat*=coat;")
      .replace("#include <emissivemap_fragment>", "float edge=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);totalEmissiveRadiance+=c*mix(vec3(1.),c/max(max(c.r,c.g),max(c.b,.01)),.6)*(glow*.6*self+(shine+.08)*lit)+mix(vec3(.35,.6,1.),vec3(1.,.6,.2),gilt)*edge*(.3-.15*dull)*lit;");
  };
  mat.customProgramCacheKey = () => paint;
  return mat;
}

// Many copies of one model; which ones is decided anew every frame, so what isn't worn costs nothing
export class Layer {
  mesh: THREE.InstancedMesh; private data: THREE.InstancedBufferAttribute[];
  constructor(root: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, private max: number) {
    this.data = ["iTeam", "iState", "iPic"].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a; });
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0; root.add(this.mesh);
  }
  begin() { this.mesh.count = 0; }
  add(m: THREE.Matrix4, team: THREE.Color, p: TokenPose, a = 0, b = 0, c = 0, d = 0) {
    const k = this.mesh.count; if (k >= this.max) return; this.mesh.count++;
    this.mesh.setMatrixAt(k, m); this.data[0].setXYZW(k, team.r, team.g, team.b, p.fade); this.data[1].setXYZW(k, p.glow, p.gilt, alive(p) ? 2 : p.dull, p.lit); this.data[2].setXYZW(k, a, b, c, d);
  }
  end() { this.mesh.instanceMatrix.needsUpdate = true; for (const a of this.data) a.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); }
}

const picture = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = true; return t;
};
// all numbers on one sheet, 8 in a row, each as large as its square allows
export const numberSheet = (numbers: (number | string)[]) => { const rows = Math.ceil(numbers.length / 8), S = 256; return { rows, map: picture(8 * S, rows * S, (g) => {
  g.textAlign = "center"; g.fillStyle = "#fff"; g.strokeStyle = "#fff"; g.lineWidth = 5; g.lineJoin = "round";
  numbers.forEach((no, i) => {
    const s = String(no), font = (px: number) => { g.font = `900 ${px}px "Zen Maru Gothic",sans-serif`; }; font(100);
    const m = g.measureText(s), px = Math.min(100 * 172 / m.actualBoundingBoxAscent, 100 * 226 / m.width); font(px);
    const k = g.measureText(s), x = (i % 8 + 0.5) * S, y = (Math.floor(i / 8) + 0.5) * S + (k.actualBoundingBoxAscent - k.actualBoundingBoxDescent) / 2;
    g.fillText(s, x, y); g.strokeText(s, x, y);
  });
}) }; };

// The faces, one picture each, 4 in a row, 5 rows (tokens/*.ts know that)
export const FACES = { open: 0, blink: 1, sleep: 2, wide: 3, sad: 4, happy: 5, up: 6, left: 7, right: 8, yawn: 9, proud: 10, dizzy: 11, shock: 12, cry: 13, squeeze: 14, awe: 15, angry: 16 };
export const faceSheet = (ink: string, mouth: string, cheeks: string) => picture(4 * 384, 5 * 192, (g) => {
  g.lineCap = g.lineJoin = "round";
  Object.keys(FACES).forEach((look, i) => {
    g.save(); g.translate((i % 4) * 384 + 192, Math.floor(i / 4) * 192 + 84);
    const line = (d: string, w: number, c = ink) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(new Path2D(d)); };
    const dot = (x: number, y: number, a: number, b: number, c: string) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
    const grin = () => { g.fillStyle = mouth; g.beginPath(); g.moveTo(-34, 24); g.quadraticCurveTo(0, 32, 34, 24); g.quadraticCurveTo(30, 74, 0, 74); g.quadraticCurveTo(-30, 74, -34, 24); g.fill(); dot(0, 62, 15, 9, "#ff6b7d"); };
    if (look !== "wide" && look !== "shock") for (const s of [-1, 1]) dot(s * 138, 34, 27, 16, cheeks);
    const aim = { left: [-1, 0], right: [1, 0], up: [0.55, -1] }[look];
    for (const s of [-1, 1]) {
      const x = s * 82;
      if (look === "open") { dot(x, 0, 23, 35, ink); dot(x + 8, -14, 9, 11, "#fff"); dot(x - 8, 14, 4.5, 5, "rgba(255,255,255,.8)"); }
      if (aim) { dot(x, 0, 36, 41, ink); dot(x, 0, 29, 34, "#fff"); dot(x + aim[0] * 14, aim[1] * 17, 15, 18, ink); }
      if (look === "blink") line(`M${x - 24} 4 L${x + 24} 4`, 13);
      if (look === "sleep" || look === "yawn") line(`M${x - 27} 0 Q${x} 26 ${x + 27} 0`, 13);
      if (look === "wide") { dot(x, -4, 37, 44, ink); dot(x, -4, 29, 36, "#fff"); dot(x, -2, 13, 16, ink); dot(x + 5, -9, 5, 5, "#fff"); }
      if (look === "sad") { dot(x, 8, 21, 27, ink); dot(x + 7, -2, 8, 9, "#fff"); line(`M${x - s * 24} ${-42} L${x + s * 24} ${-28}`, 11); }
      if (look === "happy") line(`M${x - 29} 14 Q${x} -34 ${x + 29} 14`, 15);
      if (look === "proud") { if (s < 0) { dot(x, 2, 22, 32, ink); dot(x + 7, -11, 9, 10, "#fff"); } else line(`M${x - 28} 10 Q${x} -26 ${x + 28} 10`, 14); line(`M${x - s * 26} ${-38} L${x + s * 24} ${-50}`, 10); }
      if (look === "dizzy") { let d = `M${x} 0`; for (let k = 1; k < 30; k++) { const a = k * 0.55, r = k * 1.25; d += ` L${x + Math.cos(a) * r} ${Math.sin(a) * r}`; } line(d, 8); }
      if (look === "shock") { dot(x, -6, 40, 47, ink); dot(x, -6, 32, 39, "#fff"); dot(x, -4, 6, 7, ink); }
      if (look === "cry") { line(`M${x - 27} -4 Q${x} 22 ${x + 27} -4`, 13); line(`M${x - s * 26} ${-38} L${x + s * 22} ${-26}`, 10); dot(x + s * 6, 36, 10, 19, "#7fd0ff"); }
      if (look === "squeeze") line(`M${x - s * -24} -24 L${x - s * 20} 0 L${x - s * -24} 24`, 14);
      if (look === "angry") { dot(x, 6, 24, 30, ink); dot(x - s * 5, -4, 8, 9, "#fff"); line(`M${x + s * 34} -46 L${x - s * 30} -16`, 17); }
      if (look === "awe") { dot(x, -2, 35, 43, ink); dot(x + 10, -18, 13, 15, "#fff"); dot(x - 11, 12, 8, 9, "#fff"); dot(x + 9, 20, 5, 5, "#fff"); }
    }
    if (look === "open" || look === "blink") line("M-22 36 Q0 58 22 36", 11, mouth);
    if (aim) line("M-15 54 Q0 48 15 54", 10, mouth);
    if (look === "sleep") dot(0, 46, 10, 12, mouth);
    if (look === "yawn") { dot(0, 52, 25, 31, mouth); dot(0, 66, 14, 11, "#ff6b7d"); }
    if (look === "wide") line("M-26 58 Q-13 44 0 56 Q13 68 26 54", 10, mouth);
    if (look === "sad") line("M-22 60 Q0 38 22 60", 11, mouth);
    if (look === "cry") line("M-24 64 Q0 40 24 64", 11, mouth);
    if (look === "happy") grin();
    if (look === "proud") line("M-26 38 Q8 66 32 30", 12, mouth);
    if (look === "dizzy") line("M-30 56 Q-15 42 0 56 Q15 70 30 56", 10, mouth);
    if (look === "shock") dot(0, 58, 20, 27, mouth);
    if (look === "squeeze") line("M-24 52 L24 52", 11, mouth);
    if (look === "awe") dot(0, 52, 16, 19, mouth);
    if (look === "angry") line("M-28 62 L-14 46 L0 60 L14 46 L28 62", 11, mouth);
    g.restore();
  });
});

// Little signs over a figure, readable from the back of the room: all on one sheet, drawn as flat pictures
export const MARKS = { ask: 0, dots: 1, bang: 2, check: 3, note: 4, heart: 5, sweat: 6, tear: 7, zed: 8, spark: 9, star: 10, cloud: 11, anger: 12 };
const markSheet = () => picture(4 * 160, 4 * 160, (g) => {
  g.lineCap = g.lineJoin = "round"; g.textAlign = "center"; g.textBaseline = "middle";
  const both = (d: string, fill: string, edge = "#0b1a44", w = 9) => { const q = new Path2D(d); g.strokeStyle = edge; g.lineWidth = w * 2; g.stroke(q); g.fillStyle = fill; g.fill(q); };
  const bold = (d: string, w: number, c: string) => { const q = new Path2D(d); g.strokeStyle = "#0b1a44"; g.lineWidth = w + 18; g.stroke(q); g.strokeStyle = c; g.lineWidth = w; g.stroke(q); };
  const bubble = () => { both("M80 14 C126 14 146 40 146 68 C146 98 122 120 80 120 C72 120 64 119 57 117 C48 134 34 142 22 144 C31 132 33 120 31 107 C20 97 14 84 14 68 C14 40 36 14 80 14Z", "#ffffff", "#0b1a44", 5); };
  Object.keys(MARKS).forEach((m, i) => {
    g.save(); g.translate((i % 4) * 160, Math.floor(i / 4) * 160);
    if (m === "ask") { bubble(); g.strokeStyle = "#1c4fd0"; g.lineWidth = 15; g.stroke(new Path2D("M60 50 C60 32 100 32 100 53 C100 68 80 68 80 82")); g.fillStyle = "#1c4fd0"; g.beginPath(); g.arc(80, 102, 9, 0, 7); g.fill(); }
    if (m === "dots") { bubble(); g.fillStyle = "#1c4fd0"; for (const x of [48, 80, 112]) { g.beginPath(); g.arc(x, 68, 11, 0, 7); g.fill(); } }
    if (m === "bang") { both("M62 18 L98 18 L90 98 L70 98Z", "#ffd23c"); both("M80 114 m-15 0 a15 15 0 1 0 30 0 a15 15 0 1 0 -30 0", "#ffd23c"); }
    if (m === "check") { both("M80 14 a66 66 0 1 0 .1 0Z", "#17b34a", "#ffffff", 6); g.strokeStyle = "#fff"; g.lineWidth = 19; g.stroke(new Path2D("M48 82 L72 106 L114 58")); }
    if (m === "note") { bold("M62 114 L62 38 L120 26 L120 100", 14, "#ffe08a"); for (const [x, y] of [[48, 116], [106, 102]]) { g.fillStyle = "#0b1a44"; g.beginPath(); g.ellipse(x, y, 29, 23, -0.3, 0, 7); g.fill(); g.fillStyle = "#ffe08a"; g.beginPath(); g.ellipse(x, y, 20, 15, -0.3, 0, 7); g.fill(); } }
    if (m === "heart") both("M80 136 C28 98 16 70 24 48 C34 22 68 24 80 52 C92 24 126 22 136 48 C144 70 132 98 80 136Z", "#ff4d79", "#ffffff", 6);
    if (m === "sweat") both("M80 18 C104 60 122 82 122 104 C122 128 103 142 80 142 C57 142 38 128 38 104 C38 82 56 60 80 18Z", "#5cc4ff", "#ffffff", 6);
    if (m === "tear") both("M80 34 C98 70 110 86 110 104 C110 122 97 134 80 134 C63 134 50 122 50 104 C50 86 62 70 80 34Z", "#8fdcff", "#1c5fc0", 4);
    if (m === "zed") bold("M46 40 L114 40 L46 120 L114 120", 17, "#cfe6ff");
    if (m === "spark") both("M80 10 C86 58 102 74 150 80 C102 86 86 102 80 150 C74 102 58 86 10 80 C58 74 74 58 80 10Z", "#fff6c8", "#ffc93c", 3);
    if (m === "cloud") { both("M40 100 C14 100 12 66 38 64 C38 36 76 28 88 50 C108 34 136 50 128 72 C152 78 146 100 124 100Z", "#56658c", "#0b1a44", 5); g.strokeStyle = "#8fc8ff"; g.lineWidth = 8; for (const x of [48, 78, 108]) g.stroke(new Path2D(`M${x} 114 L${x - 8} 138`)); }
    if (m === "anger") for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bold(`M${80 + x * 14} ${80 + y * 56} Q${80 + x * 14} ${80 + y * 14} ${80 + x * 56} ${80 + y * 14}`, 17, "#ff3b3b");
    if (m === "star") { let d = ""; for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU - Math.PI / 2, r = k % 2 ? 28 : 62; d += `${k ? "L" : "M"}${80 + Math.cos(a) * r} ${84 + Math.sin(a) * r}`; } both(d + "Z", "#ffd23c", "#7a4a00", 5); }
    g.restore();
  });
});
export class Marks {
  mesh: THREE.InstancedMesh; private pic: THREE.InstancedBufferAttribute; private map = markSheet(); private mat: THREE.ShaderMaterial; private geo = new THREE.PlaneGeometry(1, 1);
  constructor(root: THREE.Object3D, private max: number) {
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms: { map: { value: this.map } },
      vertexShader: "attribute vec4 iPic;varying vec2 u;varying float k;void main(){u=vec2((iPic.x+uv.x)/4.,1.-(iPic.y+1.-uv.y)/4.);k=iPic.z;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}",
      fragmentShader: "uniform sampler2D map;varying vec2 u;varying float k;void main(){vec4 c=texture2D(map,u);if(c.a<.01)discard;gl_FragColor=vec4(c.rgb*k,c.a);}",
    });
    this.pic = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.pic.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute("iPic", this.pic);
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, max); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 3; root.add(this.mesh);
  }
  begin() { this.mesh.count = 0; }
  add(m: THREE.Matrix4, pic: number, light: number) { const k = this.mesh.count; if (k >= this.max) return; this.mesh.count++; this.mesh.setMatrixAt(k, m); this.pic.setXYZW(k, pic % 4, Math.floor(pic / 4), light, 1); }
  end() { this.mesh.instanceMatrix.needsUpdate = true; this.pic.needsUpdate = true; }
  dispose() { this.geo.dispose(); this.mesh.dispose(); this.mat.dispose(); this.map.dispose(); }
}

// How it moves, in units of its radius. The hands: [out to its side, up, forward]; r is on the right of the picture
type Hand = [number, number, number];
export type Act = { x: number; y: number; tall: number; tilt: number; lean: number; turn: number;
  up: number; spin: number; flip: number; roll: number; // tricks: all of it lifted, then turned about its middle: like a top, head over heels, or sideways
  split: number; // its legs apart, 0–1
  r: Hand; l: Hand; face: number; marks: number; mark: { pic: number; x: number; y: number; size: number; rot: number }[] };
const act: Act = { x: 0, y: 0, tall: 1, tilt: 0, lean: 0, turn: 0, up: 0, spin: 0, flip: 0, roll: 0, split: 0, r: [0, 0, 0], l: [0, 0, 0], face: 0, marks: 0, mark: Array.from({ length: 4 }, () => ({ pic: 0, x: 0, y: 0, size: 0, rot: 0 })) };
export function move(p: TokenPose, i: number, now: number): Act {
  const a = act, s = p.felt, h = hash(i), t = now + h * 9, side = h > 0.5 ? 1 : -1, w = ss(0, 0.35, s), F = FACES, sin = Math.sin;
  const shut = (t % (2.8 + h * 1.6)) < 0.13, eyes = (f: number) => (shut ? F.blink : f);
  a.x = a.y = a.lean = a.up = a.spin = a.flip = a.roll = a.split = 0; a.marks = 0; a.tall = 1 + 0.012 * sin(t * 2.2); a.tilt = 0.045 * sin(t * 1.3); a.turn = 0.13 * sin(t * 0.8); a.face = eyes(F.open);
  const to = (o: Hand, x: number, y: number, z: number, k = w) => { o[0] = mix(o[0], x, k); o[1] = mix(o[1], y, k); o[2] = mix(o[2], z, k); };
  const hands = (x: number, y: number, z: number, k = w) => { to(a.r, x, y, z, k); to(a.l, x, y, z, k); };
  const near = side > 0 ? a.r : a.l, off = side > 0 ? a.l : a.r; // the hand it uses, and the other
  const mark = (pic: number, x: number, y: number, size: number, rot = 0) => { if (a.marks < 4 && size > 0.01) Object.assign(a.mark[a.marks++], { pic, x, y, size, rot }); };
  // a sign that pops up at the shoulder, stays `long` seconds, and goes
  const pop = (pic: number, at: number, long: number, size = 0.62, x = side * 0.98, y = 1.12) => { const u = at / 0.22, k = at < 0 || at > long ? 0 : Math.min(1, u) * (1 + 0.5 * Math.max(0, 1 - Math.abs(u - 1))) * ss(long, long - 0.15, at); mark(pic, x, y + 0.04 * sin(t * 3), size * k, 0.08 * sin(t * 2.3)); };
  const hop = (at: number, long: number, high: number) => { const u = at / long; if (u < 0) return 0; const up = u < 1 ? sin(u * Math.PI) : 0; a.y += high * up; a.tall += 0.14 * up - (u >= 1 ? 0.17 * Math.exp(-(at - long) * 7) * Math.cos((at - long) * 17) : 0); return up; };
  const wave = (o: Hand, k = w) => to(o, 1.2 + 0.16 * sin(t * 11), 0.78, 0.25, k);
  const look = (d: number, k = 1) => { a.turn = 0.3 * d * k; a.face = eyes(d < 0 ? F.left : F.right); };
  const clap = (k = w) => { const b = t * 8.5, open = Math.abs(sin(b)); a.face = eyes(F.happy); a.y += 0.13 * Math.abs(sin(b / 2)) * k; a.tilt = 0.07 * sin(b / 2) * k; hands(0.19 + 0.5 * open, 0.27, 1.06 - 0.12 * open, k); };
  const cheer = (k = w, high = 0.3) => { const b = t * 5.2; a.face = F.happy; a.y += high * Math.abs(sin(b)) * k; a.tall = 1 + (0.14 * Math.abs(sin(b)) - 0.07) * k; a.tilt = 0.1 * sin(b) * k; hands(1.13, 0.74 + 0.12 * sin(t * 10.4), 0.2, k); };
  // ---- tricks: `at` seconds into one of `long` seconds; before and after it they do nothing ----
  const bump = (at: number) => { if (at > 0) a.tall -= 0.24 * Math.exp(-at * 7) * Math.cos(at * 17); }; // down again
  const leap = (at: number, long: number, high: number) => { const u = at / long; if (u <= 0) return -1; if (u >= 1) { if (at < long + 0.8) bump(at - long); return -1; } a.up += high * 4 * u * (1 - u); a.tall += 0.1 * sin(u * Math.PI); return u; };
  const flip = (at: number, long = 0.8, high = 1.6, turns = 1) => { const u = leap(at, long, high); if (u < 0) return; a.flip = -TAU * turns * ss(0.08, 0.92, u); a.face = F.happy; a.tilt = a.turn = 0; hands(0.72, 0.1, 0.85, sin(u * Math.PI)); };
  const twirl = (at: number, long = 0.8, high = 0.9, turns = 2) => { const u = leap(at, long, high); if (u < 0) return; a.spin = side * TAU * turns * (1 - (1 - u) ** 1.7); a.face = F.happy; a.tilt = a.turn = 0; hands(0.5, 1.12, 0.2, sin(u * Math.PI)); };
  const wheel = (at: number, long = 0.9) => { const u = leap(at, long, 0.7); if (u < 0) return; a.roll = -side * TAU * ss(0, 1, u); a.split = sin(u * Math.PI); a.face = F.happy; hands(1.1, 0.8, 0.2, sin(u * Math.PI)); };
  // over onto its head, round and round with its legs in the air, and up again; with `hold` it ends on one hand, quite still
  const headspin = (at: number, long = 2.6, hold = 0) => {
    if (at <= 0 || at >= long + hold) { if (at > 0 && at < long + hold + 0.8) bump(at - long - hold); return; }
    const over = ss(0, 0.35, at), back = ss(long + hold - 0.35, long + hold, at), still = hold ? ss(long - 0.55, long - 0.3, at) : 0, u = clamp((at - 0.2) / (long - 0.6));
    a.roll = side * (Math.PI * over + Math.PI * back - 0.62 * still * (1 - back)); a.up = 0.62 * over * (1 - back) + 0.5 * sin(over * Math.PI) + 0.5 * sin(back * Math.PI);
    a.spin = side * TAU * 5 * (1 - (1 - u) ** 1.6); a.split = over * (1 - back) * (0.75 + 0.25 * sin(at * 16) * (1 - still)); a.tilt = a.turn = a.lean = 0; a.y = 0; a.tall = 1;
    a.face = still > 0.5 ? F.proud : F.happy; hands(1.16, 0.62, 0.15, over * (1 - back)); if (still > 0) { to(near, 0.95, -0.4, 0.5, still); pop(MARKS.spark, at - long + 0.3, hold, 0.8, -side * 1.1, 1.0); }
  };
  const trick = (which: number, at: number) => { const n = Math.floor(which * 5); if (n === 0) flip(at); else if (n === 1) twirl(at); else if (n === 2) wheel(at); else if (n === 3) twirl(at, 0.95, 1.5, 3); else flip(at, 1, 2.1, 2); };
  const born = Math.round(now - s); // another trick each time, the same all through it
  const rest = -0.3 + 0.03 * sin(t * 2.2 - 0.6); a.r[0] = a.l[0] = 1.08; a.r[1] = a.l[1] = rest; a.r[2] = a.l[2] = 0.3;

  switch (p.feel) {
    case "sleep": {
      a.tall = 0.89 + 0.03 * sin(t * 1.5); a.tilt = side * 0.13; a.turn = 0; hands(1, -0.55, 0.42, 1); a.face = F.sleep;
      for (const k of [0, 0.5]) { const u = (now * 0.32 + h + k) % 1; mark(MARKS.zed, 0.75 + 0.3 * u + 0.05 * sin(u * 9), 0.85 + 0.6 * u, (0.26 + 0.2 * u) * Math.min(1, u * 5, (1 - u) * 4), 0.2 * sin(u * 7)); }
      break;
    }
    case "join": {
      if (p.team === false && s > 2.5) { const u = (t % 3.2) / 3.2; mark(MARKS.dots, side * 0.95, 1.3 + 0.05 * sin(t * 2.2), 0.85 * Math.min(1, u * 12, (1 - u) * 12 + 0.75)); } // still thinking of a name
      if (s < 2.5) { // awake with a great hop: hello!
        const g = ss(0.7, 0.95, s) * ss(2.5, 2.2, s); a.face = s < 0.2 ? F.wide : F.happy; a.turn = 0; if (h < 0.5) twirl(s, 0.65, 1.3); else flip(s, 0.65, 1.3); wave(near, g); a.tilt = -side * 0.1 * g;
        for (const [k, x, y] of [[0, -1.15, 0.75], [0.12, 1.2, 0.45], [0.22, 0.2, 1.75]]) pop(MARKS.spark, s - 0.1 - k, 0.9, 0.6, x, y);
        break;
      }
      const ola = (now % 21) - 0.08 * i; // now and then a wave runs along the row
      if (ola > 0 && ola < 0.95) { const k = sin((ola / 0.95) * Math.PI); a.y = 0.45 * k; a.tall += 0.14 * k; a.face = F.happy; hands(1.05, 1.0, 0.2, k); break; }
      const per = 4.3 + h * 1.4, n = Math.floor(t / per), u = t - n * per, k = ss(0, 0.35, u) * ss(per, per - 0.4, u), what = Math.floor(hash(i * 7.3 + n * 3.1) * 8);
      if (what === 1 || what === 2) { look(what === 1 ? -1 : 1, k); if (u > 1.6 && u < 2.6) a.face = F.happy; } // a word with its neighbour
      if (what === 3) { wave(near, k); a.face = eyes(F.happy); a.tilt = -side * 0.08 * k; }
      if (what === 4) { const y = ss(0.4, 1, u) * ss(2.9, 2.3, u); if (y > 0.3) a.face = F.yawn; a.tall += 0.09 * y; a.lean = -0.12 * y; to(near, 0.5, 0.62, 0.98, y); to(off, 1.1, 0.95, 0.1, y); }
      if (what === 5) { const b = t * 4.6; a.face = F.happy; a.tilt = 0.16 * sin(b) * k; a.x = 0.1 * sin(b) * k; a.y = 0.07 * Math.abs(sin(b)) * k; to(a.r, 1.1, 0.25 + 0.4 * sin(b), 0.4, k); to(a.l, 1.1, 0.25 - 0.4 * sin(b), 0.4, k); pop(MARKS.note, u - 0.3, per - 0.8, 0.5); }
      if (what === 0) headspin(u - 0.4, 2.4);
      if (what === 7) { if (hash(n + i * 5) < 0.5) twirl(u - 0.5); else wheel(u - 0.5); wave(near, ss(1.6, 1.8, u) * ss(per, per - 0.4, u)); }
      if (what === 6) { a.y = 0.2 * Math.abs(sin(t * 4.4)) * k; a.face = eyes(F.happy); hands(1.12, 0.05, 0.3, k); }
      break;
    }
    case "named": { // through the air with a trick, landing on its board at .6, then showing itself round
      const k = ss(0.6, 0.85, s), look = p.look ?? 0, b = s * 9; a.tilt = a.turn = 0; a.face = F.happy;
      if (look === 1) { // rocking to and fro
        a.tilt = 0.2 * sin(b) * k; a.x = 0.12 * sin(b) * k; a.y = 0.1 * Math.abs(sin(b)) * k; to(a.r, 1.1, 0.35 + 0.5 * sin(b), 0.4, k); to(a.l, 1.1, 0.35 - 0.5 * sin(b), 0.4, k);
        twirl(s, 0.62, 0.4, 2); pop(MARKS.note, s - 0.7, 1.7, 0.6, 1.35, 0.9); pop(MARKS.note, s - 1, 1.5, 0.45, -1.35, 1.1);
      } else if (look === 2) { // proud, with a wave of the hand
        a.face = F.proud; to(off, 0.95, -0.35, 0.5, k); wave(near, k); a.tilt = -side * 0.12 * k; wheel(s, 0.62); twirl(s - 1.5, 0.7, 0.6, 1); pop(MARKS.star, s - 0.65, 1.7, 0.75, -side * 1.35, 0.9);
      } else if (look === 3) { // hopping round and round
        cheer(k, 0.1); twirl(s, 0.62, 0.3, 3); twirl(s - 0.95, 0.6, 0.45, 1); for (const [q, x, y] of [[0.62, -1.3, 0.6], [0.8, 1.35, 0.9], [0.98, -1.1, 1.3]]) pop(MARKS.spark, s - q, 1.1, 0.6, x, y);
      } else if (look === 4) { clap(k); flip(s, 0.62, 0.3, 2); pop(MARKS.heart, s - 0.65, 1.8, 0.65, 1.3, 0.95); pop(MARKS.heart, s - 0.95, 1.5, 0.45, -1.3, 1.15); }
      else { cheer(k, 0.16); wave(near, k); flip(s, 0.62, 0.5); pop(MARKS.spark, s - 0.6, 0.9, 0.7, -1.3, 0.8); pop(MARKS.spark, s - 0.75, 0.9, 0.5, 1.4, 1.1); pop(MARKS.note, s - 1.2, 1.2, 0.5); }
      break;
    }
    case "listen": {
      const nod = Math.max(0, sin(t * 2.4)) * (sin(t * 0.7) > -0.2 ? 1 : 0); a.lean = 0.13 * nod; a.turn *= 0.6; a.face = eyes(sin(t * 0.5 + h * 6) > 0.6 ? F.happy : F.open); hands(0.8, -0.42, 0.72); break;
    }
    case "pump": {
      const b = t * 6.2, k = sin(b); a.face = F.proud; a.y = 0.2 * Math.abs(k) * w; a.tilt = 0.09 * k * w; to(a.r, 1.02, 0.35 + 0.6 * Math.max(0, k), 0.45); to(a.l, 1.02, 0.35 + 0.6 * Math.max(0, -k), 0.45); pop(MARKS.bang, (t * 0.8) % 2.4, 1.3);
      const q = (s + 0.1 * (i % 6)) % 3.2; if (q < 1.7) { a.y = a.tilt = 0; trick(hash(i * 1.9 + Math.floor((s + 0.1 * (i % 6)) / 3.2)), q - 0.15); } break;
    }
    case "think": {
      const per = 3.6 + h, n = Math.floor(t / per), u = t - n * per, d = hash(n + i * 3.3);
      a.tilt = side * (0.13 + 0.03 * sin(t * 1.1)); a.lean = -0.05; a.turn = side * 0.12; to(near, 0.66, 0.24, 0.92); to(off, 0.86, -0.5, 0.62); // the chin in its hand
      a.face = eyes(d < 0.45 ? F.up : d < 0.65 ? F.left : d < 0.85 ? F.right : F.squeeze);
      pop(d < 0.55 ? MARKS.ask : MARKS.dots, u - 0.2, per - 0.5, 0.74, 0.86, 1.3); break;
    }
    case "hurry": {
      const b = t * 9, d = Math.floor(t * 1.7) % 2 ? 1 : -1; a.x = 0.03 * sin(t * 41); a.y = 0.08 * Math.abs(sin(b)); a.turn = 0.32 * d; a.tilt = 0.05 * sin(b); a.face = Math.floor(t * 0.85) % 3 === 2 ? F.shock : d < 0 ? F.left : F.right;
      to(a.r, 1.12, 0.3 + 0.3 * sin(t * 17), 0.35); to(a.l, 1.12, 0.3 - 0.3 * sin(t * 17), 0.35);
      for (const k of [0, 0.5]) { const u = (t * 1.5 + k) % 1; mark(MARKS.sweat, (k ? -1 : 1) * (0.8 + 0.45 * u), 1.02 + 0.45 * sin(u * 2.6), 0.5 * Math.min(1, u * 5, (1 - u) * 4), (k ? 1 : -1) * 0.7); }
      break;
    }
    case "done": {
      if (s < 2) { const g = ss(0.7, 0.85, s) * ss(2, 1.7, s); a.face = F.happy; a.turn = 0; to(near, 0.98, 1.0, 0.3, g); to(off, 1.0, -0.12, 0.35, g); a.tilt = -side * 0.1 * g; trick(hash(i * 2.9 + born), s); pop(MARKS.check, s - 0.08, 1.75, 0.85, -side * 0.82, 1.22); break; }
      const per = 4 + h * 1.5, n = Math.floor(t / per), u = t - n * per, d = hash(n * 5.1 + i), k = ss(0, 0.35, u) * ss(per, per - 0.4, u); hands(1.0, -0.2, 0.42, 1); // at ease, hands on its hips
      a.face = eyes(d < 0.35 ? F.proud : F.open);
      if (d > 0.35 && d < 0.7) { const b = t * 3.4; a.tilt = 0.09 * sin(b) * k; a.face = F.happy; pop(MARKS.note, u - 0.3, per - 0.8, 0.46); } // humming
      if (d < 0.12) headspin(u - 0.3, 2.3, 0.8); // so sure of its answer
      if (d >= 0.7) look(d < 0.85 ? -1 : 1, k); // how are the others doing?
      break;
    }
    case "whee": a.face = F.happy; a.spin = side * TAU * 2 * ss(0.15, 1.35, s); break; // the flight itself is below
    case "nervous": {
      if (s < 1.25) { // down with a bump, seeing stars
        a.tall = 1 - 0.32 * Math.exp(-s * 6) * Math.cos(s * 16); a.face = F.dizzy; a.tilt = 0.14 * sin(s * 9) * (1 - s / 1.25); hands(1.12, 0.1, 0.4, 1);
        for (let k = 0; k < 3; k++) { const b = s * 6 + (k * TAU) / 3; mark(MARKS.star, 0.62 * Math.cos(b), 1.24 + 0.13 * sin(b), 0.3 * ss(0, 0.15, s) * ss(1.25, 1.05, s)); }
        break;
      }
      const per = 1.7 + h, n = Math.floor(t / per), d = hash(n + i * 1.7); a.x = 0.012 * sin(t * 31); a.tall = 0.96; hands(0.66 + 0.02 * sin(t * 13), 0.3 + 0.03 * sin(t * 17), 0.86, 1); a.face = eyes(d < 0.3 ? F.left : d < 0.6 ? F.right : d < 0.75 ? F.up : F.wide); a.turn = d < 0.3 ? -0.2 : d < 0.6 ? 0.2 : 0;
      if (d > 0.7) pop(MARKS.sweat, t - n * per, per, 0.34, side * 0.92, 0.95); break;
    }
    case "tense": {
      const k = p.near; a.x = 0.022 * sin(t * 43) * w; a.tilt = 0.022 * sin(t * 37) * w; a.tall = mix(a.tall, 0.94, w) + 0.2 * k; a.y = 0.3 * k; a.turn = 0; a.face = k > 0.4 ? F.shock : F.wide; hands(0.98, 0.16 + 0.03 * sin(t * 51), 0.52); hands(1.14, 0.75, 0.2, k);
      if (k > 0.25) mark(MARKS.bang, side * 0.95, 1.2, 0.72 * ss(0.25, 0.6, k)); break;
    }
    case "joy": {
      if (p.crown) { a.tall = 1; a.tilt = 0; a.turn *= 0.5; a.face = eyes(F.happy); wave(near); to(off, 0.98, -0.16, 0.4); a.spin = side * TAU * ss(0, 0.9, (s % 6) - 4.6); break; } // the crown is drawn elsewhere, so the king only waves, and turns on the spot
      const c = s % 9.4; if (c < 5.8) { // its whole routine, then a cheer to the front, and again
        a.y = a.tilt = 0; a.face = F.happy; const g = (from: number, till: number) => ss(from, from + 0.15, c) * ss(till, till - 0.15, c);
        const R = ROUTINE; if (c < R.spin - 0.1) flip(c - R.flip, 0.9, 1.7); else if (c < R.twirl - 0.05) headspin(c - R.spin, 2.2, 1); else twirl(c - R.twirl, 0.85, 1.3, 3);
        hands(1.13, 0.85, 0.2, g(5.45, 5.8)); if (c > R.spin && c < R.twirl) break;
      } else cheer(w, 0.42);
      if (p.turn !== undefined) a.turn = 0;
      const u = (t * 0.7) % 1; mark(Math.floor(t * 0.7) % 2 ? MARKS.heart : MARKS.note, (Math.floor(t * 0.7) % 2 ? -1 : 1) * 1.02, 0.95 + 0.75 * u, 0.5 * Math.min(1, u * 6, (1 - u) * 4), 0.25 * sin(u * 6)); break;
    }
    case "glad": { // 3位 is glad, 2位 a little prouder: it stands higher (world.ts gilds them .55 and .12)
      cheer(w, p.gilt > 0.3 ? 0.14 : 0.22); if (p.gilt > 0.3) { wave(near); to(off, 0.98, -0.16, 0.4); } pop(MARKS.note, (t * 0.9) % 2.6, 1.5, 0.45);
      const q = s % 6; if (q > 1.2 && q < 2.9) { a.y = a.tilt = 0; if (p.gilt > 0.3) twirl(q - 1.25, 0.9, 0.9, 2); else flip(q - 1.25, 0.9, 1.3); } if (q > 3.6 && q < 5) { a.y = a.tilt = 0; twirl(q - 3.65, 0.8, 0.8, 2); } break;
    }
    case "close": { // so nearly!
      if (s < 0.75) { hop(s, 0.4, 0.4); a.face = F.wide; hands(1.12, 0.6, 0.3, w); pop(MARKS.bang, s, 0.75); break; }
      if (s < 3.2) { const k = ss(0.75, 1, s), b = sin(s * 15) * Math.exp(-(s - 0.75) * 1.1); a.face = F.squeeze; a.lean = 0.14 * k; a.tall = 1 - 0.07 * k; a.tilt = side * 0.08; to(near, 0.74, 0.32 + 0.22 * b, 0.88, k); to(off, 0.95, -0.5, 0.4, k); pop(MARKS.sweat, s - 0.9, 1.8, 0.4, -side * 0.95, 0.98); break; }
      clap(ss(3.2, 3.6, s)); break;
    }
    case "last": {
      if (s < 1) { a.y = 0.28 * Math.exp(-s * 5) * Math.abs(sin(s * 9)); a.tall = 1.1; a.turn = a.tilt = 0; a.face = F.shock; hands(0.9, 0.42, 0.72, ss(0, 0.12, s)); pop(MARKS.bang, s, 1, 0.8); break; }
      const k = ss(1, 1.7, s); a.tall = mix(1.1, 0.86, k); a.lean = 0.16 * k; a.tilt = side * 0.08 * k + 0.02 * sin(t * 0.9); a.turn *= 0.4; a.face = F.cry; hands(0.96, -0.66, 0.4, k); const down = ss(1.15, 1.5, s) * ss(6.2, 5.7, s); a.roll = side * 1.42 * down; a.up = -0.12 * down + 0.16 * Math.abs(sin((s - 1.5) * 9)) * Math.exp(-(s - 1.5) * 5) * (s > 1.5 ? 1 : 0); a.split = 0.5 * down;
      for (const q of [0, 0.5]) { const u = (t * 0.75 + q) % 1; mark(MARKS.tear, (q ? -1 : 1) * (0.86 + 0.12 * u), 0.5 - 1.1 * u * u, 0.32 * k * Math.min(1, u * 6, (1 - u) * 5)); }
      break;
    }
    case "buried": {
      if (s < 0.3) { a.face = F.shock; a.lean = -0.15; hands(0.7, 1.05, 0.4, ss(0, 0.15, s)); pop(MARKS.bang, s, 0.4); break; } // what is that up there?
      const e = s - 0.3, shake = ss(3.4, 3.6, s) * ss(4.6, 4.4, s); a.tall = 0.93 - 0.4 * Math.exp(-e * 7) * Math.cos(e * 15); a.turn = 0.35 * sin(t * 22) * shake; a.tilt = side * 0.07 + 0.05 * sin(t * 1.1); hands(1.12, -0.1, 0.5, 1);
      a.face = s < 1.8 ? F.dizzy : shake > 0.2 ? F.squeeze : eyes(s < 3.4 ? F.up : F.sad);
      if (s < 1.8) for (let k = 0; k < 3; k++) { const b = s * 6 + (k * TAU) / 3; mark(MARKS.star, 0.62 * Math.cos(b), 1.24 + 0.13 * sin(b), 0.3 * ss(0.3, 0.45, s) * ss(1.8, 1.6, s)); }
      break;
    }
    case "boast": { // one great hop, then hands on its hips and its nose in the air; now and then a trick
      const q = (s + h * 5) % 8.5;
      if (s < 1.1) { flip(s, 0.95, 1.5); break; }
      if (q > 5.6 && q < 7.4) { trick(hash(i * 2.1 + Math.round((s + h * 5 - q) * 3)), q - 5.7); break; }
      const ha = Math.max(0, sin(t * 0.9)), b = Math.abs(sin(t * 7)) * ha; a.lean = -0.2 - 0.05 * b; a.tall = 1.06 + 0.04 * b; a.turn = 0.22 * sin(t * 0.7); a.tilt = 0.05 * sin(t * 1.4); a.face = ha > 0.45 ? F.happy : F.proud;
      hands(1.02, -0.14, 0.5, 1); if (h > 0.55) to(near, 1.05, 0.72 + 0.1 * sin(t * 5), 0.45, ss(0.2, 0.6, sin(t * 0.6)));
      pop(MARKS.spark, (t * 0.9) % 2.4, 1.4, 0.6); break;
    }
    case "gloom": { // it can't be! Then down on its hands under a cloud of its own, or flat on its side
      if (s < 0.8) { a.y = 0.25 * Math.exp(-s * 5) * Math.abs(sin(s * 9)); a.tall = 1.08; a.turn = a.tilt = 0; a.face = F.shock; hands(0.86, 0.5, 0.66, ss(0, 0.12, s)); pop(MARKS.bang, s, 0.8, 0.7); break; }
      const k = ss(0.8, 1.5, s), sob = sin(t * 5) * (sin(t * 0.8) > 0 ? 1 : 0.2); a.face = F.cry; a.turn = 0;
      if (h < 0.3) { a.roll = side * 1.42 * k; a.up = -0.12 * k; a.split = 0.4 * k; a.tall = 0.95 + 0.02 * sob; hands(0.96, -0.5, 0.45, k); }
      else { const hit = h > 0.65 ? Math.max(0, sin(t * 6)) * (sin(t * 0.9) > 0.1 ? 1 : 0) : 0; a.lean = (0.1 + 0.05 * sob) * k; a.tall = 1 - 0.2 * k; a.tilt = side * 0.05; hands(0.66, -0.62, 0.92, k); to(near, 0.66, -0.62 + 0.5 * hit, 0.95, k); }
      mark(MARKS.cloud, 0.06 * sin(t * 0.9), 1.75 + 0.05 * sin(t * 1.7), 1.5 * k);
      for (const z of [0, 0.5]) { const u = (t * 0.8 + z) % 1; mark(MARKS.tear, (z ? -1 : 1) * (0.8 + 0.2 * u), 0.35 - 1 * u * u, 0.32 * k * Math.min(1, u * 6, (1 - u) * 5)); }
      break;
    }
    case "missed": a.tall = mix(1, 0.9, w); a.lean = 0.12 * w; a.tilt = side * 0.07 * w; a.turn *= 0.4; a.face = F.sad; hands(0.96, -0.62, 0.4); break;
    case "clap": { const per = 3.4 + h * 2; const n = Math.floor(t / per), d = hash(n + i * 2.3), u = t - n * per; if (d > 0.72) { cheer(); if (u < 1.9) { a.y = a.tilt = 0; a.tall = 1; trick(hash(n * 3.7 + i), u - 0.1); } } else if (d > 0.5) cheer(); else clap(); break; } // some of them cheer, in turn
    case "pray": { a.face = hash(i * 3.7) < 0.3 ? F.shock : F.squeeze; a.x = 0.012 * sin(t * 40); a.lean = 0.1 * w; a.tall = 0.95; a.turn = 0;
      if (hash(i * 3.7) < 0.3) hands(0.5, 0.58 + 0.04 * sin(t * 3), 0.99); // can't look
      else hands(0.15, 0.32, 1.08); break; }
    case "glare": { // fists up, bobbing, snarling at the others
      const b = t * 7; a.face = shut ? F.squeeze : F.angry; a.turn = 0; a.lean = 0.16 * w; a.y = 0.09 * Math.abs(sin(b)); a.x = 0.05 * sin(b); a.tilt = 0.05 * sin(b);
      to(a.r, 0.62, 0.12 + 0.12 * sin(b), 0.95 + 0.22 * Math.max(0, sin(t * 9))); to(a.l, 0.62, 0.12 - 0.12 * sin(b), 0.95 + 0.22 * Math.max(0, -sin(t * 9))); pop(MARKS.anger, (t * 0.9) % 2.2, 1.5, 0.75); break;
    }
    case "brawl": { // every way up, hitting out at anything
      const n = Math.floor(t * 5); a.face = [F.angry, F.squeeze, F.shock, F.dizzy, F.angry][Math.floor(hash(n + i * 7) * 5)]; a.turn = 0.4 * sin(t * 9); a.roll = 0.9 * sin(t * 6.5 + h * 9); a.split = 0.7;
      to(a.r, 1.1, 0.5 + 0.5 * sin(t * 23), 0.6, 1); to(a.l, 1.1, 0.5 - 0.5 * sin(t * 23), 0.6, 1); break;
    }
    case "flung": { a.face = F.dizzy; a.turn = 0; a.roll = side * s * 9; a.split = 0.8; hands(1.15, 0.8, 0.2, 1);
      for (let k = 0; k < 3; k++) { const b = s * 6 + (k * TAU) / 3; mark(MARKS.star, 0.7 * Math.cos(b), 1.3 + 0.13 * sin(b), 0.36); } break; }
    case "awe": { a.face = shut ? F.blink : F.awe; a.lean = -0.13 * w; a.tall = 1.04 + 0.02 * sin(t * 1.6); a.y = 0.06 * sin(t * 1.4); hands(0.88, 0.36, 0.72); pop(MARKS.spark, (t * 0.8) % 2.6, 1.5, 0.5); break; }
    case "soar": { a.face = F.happy; a.tall = 1 + 0.16 * w; a.turn = 0.12 * sin(t * 1.7); a.lean = 0.12 * w; a.tilt = (-side * 0.3 + 0.12 * sin(t * 2.4)) * w; to(near, 0.42, 1.32, 0.55); to(off, 1.02, -0.72, -0.1);
      const per = 3.4 + 2 * h, u = (s + h * 4) % per; if (s > 1.6) { if (h < 0.4) a.flip = -TAU * ss(0, 0.9, u); else a.spin = side * TAU * 2 * ss(0, 1.1, u); } break; }
  }
  if (p.fly && p.feel !== "soar") { // stretched, hands ahead, fanning out like the dial it flies to
    const k = p.fly; a.tall = mix(a.tall, 1.17, k); a.tilt = mix(a.tilt, -Math.max(-1, Math.min(1, p.x / 9)) * 0.42, k); a.lean = mix(a.lean, 0.1, k); a.turn *= 1 - k; hands(0.86, 1.02, 0.2, k); if (k > 0.3) { a.face = F.happy; a.marks = 0; }
  }
  return a;
}

// Where that puts it: `stand` turned to the camera with its middle at 0, `body` also squashed and tilted about its feet
const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), v = V(0, 0, 0), s3 = V(1, 1, 1), tmp = new THREE.Matrix4(), q2 = new THREE.Quaternion(), UP = V(0, 1, 0), ACROSS = V(1, 0, 0), OUT = V(0, 0, 1);
const still = new THREE.Matrix4(); // as `stand`, but not turning with its tricks: for the signs
export const stand = new THREE.Matrix4(), body = new THREE.Matrix4();
export function place(p: TokenPose, a: Act, cam: THREE.Camera) {
  const dx = cam.position.x - p.x, dy = cam.position.y - p.y, dz = cam.position.z - p.z;
  e.set(-0.75 * Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz) + (p.turn ?? 0), 0);
  stand.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e), s3.setScalar(p.r)); still.copy(stand);
  if (a.up || a.spin || a.flip || a.roll) stand.multiply(tmp.compose(v.set(0, a.up, 0), q.setFromAxisAngle(UP, a.spin).multiply(q2.setFromAxisAngle(ACROSS, a.flip)).multiply(q2.setFromAxisAngle(OUT, a.roll)), s3.setScalar(1)));
  const wide = 1 / Math.sqrt(a.tall); e.set(a.lean, a.turn, a.tilt);
  body.compose(v.set(a.x, a.y - 1, 0), q.setFromEuler(e), s3.set(wide, a.tall, wide)).multiply(tmp.makeTranslation(0, 1, 0)).premultiply(stand);
}
const m = new THREE.Matrix4();
export const spot = (base: THREE.Matrix4, x: number, y: number, z: number, size = 1, rx = 0, ry = 0, rz = 0) => m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s3.setScalar(size)).premultiply(base);

// its signs, over its shoulder and turned to the camera with it; they dim with the night, but never quite go out
export function signs(layer: Marks, p: TokenPose, a: Act) { for (let k = 0; k < a.marks; k++) { const m = a.mark[k]; layer.add(spot(still, m.x, m.y + a.y * 0.8 + a.up * 0.6, 0.62 + k * 0.01, m.size, 0, 0, m.rot), m.pic, 0.1 + 0.85 * Math.min(1, p.lit * 1.4)); } }
// not answered, but thinking: still dark, only its face is alive (toyMaterial's `aw`)
export const alive = (p: TokenPose) => p.dull > 0.5 && p.feel !== "sleep";

export function santaHat(side = 1, team = false) { // its tip falls to this side
  const Z = V(0, 0, 1), rim: THREE.Vector3[][] = [];
  for (let i = 0; i < 27; i++) { const a = (i / 27) * TAU; rim.push(Array.from({ length: 6 }, (_, j) => { const b = (j / 6) * TAU, f = 0.145 + 0.022 * Math.sin(a * 9 + j * 2.1); return V(Math.cos(a) * (0.62 + Math.cos(b) * f), Math.sin(b) * f, Math.sin(a) * (0.6 + Math.cos(b) * f)); })); }
  rim.push(rim[0].map((p) => p.clone()));
  return join([part(skin(rim), 0xffffff, 1, 0.05), part(sweep([[0, -0.05, 0, 0.63, 0.61], [side * 0.02, 0.28, 0, 0.5, 0.48], [side * 0.14, 0.52, 0, 0.3, 0.29], [side * 0.38, 0.62, 0, 0.17, 0.17], [side * 0.62, 0.45, 0, 0.08, 0.08]], Z, 9, 12), team ? 0xffffff : 0xd8101c, 0.8, team ? TEAM : 0.04), part(ball(0.165, side * 0.66, 0.36, 0, 1, 1, 1, 10), 0xffffff, 1, 0.05)]
    .map((g) => at(g, side * 0.03, 0.85, -0.05, -0.08, 0, side * -0.12)));
}
