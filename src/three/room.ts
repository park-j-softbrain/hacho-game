// The room inside the log cabin: the lobby, while the tables join. At the start its double door swings open, the
// balls rush out into the night and the camera goes after them (roomExit, exitBall).
// Built in the cabin's own frame: x = metres sideways (left on the picture), y = up from the floor, z = metres
// towards the door and out of it, so that (x, z) are fromCabin's (s, d). It ignores the scene's lights, which know no
// walls, and has its own lamps in its own shader; three real lights only light the balls.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CABIN, fromCabin } from "./places";
import type { Specks } from "./specks";

const FLOOR = 1, WALL = 3, HALF_W = 6, BACK = -9.4, EYE = 3.4, STAND_D = -8.6; // metres; the front wall stands at z = WALL
const DOOR_W = 1.4, DOOR_H = 2.6, ARCH = 0.45; // half its width, its height at the sides, and the arch above that
const TIERS = [{ y: 0.97, z: -3.8 }, { y: 1.18, z: -3.2 }, { y: 1.42, z: -2.6 }]; // the table's steps, front to back
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const world = (x: number, y: number, z: number, out = new THREE.Vector3()) => { const [X, Z] = fromCabin(z, x); return out.set(X, FLOOR + y, Z); };
const pose = (z: number, y: number, pitch: number, x = 0) => { const a = world(x, y, z), b = world(x * 0.6, y + 10 * Math.tan(pitch), z + 10); return [a.x, a.y, a.z, b.x, b.y, b.z]; };

export const ROOM_STAND: number[] = pose(STAND_D, EYE, -0.246);
// Is this place inside the room? The outdoor snow and the lights along the eaves must leave it out.
export function inRoom(x: number, y: number, z: number): boolean {
  const dx = x - CABIN.x, dz = z - CABIN.z, S = Math.sin(CABIN.turn), C = Math.cos(CABIN.turn), d = dx * S + dz * C, s = dx * C - dz * S;
  return d < WALL + 0.3 && d > BACK - 2 && Math.abs(s) < HALF_W + 0.3 && y < 9;
}

// ---- where the tables' balls wait: two rows on the long table, three when there are many ----
const rowsFor = (n: number) => (n <= 9 ? 1 : n <= 26 ? 2 : 3);
function seatAt(i: number, n: number, out: THREE.Vector3): number { // in the room's frame
  const rows = rowsFor(n), per = Math.ceil(n / rows), row = Math.min(rows - 1, Math.floor(i / per)), many = row === rows - 1 ? n - row * per : per;
  const tier = TIERS[rows - 1 - row], gap = Math.min(0.5, 5.3 / per), size = Math.min(0.4, gap * 0.98), k = i - row * per - (many - 1) / 2;
  const wide = 1 + (tier.z - TIERS[0].z) * 0.14; // the rows further back spread a little, to look evenly spaced
  out.set(-k * gap * wide, tier.y + 0.46 * size + 0.03, tier.z);
  return size;
}

// ---- the start of the flight ----
export const ROOM_EXIT = 3.6; // seconds (sfx r3_opening is made on the times here and in world.ts stand(): scripts/sfx/make-reveal3d.mjs)
// how far the door is open at t seconds: it rattles, then flies open
export function exitOpen(t: number): number {
  const rattle = t < 0.5 ? 0.022 * Math.abs(Math.sin(t * 34)) * ss(0, 0.08, t) : 0, u = clamp((t - 0.42) / 1.1);
  return clamp(rattle * (1 - ss(0.4, 0.5, t)) + (1 - (1 - u) ** 2.6) * ss(0, 0.16, u) - 0.05 * Math.sin(u * Math.PI * 2) * u * (1 - u));
}
const camZ = (t: number) => STAND_D + 17.6 * clamp((t - 0.6) / 3, 0, 9) ** 2;
export function roomExit(t: number): number[] {
  const z = camZ(t), a = ss(STAND_D, WALL - 1.2, z), out = ss(WALL, WALL + 6, z);
  const shake = 0.012 * (ss(0, 0.05, t) - ss(0.35, 0.8, t));
  const v = pose(z, mix(mix(EYE, 1.95, a), 2.75, out) + shake * Math.sin(t * 71), mix(-0.246, -0.02, ss(STAND_D + 1, WALL - 3, z)));
  return v;
}
const seat = new THREE.Vector3();
// Where ball i of n is at t seconds of the exit; returns its scale. It rises, streams through the doorway, and spreads
// into a loose swarm 5–9 m ahead of the camera.
export function exitBall(i: number, n: number, t: number, out: THREE.Vector3): number {
  const size = seatAt(i, n, seat), late = ((i * 0.618034) % 1) * 0.75, go = 0.9 + late, a = i * 2.4, r = 0.35 + ((i * 7) % 10) / 10;
  const swarm = (tt: number) => [Math.cos(a + tt * 0.9) * r * 2.7, 2.7 + Math.sin(a + tt * 0.9) * r * 1.35, camZ(tt) + 5.4 + ((i * 3) % 8) * 0.5];
  const keys: [number, number[]][] = [
    [go, [seat.x, seat.y, seat.z]], [go + 0.42, [seat.x * 0.82, seat.y + 0.75 + 0.3 * Math.sin(a), seat.z + 0.5]],
    [go + 1.05, [Math.cos(a) * 0.72, 1.6 + Math.sin(a) * 0.62, WALL]],
  ];
  let v: number[];
  if (t <= go) { v = keys[0][1]; v[1] += 0.025 * Math.abs(Math.sin(t * 22 + i)) * ss(0, 0.2, t); } // the door's rattle makes them hop
  else if (t < keys[2][0]) {
    // a smooth curve through the three places, leaving the last at the speed it goes on with
    const s = (t - keys[1][0]) / 0.63;
    const one = keys[0][1], two = keys[1][1], three = keys[2][1];
    if (t < keys[1][0]) { const u = (t - go) / 0.42; v = one.map((p, j) => herm(p, two[j], 0, (three[j] - one[j]) * 0.4, u)); }
    else v = two.map((p, j) => herm(p, three[j], ((three[j] - one[j]) * 0.4 * 0.63) / 0.42, j === 2 ? 5.6 : 0, s));
  } else {
    const three = keys[2][1], after = t - keys[2][0], sw = swarm(t), u = ss(0, 1, after / 1.0);
    v = [three[0], three[1], three[2] + after * 8.9].map((p, j) => mix(p, sw[j], u));
  }
  world(v[0], v[1], v[2], out);
  return mix(size, 0.62, ss(go + 0.5, go + 1.9, t));
}
const herm = (a: number, b: number, ma: number, mb: number, u: number) => { const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b + (u3 - u2) * mb; };

// ---- pictures ----
function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

const LAMPS = 8;
const VERT = `attribute vec3 tint,fx;uniform mat4 inv;varying vec3 vP,vN,vC,vT,vF;varying vec2 vU;
  void main(){mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
    m=m*instanceMatrix;
  #endif
    vec4 w=m*vec4(position,1.);vP=(inv*w).xyz;vN=mat3(inv)*mat3(m)*normal;vC=(inv*vec4(cameraPosition,1.)).xyz;vT=tint;vF=fx;vU=uv;gl_Position=projectionMatrix*viewMatrix*w;}`;
// fx = gloss, glow, metal
const FRAG = `uniform sampler2D map,shade;uniform float bump,lit,hasShade;uniform vec3 LP[${LAMPS}],LC[${LAMPS}];varying vec3 vP,vN,vC,vT,vF;varying vec2 vU;
  void main(){vec3 tex=texture2D(map,vU).rgb,base=vT*tex,N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=normalize(vC-vP);
    float h=dot(tex,vec3(.33))*bump;vec3 sx=dFdx(vP),sy=dFdy(vP),r1=cross(sy,N),r2=cross(N,sx);float det=dot(sx,r1);
    vec3 grad=sign(det)*(clamp(dFdx(h),-.01,.01)*r1+clamp(dFdy(h),-.01,.01)*r2);N=normalize(abs(det)*N-grad+N*1e-9);
    float ao=mix(.42,1.,smoothstep(-.1,1.1,vP.y))*mix(.45,1.,smoothstep(-.1,1.5,${HALF_W.toFixed(1)}-abs(vP.x)))*mix(1.,.2,smoothstep(3.,4.5,vP.y));
    if(hasShade>.5){ao=texture2D(shade,vec2(.5+vP.x/12.8,(vP.z+9.8)/12.8)).r;}
    vec3 dif=mix(vec3(.075,.038,.018),vec3(.05,.034,.03),N.y*.5+.5),spec=vec3(0.),R=reflect(-V,N);float gl=vF.x,pw=mix(6.,160.,gl*gl);
    for(int i=0;i<${LAMPS};i++){vec3 d=LP[i]-vP;float q=dot(d,d);vec3 l=d/sqrt(q),c=LC[i]/(q+.4);
      dif+=c*max(0.,(dot(N,l)+.22)/1.22);spec+=c*pow(max(0.,dot(N,normalize(l+V))),pw)*step(0.,dot(N,l));}
    float fr=pow(1.-max(0.,dot(N,V)),4.);
    vec3 env=mix(vec3(.03,.014,.007),vec3(.5,.27,.1),smoothstep(.1,.75,R.y)*smoothstep(1.,.7,R.y))+vec3(.35,.17,.06)*smoothstep(.55,.95,abs(R.x));
    vec3 c=mix(base*dif+spec*gl*gl*(.35+fr),base*(env*1.6+spec*5.+dif*.35),vF.z)*ao+base*vF.y;
    gl_FragColor=vec4(c*lit,1.);}`;

type Fx = { gloss?: number; glow?: number; metal?: number };
type Kind = "wood" | "stone" | "plain" | "floor" | "carpet";

export function createRoom(scene: THREE.Scene) {
  let seed = 41;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const R = (a: number, b: number) => a + (b - a) * rnd();
  const col = (h: number, wobble = 0) => { const c = new THREE.Color(h); return wobble ? c.offsetHSL(R(-0.012, 0.012), R(-0.05, 0.05), R(-wobble, wobble)) : c; };
  const root = new THREE.Group(); root.position.set(CABIN.x, FLOOR, CABIN.z); root.rotation.y = CABIN.turn; root.visible = false; scene.add(root); root.updateMatrixWorld(true);

  // ---- the shader's materials ----
  const shared = { inv: { value: root.matrixWorld.clone().invert() }, lit: { value: 1 }, LP: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3(0, 9, 0)) }, LC: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) } };
  const white = canvas(4, 4, (g) => { g.fillStyle = "#fff"; g.fillRect(0, 0, 4, 4); });
  const grain = (g: CanvasRenderingContext2D, y0: number, w: number, h: number, n: number) => {
    for (let i = 0; i < n; i++) {
      g.strokeStyle = `rgba(${rnd() < 0.55 ? "50,24,8" : "255,225,180"},${R(0.05, 0.2)})`; g.lineWidth = R(0.8, 2.6); g.beginPath(); const y = y0 + R(0, h), f = R(50, 110);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, Math.min(y0 + h, Math.max(y0, y + 3 * Math.sin(x / f + i) - 3 * Math.sin(i)))); g.stroke();
    }
  };
  const maps: Record<Kind, THREE.Texture> = {
    plain: white,
    wood: canvas(1024, 256, (g, w, h) => {
      g.fillStyle = "#cfa77c"; g.fillRect(0, 0, w, h); grain(g, 0, w, h, 190);
      for (let i = 0; i < 9; i++) { const x = R(40, w - 40), y = R(24, h - 24); for (let k = 4; k > 0; k--) { g.fillStyle = `rgba(60,26,8,${0.13 * (5 - k) * 0.6})`; g.beginPath(); g.ellipse(x, y, k * 6, k * 2.6, 0, 0, 7); g.fill(); } }
    }),
    floor: canvas(1024, 1024, (g, w) => {
      for (let r = 0; r < 8; r++) {
        const cut = R(200, 800);
        for (const [x0, x1] of [[0, cut], [cut, w]]) { const k = R(0.72, 1.05); g.fillStyle = `rgb(${200 * k},${150 * k},${104 * k})`; g.fillRect(x0, r * 128, x1 - x0, 128); }
        grain(g, r * 128 + 2, w, 124, 46); g.fillStyle = "#24110799"; g.fillRect(0, r * 128 - 2, w, 5); g.fillRect(cut - 2, r * 128, 4, 128);
      }
    }),
    stone: canvas(512, 512, (g, w, h) => {
      g.fillStyle = "#c8c0b6"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? "60,50,44" : "255,248,236"},${R(0.04, 0.16)})`; g.beginPath(); g.ellipse(R(0, w), R(0, h), R(2, 22), R(1, 9), R(0, 3), 0, 7); g.fill(); }
    }),
    carpet: canvas(256, 1024, (g, w, h) => {
      g.fillStyle = "#8e1420"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#e9c98a"; for (const x of [14, w - 20]) g.fillRect(x, 0, 6, h);
      g.fillStyle = "#4c0a14"; for (const x of [26, w - 34]) g.fillRect(x, 0, 8, h);
      for (let y = 64; y < h; y += 128) { // snow stars in stitches, and small diamonds between
        g.fillStyle = "#f0dcb4";
        for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) if (a === 0 || b === 0 || Math.abs(a) === Math.abs(b)) if (Math.abs(a) + Math.abs(b) !== 8) g.fillRect(w / 2 + a * 9 - 4, y + b * 9 - 4, 8, 8);
        g.fillStyle = "#d9a95a"; for (const x of [62, w - 62]) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.abs(a) + Math.abs(b) === 2) g.fillRect(x + a * 8 - 3, y + 64 * 0 + b * 8 - 3, 7, 7);
      }
    }),
  };
  // the soft shadows of the walls and the furniture on the floor
  const shade = canvas(512, 512, (g, w) => {
    const U = w / 12.8, X = (x: number) => (6.4 + x) * U, Z = (z: number) => w - (z + 9.8) * U;
    g.fillStyle = "#fff"; g.fillRect(0, 0, w, w);
    const dark = (x: number, z: number, hw: number, hd: number, k: number) => { g.save(); g.translate(X(x), Z(z)); g.scale(hw * U, hd * U); const b = g.createRadialGradient(0, 0, 0.25, 0, 0, 1); b.addColorStop(0, `rgba(0,0,0,${k})`); b.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = b; g.fillRect(-1, -1, 2, 2); g.restore(); };
    for (const s of [-1, 1]) dark(s * 6.4, -3, 1.6, 9, 0.7); dark(0, 3.2, 8, 0.8, 0.6);
    dark(4.75, 1.1, 1.9, 1.5, 0.75); dark(-4.6, -0.2, 1.3, 1.2, 0.7); dark(0, -3.2, 5, 1.8, 0.8); dark(-4, 2.3, 1.9, 0.6, 0.3);
  }, false); // canvas rows run from the top, so z is turned over here
  const mat = (kind: Kind, extra: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: maps[kind] }, shade: { value: shade }, hasShade: { value: kind === "floor" || kind === "carpet" ? 1 : 0 }, bump: { value: { wood: 0.012, floor: 0.006, stone: 0.02, carpet: 0.006, plain: 0 }[kind] } },
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, ...extra,
  });
  const mats = { wood: mat("wood"), stone: mat("stone"), plain: mat("plain"), floor: mat("floor"), carpet: mat("carpet") };

  // ---- a kit: pieces are collected by material and merged at the end ----
  type Kit = Map<Kind, THREE.BufferGeometry[]>;
  let kit: Kit = new Map();
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const put = (kind: Kind, geo: THREE.BufferGeometry, x: number, y: number, z: number, c: THREE.Color | number, fx: Fx = {}, rot: number[] = [0, 0, 0], sc: number[] = [1, 1, 1]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), n = g.attributes.position.count, t = new Float32Array(n * 3), f = new Float32Array(n * 3), k = typeof c === "number" ? col(c) : c;
    for (let i = 0; i < n; i++) { t.set([k.r, k.g, k.b], i * 3); f.set([fx.gloss ?? 0.25, fx.glow ?? 0, fx.metal ?? 0], i * 3); }
    g.setAttribute("tint", new THREE.BufferAttribute(t, 3)); g.setAttribute("fx", new THREE.BufferAttribute(f, 3));
    g.applyMatrix4(M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rot[0], rot[1], rot[2])), new THREE.Vector3(sc[0], sc[1], sc[2])));
    if (sc[0] * sc[1] * sc[2] < 0) for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) for (let i = 0; i < n; i += 3) for (let j = 0; j < a.itemSize; j++) { const v = a.getComponent(i, j); a.setComponent(i, j, a.getComponent(i + 1, j)); a.setComponent(i + 1, j, v); } // mirrored: keep the front in front
    if (!kit.has(kind)) kit.set(kind, []); kit.get(kind)!.push(g); return g;
  };
  const build = (parent: THREE.Object3D) => { for (const [k, list] of kit) parent.add(new THREE.Mesh(mergeGeometries(list), mats[k])); kit = new Map(); };
  // wood grain along the piece's longest side
  const grainUV = (g0: THREE.BufferGeometry, axis?: number) => {
    const g = g0.index ? g0.toNonIndexed() : g0; g.computeBoundingBox(); const s = g.boundingBox!.getSize(new THREE.Vector3()).toArray(), a = axis ?? s.indexOf(Math.max(...s));
    const p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv, o = rnd(), q = rnd();
    for (let i = 0; i < p.count; i++) {
      const P = [p.getX(i), p.getY(i), p.getZ(i)], n = [nr.getX(i), nr.getY(i), nr.getZ(i)].map(Math.abs), rest = [0, 1, 2].filter((j) => j !== a), b = n[rest[0]] > n[rest[1]] ? rest[1] : rest[0];
      uv.setXY(i, P[a] / 2.4 + o, P[b] / 0.7 + q);
    }
    return g;
  };
  const beam = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color | number, fx: Fx = { gloss: 0.3 }, rot = [0, 0, 0]) => put("wood", grainUV(new THREE.BoxGeometry(w, h, d)), x, y, z, c, fx, rot);
  const log = (len: number, r: number, x: number, y: number, z: number, along: "x" | "z", c: THREE.Color | number, caps = false) => {
    const g = new THREE.CylinderGeometry(r, r, len, 14, 1, !caps), uv = g.attributes.uv, o = rnd(), q = rnd();
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * (len / 2.4) + o, uv.getX(i) + q);
    put("wood", g, x, y, z, c, { gloss: 0.32 }, along === "x" ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]);
  };
  const GOLD: Fx = { gloss: 0.75, metal: 1 }, gold = 0xf0b04a, iron = 0x1c1714;
  const LOG = 0xb0793f, DARK = 0x5e3a1c, OAK = 0x94602c;

  // lights drawn as specks: [x, y, z, colour kind, phase]
  const fairy: number[][] = [], candles: number[][] = [];

  // ---- greenery: garlands, wreaths and the tree are thousands of small needles ----
  const needle = new THREE.ConeGeometry(0.5, 1, 4, 1, true); needle.translate(0, 0.5, 0);
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  const spike = (x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, w: number, c: THREE.Color) => {
    const e = E.setFromQuaternion(Q.setFromUnitVectors(up, dir.set(dx, dy, dz).normalize())); put("plain", needle, x, y, z, c, { gloss: 0.3 }, [e.x, e.y, e.z], [w, len, w]);
  };
  const greens = () => { const c = col(rnd() < 0.5 ? 0x1f5a2c : 0x2f7238, 0.03); return rnd() < 0.12 ? c.lerp(new THREE.Color(0xd8ecd8), 0.45) : c; };
  const berry = new THREE.SphereGeometry(1, 10, 8);
  const garland = (pts: number[][], thick: number, lights: number, closed = false) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)), closed), len = curve.getLength(), n = Math.round(len * 85 * (closed ? 1.7 : 1)), p = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const u = (i + rnd()) / n; curve.getPointAt(Math.min(1, u), p); curve.getTangentAt(Math.min(1, u), t); const s = rnd() < 0.5 ? 1 : -1;
      spike(p.x, p.y, p.z, t.x * s * 0.9 + R(-1, 1), t.y * s * 0.9 + R(-1, 0.8), t.z * s * 0.9 + R(-1, 0.6), thick * R(0.7, 1.35), thick * 0.24, greens());
    }
    const m = Math.round(len * lights);
    for (let i = 0; i < m; i++) { curve.getPointAt((i + 0.5) / m, p); const a = i * 2.4; fairy.push([p.x + Math.cos(a) * thick * 0.4, p.y + Math.sin(a) * thick * 0.5, p.z - thick * 0.75, 0, i * 1.7]); }
    for (let i = 0; i < len * 4; i++) { curve.getPointAt(rnd(), p); put("plain", berry, p.x + R(-0.4, 0.4) * thick, p.y + R(-0.5, 0.5) * thick, p.z - thick * R(0.5, 0.8), rnd() < 0.75 ? 0xc01220 : gold, { gloss: 0.8 }, [0, 0, 0], [0.032, 0.032, 0.032]); }
  };
  const swag = (x0: number, x1: number, y: number, dip: number, z: number, n: number) => { const p: number[][] = []; for (let i = 0; i <= n * 6; i++) { const f = (i / 6) % 1; p.push([mix(x0, x1, i / (n * 6)), y - dip * 4 * f * (1 - f), z]); } return p; };
  const bow = (x: number, y: number, z: number, k: number, c = 0xb8101e) => {
    for (const s of [-1, 1]) {
      put("plain", new THREE.TorusGeometry(0.5, 0.2, 8, 18), x + s * 0.42 * k, y + 0.08 * k, z, c, { gloss: 0.5 }, [0, 0.35 * s, 0.3 * s], [0.85 * k, 0.52 * k, 0.9 * k]);
      put("plain", new THREE.BoxGeometry(0.3, 1.25, 0.06), x + s * 0.24 * k, y - 0.6 * k, z, c, { gloss: 0.5 }, [0, 0, s * 0.3], [k, k, k]);
    }
    put("plain", berry, x, y, z - 0.05 * k, c, { gloss: 0.5 }, [0, 0, 0], [0.2 * k, 0.2 * k, 0.18 * k]);
  };
  const candle = (x: number, y: number, z: number, h: number, r = 0.035) => {
    put("plain", new THREE.CylinderGeometry(r, r * 1.05, h, 12), x, y + h / 2, z, 0xf6e2ba, { gloss: 0.4, glow: 0.22 });
    put("plain", new THREE.CylinderGeometry(r * 2, r * 1.5, 0.025, 16), x, y + 0.012, z, gold, GOLD); candles.push([x, y + h + 0.045, z, rnd() * 9]);
  };

  // ---- floor, carpet, walls, roof ----
  { const g = new THREE.PlaneGeometry(12.6, 13); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getZ(i) / 3.2, p.getX(i) / 3.2); put("floor", g, 0, 0, WALL - 6.2, 0xa66e38, { gloss: 0.62 }); }
  { const g = new THREE.BoxGeometry(2.1, 0.03, 6); put("carpet", g, 0, 0.018, WALL - 3.4, 0xffffff, { gloss: 0.05 }); const h = kit.get("carpet")![0], uv = h.attributes.uv, p = h.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 2.1, p.getZ(i) / 4.2); }
  const WIN = { x: 3.38, y: 1.02, w: 1.55, h: 1.75 };
  const archTop = (x: number, w = DOOR_W, h = DOOR_H, a = ARCH) => h + a * Math.sqrt(Math.max(0, 1 - (x / w) ** 2));
  { // the pale filling between the logs, with true holes
    const s = new THREE.Shape(); s.moveTo(-6.2, -0.2); s.lineTo(6.2, -0.2); s.lineTo(6.2, 3.7); s.lineTo(0, 6.6); s.lineTo(-6.2, 3.7); s.closePath();
    const d = new THREE.Path(); d.moveTo(-DOOR_W, -0.1); for (let i = 0; i <= 24; i++) { const x = -DOOR_W + (i / 24) * 2 * DOOR_W; d.lineTo(x, archTop(x)); } d.lineTo(DOOR_W, -0.1); d.closePath();
    const w = new THREE.Path(); w.moveTo(WIN.x - WIN.w / 2, WIN.y); w.lineTo(WIN.x + WIN.w / 2, WIN.y); w.lineTo(WIN.x + WIN.w / 2, WIN.y + WIN.h); w.lineTo(WIN.x - WIN.w / 2, WIN.y + WIN.h); w.closePath();
    s.holes.push(d, w); put("plain", new THREE.ShapeGeometry(s), 0, 0, WALL + 0.04, 0x6b4a30, { gloss: 0 });
    for (const x of [-1, 1]) { put("plain", new THREE.PlaneGeometry(13, 4), x * 6.1, 1.8, WALL - 6.3, 0x6b4a30, { gloss: 0 }, [0, Math.PI / 2, 0]); }
  }
  for (let r = 0; r < 24; r++) {
    const y = 0.13 + r * 0.262, half = y < 3.6 ? 6.05 : Math.max(0, (6.5 - y) / 0.468), holes: number[][] = [];
    if (half < 0.3) break;
    if (y < DOOR_H + ARCH + 0.05) holes.push([-DOOR_W - 0.08, DOOR_W + 0.08]);
    if (y > WIN.y - 0.1 && y < WIN.y + WIN.h + 0.1) holes.push([WIN.x - WIN.w / 2 - 0.04, WIN.x + WIN.w / 2 + 0.04]);
    let at = -half; for (const [a, b] of [...holes, [half, half]]) { if (a - at > 0.05) log(a - at, 0.128, (a + at) / 2, y, WALL, "x", col(LOG, 0.045)); at = b; }
    if (y < 3.7) for (const s of [-1, 1]) log(12.6, 0.128, s * 6.06, y, WALL - 6.3, "z", col(LOG, 0.045));
  }
  for (const s of [-1, 1]) {
    const a = Math.atan2(2.9, 6.2), len = Math.hypot(6.2, 2.9) + 0.2;
    { const g = new THREE.PlaneGeometry(len, 13), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getY(i) / 3.2, p.getX(i) / 3.2); g.rotateX(Math.PI / 2); put("wood", g, s * 3.1, 5.2, WALL - 6.3, 0x4a2a16, { gloss: 0.1 }, [0, 0, -s * a]); }
    for (let i = 0; i < 6; i++) beam(len, 0.2, 0.15, s * 3.1, 5.06, WALL - 0.9 - i * 1.9, col(DARK, 0.02), { gloss: 0.15 }, [0, 0, -s * a]);
  }
  for (const z of [WALL - 1.9, WALL - 5]) { log(12.2, 0.17, 0, 3.98, z, "x", col(0x6b3a1a)); }
  garland(swag(-5.9, 5.9, 3.86, 0.34, WALL - 2.05, 6), 0.13, 5);
  for (const s of [-1, 1]) log(3.9, 0.17, s * 5.9, 1.9, WALL - 0.12, "x", DARK, true); // hidden ends
  kit.get("wood")!.splice(-2, 2);
  for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.17, 0.18, 3.9, 14), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 1.6, uv.getX(i)); put("wood", g, s * 5.88, 1.95, WALL - 0.14, col(0x7a451f), { gloss: 0.32 }); }

  // ---- the doorway, its trim and lanterns ----
  {
    const s = new THREE.Shape(), o = 0.3, N = 28; s.moveTo(-DOOR_W - o, 0); for (let i = 0; i <= N; i++) { const x = (-1 + (2 * i) / N) * (DOOR_W + o); s.lineTo(x, archTop(x, DOOR_W + o, DOOR_H, ARCH + o)); } s.lineTo(DOOR_W + o, 0); s.lineTo(DOOR_W, 0);
    for (let i = 0; i <= N; i++) { const x = (1 - (2 * i) / N) * DOOR_W; s.lineTo(x, archTop(x)); } s.lineTo(-DOOR_W, 0); s.closePath();
    const g = grainUV(new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), 1); put("wood", g, 0, 0, WALL - 0.24, col(0x8a5626), { gloss: 0.42 });
    beam(2 * DOOR_W, 0.06, 0.6, 0, 0.02, WALL + 0.05, DARK);
    const over: number[][] = []; for (let i = 0; i <= 22; i++) { const f = -1 + i / 11, x = f * (DOOR_W + 0.2); over.push([x, archTop(x, DOOR_W + 0.24, DOOR_H, ARCH + 0.2), WALL - 0.36]); }
    garland([[-DOOR_W - 0.22, 1.5, WALL - 0.36], [-DOOR_W - 0.2, 2.1, WALL - 0.36], ...over, [DOOR_W + 0.2, 2.1, WALL - 0.36], [DOOR_W + 0.22, 1.5, WALL - 0.36]], 0.17, 6.5);
    bow(0, archTop(0) + 0.2, WALL - 0.55, 0.3);
    for (const x of [-2.05, 2.05]) { // the lanterns on the wall
      const y = 1.95, z = WALL - 0.36; put("plain", new THREE.BoxGeometry(0.06, 0.05, 0.3), x, y + 0.28, z + 0.12, iron); put("plain", new THREE.ConeGeometry(0.15, 0.14, 6), x, y + 0.24, z, iron, { gloss: 0.5 });
      put("plain", new THREE.CylinderGeometry(0.1, 0.075, 0.28, 6), x, y + 0.03, z, 0xffb050, { glow: 1.9 }); put("plain", new THREE.CylinderGeometry(0.09, 0.05, 0.06, 6), x, y - 0.14, z, iron, { gloss: 0.5 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; put("plain", new THREE.BoxGeometry(0.014, 0.3, 0.014), x + Math.sin(a) * 0.095, y + 0.03, z + Math.cos(a) * 0.095, iron); }
    }
    // the porch and its lamps, for the cabin's outside is away while the room is shown
    beam(9, 0.12, 2.6, 0, -0.1, WALL + 1.6, 0x9dbcf0, { gloss: 0.1, glow: 0.8 });
    for (const x of [-1.9, 1.9]) { put("plain", new THREE.CylinderGeometry(0.04, 0.06, 1.5, 8), x, 0.55, WALL + 3.4, iron); put("plain", new THREE.CylinderGeometry(0.15, 0.1, 0.28, 6), x, 1.44, WALL + 3.4, 0xffb050, { glow: 1.8 }); put("plain", new THREE.ConeGeometry(0.2, 0.16, 6), x, 1.65, WALL + 3.4, 0xb8cdf0); }
  }

  // ---- the window: frame, sill, curtains; the glass is made below ----
  {
    const { x, y, w, h } = WIN, z = WALL - 0.12, c = col(0x8a5626), t = 0.13;
    for (const s of [-1, 1]) beam(t, h + 0.26, 0.34, x + s * (w / 2 + t / 2), y + h / 2, z, c); beam(w + 0.34, t, 0.34, x, y + h + t / 2, z, c); beam(w + 0.5, 0.09, 0.5, x, y - 0.05, z - 0.08, c, { gloss: 0.45 });
    beam(0.055, h, 0.09, x, y + h / 2, z + 0.1, c); for (const f of [0.36, 0.7]) beam(w, 0.055, 0.09, x, y + h * f, z + 0.1, c);
    log(w + 1.1, 0.03, x, y + h + 0.34, z - 0.3, "x", gold);
    for (const s of [-1, 1]) { // velvet, gathered by a gold cord
      const g = new THREE.PlaneGeometry(1, 1, 40, 24), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = 0.5 - p.getY(i), tie = 1 - 0.5 * Math.exp(-(((v - 0.62) / 0.2) ** 2)), wide = 0.62 * tie; p.setXYZ(i, s * (0.35 - u * wide), -v * (h + 0.62), Math.sin(u * 38) * 0.045 * tie); }
      g.computeVertexNormals(); put("plain", g, x + s * (w / 2 + 0.17), y + h + 0.34, z - 0.3, 0x8f1220, { gloss: 0.18 });
      put("plain", new THREE.TorusGeometry(0.17, 0.022, 8, 20), x + s * (w / 2 + 0.36), y + h + 0.34 - 0.62 * (h + 0.62), z - 0.3, gold, GOLD, [Math.PI / 2, 0, 0], [1, 0.45, 1]);
    }
    for (const [dx, hh] of [[-0.5, 0.2], [-0.36, 0.13], [0.48, 0.17]]) candle(x + dx, y, z - 0.2, hh);
    garland([[x - 0.25, y + 0.05, z - 0.2], [x, y + 0.04, z - 0.22], [x + 0.32, y + 0.05, z - 0.2]], 0.1, 0);
    // snow lying on the sill outside
    for (let i = 0; i < 7; i++) put("plain", berry, x - w / 2 + 0.12 + i * 0.22, y + 0.01, WALL + 0.28, 0x9fc0f0, { glow: 0.35, gloss: 0 }, [0, 0, 0], [0.22, R(0.06, 0.13), 0.14]);
  }

  // ---- the fireplace ----
  const FX = -4.0, HEARTH = { w: 0.72, h: 1.08 };
  {
    const stoneGeo = (() => { const g = new THREE.SphereGeometry(0.5, 12, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = (v: number) => Math.sign(v) * 0.5 * (Math.abs(v) * 2) ** 0.42; p.setXYZ(i, q(p.getX(i)), q(p.getY(i)), q(p.getZ(i))); } g.computeVertexNormals(); return g; })();
    const stones = (x0: number, x1: number, y0: number, y1: number, z: number, deep: number, skip?: (x: number, y: number) => boolean) => {
      for (let y = y0; y < y1 - 0.05; ) { const h = Math.min(R(0.19, 0.3), y1 - y); for (let x = x0; x < x1 - 0.04; ) { let w = R(0.24, 0.5); if (x1 - x - w < 0.18) w = x1 - x; if (!skip?.(x + w / 2, y + h / 2)) put("stone", stoneGeo, x + w / 2, y + h / 2, z + R(-0.03, 0.03), col([0x8c7f72, 0xa08e7c, 0x74695f, 0x977c66][Math.floor(rnd() * 4)], 0.05), { gloss: 0.2 }, [0, 0, R(-0.04, 0.04)], [w - 0.025, h - 0.022, deep]); x += w; } y += h; }
    };
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => put("stone", new THREE.BoxGeometry(w, h, d), x, y, z, c, { gloss: 0 });
    const front = WALL - 0.95;
    for (const s of [-1, 1]) { stones(FX + (s < 0 ? -1.3 : HEARTH.w), FX + (s < 0 ? -HEARTH.w : 1.3), 0, 1.5, front, 0.36); box(0.56, 1.5, 0.8, FX + s * 1.01, 0.75, front + 0.42, 0x6a584a); }
    stones(FX - HEARTH.w, FX + HEARTH.w, HEARTH.h + 0.02, 1.5, front, 0.36); box(2.6, 0.36, 0.8, FX, 1.32, front + 0.42, 0x6a584a);
    stones(FX - 1.02, FX + 1.02, 1.62, 4.9, front + 0.22, 0.36); box(2.0, 3.4, 0.7, FX, 3.3, front + 0.55, 0x6a584a);
    for (const s of [-1, 1]) for (let y = 0.12; y < 1.5; y += 0.26) put("stone", stoneGeo, FX + s * 1.27, y, front + 0.4, col(0x84766a, 0.05), {}, [0, 0, 0], [0.12, 0.25, 0.7]);
    // sooty inside, lit by the fire
    for (const [w, h, x, z, ry] of [[1.46, 1.1, 0, 0.72, 0], [0.8, 1.1, -0.72, 0.36, Math.PI / 2], [0.8, 1.1, 0.72, 0.36, Math.PI / 2]]) put("stone", new THREE.PlaneGeometry(w, h), FX + x, 0.52, front + z, 0x6a3a20, { gloss: 0, glow: 0.16 }, [0, ry, 0]);
    stones(FX - 1.45, FX + 1.45, 0, 0.12, front - 0.38, 0.6); // the hearth stone
    log(2.9, 0.001, FX, 1.5, front, "x", OAK); beam(2.95, 0.17, 0.62, FX, 1.59, front - 0.05, col(0x7d4419), { gloss: 0.45 }); beam(2.75, 0.07, 0.5, FX, 1.47, front - 0.02, DARK);
    for (const [x, y, r, a] of [[-0.12, 0.2, 0.085, 0.12], [0.16, 0.2, 0.08, -0.16], [0.02, 0.35, 0.075, 0.3]]) { const g = new THREE.CylinderGeometry(r, r, 0.92, 10); put("plain", g, FX + x, y, front + 0.3 + x, 0x2a120a, { gloss: 0, glow: 0.4 }, [0, a * 2, Math.PI / 2 + a * 0.5]); }
    for (let i = 0; i < 46; i++) put("plain", berry, FX + R(-0.45, 0.45), R(0.12, 0.17), front + R(0.1, 0.5), 0xff5a12, { glow: R(0.3, 2.2) }, [0, 0, 0], [0.04, 0.03, 0.04]);
    for (const s of [-1, 1]) { put("plain", new THREE.CylinderGeometry(0.018, 0.024, 0.42, 8), FX + s * 0.5, 0.32, front - 0.08, gold, GOLD); put("plain", berry, FX + s * 0.5, 0.56, front - 0.08, gold, GOLD, [0, 0, 0], [0.05, 0.05, 0.05]); }
    // on the mantel
    garland([[FX - 1.42, 1.5, front - 0.3], [FX - 1.2, 1.72, front - 0.2], [FX - 0.4, 1.73, front - 0.2], [FX + 0.4, 1.73, front - 0.2], [FX + 1.2, 1.72, front - 0.2], [FX + 1.42, 1.5, front - 0.3]], 0.14, 6);
    for (const [x, h] of [[-1.15, 0.3], [-0.98, 0.2], [0.98, 0.24], [1.15, 0.34]]) candle(FX + x, 1.68, front + 0.02, h);
    // a big gold star on the chimney
    { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832 + Math.PI / 2, r = i % 2 ? 0.17 : 0.4; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); put("plain", new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.09, bevelSegments: 1 }), FX, 2.55, front - 0.08, 0xe8a83e, { gloss: 0.5, metal: 1 }); }
    const sock = new THREE.Shape(); sock.moveTo(-0.1, 0); sock.lineTo(0.1, 0); sock.lineTo(0.1, -0.3); sock.bezierCurveTo(0.12, -0.36, 0.3, -0.34, 0.3, -0.45); sock.bezierCurveTo(0.29, -0.55, 0.1, -0.54, -0.02, -0.52); sock.bezierCurveTo(-0.13, -0.5, -0.1, -0.38, -0.1, -0.3); sock.closePath();
    const sg = new THREE.ExtrudeGeometry(sock, { depth: 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.035, bevelSegments: 3 });
    [-1.12, -0.74, 0.8, 1.18].forEach((x, i) => { const y = 1.4, z = front - 0.3; put("plain", sg, FX + x, y, z, [0xb0121f, 0x1f5a35, 0xb0121f, 0x1f5a35][i], { gloss: 0.1 }, [0, Math.PI, 0.05 * (i % 2 ? 1 : -1)], [0.9, 0.9, 1]); put("plain", new THREE.CapsuleGeometry(0.055, 0.17, 4, 10), FX + x, y, z - 0.03, 0xf3ead8, { gloss: 0 }, [0, 0, Math.PI / 2]); });
  }

  // ---- the Christmas tree and presents ----
  const TX = 4.7, TZ = 1.15, TH = 3.05;
  {
    put("plain", new THREE.CylinderGeometry(0.08, 0.1, 0.6, 10), TX, 0.3, TZ, 0x4a2a16); put("wood", grainUV(new THREE.CylinderGeometry(0.34, 0.26, 0.4, 16)), TX, 0.2, TZ, 0x8a4d22); put("plain", new THREE.TorusGeometry(0.33, 0.02, 6, 24), TX, 0.3, TZ, gold, GOLD, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 2600; i++) {
      const f = rnd() ** 1.45, tier = (f * 8) % 1, r = (1 - f) * 1.12 * (1.12 - 0.36 * tier) + 0.03, a = i * 2.39996, y = 0.5 + f * (TH - 0.55), in0 = R(0.55, 0.95);
      const g = greens(); if (in0 < 0.75) g.multiplyScalar(0.55); spike(TX + Math.cos(a) * r * in0, y + 0.1, TZ + Math.sin(a) * r * in0, Math.cos(a), R(-0.55, 0.15), Math.sin(a), R(0.16, 0.28), 0.05, g);
    }
    const balls = [0xc41424, 0xe0a030, 0xc41424, 0xe8e2d8, 0xe0a030];
    for (let i = 0; i < 74; i++) { const f = (i + 0.5) / 78, r = (1 - f) * 1.12 + 0.06, a = i * 2.39996 + 0.7, k = mix(0.085, 0.045, f); put("plain", berry, TX + Math.cos(a) * r, 0.55 + f * (TH - 0.6), TZ + Math.sin(a) * r, balls[i % 5], i % 5 === 1 || i % 5 === 4 ? GOLD : { gloss: 0.85 }, [0, 0, 0], [k, k, k]); }
    for (let i = 0; i < 130; i++) { const f = (i + 0.5) / 132, r = (1 - f) * 1.16 + 0.07, a = i * 2.39996; fairy.push([TX + Math.cos(a) * r, 0.52 + f * (TH - 0.6), TZ + Math.sin(a) * r, i % 5 === 0 ? 1 : i % 7 === 0 ? 2 : 0, i * 1.3]); }
    const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832 + Math.PI / 2, r = i % 2 ? 0.075 : 0.18; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } s.closePath();
    put("plain", new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), TX, TH + 0.12, TZ - 0.03, 0xffc860, { glow: 1.7 });
    const gift = (x: number, z: number, w: number, h: number, d: number, c: number, rib: number, turn: number) => {
      put("plain", new THREE.BoxGeometry(w, h, d), x, h / 2, z, c, { gloss: 0.4 }, [0, turn, 0]); const G: Fx = rib === gold ? GOLD : { gloss: 0.5 };
      put("plain", new THREE.BoxGeometry(w + 0.012, h + 0.012, 0.07), x, h / 2, z, rib, G, [0, turn, 0]); put("plain", new THREE.BoxGeometry(0.07, h + 0.012, d + 0.012), x, h / 2, z, rib, G, [0, turn, 0]);
      for (const q of [-1, 1]) put("plain", new THREE.TorusGeometry(0.08, 0.024, 6, 14), x + q * 0.07 * Math.cos(turn), h + 0.05, z - q * 0.07 * Math.sin(turn), rib, G, [0, turn, q * 0.5], [1, 0.7, 1]);
    };
    gift(3.75, 0.55, 0.62, 0.42, 0.5, 0xa81222, gold, 0.3); gift(4.5, -0.1, 0.55, 0.55, 0.5, 0x1d5636, 0xd8282f, -0.2); gift(5.3, -0.1, 0.7, 0.36, 0.5, 0xe9dfca, 0xb0121f, 0.15); gift(3.6, 1.25, 0.4, 0.62, 0.4, 0xe2cfa0, 0x1d5636, -0.4); gift(5.25, 0.05, 0.36, 0.7, 0.34, 0x9c1020, gold, 0.5); gift(-2.45, 2.45, 0.4, 0.34, 0.36, 0x1d5636, gold, 0.4);
  }

  // ---- the armchair by the fire, with a blanket ----
  {
    const cx = -4.75, cz = -0.3, turn = 0.5, C = Math.cos(turn), S = Math.sin(turn), leather = 0x8a4022;
    const soft = (() => { const g = new THREE.SphereGeometry(0.5, 20, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = (v: number) => Math.sign(v) * 0.5 * (Math.abs(v) * 2) ** 0.45; p.setXYZ(i, q(p.getX(i)), q(p.getY(i)), q(p.getZ(i))); } g.computeVertexNormals(); return g; })();
    const pad = (x: number, y: number, z: number, w: number, h: number, d: number, c = leather, rx = 0, fx: Fx = { gloss: 0.5 }) => put("plain", soft, cx + x * C + z * S, y, cz - x * S + z * C, c, fx, [rx, turn, 0], [w, h, d]);
    pad(0, 0.42, 0, 1.0, 0.4, 0.95); pad(0, 0.98, -0.42, 1.02, 1.15, 0.28, leather, -0.14); for (const s of [-1, 1]) { pad(s * 0.52, 0.55, 0.02, 0.24, 0.62, 0.98); pad(s * 0.5, 1.08, -0.3, 0.18, 0.72, 0.42); for (const z of [-0.36, 0.36]) pad(s * 0.4, 0.09, z, 0.08, 0.2, 0.08, 0x2a140a); }
    pad(0.18, 1.24, -0.47, 0.56, 0.72, 0.3, 0xe6d3ae, -0.14, { gloss: 0 }); for (const y of [1.0, 1.18, 1.36]) pad(0.18, y, -0.475, 0.575, 0.05, 0.315, 0xa81824, -0.14, { gloss: 0 });
  }

  // ---- the long table the balls wait on ----
  const top3 = new THREE.Group(); // its third step, only there when it is needed
  {
    const step = (y: number, z: number, h: number, w: number) => {
      beam(w, 0.07, 0.62, 0, y - 0.035, z, col(0x8a4a1e), { gloss: 0.55 }); put("plain", new THREE.BoxGeometry(w - 0.5, 0.008, 0.42), 0, y + 0.004, z, 0x8e1220, { gloss: 0.08 });
      for (const s of [-1, 1]) put("plain", new THREE.BoxGeometry(w - 0.5, 0.01, 0.018), 0, y + 0.005, z + s * 0.195, gold, GOLD);
      if (h) beam(w, h, 0.05, 0, y - 0.07 - h / 2, z - 0.27, col(0x6b3716), { gloss: 0.4 }); put("plain", new THREE.BoxGeometry(w, 0.018, 0.012), 0, y - 0.035, z - 0.316, gold, GOLD);
    };
    build(root); step(TIERS[2].y, TIERS[2].z, 0.2, 6.5); build(top3); root.add(top3);
    step(TIERS[0].y, TIERS[0].z, 0, 6.3); step(TIERS[1].y, TIERS[1].z, 0.16, 6.4); beam(6.3, 0.07, 1.3, 0, TIERS[0].y - 0.035, TIERS[0].z + 0.55, col(0x8a4a1e));
    beam(6.0, 0.2, 0.06, 0, TIERS[0].y - 0.18, TIERS[0].z - 0.24, col(0x5e3014)); for (const x of [-2.8, 0, 2.8]) for (const z of [-4, -2.7]) beam(0.16, 0.9, 0.16, x, 0.45, z, col(0x5e3014));
    garland(swag(-3.1, 3.1, TIERS[0].y - 0.06, 0.13, TIERS[0].z - 0.36, 8), 0.075, 4);
    for (const s of [-1, 1]) { candle(s * 3.02, TIERS[0].y, TIERS[0].z + 0.02, 0.3, 0.045); candle(s * 3.05, TIERS[1].y, TIERS[1].z, 0.42, 0.045); }
  }
  build(root);

  // the balls' little gold stands
  const ringGeo = put("plain", new THREE.TorusGeometry(0.24, 0.04, 8, 28), 0, 0, 0, gold, GOLD, [Math.PI / 2, 0, 0]); kit = new Map();
  const rings = new THREE.InstancedMesh(ringGeo, mats.plain, 60); rings.count = 0; rings.frustumCulled = false; root.add(rings);
  let placed = -1;
  const place = (n: number) => {
    placed = n; rings.count = Math.min(60, n); top3.visible = rowsFor(n) > 2; const v = new THREE.Vector3(), I = new THREE.Quaternion();
    for (let i = 0; i < rings.count; i++) { const k = seatAt(i, n, v); rings.setMatrixAt(i, M.compose(new THREE.Vector3(v.x, v.y - 0.46 * k + 0.008, v.z), I, new THREE.Vector3(k, k, k))); }
    rings.instanceMatrix.needsUpdate = true;
  };
  place(23);

  // ---- the two leaves of the door, hinged at the sides, swinging into the room ----
  const leaves = [-1, 1].map((s) => {
    const leaf = new THREE.Group(); leaf.position.set(s * DOOR_W, 0, WALL - 0.02); const N = 5, w = (DOOR_W - 0.015) / N; // x runs from the hinge to the middle
    const X = (x: number) => s * x - s * DOOR_W; // from metres off the middle to the leaf's own frame
    for (let i = 0; i < N; i++) {
      const a = 0.003 + i * w, b = a + w - 0.012, g = new THREE.Shape(); g.moveTo(a, 0.05); g.lineTo(b, 0.05); for (let k = 0; k <= 4; k++) { const x = mix(b, a, k / 4); g.lineTo(x, archTop(x) - 0.015); } g.closePath();
      const e = grainUV(new THREE.ExtrudeGeometry(g, { depth: 0.09, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 1 }), 1);
      put("wood", e, X(0), 0, -0.05, col(0xa56a30, 0.035), { gloss: 0.45 }, [0, 0, 0], [s, 1, 1]);
    }
    for (const y of [0.36, 1.34, 2.36]) { beam(DOOR_W - 0.1, 0.17, 0.06, X(DOOR_W / 2), y, -0.1, col(0x84501f), { gloss: 0.45 }); put("plain", new THREE.BoxGeometry(0.95, 0.055, 0.02), X(DOOR_W - 0.5), y, -0.14, iron, { gloss: 0.6 }); for (let k = 0; k < 4; k++) put("plain", berry, X(DOOR_W - 0.14 - k * 0.25), y, -0.15, 0x3a302a, { gloss: 0.7 }, [0, 0, 0], [0.022, 0.022, 0.015]); }
    put("plain", new THREE.BoxGeometry(0.1, 0.3, 0.025), X(0.13), 1.08, -0.08, gold, GOLD); put("plain", new THREE.TorusGeometry(0.085, 0.017, 8, 24), X(0.13), 1.02, -0.12, gold, GOLD);
    const from = fairy.length, wx = X(0.7), ring: number[][] = []; for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.2832; ring.push([wx + Math.cos(a) * 0.36, 1.83 + Math.sin(a) * 0.36, -0.2]); }
    garland(ring, 0.19, 6, true); garland(ring, 0.13, 0, true); bow(wx, 1.45, -0.34, 0.27);
    const lights = fairy.splice(from);
    build(leaf); root.add(leaf); return { leaf, s, lights };
  });

  // ---- the window's glass: clear, with frost creeping in from the edges ----
  const frost = canvas(512, 512, (g, w) => {
    const pane = (x: number, y: number, pw: number, ph: number) => {
      g.save(); g.beginPath(); g.rect(x, y, pw, ph); g.clip();
      for (let i = 0; i < 900; i++) { // feathers, thick in the corners
        const e = Math.floor(rnd() * 4), f = rnd(), c = Math.abs(f - 0.5) * 2, deep = R(0, 1) ** 2 * (0.1 + 0.34 * c ** 2.2), px = e < 2 ? x + f * pw : e === 2 ? x + deep * pw : x + pw - deep * pw, py = e < 2 ? (e ? y + ph - deep * ph : y + deep * ph) : y + f * ph;
        g.strokeStyle = `rgba(205,228,255,${R(0.08, 0.34)})`; g.lineWidth = R(0.6, 1.8); const a = R(0, 6.28), l = R(5, 20); g.beginPath(); for (const q of [-0.5, 0, 0.5]) { g.moveTo(px, py); g.lineTo(px + Math.cos(a + q) * l, py + Math.sin(a + q) * l); } g.stroke();
      }
      g.restore();
    };
    for (const [y, h] of [[0, 0.3], [0.3, 0.34], [0.64, 0.36]]) for (const x of [0, 0.5]) pane(x * w, y * w, w / 2, h * w);
  }, false);
  const glass = new THREE.MeshBasicMaterial({ map: frost, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w, WIN.h), glass); m.position.set(WIN.x, WIN.y + WIN.h / 2, WALL + 0.02); m.rotation.y = Math.PI; root.add(m); }

  // ---- the fire: three sheets of flame ----
  const flame = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, lit: shared.lit },
    vertexShader: "varying vec2 u;varying float o;void main(){u=uv;o=position.z*9.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec2 u;varying float o;uniform float t,lit;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){float x=(u.x-.5)*2.,y=u.y;vec2 q=vec2(x*2.4+o,y*2.3-t*1.9);float w=n(q)*.6+n(q*2.3+7.)*.3+n(q*5.-t)*.1;
        x+=(w-.5)*.75*y;float tongues=.62+.38*n(vec2(x*3.+o*3.,t*.9));float top=tongues*(1.-x*x*.95);
        float f=smoothstep(0.,.42,top-y+(w-.5)*.55)*smoothstep(1.,.72,abs(x))*smoothstep(0.,.06,y);
        vec3 c=mix(vec3(1.3,.18,.02),vec3(1.5,.7,.13),smoothstep(.3,1.,f))*f*(.3+w*.75);gl_FragColor=vec4(c*lit,1.);}`,
  });
  { const list = [[1.3, 1.02, 0.52], [1.1, 0.8, 0.3], [0.8, 0.5, 0.14]].map(([w, h, z]) => { const g = new THREE.PlaneGeometry(w, h); g.translate(FX, 0.13 + h / 2, WALL - 0.95 + z); return g; }); const m = new THREE.Mesh(mergeGeometries(list), flame); m.renderOrder = 1; root.add(m); }

  // ---- the cold light that falls in: the crack between the leaves, then a glow filling the doorway ----
  const cold = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { crack: { value: 0 }, glow: { value: 0 } },
    vertexShader: "attribute float kind;varying vec2 u;varying float k,near;void main(){u=uv;k=kind;vec4 m=modelViewMatrix*vec4(position,1.);near=smoothstep(1.5,6.,-m.z);gl_Position=projectionMatrix*m;}",
    fragmentShader: `varying vec2 u;varying float k,near;uniform float crack,glow;void main(){vec2 p=(u-.5)*2.;
      float a=k<.1?crack*(exp(-abs(p.x)*60.)*1.6+exp(-abs(p.x)*8.)*.22)*smoothstep(1.,.75,abs(p.y)):glow*pow(max(0.,1.-length(p*vec2(1.,.95))),1.6)*k*near;
      gl_FragColor=vec4(vec3(.42,.72,1.25)*a,1.);}`,
  });
  {
    const sheet = (w: number, h: number, y: number, z: number, kind: number) => { const g = new THREE.PlaneGeometry(w, h); g.translate(0, y, z); g.setAttribute("kind", new THREE.Float32BufferAttribute([kind, kind, kind, kind], 1)); return g; };
    const m = new THREE.Mesh(mergeGeometries([sheet(2.4, 3.2, 1.5, WALL - 0.22, 0), sheet(5.4, 5.4, 1.6, WALL - 0.4, 0.5), sheet(6.6, 6, 1.5, WALL - 1.8, 0.3), sheet(7.6, 6.4, 1.3, WALL - 3.2, 0.2)]), cold); m.renderOrder = 2; root.add(m);
  }

  // ---- real lights, for the balls only ----
  const key = new THREE.PointLight(0xffc27a, 0, 9, 1.6), hearth = new THREE.PointLight(0xff8a3a, 0, 8, 1.6), night = new THREE.PointLight(0x7fb4ff, 0, 12, 1.4);
  world(0.8, 3.7, -5.6, key.position); world(-3.4, 1.8, -1.6, hearth.position); world(0, 2.2, WALL - 0.6, night.position); scene.add(key, hearth, night);

  const lamp = (i: number, x: number, y: number, z: number, r: number, g: number, b: number, k: number) => { shared.LP.value[i].set(x, y, z); shared.LC.value[i].set(r * k, g * k, b * k); };
  const embers = Array.from({ length: 34 }, () => [R(-0.45, 0.45), R(1.4, 3), R(0, 9), R(0.2, 1)]), motes = Array.from({ length: 70 }, () => [R(-5, 5), R(0.8, 3.4), R(-5, 2), R(0, 6)]);
  const gusts = Array.from({ length: 520 }, () => [R(-1, 1), R(0, 1), R(0, 1), R(1.1, 2.6), R(0.02, 0.055), R(0, 6), R(-1, 1)]);
  const p = new THREE.Vector3(), tints = [[1.5, 0.82, 0.32], [1.6, 0.25, 0.2], [0.35, 0.75, 1.6]];

  return {
    door: world(0, 1.75, WALL),
    // where table i of n waits; returns the ball's scale
    seat(i: number, n: number, out: THREE.Vector3): number { if (n !== placed) place(n); const k = seatAt(i, n, out); world(out.x, out.y, out.z, out); return k; },
    // open: the door's swing, 0–1; lit: how lit the room is, 0–1
    update(o: { now: number; shown: boolean; open: number; lit: number }, specks: Specks): void {
      root.visible = o.shown; key.intensity = hearth.intensity = night.intensity = 0;
      if (!o.shown) return;
      const { now, open, lit } = o, wide = ss(0.02, 0.7, open), f = 1 + 0.13 * Math.sin(now * 9.1) * Math.sin(now * 5.3) + 0.08 * Math.sin(now * 17.7) + 0.05 * Math.sin(now * 2.9), wind = 1 - 0.35 * wide * (0.6 + 0.4 * Math.sin(now * 13));
      shared.lit.value = lit; flame.uniforms.t.value = now % 1000; glass.color.setScalar(0.35 + 0.65 * lit);
      lamp(0, FX, 0.75, WALL - 1.75, 1, 0.5, 0.17, 5.4 * f); lamp(1, 0, 3.5, -0.6, 1, 0.74, 0.44, 8.8 * wind); lamp(2, 2.05, 2, WALL - 0.75, 1, 0.66, 0.3, 1.2 * wind); lamp(3, -2.05, 2, WALL - 0.75, 1, 0.66, 0.3, 1.2 * wind);
      lamp(4, 3.7, 2, 0, 1, 0.74, 0.46, 2.1); lamp(5, 0.5, 3.3, -6.6, 1, 0.76, 0.48, 5.6); lamp(6, 0, 2.1, WALL + 0.9, 0.36, 0.66, 1.3, 34 * wide); lamp(7, FX, 2.2, 0.6, 1, 0.62, 0.3, 1.9 * f);
      key.intensity = 9 * lit; hearth.intensity = 7 * lit * f; night.intensity = 7 * wide * lit;
      cold.uniforms.crack.value = ss(0, 0.012, open) * (1 - ss(0.05, 0.3, open)); cold.uniforms.glow.value = ss(0.03, 0.5, open) * 0.3;
      for (const { leaf, s } of leaves) { leaf.rotation.y = s * -1.88 * open; leaf.updateMatrixWorld(); }

      const dot = (x: number, y: number, z: number, size: number, r: number, g: number, b: number, k: number) => { world(x, y, z, p); specks.add(p.x, p.y, p.z, size, r * k, g * k, b * k); };
      const bulb = (l: number[], x: number, y: number, z: number) => { const c = tints[l[3]], k = (0.62 + 0.38 * Math.sin(now * 1.6 + l[4])) * lit; dot(x, y, z, 0.13, c[0], c[1], c[2], k); };
      for (const l of fairy) bulb(l, l[0], l[1], l[2]);
      for (const { leaf, lights } of leaves) { const c = Math.cos(leaf.rotation.y), q = Math.sin(leaf.rotation.y); for (const l of lights) bulb(l, leaf.position.x + l[0] * c + l[2] * q, l[1], leaf.position.z - l[0] * q + l[2] * c); }
      for (const [x, y, z, a] of candles) { const k = (0.9 + 0.1 * Math.sin(now * 11 + a) * Math.sin(now * 6 + a)) * lit, bend = 0.02 * wide * Math.sin(now * 21 + a) - 0.03 * wide; dot(x, y, z + bend, 0.1, 2.2, 1.5, 0.6, k); dot(x, y + 0.02, z + bend * 1.5, 0.07, 2.2, 1.7, 0.9, k); dot(x, y, z, 0.42, 0.42, 0.2, 0.06, k); }
      for (const x of [-2.05, 2.05]) dot(x, 1.98, WALL - 0.5, 1.1, 0.4, 0.2, 0.06, lit * wind);
      dot(TX, TH + 0.12, TZ - 0.1, 0.7, 0.9, 0.55, 0.18, lit); dot(FX, 0.5, WALL - 1.2, 2.2, 0.42, 0.14, 0.03, lit * f);
      for (const [x, life, a, s] of embers) { const u = ((now + a) / life) % 1, y = 0.25 + u * 0.95; dot(FX + x * (1 - u * 0.4) + 0.06 * Math.sin(now * 3 + a * 5), y, WALL - 0.75 - u * 0.35 * s, 0.035, 2.4, 0.9, 0.2, (1 - u) * ss(0, 0.1, u) * lit); }
      for (const [x, y, z, a] of motes) dot(x + 0.4 * Math.sin(now * 0.13 + a), y + 0.25 * Math.sin(now * 0.17 + a * 2), z + 0.3 * Math.sin(now * 0.11 + a * 3), 0.022, 1, 0.7, 0.4, 0.5 * lit * (0.5 + 0.5 * Math.sin(now * 0.6 + a * 4)));
      // snow blown in through the open door, settling as it loses speed
      if (open > 0.03) for (const [x, y, a, life, s, b, fan] of gusts) {
        const u = (now / life + a) % 1, far = 1 - (1 - u) ** 1.8; // 0 at the door, 1 where it dies
        dot((x * DOOR_W + (fan * 2.6 + 0.35 * Math.sin(b + u * 7)) * far) * Math.min(1, 0.05 + open * 1.2 + far), 0.3 + y * 2.5 + 0.35 * Math.sin(b + u * 5) - 0.9 * u * u, WALL - 0.1 - far * (3.5 + 3 * y), s, 0.75, 0.95, 1.3, wide * (1 - u) * ss(0, 0.08, u) * 1.1);
      }
    },
  };
}
