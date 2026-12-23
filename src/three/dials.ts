// The dial's designs. a is the one in use; /screen3d?dial=b, c or old (the first, plain one: world.ts) shows another.
//   a  an astronomer's clock: night sky engraved in gold, a stepped gold rim with jewels, armillary spheres at the ends
//   b  carved ice: frosted glass lit from within, a rim of crystals, silver
//   c  a fairground: a burgundy sunburst, a scalloped canopy, twice the bulbs, candy-cane posts
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type DialKind = "a" | "b" | "c";
const TAU = Math.PI * 2, PX = 102.4; // the face's picture: 2048 × 1024 for 20 × 10 m
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function dressDial(kind: DialKind, o: { dial: THREE.Group; stand: THREE.Group; gold: THREE.MeshStandardMaterial; RI: number; RO: number }) {
  const { dial, stand, gold, RI, RO } = o;
  let seed = 31; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, R = (a: number, b: number) => a + (b - a) * rnd();
  const metal = kind === "b" ? new THREE.MeshStandardMaterial({ color: 0xd5ebff, metalness: 1, roughness: 0.16, envMapIntensity: 1.3, emissive: 0x5f9fd8, emissiveIntensity: 0.22 }) : gold;
  const bright = metal.clone(); bright.emissive.set(kind === "b" ? 0xbfe0ff : 0xffb238); bright.emissiveIntensity = 0.45; bright.roughness = 0.35; // thin things catch too little of the light around
  const add = (to: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const e = new THREE.Mesh(g, m); e.position.set(x, y, z); to.add(e); return e; };
  // a moulding: its section (radius, depth) carried round the half circle
  const rim = (section: number[][], m: THREE.Material) => {
    const g = new THREE.LatheGeometry(section.map(([r, z]) => new THREE.Vector2(r, z)), 180, Math.PI / 2, Math.PI); g.rotateX(Math.PI / 2);
    const two = m.clone(); two.side = THREE.DoubleSide; add(dial, g, two); return two;
  };
  const on = (f: number, r: number, z: number) => V(Math.cos(Math.PI * (1 - f)) * r, Math.sin(Math.PI * (1 - f)) * r, z);

  // ---- the face ----
  const c = document.createElement("canvas"); c.width = 2048; c.height = 1024;
  const g = c.getContext("2d")!; g.translate(1024, 1024);
  const arc = (r: number, w: number, color: string) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * PX, Math.PI, TAU); g.stroke(); };
  const xy = (f: number, r: number) => [-Math.cos(Math.PI * f) * r * PX, -Math.sin(Math.PI * f) * r * PX] as const;
  const wash = (stops: [number, string][]) => { const b = g.createRadialGradient(0, 0, RI * PX, 0, 0, RO * PX); for (const [k, s] of stops) b.addColorStop(k, s); g.fillStyle = b; g.fillRect(-1024, -1024, 2048, 1024); };
  if (kind === "a") paintSky(); else if (kind === "b") paintIce(); else paintSunburst();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const face = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.1, envMapIntensity: 0.5 });
  // the last question: gold runs along it from the left, dark bronze under bright engraving
  const gildAt = { value: 0 };
  face.onBeforeCompile = (s) => {
    s.uniforms.gildAt = gildAt;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vQ;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvQ=position.xy;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vQ;uniform float gildAt;").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      float gf=1.-atan(vQ.y,vQ.x)/3.14159265,gd=gildAt*1.1-.05-gf,gg=gildAt<=0.?0.:smoothstep(-.02,.02,gd),gl=dot(diffuseColor.rgb,vec3(.3,.5,.2));
      vec3 gc=mix(vec3(.3,.13,.018),vec3(1.,.72,.3),smoothstep(.02,.55,gl))*(.86+.14*sin(gf*75.)*sin(gf*31.+length(vQ)));
      diffuseColor.rgb=mix(diffuseColor.rgb,gc,gg);totalEmissiveRadiance=mix(totalEmissiveRadiance,gc*emissive*.8,gg);totalEmissiveRadiance+=vec3(1.,.6,.2)*exp(-gd*gd*1800.)*step(.001,gildAt)*step(gildAt,.999)*1.6;`);
  };
  // the face again, only its bright lines, where the needle is
  const trail = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { map: { value: map }, at: { value: 0.5 }, a: { value: 0 } },
    vertexShader: "varying vec2 u,p;void main(){u=uv;p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `uniform sampler2D map;uniform float at,a;varying vec2 u,p;void main(){vec3 c=texture2D(map,u).rgb;float d=(1.-atan(p.y,p.x)/3.14159265)-at,near=exp(-d*d*260.),line=smoothstep(.12,.6,c.r);
      gl_FragColor=vec4((c*vec3(1.5,1.1,.7)*line*2.6+vec3(.1,.075,.04))*near*a,1.);}`,
  });
  {
    const s = new THREE.Shape(); s.absarc(0, 0, RO, 0, Math.PI, false); s.absarc(0, 0, RI, Math.PI, 0, true);
    const fg = new THREE.ShapeGeometry(s, 120), p = fg.attributes.position, uv = fg.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 10) / 20, p.getY(i) / 10);
    add(dial, fg, face, 0, 0, 0.155); add(dial, fg, trail, 0, 0, 0.162);
  }
  function paintSky() {
    wash([[0, "#2a58b8"], [0.25, "#16357f"], [0.7, "#0b1d55"], [1, "#071238"]]);
    // the Milky Way, then stars
    for (let i = 0; i < 260; i++) { const f = R(0, 1), r = 7.5 + 1.3 * Math.sin(f * 7) + R(-0.9, 0.9), [x, y] = xy(f, r), q = R(20, 70), b = g.createRadialGradient(x, y, 0, x, y, q); b.addColorStop(0, "#8fb4ff14"); b.addColorStop(1, "#8fb4ff00"); g.fillStyle = b; g.fillRect(x - q, y - q, q * 2, q * 2); }
    for (let i = 0; i < 900; i++) { const [x, y] = xy(R(0, 1), R(6.1, 9)); g.fillStyle = rnd() < 0.3 ? "#ffe2a0" : "#dce9ff"; g.globalAlpha = R(0.25, 0.95); g.beginPath(); g.arc(x, y, R(0.6, 2.3), 0, 7); g.fill(); } g.globalAlpha = 1;
    // made-up constellations
    for (let k = 0; k < 9; k++) {
      const pts: (readonly [number, number])[] = []; let f = (k + 0.25) / 9, r = R(6.7, 8.4);
      for (let i = 0; i < 5; i++) { pts.push(xy(f, r)); f += R(0.008, 0.026); r = Math.min(8.8, Math.max(6.4, r + R(-0.9, 0.9))); }
      g.strokeStyle = "#f3c86a99"; g.lineWidth = 2; g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); g.stroke();
      for (const [x, y] of pts) { const q = R(5, 9); g.fillStyle = "#ffe9b0"; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, d = i % 2 ? q * 0.32 : q * 1.5; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.fill(); }
    }
    // engine-turned lines by the hollow
    g.lineWidth = 1.4; for (let i = 0; i < 180; i++) for (const s of [-1, 1]) { g.strokeStyle = "#ffd98240"; const [x1, y1] = xy(i / 180, RI + 0.1), [x2, y2] = xy(i / 180 + s * 0.028, RI + 1.25); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
    arc(RI + 1.3, 5, "#f0bf5c"); arc(RI + 1.42, 2, "#f0bf5c");
    // the outer band: the moon's phases between small marks
    arc(9.38, 78, "#0a1740"); arc(9.0, 4, "#f0bf5c"); arc(9.72, 3, "#f0bf5c");
    for (let i = 0; i <= 120; i++) if (i % 8 !== 4) { const [x1, y1] = xy(i / 120, 9.24), [x2, y2] = xy(i / 120, i % 4 ? 9.4 : 9.52); g.strokeStyle = "#f3cf80"; g.lineWidth = i % 4 ? 2 : 4; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
    for (let i = 0; i < 15; i++) { const f = (i * 8 + 4) / 120, [x, y] = xy(f, 9.37), q = 24, p = Math.cos((i / 14) * TAU); g.save(); g.translate(x, y); g.rotate(Math.PI * f - Math.PI / 2); g.fillStyle = "#24386f"; g.beginPath(); g.arc(0, 0, q, 0, 7); g.fill(); g.fillStyle = "#ffe7ae"; g.beginPath(); g.arc(0, 0, q, -Math.PI / 2, Math.PI / 2, i > 7); g.ellipse(0, 0, Math.abs(p) * q, q, 0, Math.PI / 2, -Math.PI / 2, i > 7 ? p < 0 : p > 0); g.fill(); g.restore(); }
  }
  function paintIce() {
    wash([[0, "#9fe0ff"], [0.12, "#4aa6e0"], [0.45, "#1d64ad"], [0.8, "#174f95"], [1, "#6fc2ee"]]);
    // cloudy depths, long cracks, then frost ferns growing in from both edges
    for (let i = 0; i < 200; i++) { const [x, y] = xy(R(0, 1), R(5.5, 9.6)), q = R(40, 130), b = g.createRadialGradient(x, y, 0, x, y, q), k = rnd() < 0.5; b.addColorStop(0, k ? "#c8f0ff1c" : "#0a357020"); b.addColorStop(1, k ? "#c8f0ff00" : "#0a357000"); g.fillStyle = b; g.fillRect(x - q, y - q, q * 2, q * 2); }
    for (let i = 0; i < 26; i++) { let f = R(0, 1), r = R(5.5, 9.5); g.strokeStyle = "#dff6ff50"; g.lineWidth = R(1, 2.6); g.beginPath(); for (let k = 0; k < 7; k++) { const [x, y] = xy(f, r); g[k ? "lineTo" : "moveTo"](x, y); f += R(-0.02, 0.03); r = Math.min(9.8, Math.max(5, r + R(-0.7, 0.7))); } g.stroke(); }
    const fern = (x: number, y: number, a: number, l: number, w: number, deep: number) => {
      const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (!deep) return;
      for (let k = 2; k < 9; k++) for (const s of [-1, 1]) fern(x + ((X - x) * k) / 9, y + ((Y - y) * k) / 9, a + s * 1.02, l * 0.36 * (1 - k / 11), w * 0.6, deep - 1);
    };
    for (let i = 0; i < 74; i++) { const f = R(0, 1), inner = i % 2 === 0, [x, y] = xy(f, inner ? RI + 0.05 : RO - 0.1), a = Math.PI + Math.PI * f + (inner ? 0 : Math.PI) + R(-0.4, 0.4); g.strokeStyle = `rgba(236,250,255,${R(0.35, 0.8)})`; fern(x, y, a, R(70, inner ? 120 : 165), 3.2, 2); }
    arc(RI + 0.1, 16, "#f2fbffb0"); arc(RO - 0.12, 22, "#f2fbffb0");
  }
  function paintSunburst() {
    wash([[0, "#a3192f"], [1, "#6b0c20"]]);
    for (let i = 0; i < 36; i++) if (i % 2) { g.fillStyle = "#4a0718a8"; g.beginPath(); g.moveTo(...xy(i / 36, RI)); g.lineTo(...xy(i / 36, RO)); g.arc(0, 0, RO * PX, Math.PI + (i / 36) * Math.PI, Math.PI + ((i + 1) / 36) * Math.PI); g.lineTo(...xy((i + 1) / 36, RI)); g.fill(); }
    for (let i = 0; i <= 36; i++) { g.strokeStyle = "#e9b45a70"; g.lineWidth = 2; g.beginPath(); g.moveTo(...xy(i / 36, RI)); g.lineTo(...xy(i / 36, 9.1)); g.stroke(); }
    // a painted border: lozenges and dots on cream
    arc(9.42, 62, "#f6e3bd"); arc(9.1, 7, "#d99a35"); arc(9.74, 7, "#d99a35");
    for (let i = 0; i < 72; i++) { const f = (i + 0.5) / 72, [x, y] = xy(f, 9.42); g.save(); g.translate(x, y); g.rotate(Math.PI * f); g.fillStyle = i % 2 ? "#1d6b46" : "#b3192f"; g.beginPath(); if (i % 2) g.arc(0, 0, 9, 0, 7); else { g.moveTo(-22, 0); g.lineTo(0, -14); g.lineTo(22, 0); g.lineTo(0, 14); } g.fill(); g.restore(); }
    const b = g.createRadialGradient(0, 0, RI * PX, 0, 0, (RI + 2.4) * PX); b.addColorStop(0, "#ffce6ecc"); b.addColorStop(1, "#ffb84a00"); g.fillStyle = b; g.fillRect(-1024, -1024, 2048, 1024);
    arc(RI + 1.35, 5, "#e9b45a");
  }

  // ---- the marks on the face ----
  {
    const t = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.09), bright, 61), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
    for (let i = 0; i <= 60; i++) { const a = Math.PI * (1 - i / 60), big = i % 10 === 0, len = big ? 1.05 : i % 5 === 0 ? 0.62 : 0.3, r = RI + 0.25 + len / 2; t.setMatrixAt(i, M.compose(V(Math.cos(a) * r, Math.sin(a) * r, 0.2), Q.setFromAxisAngle(V(0, 0, 1), a), V(len, big ? 0.12 : 0.05, 1))); }
    dial.add(t);
  }

  // ---- the rims ----
  const inner = [[RI - 0.34, -0.35], [RI - 0.34, 0.2], [RI - 0.26, 0.36], [RI - 0.1, 0.42], [RI + 0.02, 0.34], [RI + 0.06, 0.24], [RI + 0.16, 0.24], [RI + 0.2, 0.15]];
  const stepped = [[9.74, 0.15], [9.78, 0.34], [9.9, 0.4], [9.98, 0.3], [10.08, 0.3], [10.14, 0.46], [10.24, 0.58], [10.38, 0.62], [10.52, 0.56], [10.6, 0.42], [10.62, 0.28], [10.74, 0.24], [10.76, -0.35]];
  rim(inner, metal);
  // ---- the base: a taller plinth, its words high enough to clear the heads in the front row ----
  const block = (w: number, h: number, d: number, y: number, m: THREE.Material) => add(stand, new THREE.BoxGeometry(w, h, d), m, 0, y);
  const TOP = 1.68;
  const bodyMat = kind === "a" ? new THREE.MeshPhysicalMaterial({ color: 0x0a1c4a, roughness: 0.25, metalness: 0.2, clearcoat: 0.6, envMapIntensity: 0.6 })
    : kind === "b" ? new THREE.MeshPhysicalMaterial({ color: 0x3f8fca, roughness: 0.2, emissive: 0x123f75, emissiveIntensity: 0.6, clearcoat: 0.8, envMapIntensity: 0.9 })
    : new THREE.MeshPhysicalMaterial({ color: 0x5c0a1a, roughness: 0.35, clearcoat: 0.6, envMapIntensity: 0.6 });
  const bodyWas = bodyMat.color.clone(), bodyMetal = bodyMat.metalness, BRONZE = new THREE.Color(0x7a4a12);
  block(25.6, 1.5, 2, 0.86, bodyMat); block(26, 0.16, 2.35, TOP - 0.06, metal); block(26.6, 0.26, 2.8, 0.13, metal);
  // frames round the two values
  for (const x of [-6.6, 6.6]) for (const [w, h, dx, dy] of [[9.4, 0.06, 0, 0.6], [9.4, 0.06, 0, -0.6], [0.06, 1.26, -4.7, 0], [0.06, 1.26, 4.7, 0]]) add(stand, new THREE.BoxGeometry(w, h, 0.06), bright, x + dx, 0.95 + dy, 1.02);
  const snow = new THREE.MeshStandardMaterial({ color: 0xd8e8ff, roughness: 0.9, envMapIntensity: 0.2 }), lump = new THREE.SphereGeometry(1, 24, 14);
  for (const [x, y, z, w, h, d] of [[-13.2, 0.1, 1, 2, 0.6, 1.1], [13.4, 0.1, 1, 2.2, 0.66, 1.1], [-14, 0.05, 0, 1.4, 0.8, 1.7], [14, 0.05, 0, 1.4, 0.7, 1.6], [0.4, 0.05, 1.6, 2, 0.22, 0.5]]) add(stand, lump, snow, x, y, z).scale.set(w, h, d);

  const spun: THREE.Object3D[] = [];
  let bulbAt: [number, number] = [RO + 0.38, 0.68], tint = [1, 1, 1];
  const glows: THREE.MeshPhysicalMaterial[] = [];
  if (kind === "a") {
    rim(stepped, gold);
    const gem = (color: number, glow: number) => { const m = new THREE.MeshPhysicalMaterial({ color, emissive: glow, emissiveIntensity: 0.7, roughness: 0.04, clearcoat: 1, flatShading: true, envMapIntensity: 2 }); glows.push(m); return m; };
    const ruby = gem(0xd01030, 0x8a0018), blue = gem(0x2060ff, 0x0a2aa0);
    for (let i = 0; i <= 6; i++) { const p = on(i / 6, RO + 0.38, 0.72); add(dial, new THREE.TorusGeometry(0.33, 0.07, 10, 24), gold, p.x, p.y, 0.66); const e = add(dial, new THREE.IcosahedronGeometry(0.31, 0), i % 2 ? blue : ruby, p.x, p.y, 0.66); e.scale.z = 0.7; }
    for (const s of [-1, 1]) { // the armillary spheres
      const a = new THREE.Group(); a.position.set(s * 12, TOP + 1.75, 0); stand.add(a);
      add(stand, new THREE.LatheGeometry([[0.62, 0], [0.62, 0.1], [0.34, 0.22], [0.16, 0.42], [0.24, 0.55], [0.12, 0.72], [0.12, 0.85]].map(([x, y]) => new THREE.Vector2(x, y)), 28), gold, s * 12, TOP, 0);
      add(a, new THREE.SphereGeometry(0.34, 24, 18), s < 0 ? gold : new THREE.MeshStandardMaterial({ color: 0xe9f1ff, roughness: 0.35, metalness: 0.4 }));
      const turning = new THREE.Group(); a.add(turning); spun.push(turning);
      for (const [r, x, y, w] of [[0.95, 0.4, 0, 0.055], [0.95, -0.4, 0.9, 0.035], [0.84, 1.57, 0.2, 0.06], [0.72, 1.1, 0.8, 0.03]]) { const e = add(turning, new THREE.TorusGeometry(r, w, 10, 64), gold); e.rotation.set(x, y, 0); }
      const rod = add(a, new THREE.CylinderGeometry(0.03, 0.03, 2.3, 8), gold); rod.rotation.z = 0.4;
    }
  } else if (kind === "b") {
    rim(stepped.map(([r, z]) => [r < 10 ? r : 10 + (r - 10) * 0.5, z * 0.8]), metal); bulbAt = [RO + 0.2, 0.56]; tint = [0.42, 0.95, 4.2];
    const ice = new THREE.MeshPhysicalMaterial({ color: 0xa9ddff, emissive: 0x2274c8, emissiveIntensity: 0.5, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.86, flatShading: true, envMapIntensity: 1.6 }); glows.push(ice);
    const list: THREE.BufferGeometry[] = [];
    const shard = (x: number, y: number, z: number, a: number, lean: number, len: number, w: number) => { const p = new THREE.CylinderGeometry(w * 0.8, w, len * 0.72, 6), t = new THREE.ConeGeometry(w * 0.8, len * 0.28, 6); p.translate(0, len * 0.36, 0); t.translate(0, len * 0.86, 0); const q = mergeGeometries([p, t])!; q.rotateY(R(0, 1)); q.rotateX(lean); q.rotateZ(a); q.translate(x, y, z); list.push(q); };
    for (let i = 0; i < 150; i++) { const f = (i + R(0, 1)) / 150, a = Math.PI * (1 - f), p = on(f, RO + 0.1, R(-0.3, 0.25)); shard(p.x, p.y, p.z, a - Math.PI / 2 + R(-0.35, 0.35), R(-0.35, 0.35), R(0.45, i % 6 ? 0.95 : 1.35), R(0.09, 0.2)); }
    add(dial, mergeGeometries(list)!, ice); list.length = 0;
    for (const s of [-1, 1]) for (let i = 0; i < 17; i++) { const k = i / 17; shard(s * R(11.3, 13), TOP - 0.2, R(-0.7, 0.8), -s * R(-0.1, 0.75) * k, R(-0.4, 0.4), 3.4 - 2.5 * k, R(0.2, 0.36) * (1.15 - k * 0.5)); }
    add(stand, mergeGeometries(list)!, ice);
  } else {
    rim(stepped, gold);
    // a scalloped canopy's edge, and a second row of bulbs inside the rim
    const N = 44;
    for (const k of [0, 1]) { const m = new THREE.InstancedMesh(new THREE.ExtrudeGeometry(new THREE.Shape(flapLine()), { depth: 0.16, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), new THREE.MeshPhysicalMaterial({ color: k ? 0xfff0d2 : 0xc01830, roughness: 0.4, clearcoat: 0.6, envMapIntensity: 0.5 }), N / 2), M = new THREE.Matrix4(); for (let i = 0; i < N / 2; i++) { const f = (i * 2 + k + 0.5) / N, p = on(f, RO + 0.68, -0.1); m.setMatrixAt(i, M.makeRotationZ(Math.PI * (1 - f) - Math.PI / 2).setPosition(p.x, p.y, p.z)); } dial.add(m); }
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 12, 10), gold, N), M = new THREE.Matrix4(); for (let i = 0; i < N; i++) { const p = on((i + 0.5) / N, RO + 1.24, -0.02); beads.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)); } dial.add(beads);
    // candy-cane posts with gold globes
    const cv = document.createElement("canvas"); cv.width = cv.height = 128; const q = cv.getContext("2d")!; q.fillStyle = "#fff4e4"; q.fillRect(0, 0, 128, 128); q.fillStyle = "#c81a32"; for (const x of [-128, 0, 128]) { q.beginPath(); q.moveTo(x, 128); q.lineTo(x + 58, 128); q.lineTo(x + 186, 0); q.lineTo(x + 128, 0); q.fill(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 4);
    const candy = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.25, clearcoat: 1, envMapIntensity: 0.6 });
    for (const s of [-1, 1]) { add(stand, new THREE.CylinderGeometry(0.34, 0.34, 3.2, 28), candy, s * 12.1, TOP + 1.7, 0); for (const y of [0.1, 3.3]) add(stand, new THREE.CylinderGeometry(0.5, 0.5, 0.2, 28), gold, s * 12.1, TOP + y, 0); add(stand, new THREE.SphereGeometry(0.52, 28, 20), gold, s * 12.1, TOP + 3.85, 0); }
  }
  function flapLine() { const l: THREE.Vector2[] = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; l.push(new THREE.Vector2(Math.cos(a) * 0.37, 0.12 + Math.sin(a) * 0.38)); } l.push(new THREE.Vector2(-0.35, -0.2), new THREE.Vector2(0.35, -0.2)); return l; }

  return {
    endsY: 0.95, bulbAt, tint, cool: kind === "b",
    // the needle's own ornament, drawn at the tip; the blade stays
    tip(m: THREE.Material): THREE.Object3D[] {
      const out: THREE.Object3D[] = [], put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number) => { const e = new THREE.Mesh(geo, mat); e.position.x = x; out.push(e); return e; };
      const star = (n: number, r1: number, r2: number) => { const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, r = i % 2 ? r2 : r1; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.06, bevelSegments: 2 }); };
      if (kind === "a") { put(star(16, 0.86, 0.5), m, RO + 0.5); put(new THREE.SphereGeometry(0.36, 24, 16), glows[0], RO + 0.5).position.z = 0.16; }
      else if (kind === "b") { for (let i = 0; i < 6; i++) { const arm = mergeGeometries([new THREE.BoxGeometry(0.9, 0.09, 0.12).translate(0.45, 0, 0), ...[-1, 1].flatMap((s) => [0.4, 0.62].map((x) => new THREE.BoxGeometry(0.3, 0.07, 0.1).translate(0.15, 0, 0).rotateZ(s * 1.05).translate(x, 0, 0)))])!; put(arm, m, RO + 0.6).rotation.z = (i / 6) * TAU; } }
      else { put(star(5, 0.86, 0.38), m, RO + 0.6); }
      return out;
    },
    // needle: where it points, 0–1; near: how much the face lights up there
    // lit: how lit the night is; power: 0–1+ of the light behind the face while the answer is awaited
    update(now: number, lit: number, power: number, needle: number, near: number, gild = 0) {
      gildAt.value = gild; bodyMat.color.copy(bodyWas).lerp(BRONZE, gild); bodyMat.metalness = bodyMetal + (0.75 - bodyMetal) * gild;
      trail.uniforms.at.value = needle; trail.uniforms.a.value = near;
      face.emissiveIntensity = (kind === "b" ? 0.5 : 0.62) * lit + power; bodyMat.emissiveIntensity = 0.6 * lit; bright.emissiveIntensity = 0.45 * lit + power;
      for (const m of glows) m.emissiveIntensity = 0.12 + 0.6 * lit + power * 1.6;
      spun.forEach((s, i) => (s.rotation.y = now * (i ? -0.25 : 0.25)));
    },
  };
}
