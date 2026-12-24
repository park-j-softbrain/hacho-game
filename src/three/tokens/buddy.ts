// A round little friend for every table: the ball is its body, the number its belly. Six colours by four things to wear.
import * as THREE from "three";
import { at, ball, rod, skin, tube } from "../friends";
import type { TokenMaker } from "../tokens";
import { Layer, TEAM, V, Marks, body, faceSheet, join, mix, move, numberSheet, part, place, santaHat, signs, spot, stand, teamOf, toyMaterial, wearOf } from "../toykit";

const TAU = Math.PI * 2, v = V(0, 0, 0);
const N = 2.5; // a little squarer than a ball: more belly to write on
function buildBody() {
  const g = new THREE.SphereGeometry(1, 34, 21), o = g.attributes.position, n = g.attributes.normal, sg = (x: number) => Math.sign(x) * Math.abs(x) ** (N - 1);
  for (let i = 0; i < o.count; i++) { v.fromBufferAttribute(o, i); v.multiplyScalar((Math.abs(v.x) ** N + Math.abs(v.y) ** N + Math.abs(v.z) ** N) ** (-1 / N)); o.setXYZ(i, v.x, v.y, v.z); v.set(sg(v.x), sg(v.y), sg(v.z)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return join([part(g, 0xffffff, 0.3, TEAM)]);
}
function buildMuffs() {
  const band = new THREE.TorusGeometry(1.06, 0.06, 5, 24, Math.PI * 0.94).rotateZ(Math.PI * 0.03).scale(1.04, 1, 1), list = [part(band, 0xffffff, 0.35)];
  for (const s of [-1, 1]) { const puff = new THREE.SphereGeometry(0.31, 12, 9), o = puff.attributes.position; for (let i = 0; i < o.count; i++) { v.fromBufferAttribute(o, i); v.multiplyScalar(1 + 0.05 * Math.sin(v.x * 40) * Math.sin(v.y * 38) * Math.sin(v.z * 41)); o.setXYZ(i, v.x, v.y, v.z); } list.push(part(at(puff.scale(0.62, 1, 1), s * 1.12, 0.2, 0.02), 0xffc9dc, 1, 0.06), part(at(new THREE.CylinderGeometry(0.2, 0.23, 0.1, 14), s * 1.3, 0.2, 0.02, 0, 0, -s * Math.PI / 2), 0xe8306e, 0.35)); }
  return join(list);
}
function buildScarf() { // between the face and the number, its end hanging at the side
  const list: THREE.BufferGeometry[] = [], ring = (a0: number, a1: number, color: number) => {
    const rings: THREE.Vector3[][] = [];
    for (let i = 0; i <= 2; i++) { const a = mix(a0, a1, i / 2), c = Math.cos(a), s = Math.sin(a), y = 0.31 - 0.03 * s, R = (1 - 0.31 ** N) ** (1 / N) * (Math.abs(c) ** N + Math.abs(s) ** N) ** (-1 / N) + 0.02; rings.push(Array.from({ length: 6 }, (_, j) => { const b = (j / 6) * TAU, k = R + Math.cos(b) * 0.09; return V(c * k, y + Math.sin(b) * 0.092, s * k); })); }
    list.push(part(skin(rings), color, 0.95, 0.04));
  };
  for (let i = 0; i < 16; i++) ring((i / 16) * TAU, ((i + 1) / 16) * TAU, i % 2 ? 0xffffff : 0x0e7a46);
  list.push(part(ball(0.15, 0.71, 0.26, 0.76, 1, 0.95, 0.8, 10), 0x0e7a46, 0.95, 0.04));
  for (let i = 0; i < 4; i++) list.push(part(rod([0.76 + i * 0.045, 0.14 - i * 0.14, 0.8 - i * 0.015], [0.805 + i * 0.045, -i * 0.14, 0.785 - i * 0.015], 0.115, 0.12, 8), i % 2 ? 0x0e7a46 : 0xffffff, 0.95, 0.04));
  return join(list);
}
function buildAntlers() {
  const list = [part(ball(0.105, 0, 0.47, 0.99, 1, 0.9, 0.9, 12), 0xff1020, 0.25, 0.7)];
  for (const s of [-1, 1]) {
    list.push(part(tube([[s * 0.34, 0.8, 0], [s * 0.5, 1.08, 0], [s * 0.78, 1.26, 0.02], [s * 0.86, 1.56, 0.02]], 0.068, 8, 6), 0x8a4a1c, 0.55), part(ball(0.068, s * 0.86, 1.56, 0.02, 1, 1, 1, 6), 0x8a4a1c, 0.55));
    for (const [a, b] of [[[0.48, 1.05, 0], [0.4, 1.34, 0.04]], [[0.76, 1.24, 0.02], [1.04, 1.32, 0.04]]]) list.push(part(rod([s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], 0.062, 0.055, 6), 0x8a4a1c, 0.55), part(ball(0.057, s * b[0], b[1], b[2], 1, 1, 1, 6), 0x8a4a1c, 0.55));
    list.push(part(at(new THREE.SphereGeometry(0.2, 10, 8).scale(1.25, 0.62, 0.4), s * 0.86, 0.79, 0, 0, 0, s * 0.35), 0xffffff, 0.45, TEAM));
  }
  return join(list);
}

// on the skin: a pale belly with the number, and the face above it
const paint = (rows: number) => `
float front=step(0.,P.z);
vec2 b=abs((P.xy-vec2(0.,-.29))/vec2(.83,.6));float d=pow(pow(b.x,2.7)+pow(b.y,2.7),1./2.7)-1.,w=fwidth(d);
float belly=front*(1.-smoothstep(-w,w,d));
c=mix(c,mix(mix(vec3(1.,.93,.82),vec3(1.,.66,.16),gilt),vec3(.012,.035,.11),dull),belly);
rough=mix(rough,.55,belly);coat*=1.-.75*belly;metal*=1.-belly;self=mix(1.,1.05,belly);
float k=front*fade*cell(nums,(P.xy-vec2(0.,-.31))/1.46+.5,vPic.xy,vec2(8.,${rows}.)).a;
c=mix(c,mix(vec3(.004,.012,.05),vec3(.5,.66,.95),dull),k);self=mix(self,1.+dull*3.,k);coat*=1.-k;
vec4 f=front*cell(faces,(P.xy-vec2(0.,.56))/vec2(1.24,.62)+.5,vPic.zw,vec2(4.,5.));
// dark: the lines pale, what was white dark
float pale=1.-smoothstep(.35,.8,dot(f.rgb,vec3(.333))/max(f.a,.01));
c=c*(1.-f.a)+mix(f.rgb,mix(vec3(.015,.04,.13),mix(vec3(.2,.32,.55),vec3(.5,.7,1.),aw),pale)*f.a,dull);self=mix(self,1.+dull*aw*5.,f.a*pale);`;

export const createBuddies: TokenMaker = (scene, numbers) => make(scene, numbers);
// 途中経過: nobody may tell who is where, so all of them look the same and wear a ？
const NOBODY = new THREE.Color(0x4f9dff);
export const createNobodies = (scene: THREE.Scene, n: number) => make(scene, Array.from({ length: n }, () => "？"), true);
const make = (scene: THREE.Scene, numbers: (number | string)[], same = false): ReturnType<TokenMaker> => {
  const root = new THREE.Group(), n = numbers.length; scene.add(root);
  const nums = numberSheet(numbers), faces = faceSheet("#0b1434", "#0b1434", "rgba(255,120,150,.75)");
  const skinMat = toyMaterial(paint(nums.rows), { nums: nums.map, faces }), mat = toyMaterial();
  const bodies = new Layer(root, buildBody(), skinMat, n), wear = [santaHat, buildMuffs, buildScarf, buildAntlers].map((f) => new Layer(root, f(), mat, n));
  const hands = new Layer(root, join([part(ball(0.2, 0, 0, 0, 0.95, 1.08, 0.85, 11), 0xffffff, 0.35, TEAM), part(at(ball(0.08, 0, 0, 0, 1, 1.5, 1, 6), -0.17, 0.09, 0.03, 0, 0, 0.6), 0xffffff, 0.35, TEAM)]), mat, n * 2);
  const feet = new Layer(root, join([part(ball(0.27, 0, 0, 0, 0.95, 0.55, 1.25, 10), 0xd8d8d8, 0.35, TEAM)]), mat, n * 2), ms = new Marks(root, n * 4);
  const all = [bodies, ...wear, hands, feet, ms]; let cam: THREE.Camera, now = 0;
  return {
    begin(t, camera) { now = t; cam = camera; for (const l of all) l.begin(); },
    put(i, p) {
      const a = move(p, i, now), team = same ? NOBODY : teamOf(i), w = same ? 0 : wearOf(i); place(p, a, cam);
      bodies.add(body, team, p, i % 8, Math.floor(i / 8), a.face % 4, Math.floor(a.face / 4));
      if (!p.crown || w === 1 || w === 2) wear[w].add(body, team, p);
      const swing = p.fly * 0.12 * Math.sin(now * 9 + i);
      for (const s of [-1, 1]) {
        hands.add(spot(body, s * (s > 0 ? a.r : a.l)[0], (s > 0 ? a.r : a.l)[1], (s > 0 ? a.r : a.l)[2], 1, 0, s < 0 ? Math.PI : 0, 0), team, p);
        feet.add(spot(stand, s * (0.4 + 0.42 * a.split) + a.x, a.y * 0.92 - 0.9 - p.fly * 0.2, 0.36 + s * swing, 1, p.fly * 0.7, s * 0.25, s * 0.7 * a.split), team, p);
      }
      signs(ms, p, a);
    },
    end() { for (const l of all) l.end(); },
    dispose() { scene.remove(root); for (const l of all) l.dispose(); skinMat.dispose(); mat.dispose(); nums.map.dispose(); faces.dispose(); },
  };
};
