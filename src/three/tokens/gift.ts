// A Christmas present with the table's number on a big seal: 6 papers x 4 patterns. Five draw calls for all tables:
// the box, the lid with its bow, the seal, the light around it, the sparkles. Unit = the token's radius; the box stands
// on y -0.92, the lid closes at 0.36–0.72, the bow sits on top. Everything that moves follows from the pose and the time.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { TokenMaker } from "../tokens";

const FOOT = -0.92, SHUT = 0.36, TOP = 0.72, HALF = 0.75, LID = 0.83, SEAL = 0.67, KNOT = 0.86;
const PAPERS = [ // paper, its pattern, the ribbon. No yellow: gold is for the winners
  [0xd01830, 0xffe9dc, 0xffd9a3], [0x0f8f4c, 0xd8ffd9, 0xe8203a], [0x6a35cf, 0xe4d2ff, 0xff8fc4],
  [0xf3e6d2, 0xe0364a, 0xd3172f], [0xee4f93, 0xffe6f1, 0x9df0dc], [0x1585e0, 0xe2f6ff, 0xf4f8ff],
].map((r) => r.map((c) => new THREE.Color(c)));
const NIGHT = new THREE.Color(0x223a63);

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- shapes: every vertex knows what it is (kind), how far across its ribbon it lies, how far down a loose end
const enum K { Box, Lid, Ribbon, Light, Bow }
type Shape = { pos: number[]; nor: number[]; uv: number[]; part: number[]; wide: number[] };
const shape = (): Shape => ({ pos: [], nor: [], uv: [], part: [], wide: [] });

function addBox(s: Shape, kind: K, w: number, y0: number, y1: number, seg: number, round: number, narrow = 1) {
  const g = new RoundedBoxGeometry(w, y1 - y0, w, seg, round), p = g.attributes.position, n = g.attributes.normal, per = p.count / 6;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + (y0 + y1) / 2, k = narrow + (1 - narrow) * (y - y0) / (y1 - y0), x = p.getX(i) * k, z = p.getZ(i) * k, face = Math.floor(i / per);
    s.pos.push(x, y, z); s.nor.push(n.getX(i), n.getY(i), n.getZ(i)); s.part.push(kind, 0, 0); s.wide.push(0, 0, 0);
    // one picture per side, at the same scale on the box and the lid
    const u = face < 2 ? (face ? z : -z) : face === 5 ? -x : x, v = face === 2 || face === 3 ? z : y + 0.1;
    s.uv.push(clamp(u / 1.72 + 0.5), clamp(v / 1.72 + 0.5));
  }
  g.dispose();
}
// a net of points -> smooth triangles
function addNet(s: Shape, kind: K, nu: number, nv: number, at: (u: number, v: number) => number[], tail: (u: number) => number, flip = false) {
  const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [], info: number[][] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv; pos.push(...at(u, v)); info.push([v * 2 - 1, tail(u)]); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(...(flip ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1])); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal;
  for (const i of idx) { s.pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); s.nor.push(n.getX(i), n.getY(i), n.getZ(i)); s.uv.push(0, 0); s.part.push(kind, info[i][0], info[i][1]); s.wide.push(0, 0, 0); }
  g.dispose();
}
// a flat ribbon along points (out, up), turned by quarter turns; the shader widens it for the plain papers
function addBand(s: Shape, path: number[][], quarter: number, half: number) {
  const c = Math.round(Math.cos(quarter * Math.PI / 2)), k = Math.round(Math.sin(quarter * Math.PI / 2));
  const put = (i: number, side: number) => {
    const [o, y] = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), no = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, m = side * 0.4, q = Math.hypot(1, m); // the edges lean out: satin, not cardboard
    s.pos.push(o * k + side * half * c, y, o * c - side * half * k); s.nor.push((no * k + m * c) / q, ny / q, (no * c - m * k) / q);
    s.uv.push(0, 0); s.part.push(K.Ribbon, side, 0); s.wide.push(side * half * c, 0, -side * half * k);
  };
  for (let i = 0; i + 1 < path.length; i++) for (const [a, b] of [[-1, 0], [0, 1]]) { put(i, a); put(i, b); put(i + 1, a); put(i + 1, a); put(i, b); put(i + 1, b); }
}
function build(s: Shape) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(s.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(s.nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(s.uv, 2));
  g.setAttribute("part", new THREE.Float32BufferAttribute(s.part, 3)); g.setAttribute("wide", new THREE.Float32BufferAttribute(s.wide, 3));
  return g;
}
function boxShape() {
  const s = shape(), narrow = 0.92;
  addBox(s, K.Box, HALF * 2, FOOT, 0.34, 3, 0.09, narrow);
  addBox(s, K.Light, 1.45, 0.2, 0.375, 1, 0.02); // what shines out under the lid, and fills the box when it is open
  const out = (y: number) => HALF * (narrow + (1 - narrow) * (y - FOOT) / (0.34 - FOOT)) + 0.014;
  for (let q = 0; q < 4; q++) addBand(s, [[out(FOOT) - 0.05, FOOT + 0.01], [out(-0.84), -0.84], [out(0.24), 0.24], [out(0.32) - 0.03, 0.32]], q, 0.17);
  return build(s);
}
function lidShape() {
  const s = shape();
  addBox(s, K.Lid, LID * 2, SHUT, TOP, 3, 0.085);
  for (let q = 0; q < 2; q++) {
    const e = 0.014 + q * 0.006, r = 0.085, half: number[][] = [[LID + e - 0.03, SHUT + 0.015], [LID + e, SHUT + 0.07]];
    for (let a = 0; a <= 3; a++) { const t = (a / 3) * Math.PI / 2; half.push([LID - r + Math.cos(t) * (r + e), TOP - r + Math.sin(t) * (r + e)]); }
    addBand(s, [...half, ...half.map(([o, y]) => [-o, y]).reverse()], q, 0.17);
  }
  // the bow: two wide loops, two smaller ones standing behind them, the knot and two loose ends
  const loop = (side: number, long: number, tilt: number, tall: number, deep: number, back: number) => addNet(s, K.Bow, 14, 4, (u, v) => {
    const a = u * Math.PI * 2, w = v * 2 - 1, f = (1 - Math.cos(a)) / 2, x = long * f * (1 - 0.24 * w * w * f), // round ends, like petals
      h = (0.075 + tall * Math.pow(f, 0.75)) * w, z = deep * Math.sin(a) * (0.35 + 0.65 * Math.sin(a / 2)) * (1 - 0.18 * w * w);
    const X = x * Math.cos(tilt) - h * Math.sin(tilt) * 0.8, Y = x * Math.sin(tilt) + h * Math.cos(tilt);
    return [side * (X + 0.03), KNOT + Y, z + back];
  }, () => 0, side < 0);
  for (const side of [-1, 1]) { loop(side, 0.78, 0.2, 0.2, 0.25, 0.05); loop(side, 0.52, 0.72, 0.15, 0.18, -0.13); }
  addNet(s, K.Bow, 8, 6, (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI; return [Math.sin(a) * Math.sin(b) * 0.145, KNOT + Math.cos(b) * 0.15, 0.08 + Math.cos(a) * Math.sin(b) * 0.17]; }, () => 0);
  for (const side of [-1, 1]) addNet(s, K.Bow, 9, 2, (u, v) => {
    const w = v * 2 - 1, over = clamp((u - 0.62) / 0.38), x = side * (0.06 + 0.46 * u) + w * (0.05 + 0.08 * u), z = 0.12 + 0.77 * Math.sin(Math.min(1, u / 0.7) * Math.PI / 2);
    return [x, KNOT - 0.04 + 0.05 * Math.sin(u * 5) * (1 - u) - 0.06 * Math.min(1, u / 0.6) - 0.4 * over * over * (1 + (over > 0.99 ? 0.2 * Math.abs(w) : 0)), z + 0.02 * over];
  }, (u) => u, false);
  return build(s);
}
// the seal: a paper disc with a scalloped, slightly raised rim
function sealShape() {
  const N = 72, rings = [0, 0.8, 0.86, 1, 0.97], up = [0.035, 0.035, 0.06, 0.03, -0.04], pos: number[] = [], nor: number[] = [], at: number[] = [], idx: number[] = [];
  const lean = [0, -0.1, 0.1, 0.75, 1];
  rings.forEach((r, k) => { for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, w = r * (1 + (k > 2 ? 0.035 * Math.cos(a * 18) : 0)), c = Math.cos(a), s = Math.sin(a); pos.push(c * w * SEAL, s * w * SEAL, up[k]); nor.push(c * lean[k], s * lean[k], Math.sqrt(1 - lean[k] * lean[k])); at.push(c * w, s * w); } });
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < N; i++) { const a = k * (N + 1) + i, b = a + N + 1; if (k) idx.push(a, b, a + 1); idx.push(b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("at", new THREE.Float32BufferAttribute(at, 2)); g.setIndex(idx);
  return g;
}

// ---- pictures
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; };
function patterns() { // white on black, four squares: stripes, dots, snowflakes, plain
  const S = 512, [c, g] = canvas(S * 2, S * 2); g.fillStyle = "#000"; g.fillRect(0, 0, S * 2, S * 2); g.fillStyle = g.strokeStyle = "#fff"; g.lineCap = "round";
  const cell = (k: number, draw: () => void) => { g.save(); g.beginPath(); g.rect((k % 2) * S, k > 1 ? S : 0, S, S); g.clip(); g.translate((k % 2) * S, k > 1 ? S : 0); draw(); g.restore(); };
  cell(0, () => { for (let i = -6; i < 14; i++) { const x = i * 102.4; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 44, 0); g.lineTo(x + 44 - 300, S); g.lineTo(x - 300, S); g.fill(); } });
  cell(1, () => { for (let j = -1; j < 6; j++) for (let i = -1; i < 6; i++) { g.beginPath(); g.arc(i * 102.4 + (j & 1 ? 51 : 0) + 25, j * 94 + 30, 25, 0, 7); g.fill(); } });
  const flake = (x: number, y: number, r: number, t: number) => { g.save(); g.translate(x, y); g.rotate(t); g.lineWidth = r * 0.17;
    for (let a = 0; a < 6; a++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, r); for (const [d, l] of [[0.45, 0.3], [0.72, 0.26]]) { g.moveTo(-l * r * 0.8, (d + l * 0.7) * r); g.lineTo(0, d * r); g.lineTo(l * r * 0.8, (d + l * 0.7) * r); } g.stroke(); } g.restore(); };
  cell(2, () => { for (const [x, y, r] of [[70, 80, 56], [205, 40, 34], [330, 95, 50], [455, 50, 40], [60, 235, 38], [190, 180, 46], [440, 200, 54], [320, 240, 30], [80, 385, 54], [215, 330, 36], [345, 370, 50], [465, 345, 34], [180, 465, 40], [440, 465, 46], [300, 480, 26]]) flake(x, y, r, x * 0.01); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
const CELL = 192, COLS = 8;
function digits(numbers: number[]) {
  const rows = Math.ceil(numbers.length / COLS) || 1, [c, g] = canvas(COLS * CELL, rows * CELL); g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
  g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = g.strokeStyle = "#fff"; g.lineJoin = "round";
  numbers.forEach((no, i) => {
    const t = String(no), px = [168, 142, 104][Math.min(3, t.length) - 1]; g.font = `900 ${px}px "Zen Maru Gothic",sans-serif`; g.lineWidth = px * 0.035;
    const m = g.measureText(t), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, k = Math.min(1, 154 / w);
    g.save(); g.translate((i % COLS + 0.5) * CELL, (Math.floor(i / COLS) + 0.5) * CELL); g.scale(k, 1);
    const x = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; g.fillText(t, x, y); g.strokeText(t, x, y); g.restore();
  });
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 8; return { tex, rows };
}

// ---- how it is painted
const WARM = "vec3(1.,.66,.26)";
function wrapMaterial(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, envMapIntensity: 0.9 });
  m.onBeforeCompile = (s) => {
    s.uniforms.prints = { value: map };
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
attribute vec3 part,wide,iPaper,iInk,iTrim;attribute vec4 iLook,iMove;
varying vec3 vPart,vPaper,vInk,vTrim,vAt,vSide;varying vec4 vLook;varying vec2 vUv2,vShine;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vPart=part;vPaper=iPaper;vInk=iInk;vTrim=iTrim;vLook=iLook;vShine=iMove.xy;vSide=normal;vUv2=uv;
float plain=step(2.5,iLook.x);transformed+=wide*plain*.75;
if(part.x>3.5){ // the bow: hangs when sad, its ends stream in the air, gone under a crown
  float droop=max(iMove.z,0.),t=part.z,away=abs(transformed.x);vec3 q=transformed-vec3(0.,${KNOT},0.);
  if(t<=0.){q.y*=1.-.3*droop;q.y-=droop*away*(.42+.5*away);q.x*=1.+.12*droop;q.y=max(q.y,-.115+.05*part.y*part.y*droop);}
  q.x*=1.+.1*plain;
  float w=iLook.w*7.+transformed.x*3.;
  q+=iMove.w*t*t*vec3(sign(transformed.x)*.35+.16*sin(w-t*5.),.62+.2*sin(w*1.3-t*6.),-.25);
  q.y-=droop*t*t*.1;
  transformed=iMove.z<-.5?vec3(0.,${TOP - 0.1},0.):q+vec3(0.,${KNOT},0.);
}
vAt=transformed;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
uniform sampler2D prints;varying vec3 vPart,vPaper,vInk,vTrim,vAt,vSide;varying vec4 vLook;varying vec2 vUv2,vShine;`)
      .replace("#include <color_fragment>", `
float kind=floor(vPart.x+.5),gilt=smoothstep(0.,1.,(vLook.y*1.5-clamp((vAt.y+.92)/1.64,0.,1.))/.5), // the gold climbs from the foot to the lid
 isLid=step(.5,kind)*step(kind,1.5),paper=step(kind,1.5),isLight=step(2.5,kind)*step(kind,3.5),ribbon=1.-paper-isLight;
float cell=floor(vLook.x+.5),print=texture2D(prints,(clamp(vUv2,.004,.996)+vec2(mod(cell,2.),1.-floor(cell*.5)))*.5).r;
float edge=ribbon*smoothstep(.7,.78,abs(vPart.y))*step(vPart.x,3.9)+ribbon*step(3.5,kind)*smoothstep(.72,.82,abs(vPart.y));
float piping=isLid*smoothstep(${SHUT + 0.075},${SHUT + 0.06},vAt.y)*step(abs(vSide.y),.8);
vec3 trim=mix(vTrim,vec3(.55,.006,.022),gilt);
print*=1.-isLid*step(vSide.y,-.5); // no pattern on the lid's lining
diffuseColor.rgb=mix(mix(vPaper,vInk,print*.92),mix(vec3(1.,.46,.035),vec3(1.,.72,.26),print),gilt);
diffuseColor.rgb=mix(diffuseColor.rgb,trim,max(ribbon,piping));
diffuseColor.rgb=mix(diffuseColor.rgb,mix(trim*.72,vec3(1.,.55,.12),gilt),edge);
float open=vShine.y;
diffuseColor.rgb*=1.-(1.-isLid)*paper*.5*smoothstep(.12,.33,vAt.y); // the lid's shadow
diffuseColor.rgb*=1.-(1.-isLid)*(1.-step(3.5,kind))*.35*smoothstep(-.5,-.92,vAt.y);
if(kind>3.5&&!gl_FrontFacing)diffuseColor.rgb*=.5;
if(isLight>.5)diffuseColor.rgb=vec3(.02);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(mix(.5,.36,ribbon),mix(.24,.5,print),gilt*paper);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=gilt*paper*(1.-piping)*.92;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
normal=normalize(normal+gilt*paper*.09*vec3(sin(vAt.x*17.+vAt.y*9.),sin(vAt.y*15.-vAt.z*13.),0.)); // foil is never quite flat`)
      .replace("#include <emissivemap_fragment>", `
float e=vShine.x;vec3 warm=${WARM};
float spill=(1.-isLid)*smoothstep(-.25,.36,vAt.y)*step(kind,2.5)*step(vAt.y,.37);
float white=dot(diffuseColor.rgb,vec3(.3,.5,.2));
totalEmissiveRadiance=diffuseColor.rgb*e*(paper*mix(.55,.25,gilt)+ribbon*mix(1.35,.3,white))
 +warm*e*(edge*.9+piping*2.6+isLight*(2.6+2.2*open))
 +(diffuseColor.rgb+.12)*warm*e*(1.+2.*open)*spill*spill*(paper+ribbon)*1.5
 +warm*e*open*isLid*step(vSide.y,-.5)*2.6;`)
      .replace("#include <opaque_fragment>", "outgoingLight=(outgoingLight-totalEmissiveRadiance)*vLook.z+totalEmissiveRadiance;\n#include <opaque_fragment>");
  };
  return m;
}
const sealMaterial = (map: THREE.Texture, rows: number) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map }, rows: { value: rows } }, side: THREE.DoubleSide,
  vertexShader: `attribute vec2 at;attribute vec4 iSeal;attribute float iNo;uniform float rows;varying vec2 vA,vU;varying vec3 vN;varying vec4 vS;
void main(){vA=at;vec2 c=vec2(mod(iNo,${COLS}.),rows-1.-floor(iNo/${COLS}.));vU=(c+clamp(at*.56+.5,.01,.99))/vec2(${COLS}.,rows);vS=iSeal;vN=normalize(mat3(instanceMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
  // iSeal: brightness, dull, gilt, the number's visibility
  fragmentShader: `uniform sampler2D map;varying vec2 vA,vU;varying vec3 vN;varying vec4 vS;
void main(){float r=length(vA),rim=smoothstep(.835,.85,r),line=smoothstep(.02,.008,abs(r-.79)),no=smoothstep(.38,.62,texture2D(map,vU).r)*vS.w*(1.-rim);
float sun=.62+.5*max(0.,dot(normalize(vN),normalize(vec3(-.45,.75,.6))));
vec3 paper=mix(vec3(1.,.9,.72),vec3(.045,.085,.17),vS.y),ink=mix(vec3(.035,.02,.07),vec3(.5,.66,.95),vS.y);
vec3 edge=mix(vec3(1.,.58,.16),vec3(.12,.17,.27),vS.y);
vec3 c=mix(paper*(1.-.16*r*r),edge*(.45+.75*pow(sun,3.)),max(rim,line*.8));
c=mix(c,ink,no);gl_FragColor=vec4(c*vS.x,1.);}`,
});
const GLOW = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
// a soft halo behind the present; with joy a fan of light out of the box (all round it when it is crowned)
const auraMaterial = () => new THREE.ShaderMaterial({ ...GLOW,
  vertexShader: `attribute vec4 iPos,iAura;attribute vec3 iTint;varying vec2 v;varying vec4 vA;varying vec3 vT;
void main(){v=position.xy*3.;vA=iAura;vT=iTint;vec4 m=modelViewMatrix*vec4(iPos.xyz,1.);m.xyz+=vec3(v,-1.1)*iPos.w;gl_Position=iAura.x+iAura.y<=0.?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
  fragmentShader: `varying vec2 v;varying vec4 vA;varying vec3 vT;
void main(){float d=length(v),halo=exp(-d*d*.75)*(1.-smoothstep(2.4,3.,d));
vec2 q=v-vec2(0.,mix(.2,0.,vA.w));float l=length(q),a=atan(q.x,q.y),t=vA.z;
float rays=.5+.22*sin(a*9.+t*.9)+.2*sin(a*17.-t*1.3)+.16*sin(a*5.-t*.6);
float fan=mix(smoothstep(.95,.1,abs(a)),1.,vA.w),beam=pow(max(rays,0.)*1.25,3.5)*fan*(1.-smoothstep(.6,2.75,l))*smoothstep(0.,.5,l);
vec3 warm=${WARM};
gl_FragColor=vec4(mix(warm,vT,.35)*halo*vA.x+mix(warm,vec3(1.,.9,.7),.12)*beam*vA.y,1.);}`,
});
const SPARKS = 22;
const sparkMaterial = () => new THREE.ShaderMaterial({ ...GLOW,
  // iSpark: how strong, seconds since it began, own seed, 1 = one burst only
  vertexShader: `attribute vec2 at;attribute vec4 seed,iPos,iSpark;attribute vec3 iTint;varying vec2 v;varying vec3 c;
void main(){v=at;float rate=.45+.3*seed.y,run=iSpark.y*mix(rate,1.1,iSpark.w)-seed.x*mix(1.,.12,iSpark.w),u=fract(run),a=(seed.z+iSpark.z+floor(run)*.37)*6.2832,out1=(.45+1.35*seed.w)*(.25+u);
float life=step(0.,run)*mix(1.,step(run,1.),iSpark.w)*smoothstep(0.,.08,u)*(1.-u)*(1.-u*.4);
vec3 p=vec3(cos(a)*out1,.4+(2.7+seed.y)*u-1.9*u*u,sin(a)*out1*.8);
float size=(.08+.13*seed.w)*(.65+.35*sin(iSpark.y*11.+seed.z*40.))*life*iSpark.x;
c=mix(${WARM},mix(vec3(1.,.95,.85),iTint,.4),seed.y)*3.;
vec4 m=modelViewMatrix*vec4(iPos.xyz+p*iPos.w,1.);m.xy+=at*size*2.2*iPos.w;gl_Position=size<=0.?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
  fragmentShader: `varying vec2 v;varying vec3 c;void main(){float d=length(v),s=max(0.,1.-d),star=smoothstep(.0,.5,s*.09/(abs(v.x*v.y)*3.+.03)-.25);gl_FragColor=vec4(c*(star*s+pow(s,6.)*1.5),1.);}`,
});

export const createGifts: TokenMaker = (scene, numbers) => {
  const root = new THREE.Group(); scene.add(root);
  const N = numbers.length, prints = patterns(), no = digits(numbers);
  const per = (size: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * size), size); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const iPaper = per(3), iInk = per(3), iTrim = per(3), iLook = per(4), iMove = per(4), iSeal = per(4), iNo = per(1), iPos = per(4), iAura = per(4), iSpark = per(4);
  const moving = [iPaper, iInk, iTrim, iLook, iMove, iSeal, iPos, iAura, iSpark];
  numbers.forEach((_, i) => iNo.setX(i, i));

  const wrap = wrapMaterial(prints), box = boxShape(), lid = lidShape(), seal = sealShape(), sealMat = sealMaterial(no.tex, no.rows);
  for (const g of [box, lid]) { g.setAttribute("iPaper", iPaper); g.setAttribute("iInk", iInk); g.setAttribute("iTrim", iTrim); g.setAttribute("iLook", iLook); g.setAttribute("iMove", iMove); }
  seal.setAttribute("iSeal", iSeal); seal.setAttribute("iNo", iNo);
  const solid = [new THREE.InstancedMesh(box, wrap, N), new THREE.InstancedMesh(lid, wrap, N), new THREE.InstancedMesh(seal, sealMat, N)];
  const [boxes, lids, seals] = solid;

  const aura = new THREE.InstancedBufferGeometry(); aura.instanceCount = N;
  aura.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); aura.setIndex([0, 1, 2, 0, 2, 3]);
  const spark = new THREE.InstancedBufferGeometry(); spark.instanceCount = N;
  { const at: number[] = [], seed: number[] = [], idx: number[] = [], rnd = (k: number) => { const x = Math.sin(k * 127.1 + 3.7) * 43758.5; return x - Math.floor(x); };
    for (let k = 0; k < SPARKS; k++) { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(x, y); seed.push(k / SPARKS, rnd(k), rnd(k + 50), rnd(k + 99)); } const b = k * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    spark.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(SPARKS * 12), 3)); spark.setAttribute("at", new THREE.Float32BufferAttribute(at, 2)); spark.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 4)); spark.setIndex(idx); }
  aura.setAttribute("iPos", iPos); aura.setAttribute("iAura", iAura); aura.setAttribute("iTint", iInk);
  spark.setAttribute("iPos", iPos); spark.setAttribute("iSpark", iSpark); spark.setAttribute("iTint", iInk);
  const auraMat = auraMaterial(), sparkMat = sparkMaterial(), shine = [new THREE.Mesh(aura, auraMat), new THREE.Mesh(spark, sparkMat)];
  shine[0].renderOrder = 1; shine[1].renderOrder = 2;
  for (const m of [...solid, ...shine]) { m.frustumCulled = false; root.add(m); }

  let cam: THREE.Camera, now = 0;
  const paper = new THREE.Color(), ink = new THREE.Color(), trim = new THREE.Color(), dim = new THREE.Color();
  const base = new THREE.Matrix4(), m = new THREE.Matrix4(), k = new THREE.Matrix4(), rot = new THREE.Euler(0, 0, 0, "YXZ"), size = new THREE.Vector3();
  const mute = (c: THREE.Color, dull: number) => { const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; dim.setRGB(l, l, l).lerp(c, 0.45).multiplyScalar(0.3).lerp(NIGHT, 0.3); c.lerp(dim, dull); };
  return {
    begin(t, camera) { cam = camera; now = t; for (const s of solid) s.instanceMatrix.array.fill(0); iAura.array.fill(0); iSpark.array.fill(0); }, // whoever isn't put isn't seen
    put(i, p) {
      if (i >= N) return;
      const t = p.since, seed = (i * 0.618) % 1, own = seed * 6.283, block = Math.floor(i / 12), pattern = (i + block) % 4, colour = PAPERS[(i + 2 * block) % 6]; // neighbours differ in both, 24 pairs before one comes again
      // what it does, in units of its radius
      let hop = 0, tall = 1, roll = 0, nod = 0, turn = (i & 1 ? 1 : -1) * 0.26 + 0.09 * Math.sin(now * 0.8 + own), lift = 0, lidRoll = 0, lidNod = 0, lidTurn = 0, open = 0, droop = 0, beam = 0, power = 1, spark = 0, once = 0;
      if (p.mood === "awake") {
        const d = Math.exp(-t * 4.2);
        hop = t > 0.1 && t < 0.62 ? 0.62 * Math.sin(((t - 0.1) / 0.52) * Math.PI) : 0; tall = 1 - 0.34 * d * Math.sin(t * 13); roll = 0.16 * d * Math.sin(t * 9) * (i & 1 ? 1 : -1);
        lift = 0.2 * Math.max(0, Math.sin(clamp((t - 0.18) / 0.5) * Math.PI)); open = lift * 4; spark = t < 1.3 ? 0.8 : 0; once = 1;
        if (t > 1) { tall += 0.012 * Math.sin(now * 2 + own) * ss(1, 2, t); }
      } else if (p.mood === "tense") {
        const on = ss(0, 0.35, t), beat = Math.pow(Math.abs(Math.sin(t * 6.1 + own)), 5), shake = 0.45 + 0.55 * Math.sin(t * 2.3 + own) ** 2;
        roll = on * shake * 0.075 * Math.sin(t * 34 + own); turn += on * 0.05 * Math.sin(t * 27); hop = on * 0.05 * beat; tall = 1 - on * 0.05 * Math.sin(t * 12.2 + own * 2);
        lift = on * (0.025 + 0.17 * beat); lidRoll = on * (0.13 * beat * Math.sin(t * 6.1 * 0.5 + own) + 0.03 * Math.sin(t * 38)); lidNod = -on * 0.08 * beat;
        open = on * beat; power = 1 - on * 0.35 * (0.5 + 0.5 * Math.sin(t * 23 + own) * Math.sin(t * 37)) + on * beat * 0.8;
      } else if (p.mood === "sad") {
        const s = ss(0.05, 0.9, t), sigh = Math.sin(now * 1.5 + own);
        droop = s; tall = 1 - s * (0.1 + 0.012 * sigh); nod = 0.09 * s; roll = (i & 1 ? 1 : -1) * 0.05 * s; lidNod = 0.03 * s; lidRoll = (i & 1 ? -1 : 1) * 0.035 * s; power = 1 - 0.35 * s;
      } else if (p.mood === "joy") {
        const s = ss(0, 0.22, t), wob = Math.exp(-t * 3) * Math.sin(t * 11), b = Math.sin(t * 5.2);
        spark = s; beam = s; power = 1 + 0.35 * s;
        if (p.crown) { lift = 0.03 * s; open = 0.35 * s; turn += 0.12 * Math.sin(t * 1.6) * s; } // it carries the crown: it keeps still
        else {
          hop = s * 0.2 * Math.abs(b); tall = 1 + s * 0.09 * (Math.abs(b) - 0.55); roll = s * 0.07 * Math.cos(t * 5.2);
          lift = 0.3 * s + 0.16 * wob + 0.035 * Math.sin(t * 3.1 + own) * s; lidRoll = s * (0.17 * Math.sin(t * 2.6 + own) + 0.25 * wob); lidNod = -0.1 * s; lidTurn = Math.PI * 2 * (1 - Math.pow(1 - clamp(t / 0.9), 3)); open = s;
        }
      } else if (p.mood === "clap") {
        const s = ss(0, 0.3, t), jaw = Math.abs(Math.sin(t * 7.2 + own));
        lidNod = -s * 0.42 * jaw; open = s * jaw * 0.7; hop = s * 0.09 * jaw; tall = 1 + s * 0.07 * (jaw - 0.5); roll = s * 0.05 * Math.sin(t * 3.6 + own / 2);
      }
      const f = p.fly; if (f > 0) { roll += f * 0.34 * Math.sin(now * 3.1 + own); turn += f * 1.15 * Math.sin(now * 2.3 + own); nod += f * 0.22 * Math.sin(now * 2.1 + own * 2); lift += f * 0.03; open = Math.max(open, f * 0.3); tall *= 1 + 0.08 * f; }
      const dx = cam.position.x - p.x, dz = cam.position.z - p.z, facing = Math.atan2(dx, dz), rise = clamp(Math.atan2(cam.position.y - p.y, Math.hypot(dx, dz)), -0.5, 0.5);
      const air = p.crown ? 0 : Math.max(1 - ss(0.48, 0.58, p.r), f); nod += air * (rise + 0.1) * 0.9; // small = on the dial, with nothing to stand on: it looks at the camera
      const flat = 1 / Math.sqrt(tall);
      // on the ice it stands on its foot, and squashes and leans from there; in the air it turns about its middle
      const pivot = FOOT * (1 - air);
      base.makeRotationFromEuler(rot.set(nod, facing, roll)).scale(size.set(p.r * flat, p.r * tall, p.r * flat)).setPosition(p.x, p.y + (pivot + hop) * p.r, p.z).multiply(k.makeTranslation(0, -pivot, 0));
      m.copy(base).multiply(k.makeRotationY(turn)); boxes.setMatrixAt(i, m);
      // the lid turns about its back edge
      const back = p.mood === "clap" ? -LID : 0;
      k.makeRotationFromEuler(rot.set(lidNod, lidTurn, lidRoll)); k.setPosition(0, SHUT + lift, back); m.multiply(k); m.multiply(k.makeTranslation(0, -SHUT, -back)); lids.setMatrixAt(i, m);
      // the seal faces the camera whatever the box does, just clear of its nearest corner
      const plate = 1 - 0.13 * ss(0.6, 1, p.r); // on the podium it is large enough to show more of the paper
      const a = Math.abs(turn) % (Math.PI / 2), clear = LID * (Math.cos(a) + Math.sin(a)) * 0.97;
      m.copy(base).multiply(k.makeTranslation(0, -0.17 + 0.08 * droop, clear)).multiply(k.makeRotationX(-(rise + nod) * 0.7)).scale(size.set(plate, plate * flat / tall, 1)); seals.setMatrixAt(i, m);

      // how it looks. e: its own light; hardly any below 0.1, so that it goes out in the dark
      const g = p.glow, e = Math.min(1.5, (g * g) / (g + 0.25)), seen = 0.03 + 0.97 * p.lit;
      paper.copy(colour[0]); ink.copy(colour[1]); trim.copy(colour[2]); if (pattern === 3) ink.copy(paper);
      for (const c of [paper, ink, trim]) mute(c, p.dull);
      iPaper.setXYZ(i, paper.r, paper.g, paper.b); iInk.setXYZ(i, ink.r, ink.g, ink.b); iTrim.setXYZ(i, trim.r, trim.g, trim.b);
      iLook.setXYZW(i, pattern, p.gilt, seen, now + own); iMove.setXYZW(i, e * power, open, p.crown ? -1 : droop, f);
      iSeal.setXYZW(i, Math.min(1.05, seen * 0.55 + e * 0.95), p.dull, p.gilt, p.fade);
      iPos.setXYZW(i, p.x, p.y + hop * p.r, p.z, p.r); iAura.setXYZW(i, e * 0.34 * power, beam * e * (p.crown ? 1.5 : 2.4), now + own, p.crown ? 1 : 0); iSpark.setXYZW(i, spark * clamp(e * 3), t, seed, once);
    },
    end() { for (const s of solid) s.instanceMatrix.needsUpdate = true; for (const a of moving) a.needsUpdate = true; },
    dispose() {
      scene.remove(root); for (const s of solid) s.dispose();
      for (const x of [box, lid, seal, aura, spark, wrap, sealMat, auraMat, sparkMat, prints, no.tex]) x.dispose();
    },
  };
};
