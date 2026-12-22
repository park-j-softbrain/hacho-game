// The company's AI concierge as a small robot in the table's colour: the number on the screen of its belly, its mood on its face.
import * as THREE from "three";
import { at, ball, rod, tube } from "../friends";
import type { TokenMaker } from "../tokens";
import { Layer, TEAM, V, Marks, body, faceSheet, join, move, numberSheet, part, place, santaHat, signs, spot, teamOf, toyMaterial } from "../toykit";

const NAVY = 0x0d2c54, NECK = 0.28, v = V(0, 0, 0);
// a box with very round edges: half sizes, then its middle
function block(a: number, b: number, c: number, y: number, n: number, seg: number) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.6)), o = g.attributes.position, m = g.attributes.normal, sg = (x: number) => Math.sign(x) * Math.abs(x) ** (n - 1);
  for (let i = 0; i < o.count; i++) { v.fromBufferAttribute(o, i); v.multiplyScalar((Math.abs(v.x) ** n + Math.abs(v.y) ** n + Math.abs(v.z) ** n) ** (-1 / n)); o.setXYZ(i, v.x * a, v.y * b + y, v.z * c); v.set(sg(v.x) / a, sg(v.y) / b, sg(v.z) / c).normalize(); m.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
const disc = (r: number, w: number, x: number, y: number, seg = 12) => at(new THREE.CylinderGeometry(r * 0.88, r, w, seg), x, y, 0, 0, 0, -Math.sign(x) * Math.PI / 2);

function buildBody() {
  const list = [part(block(0.92, 0.6, 0.72, -0.33, 3.2, 23), 0xffffff, 0.3, TEAM)];
  list.push(part(new THREE.CylinderGeometry(0.4, 0.24, 0.16, 14).translate(0, -0.93, 0), NAVY, 0.35), part(new THREE.TorusGeometry(0.36, 0.035, 4, 14).rotateX(Math.PI / 2).translate(0, -0.95, 0), 0x9beeff, 0.4, 1.4)); // it hovers on a ring of light
  for (const s of [-1, 1]) list.push(part(at(new THREE.ConeGeometry(0.115, 0.24, 8).scale(1, 1, 0.55), s * 0.12, 0.215, 0.66, 0, 0, s * Math.PI / 2), NAVY, 0.35), part(ball(0.15, s * 0.9, -0.02, 0, 0.8, 1, 1, 6), NAVY, 0.35));
  list.push(part(ball(0.062, 0, 0.215, 0.7, 1, 1, 1, 6), 0x64b5f6, 0.3, 0.2));
  return join(list);
}
function buildHead() {
  const list = [part(block(0.72, 0.35, 0.6, 0.62, 3.3, 22), 0xffffff, 0.28, TEAM)];
  for (const s of [-1, 1]) list.push(part(disc(0.24, 0.16, s * 0.76, 0.6), NAVY, 0.35), part(disc(0.15, 0.09, s * 0.87, 0.6), 0xffffff, 0.3, TEAM));
  return join(list);
}
function buildTop() { // the hat, and the aerial with its pink light
  const hat = at(santaHat(-1, true).toNonIndexed(), 0, 0, 0).translate(0, -0.85, 0).scale(0.86, 0.86, 0.86).translate(-0.02, 0.87, 0);
  return join([hat, part(tube([[0.78, 0.74, 0], [0.8, 0.95, 0], [0.78, 1.13, 0]], 0.034, 3, 5), 0xffffff, 0.3, TEAM), part(ball(0.115, 0.78, 1.2, 0, 1, 1, 1, 8), 0xf0457f, 0.25, 0.6)]);
}

// both screens: a rounded rectangle, dark round its edge, its glass lit (or off, while the table hasn't answered)
const screen = (y: number, w: number, h: number, round: number, near: string, far: string) => `
float front=step(0.,P.z);vec2 q=P.xy-vec2(0.,${y});vec2 b=abs(q)-vec2(${w},${h})+${round};
float d=length(max(b,0.))+min(max(b.x,b.y),0.)-${round},w=fwidth(d);
float rim=front*(1.-smoothstep(-w,w,d-.045)),glass=front*(1.-smoothstep(-w,w,d));
c=mix(c,vec3(.006,.022,.07),rim);metal*=1.-rim;rough=mix(rough,.3,rim);
vec3 on=mix(mix(${near},${far},smoothstep(.1,1.,length(q/vec2(${w},${h}))*.75)),mix(vec3(1.,.7,.2),vec3(1.,.45,.03),length(q/vec2(${w},${h}))*.7),gilt);
float slant=q.x-q.y*.5;on+=.09*smoothstep(-w,w,slant-.12)*smoothstep(-w,w,.42-slant);
c=mix(c,mix(on,vec3(.006,.02,.06),dull),glass);self=mix(1.,1.1,glass);coat*=1.-.7*glass;`;
const belly = (rows: number) => `${screen(-0.33, 0.77, 0.5, 0.2, "mix(vTeam.rgb,vec3(.8,.96,1.),.86)", "mix(vTeam.rgb,vec3(.6,.85,1.),.3)")}
float k=front*fade*cell(nums,q/1.32+.5,vPic.xy,vec2(8.,${rows}.)).a;
c=mix(c,mix(vec3(.003,.012,.05),vec3(.3,.68,.95),dull),k);self=mix(self,1.+dull*6.,k);coat*=1.-k;`;
const face = `${screen(0.62, 0.58, 0.265, 0.17, "vec3(.24,.76,1.)", "vec3(.05,.46,.9)")}
vec4 f=front*cell(faces,(q+vec2(0.,.02))/vec2(1.12,.56)+.5,vPic.zw,vec2(4.,4.));
c=mix(c,vec3(.02,.17,.34),glass*dull*aw); // dark but thinking: the screen glimmers
c=c*(1.-f.a)+mix(f.rgb,mix(vec3(.2,.5,.75)*f.a,f.rgb*vec3(.5,.75,.95),aw),dull);self=mix(self,1.+dull*4.,max(f.a,aw*glass*.6));`;

export const createRobots: TokenMaker = (scene, numbers) => {
  const root = new THREE.Group(), n = numbers.length; scene.add(root);
  const nums = numberSheet(numbers), faces = faceSheet("#0d2c54", "#ffffff", "rgba(240,98,146,.8)");
  const bellyMat = toyMaterial(belly(nums.rows), { nums: nums.map }), faceMat = toyMaterial(face, { faces }), mat = toyMaterial();
  const bodies = new Layer(root, buildBody(), bellyMat, n), heads = new Layer(root, buildHead(), faceMat, n), tops = new Layer(root, buildTop(), mat, n);
  const limb = new THREE.CapsuleGeometry(0.095, 1, 1, 8).translate(0, 0.5, 0), arms = new Layer(root, join([part(limb, NAVY, 0.4)]), mat, n * 4); // each arm: shoulder to elbow, elbow to hand
  const hand = join([part(ball(0.175, 0, 0, 0, 0.95, 1.05, 0.85, 9), 0xffffff, 0.3, TEAM), part(at(ball(0.07, 0, 0, 0, 1, 1.5, 1, 6), -0.15, 0.08, 0.02, 0, 0, 0.6), 0xffffff, 0.3, TEAM), part(rod([0, -0.2, 0], [0, -0.13, 0], 0.13, 0.13, 8), 0xffffff, 0.6)]);
  const hands = new Layer(root, hand, mat, n * 2), ms = new Marks(root, n * 4);
  const all = [bodies, heads, tops, arms, hands, ms]; let cam: THREE.Camera, now = 0;
  const S = V(0, 0, 0), E = V(0, 0, 0), H = V(0, 0, 0), D = V(0, 0, 0), UP = V(0, 1, 0), HALF = new THREE.Quaternion(0, 1, 0, 0), one = V(1, 1, 1), turn = new THREE.Quaternion(), m = new THREE.Matrix4(), headAt = new THREE.Matrix4();
  // a piece from a to b; `long` stretches it that far, otherwise it only points that way
  const reach = (l: Layer, from: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, long: boolean, flip: boolean, team: THREE.Color, p: Parameters<Layer["add"]>[2]) => {
    D.copy(b).sub(a); const len = D.length(); turn.setFromUnitVectors(UP, D.divideScalar(len)); if (flip) turn.multiply(HALF); l.add(m.compose(from, turn, one.set(1, long ? len : 1, 1)).premultiply(body), team, p);
  };
  return {
    begin(t, camera) { now = t; cam = camera; for (const l of all) l.begin(); },
    put(i, p) {
      const a = move(p, i, now), team = teamOf(i), asleep = p.feel === "sleep" ? Math.min(1, p.felt * 2) : 0, sad = p.feel === "last" || p.feel === "missed" ? Math.min(1, p.felt) : 0;
      a.y += (0.03 + 0.03 * Math.sin(now * 2.1 + i)) * (1 - asleep) * (p.crown ? 0 : 1); // hovering
      place(p, a, cam);
      bodies.add(body, team, p, i % 8, Math.floor(i / 8));
      headAt.copy(spot(body, 0, NECK - 0.04 * asleep, 0, 1, 0.14 * asleep + 0.12 * sad, a.turn * 0.7, a.tilt * 0.9)).multiply(m.makeTranslation(0, -NECK, 0));
      heads.add(headAt, team, p, 0, 0, a.face % 4, Math.floor(a.face / 4));
      if (!p.crown) tops.add(headAt, team, p);
      for (const s of [-1, 1]) {
        S.set(s * 0.93, -0.02, 0); const g = s > 0 ? a.r : a.l; H.set(s * (g[0] + 0.07), g[1], g[2]);
        E.copy(S).add(H).multiplyScalar(0.5); E.x += s * 0.2; E.y -= 0.12; // the elbow, outwards and down
        reach(arms, S, S, E, true, false, team, p); reach(arms, E, E, H, true, false, team, p); reach(hands, H, E, H, false, s < 0, team, p);
      }
      signs(ms, p, a);
    },
    end() { for (const l of all) l.end(); },
    dispose() { scene.remove(root); for (const l of all) l.dispose(); for (const x of [bellyMat, faceMat, mat]) x.dispose(); nums.map.dispose(); faces.dispose(); },
  };
};
