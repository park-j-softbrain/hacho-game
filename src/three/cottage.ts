// The cabin dressed for Christmas (plain with /screen3d?home=old): icicles, wreath, garlands, shutters, lamps, firewood,
// presents, and the windows' light lying on the snow. In the cabin's own frame, as a child of it; its thick roof
// snow and lit walls are cabin.ts's `fancy`.
import * as THREE from "three";
import { at, ball, merge, paintMaterial, rod, tint } from "./friends";
import { CABIN, fromCabin, groundY } from "./places";

export function dressCabin(cabin: THREE.Group, scene: THREE.Scene, cy: number) {
  let seed = 91; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, R = (a: number, b: number) => a + (b - a) * rnd();
  const list: THREE.BufferGeometry[] = [], put = (g: THREE.BufferGeometry, color: number, rough = 0.7, glow = 0) => { list.push(tint(g, color, rough, glow)); };
  const LIGHTS = [0xffd27a, 0xff5a48, 0xffd27a, 0x58d08a, 0xffd27a, 0x6ab4ff];
  let bulb = 0;
  // needles along a line, with a berry here and little lights
  const garland = (pts: number[][], thick: number, lights = true) => {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), l = c.getLength(), n = Math.round(l * 34), p = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < n; i++) { c.getPointAt(i / n, p); q.set(R(-1, 1), R(-1, 1), R(-0.4, 1)).normalize().multiplyScalar(thick * R(0.8, 1.25)); put(rod([p.x, p.y, p.z], [p.x + q.x, p.y + q.y, p.z + q.z], thick * 0.24, 0.004, 4), [0x1f6b3c, 0x2f8a4e, 0x185431][i % 3], 0.8); }
    if (lights) for (let i = 0, m = Math.round(l * 3.6); i <= m; i++) { c.getPointAt(i / m, p); put(new THREE.SphereGeometry(0.05, 8, 6).translate(p.x, p.y + R(-0.04, 0.04), p.z + thick * 0.85), LIGHTS[bulb++ % 6], 0.3, 2.6); }
  };
  const bow = (x: number, y: number, z: number, s: number) => { for (const k of [-1, 1]) { put(at(new THREE.TorusGeometry(0.13 * s, 0.045 * s, 8, 18).scale(1.35, 0.8, 1), x + k * 0.16 * s, y, z, 0, 0, k * 0.35), 0xd01f35, 0.45, 0.15); put(rod([x, y, z], [x + k * 0.16 * s, y - 0.42 * s, z], 0.05 * s, 0.03 * s, 6), 0xd01f35, 0.45, 0.15); } put(ball(0.07 * s, x, y, z + 0.03, 1, 1, 1, 10), 0xe8a93a, 0.3, 0.3); };
  const wreath = (x: number, y: number, z: number, r: number) => { garland(Array.from({ length: 13 }, (_, i) => [x + Math.cos((i / 12) * 6.283) * r, y + Math.sin((i / 12) * 6.283) * r, z]), r * 0.4); bow(x, y - r, z + r * 0.35, r * 2.2); };

  // the porch gable's garland and its big wreath; the railings; round the door
  const px = 1.95, g0 = 3.66, slope = 1.15 / 1.95;
  garland([[-px, g0 - px * slope, 2.12], [-px / 2, g0 - (px / 2) * slope - 0.05, 2.16], [0, g0 - 0.04, 2.18], [px / 2, g0 - (px / 2) * slope - 0.05, 2.16], [px, g0 - px * slope, 2.12]], 0.15);
  wreath(0, 2.92, 2.08, 0.34);
  for (const s of [-1, 1]) {
    garland([[s * 1.45, 0.98, 1.92], [s * 2.05, 0.74, 1.95], [s * 2.7, 0.98, 1.92], [s * 3.35, 0.74, 1.95], [s * 4.0, 0.98, 1.92]], 0.11); bow(s * 2.7, 0.98, 2.04, 0.7);
    garland([[s * 1.35, 0.3, 1.98], [s * 1.5, 0.9, 1.88], [s * 1.22, 1.45, 1.98], [s * 1.5, 2, 1.88], [s * 1.35, 2.4, 1.98]], 0.09); // wound round the posts
    // shutters, a sill with firs and snow
    for (const k of [-1, 1]) { const x = s * 3.05 + k * 0.86; put(at(new THREE.BoxGeometry(0.42, 1.06, 0.07), x, 1.26, 0.16), 0x1f6a4c, 0.6, 0.12); for (let i = 0; i < 6; i++) put(at(new THREE.BoxGeometry(0.32, 0.05, 0.03), x, 0.86 + i * 0.16, 0.21, 0.5), 0x2f8c66, 0.6, 0.12); }
    garland([[s * 3.05 - 0.62, 0.72, 0.26], [s * 3.05, 0.7, 0.3], [s * 3.05 + 0.62, 0.72, 0.26]], 0.13); put(ball(1, s * 3.05, 0.86, 0.2, 0.62, 0.07, 0.12, 14), 0xf0f6ff, 0.9, 0.1);
    // a lantern on the wall by the door
    put(rod([s * 1.72, 1.98, 0.12], [s * 1.72, 1.98, 0.38], 0.025), 0x1a2028); put(at(new THREE.CylinderGeometry(0.12, 0.08, 0.26, 6), s * 1.72, 1.78, 0.38), 0xffd58a, 0.4, 3); put(at(new THREE.ConeGeometry(0.17, 0.14, 6), s * 1.72, 1.98, 0.38), 0x1a2028);
    // lamps along the way to the door
    for (const z of [4.8, 6.4]) { put(rod([s * 1.7, -0.1, z], [s * 1.7, 0.55, z], 0.035), 0x1a2028); put(at(new THREE.CylinderGeometry(0.11, 0.08, 0.22, 6), s * 1.7, 0.66, z), 0xffd58a, 0.4, 3); put(at(new THREE.ConeGeometry(0.16, 0.12, 6), s * 1.7, 0.83, z), 0x1a2028); put(ball(0.13, s * 1.7, 0.88, z, 1, 0.45, 1, 10), 0xf0f6ff, 0.9, 0.1); }
  }
  // icicles under the big roof's edge and the porch's
  const icicles = (x0: number, y0: number, x1: number, y1: number, z: number, n: number, long: number) => { for (let i = 0; i < n; i++) { const f = (i + R(0.1, 0.9)) / n, l = long * R(0.3, 1) * (0.6 + 0.4 * Math.sin(i * 1.3)), x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f; put(rod([x, y, z], [x, y - l, z], 0.045 * (0.6 + l), 0.004, 6), 0xbfe4ff, 0.1, 0.45); } };
  for (const s of [-1, 1]) { icicles(s * 0.25, 4.78, s * 4.95, 2.52, 0.6, 38, 0.5); icicles(s * 2.0, 2.4, s * 1.95, 2.42, 2.1, 3, 0.4); }
  // firewood under the left window, presents and a sledge on the right
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) { const x = -3.75 + i * 0.27 + r * 0.135, y = 0.35 + r * 0.23; put(at(new THREE.CylinderGeometry(0.13, 0.13, 0.7, 10), x, y, 0.75, Math.PI / 2), 0x7a4a26, 0.9); put(at(new THREE.CircleGeometry(0.115, 12), x, y, 1.105), 0xe0ae74, 0.8, 0.1); }
  for (const [x, z, w, h, a, b] of [[2.2, 2.9, 0.62, 0.5, 0xc92339, 0xffd98a], [2.85, 3.05, 0.5, 0.38, 0x1f7a4d, 0xfff0d8], [2.5, 2.85, 0.4, 0.34, 0x2a5fc0, 0xffd98a]] as number[][]) { const y = a === 0x2a5fc0 ? 0.62 : 0.05; put(at(new THREE.BoxGeometry(w, h, w), x, y + h / 2, z), a, 0.5, 0.12); put(at(new THREE.BoxGeometry(w * 1.02, h * 1.02, 0.08), x, y + h / 2, z), b, 0.4, 0.2); put(at(new THREE.BoxGeometry(0.08, h * 1.02, w * 1.02), x, y + h / 2, z), b, 0.4, 0.2); bow(x, y + h + 0.06, z, 0.5); }
  // a stone skirt on the walls' foot and stones on the chimney
  for (let i = 0; i < 90; i++) { const x = R(-4.4, 4.4); if (Math.abs(x) < 1.4) continue; put(ball(1, x, R(0.05, 0.42), 0.12, R(0.14, 0.24), R(0.08, 0.14), 0.1, 8), [0x5f6f86, 0x76869b, 0x4c5b72][i % 3], 0.95); }
  for (let y = 0; y < 9; y++) for (let i = 0; i < 4; i++) for (const side of [0, 1]) { const o = -0.3 + i * 0.2 + (y % 2) * 0.05; put(ball(1, side ? 0.12 : -0.25 + o, 4.25 + y * 0.2, side ? -2.5 + o : -2.13, side ? 0.06 : 0.12, 0.1, side ? 0.12 : 0.06, 8), [0x6b7b92, 0x8493a8, 0x56657c][(i + y) % 3], 0.95, 0.04); }
  put(at(new THREE.BoxGeometry(0.92, 0.14, 0.92), -0.25, 6.08, -2.5), 0x76869b, 0.9);
  const { mat, lit } = paintMaterial(true); cabin.add(new THREE.Mesh(merge(list), mat));

  // the windows' and the door's light on the snow
  const pools = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 } },
    vertexShader: "varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `uniform float k;varying vec2 p;float pool(float c,float w0,float w1,float to){float d=p.y*8.5,w=mix(w0,w1,d/8.5);return smoothstep(w,w*.35,abs(p.x-c))*smoothstep(to,.5,d)*exp(-d*.2);}
      void main(){float a=pool(0.,1.3,3.,8.)*1.1+pool(-3.05,.7,1.5,5.)*.8+pool(3.05,.7,1.5,5.)*.8+.22*exp(-dot(p-vec2(0.,.2),p-vec2(0.,.2))*.05);
        a*=smoothstep(1.,.75,p.y)*smoothstep(7.5,5.,abs(p.x));gl_FragColor=vec4(vec3(1.,.42,.1)*a*.26*k,1.);}`,
  });
  const g = new THREE.PlaneGeometry(1, 1, 60, 40), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const s = p.getX(i) * 15, d = 2.2 + (p.getY(i) + 0.5) * 8.5, [x, z] = fromCabin(d * CABIN.scale, s * CABIN.scale); p.setXYZ(i, x, Math.max(groundY(x, z), cy) + 0.05, z); uv.setXY(i, s, p.getY(i) * 0 + (d - 2.2) / 8.5); }
  const floor = new THREE.Mesh(g, pools); pools.side = THREE.DoubleSide; floor.renderOrder = 1; scene.add(floor);
  return { update(k: number) { lit.value = k; pools.uniforms.k.value = 0.15 + 0.85 * k; floor.visible = cabin.visible; } };
}
