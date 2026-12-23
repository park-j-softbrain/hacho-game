// @ts-nocheck — the opening film's cabin (scripts/opening/scene.html, section 8) carried over as it was written there
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// The log cabin, facing +z, about 8.8 wide and 6.3 high, standing on y = 0. Built from some three hundred
// pieces, then merged into one mesh per material so that it costs a handful of draw calls.
// fancy: thick, rounded snow on the roofs and walls that catch the lamps' light (cottage.ts adds the rest)
export function createCabin(fancy = false): THREE.Group {
let seed = 77;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const R = (a, b) => a + (b - a) * rnd();
const cabin = new THREE.Group();
const snowMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.84,
  metalness: 0.02,
});
snowMat.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vWorldNormal;")
    .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWorldNormal = normalize(mat3(modelMatrix) * objectNormal);");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vWorldNormal;")
    .replace(
      "#include <color_fragment>",
      `#include <color_fragment>
       float upFactor = smoothstep(-0.3, 0.65, vWorldNormal.y);
       vec3 shadowBlue = vec3(0.24, 0.49, 0.80);
       vec3 topSnow = vec3(0.92, 0.96, 1.0);
       diffuseColor.rgb *= mix(shadowBlue, topSnow, upFactor);`
    );
};

const logTex = (() => {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#6e3e1b";
  ctx.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 120; i++) {
    ctx.strokeStyle = `rgba(${rnd() < 0.5 ? "26,12,4" : "195,130,72"}, ${R(0.08, 0.26)})`;
    ctx.lineWidth = R(1, 3.5);
    ctx.beginPath();
    const y = R(0, 128);
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) ctx.lineTo(x, y + 4 * Math.sin(x / R(45, 95) + i));
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = "rgba(30, 14, 5, 0.35)";
    ctx.beginPath();
    ctx.ellipse(R(30, 480), R(18, 110), R(14, 24), R(5, 9), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
})();

const logMat = new THREE.MeshStandardMaterial({
  color: 0x73421e,
  map: logTex,
  bumpMap: logTex,
  bumpScale: 0.018,
  roughness: 0.74,
});
const trimMat = new THREE.MeshStandardMaterial({ color: 0x522d12, roughness: 0.78 });
const fasciaMat = new THREE.MeshStandardMaterial({ color: fancy ? 0x7a3a1c : 0x16314a, roughness: 0.8 });
// A warm room seen through the glass: a lamp-lit gradient, curtains at the sides, a shelf and a
// silhouette or two, crossed by glazing bars. Kept below white so it reads as a room, not a lamp.
function roomTex(kind) {
  const W2 = 256, H2 = 256, c = document.createElement("canvas"); c.width = W2; c.height = H2;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(W2 * R(0.35, 0.65), H2 * 0.3, 10, W2 / 2, H2 * 0.45, W2 * 0.75);
  g.addColorStop(0, "#ffe3a6"); g.addColorStop(0.45, "#f3a54f"); g.addColorStop(1, "#8a3d14");
  x.fillStyle = g; x.fillRect(0, 0, W2, H2);
  // back wall shelf with books, a picture frame
  x.fillStyle = "rgba(90,40,12,.55)"; x.fillRect(0, H2 * 0.58, W2, 8);
  for (let i = 0; i < 9; i++) { x.fillStyle = `rgba(${R(80, 160) | 0},${R(30, 70) | 0},${R(10, 40) | 0},.6)`; x.fillRect(W2 * 0.12 + i * 12, H2 * 0.58 - R(18, 30), 9, 30); }
  x.strokeStyle = "rgba(110,55,18,.55)"; x.lineWidth = 5; x.strokeRect(W2 * 0.58, H2 * 0.2, 60, 46);
  if (kind === "tree") { x.fillStyle = "rgba(40,70,30,.75)"; x.beginPath(); x.moveTo(W2 * 0.7, H2 * 0.35); x.lineTo(W2 * 0.88, H2); x.lineTo(W2 * 0.52, H2); x.fill();
    for (let i = 0; i < 14; i++) { x.fillStyle = ["#ffd66b", "#ff6b5b", "#9be8ff"][i % 3]; x.beginPath(); x.arc(W2 * R(0.58, 0.82), H2 * R(0.5, 0.95), 3, 0, 7); x.fill(); } }
  // curtains
  for (const [x0, dir] of [[0, 1], [W2, -1]]) {
    const cg = x.createLinearGradient(x0, 0, x0 + dir * 60, 0);
    cg.addColorStop(0, "rgba(120,22,28,.95)"); cg.addColorStop(0.7, "rgba(170,40,40,.8)"); cg.addColorStop(1, "rgba(170,40,40,0)");
    x.fillStyle = cg; x.fillRect(Math.min(x0, x0 + dir * 60), 0, 60, H2);
    for (let k = 0; k < 4; k++) { x.fillStyle = "rgba(60,8,10,.25)"; x.fillRect(x0 + dir * (8 + k * 12) - 2, 0, 3, H2); }
  }
  // the lower edge darker (sill shadow), a little frost in the corners
  const sg = x.createLinearGradient(0, H2 * 0.7, 0, H2); sg.addColorStop(0, "rgba(40,15,5,0)"); sg.addColorStop(1, "rgba(40,15,5,.55)");
  x.fillStyle = sg; x.fillRect(0, 0, W2, H2);
  for (const [fx, fy] of [[0, 0], [W2, 0], [0, H2], [W2, H2]]) { const fg = x.createRadialGradient(fx, fy, 0, fx, fy, 70); fg.addColorStop(0, "rgba(230,240,255,.55)"); fg.addColorStop(1, "rgba(230,240,255,0)"); x.fillStyle = fg; x.fillRect(0, 0, W2, H2); }
  // glazing bars
  x.fillStyle = "rgba(55,25,8,.95)"; x.fillRect(W2 / 2 - 4, 0, 8, H2); x.fillRect(0, H2 * 0.48 - 4, W2, 8);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const roomMats = ["plain", "tree", "plain"].map((k) => new THREE.MeshBasicMaterial({ map: roomTex(k), color: new THREE.Color(1, 1, 1).multiplyScalar(1.05), fog: false }));
let roomPick = 0;
const glassGlowMat = roomMats[0];
// ShapeGeometry UVs are in shape units; map them to 0..1 over the pane
function fitUV(geo) {
  geo.computeBoundingBox(); const bb = geo.boundingBox, uv = geo.attributes.uv, p = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
  uv.needsUpdate = true; return geo;
}
const glassCoreMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(1.0, 0.97, 0.84).multiplyScalar(1.65),
  fog: false,
});

function addHLog(x1, x2, y, z, r = 0.12, mat = logMat) {
  const len = x2 - x1;
  if (len <= 0.02) return;
  const rr = r * R(0.9, 1.1);
  const g = new THREE.CylinderGeometry(rr * R(0.94, 1), rr, len, 14);
  g.rotateZ(Math.PI / 2);
  if (mat === logMat) { mat = logMat.clone(); mat.color.offsetHSL(R(-0.012, 0.012), R(-0.08, 0.05), R(-0.05, 0.04)); mat.map = logTex.clone(); mat.map.offset.set(rnd(), 0); mat.map.needsUpdate = true; }
  const m = new THREE.Mesh(g, mat);
  m.position.set((x1 + x2) / 2, y, z);
  m.castShadow = m.receiveShadow = true;
  cabin.add(m);
}
function addZLog(x, y, z1, z2, r = 0.12, mat = logMat) {
  const len = z2 - z1;
  const g = new THREE.CylinderGeometry(r, r, len, 12);
  g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, (z1 + z2) / 2);
  m.castShadow = m.receiveShadow = true;
  cabin.add(m);
}

// Stone foundation & porch deck (wider 8.6m cabin!)
{
  const found = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.36, 5.4), new THREE.MeshStandardMaterial({ color: 0x2d415c, roughness: 0.9 }));
  found.position.set(0, 0.15, -2.6);
  found.receiveShadow = true;
  cabin.add(found);

  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(8.3, 0.24, 2.0), new THREE.MeshStandardMaterial({ color: 0x522e14, roughness: 0.85 }));
  porchDeck.position.set(0, 0.1, 0.95);
  porchDeck.receiveShadow = true;
  cabin.add(porchDeck);

  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 0.26), new THREE.MeshStandardMaterial({ color: 0x633a1c, roughness: 0.85 }));
    step.position.set(0, 0.16 - s * 0.07, 1.98 + s * 0.22);
    step.receiveShadow = true;
    cabin.add(step);
  }
}

// Front stacked log wall (x in [-4.35, +4.35]) with clean cutouts for:
// - Center entrance: x in [-1.06, 1.06], y in [0.18, 2.26]
// - Left/Right 2-pane windows: x in [±2.45, ±3.65], y in [0.78, 1.76]
// - 4 Upper gable arched windows: outer x=±2.22 (y 2.74..3.52), inner x=±0.82 (y 2.86..3.88)
const wallLeft = -4.35, wallRight = 4.35;
const logStep = 0.22;
for (let row = 0; row < 22; row++) {
  const y = 0.28 + row * logStep;
  let minX = wallLeft, maxX = wallRight;
  if (y > 2.68) {
    const shrink = (y - 2.68) * (4.35 / 2.28);
    minX = wallLeft + shrink;
    maxX = wallRight - shrink;
  }
  if (maxX - minX < 0.25) continue;

  const holes = [];
  if (y >= 0.15 && y <= 2.26) holes.push([-1.12, 1.12]);
  if (y >= 0.76 && y <= 1.76) { holes.push([-3.65, -2.45]); holes.push([2.45, 3.65]); }
  if (y >= 2.70 && y <= 3.54) { holes.push([-2.50, -1.94]); holes.push([1.94, 2.50]); }
  if (y >= 2.82 && y <= 3.92) { holes.push([-1.12, -0.52]); holes.push([0.52, 1.12]); }
  holes.sort((a, b) => a[0] - b[0]);

  let cur = minX;
  for (const [hx1, hx2] of holes) {
    const s1 = Math.max(cur, minX), s2 = Math.min(hx1, maxX);
    if (s2 - s1 > 0.08) addHLog(s1, s2, y, 0, 0.12);
    cur = Math.max(cur, hx2);
  }
  if (maxX - cur > 0.08) addHLog(cur, maxX, y, 0, 0.12);
}

for (let row = 0; row < 12; row++) {
  const y = 0.28 + row * logStep;
  addZLog(-4.22, y, -5.1, 0.18, 0.12);
  addZLog(4.22, y, -5.1, 0.18, 0.12);
}

function addArchedWindow(x, yBot, w, h, z = -0.02) {
  const r = w / 2;
  const rectH = h - r;
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(-r, rectH);
  shape.absarc(0, rectH, r, Math.PI, 0, true);
  shape.lineTo(r, 0);
  shape.closePath();

  const pane = new THREE.Mesh(fitUV(new THREE.ShapeGeometry(shape, 16)), roomMats[roomPick++ % 3]);
  pane.position.set(x, yBot, z);
  cabin.add(pane);

  const frameShape = new THREE.Shape();
  const fw = r + 0.07;
  frameShape.moveTo(-fw, -0.06);
  frameShape.lineTo(-fw, rectH);
  frameShape.absarc(0, rectH, fw, Math.PI, 0, true);
  frameShape.lineTo(fw, -0.06);
  frameShape.closePath();
  frameShape.holes.push(shape);
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(frameShape, { depth: 0.16, bevelEnabled: false }), trimMat);
  frame.position.set(x, yBot, z - 0.04);
  cabin.add(frame);
}

// 4 Upper gable arched windows (f_19, f_22)
addArchedWindow(-2.22, 2.74, 0.50, 0.78);
addArchedWindow(2.22, 2.74, 0.50, 0.78);
addArchedWindow(-0.82, 2.86, 0.56, 1.00);
addArchedWindow(0.82, 2.86, 0.56, 1.00);

// 2 Lower 2-pane rectangular glowing windows (f_22)
for (const wx of [-3.05, 3.05]) {
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.94), roomMats[wx < 0 ? 1 : 2]);
  pane.position.set(wx, 1.26, -0.02);
  cabin.add(pane);
  const fTop = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.09, 0.18), trimMat); fTop.position.set(wx, 1.75, 0.02); cabin.add(fTop);
  const fBot = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.09, 0.2), trimMat); fBot.position.set(wx, 0.77, 0.02); cabin.add(fBot);
  const fMid = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.98, 0.12), trimMat); fMid.position.set(wx, 1.26, 0.03); cabin.add(fMid);
  for (const dx of [-0.6, 0.6]) {
    const fS = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.98, 0.18), trimMat);
    fS.position.set(wx + dx, 1.26, 0.02);
    cabin.add(fS);
  }
}

// === GRAND ARCHED GLASS ENTRANCE + SIDELIGHTS + LUMINOUS INTERIOR (e_11..e_16) ===
{
  const innerMat = new THREE.MeshBasicMaterial({ map: roomTex("tree"), color: new THREE.Color(1.0, 0.92, 0.8).multiplyScalar(1.15), fog: false });
  const backGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.2), glassCoreMat);
  backGlow.position.set(0, 1.35, -2.2);
  cabin.add(backGlow);

  const sideWallMat = new THREE.MeshStandardMaterial({ color: 0x8f4e1c, emissive: 0x452006, emissiveIntensity: 0.65, roughness: 0.65 });
  for (const sx of [-1.25, 1.25]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.8), sideWallMat);
    sw.position.set(sx, 1.35, -1.1);
    sw.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
    cabin.add(sw);
  }

  const archW = 0.92, archR = archW / 2, archRectH = 1.62;
  const doorHole = new THREE.Path();
  doorHole.moveTo(-archR, 0);
  doorHole.lineTo(-archR, archRectH);
  doorHole.absarc(0, archRectH, archR, Math.PI, 0, true);
  doorHole.lineTo(archR, 0);
  doorHole.closePath();

  const headerPanel = new THREE.Shape();
  headerPanel.moveTo(-1.15, 0);
  headerPanel.lineTo(-1.15, 2.18);
  headerPanel.lineTo(1.15, 2.18);
  headerPanel.lineTo(1.15, 0);
  headerPanel.closePath();
  headerPanel.holes.push(doorHole);

  for (const sx of [-0.79, 0.79]) {
    const sideHole = new THREE.Path();
    sideHole.moveTo(sx - 0.19, 0.04);
    sideHole.lineTo(sx - 0.19, 1.96);
    sideHole.lineTo(sx + 0.19, 1.96);
    sideHole.lineTo(sx + 0.19, 0.04);
    sideHole.closePath();
    headerPanel.holes.push(sideHole);
  }

  const entryMat = new THREE.MeshStandardMaterial({ color: 0x6b3c19, roughness: 0.65 });
  const entryFrame = new THREE.Mesh(
    new THREE.ExtrudeGeometry(headerPanel, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015 }),
    entryMat
  );
  entryFrame.position.set(0, 0.22, -0.09);
  entryFrame.castShadow = entryFrame.receiveShadow = true;
  cabin.add(entryFrame);

  // Vertical trim jambs sealing the log-wall seam cleanly on both sides
  for (const jx of [-1.16, 1.16]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.24, 0.30), entryMat);
    jamb.position.set(jx, 1.32, 0.02);
    cabin.add(jamb);
  }

  const archGlassGeo = new THREE.ShapeGeometry((() => {
    const s = new THREE.Shape();
    s.moveTo(-archR, 0); s.lineTo(-archR, archRectH);
    s.absarc(0, archRectH, archR, Math.PI, 0, true);
    s.lineTo(archR, 0); s.closePath();
    return s;
  })(), 16);
  const doorGlass = new THREE.Mesh(fitUV(archGlassGeo), innerMat);
  doorGlass.position.set(0, 0.22, -0.03);
  cabin.add(doorGlass);

  for (const sx of [-0.79, 0.79]) {
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 1.92), innerMat);
    sg.position.set(sx, 1.22, -0.03);
    cabin.add(sg);
  }
}

// snow lying on a slope: x along it (ridge: the side that meets the other half), z along the ridge
function pillow(len, th, dep, ridge) {
  const g = new THREE.BoxGeometry(len, th, dep, 40, 5, 40), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), u = (2 * x) / len, w = (2 * z) / dep, eave = Math.max(0, -u * ridge), up = p.getY(i) / th + 0.5;
    const round = Math.sqrt(Math.max(0, 1 - Math.pow(eave, 7)) * Math.max(0, 1 - Math.pow(Math.abs(w), 9)));
    const lumps = 1 + 0.16 * Math.sin(x * 1.7 + z * 0.9) + 0.12 * Math.sin(x * 0.8 - z * 2.1 + 1) + 0.05 * Math.sin(x * 5 + z * 4);
    p.setY(i, -th / 2 + up * th * (0.12 + 0.88 * round) * lumps - 0.1 * Math.pow(eave, 10) * (1 + 0.6 * Math.sin(z * 3.1)));
    p.setX(i, x - ridge * 0.1 * Math.pow(eave, 10) * Math.sin(z * 2.3) * Math.sin(up * 3.14));
  }
  g.computeVertexNormals(); return g;
}
// === MAIN ROOF + PORCH GABLE ROOF + EXPOSED LOG RAFTERS + SNOW ===
{
  const roofSlope = Math.atan2(2.35, 4.95);
  const roofLen = 5.45;
  const roofDepth = 6.0;

  for (const sgn of [-1, 1]) {
    const rDeck = new THREE.Mesh(new THREE.BoxGeometry(roofLen, 0.16, roofDepth), fasciaMat);
    rDeck.position.set(sgn * 2.38, 3.74, -2.5);
    rDeck.rotation.z = -sgn * roofSlope;
    rDeck.castShadow = rDeck.receiveShadow = true;
    cabin.add(rDeck);

    const rSnow = new THREE.Mesh(fancy ? pillow(roofLen + 0.3, 0.52, roofDepth + 0.3, -sgn) : new THREE.BoxGeometry(roofLen + 0.12, 0.22, roofDepth + 0.14), snowMat);
    rSnow.position.set(sgn * 2.40, fancy ? 4.07 : 3.90, -2.5);
    rSnow.rotation.z = -sgn * roofSlope;
    rSnow.castShadow = rSnow.receiveShadow = true;
    cabin.add(rSnow);
  }

  // Projecting front porch gable (z from -0.2 to +1.95)
  const pSlope = Math.atan2(1.15, 1.95);
  const pLen = 2.35;
  const pDepth = 2.25;
  for (const sgn of [-1, 1]) {
    const pUnder = new THREE.Mesh(
      new THREE.BoxGeometry(pLen, 0.14, pDepth),
      new THREE.MeshStandardMaterial({ color: 0x9b5d26, map: logTex, emissive: 0x402006, emissiveIntensity: 0.48, roughness: 0.7 })
    );
    pUnder.position.set(sgn * 0.96, 2.94, 0.88);
    pUnder.rotation.z = -sgn * pSlope;
    pUnder.castShadow = pUnder.receiveShadow = true;
    cabin.add(pUnder);

    const pFascia = new THREE.Mesh(new THREE.BoxGeometry(pLen + 0.08, 0.1, pDepth + 0.06), fasciaMat);
    pFascia.position.set(sgn * 0.97, 3.02, 0.9);
    pFascia.rotation.z = -sgn * pSlope;
    cabin.add(pFascia);

    const pSnow = new THREE.Mesh(fancy ? pillow(pLen + 0.24, 0.4, pDepth + 0.26, -sgn) : new THREE.BoxGeometry(pLen + 0.14, 0.18, pDepth + 0.16), snowMat);
    pSnow.position.set(sgn * 0.98, fancy ? 3.26 : 3.12, 0.9);
    pSnow.rotation.z = -sgn * pSlope;
    pSnow.castShadow = pSnow.receiveShadow = true;
    cabin.add(pSnow);

    addZLog(sgn * 1.65, 2.52, -0.1, 2.08, 0.09);
    addZLog(sgn * 0.85, 2.98, -0.1, 2.08, 0.09);
  }
  addZLog(0, 3.48, -0.1, 2.12, 0.11);
  addHLog(-1.35, 1.35, 2.50, 1.82, 0.11);
  for (const ky of [2.72, 2.96, 3.20]) {
    const kpost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.28, 10), logMat);
    kpost.rotation.x = Math.PI / 2;
    kpost.position.set(0, ky, 1.82);
    cabin.add(kpost);
  }

  // Turned Lathe Porch Columns
  const colPts = [
    new THREE.Vector2(0.14, 0.0), new THREE.Vector2(0.14, 0.22),
    new THREE.Vector2(0.09, 0.30), new THREE.Vector2(0.12, 0.55),
    new THREE.Vector2(0.08, 0.72), new THREE.Vector2(0.13, 1.05),
    new THREE.Vector2(0.08, 1.25), new THREE.Vector2(0.12, 1.65),
    new THREE.Vector2(0.09, 1.95), new THREE.Vector2(0.13, 2.15),
    new THREE.Vector2(0.14, 2.36),
  ];
  const colGeo = new THREE.LatheGeometry(colPts, 14);
  const colMat = new THREE.MeshStandardMaterial({ color: 0x8a5228, map: logTex, roughness: 0.68 });
  for (const cx of [-1.35, 1.35, -4.05, 4.05]) {
    const col = new THREE.Mesh(colGeo, colMat);
    col.position.set(cx, 0.16, 1.82);
    col.castShadow = col.receiveShadow = true;
    cabin.add(col);
  }

  // Porch Railings & Carved Balusters
  for (const sgn of [-1, 1]) {
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.07, 0.12), trimMat);
    railTop.position.set(sgn * 2.7, 0.92, 1.82);
    cabin.add(railTop);
    const railBot = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.06, 0.1), trimMat);
    railBot.position.set(sgn * 2.7, 0.28, 1.82);
    cabin.add(railBot);
    for (let b = 0; b < 10; b++) {
      const bx = sgn * (1.56 + b * 0.25);
      const bal = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.05), trimMat);
      bal.position.set(bx, 0.6, 1.82);
      cabin.add(bal);
    }
  }

  // Stone Chimney
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.1, 0.68), new THREE.MeshStandardMaterial({ color: 0x263a54, roughness: 0.9 }));
  chim.position.set(-0.25, 5.15, -2.5);
  cabin.add(chim);
  const chimSnow = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), snowMat);
  chimSnow.position.set(-0.25, 6.22, -2.5);
  chimSnow.scale.set(1.2, 0.42, 1.2);
  cabin.add(chimSnow);
}


  // the lanterns by the steps and the snowman
  const iron = new THREE.MeshStandardMaterial({ color: 0x152030, roughness: 0.55, metalness: 0.5 });
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.86, 0.6).multiplyScalar(1.9), fog: false });
  const put = (geo, mat, x, y, z, s) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (s) m.scale.set(...s); cabin.add(m); return m; };
  for (const x of [-1.6, 1.6]) { put(new THREE.CylinderGeometry(0.035, 0.055, 1.6, 8), iron, x, 0.8, 3.4); put(new THREE.CylinderGeometry(0.14, 0.09, 0.24, 6), lampMat, x, 1.7, 3.4); put(new THREE.ConeGeometry(0.18, 0.14, 6), iron, x, 1.88, 3.4); }
  const sx = 3.9, sz = 3.9;
  put(new THREE.SphereGeometry(0.44, 18, 14), snowMat, sx, 0.36, sz); put(new THREE.SphereGeometry(0.33, 18, 14), snowMat, sx, 0.94, sz); put(new THREE.SphereGeometry(0.24, 18, 14), snowMat, sx, 1.4, sz);
  const coal = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.85 }), red = new THREE.MeshStandardMaterial({ color: 0xa82432, roughness: 0.8 }), nose = new THREE.MeshStandardMaterial({ color: 0xe8792a, roughness: 0.7 });
  put(new THREE.CylinderGeometry(0.16, 0.18, 0.28, 14), coal, sx, 1.72, sz); put(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 16), coal, sx, 1.58, sz);
  const scarf = put(new THREE.TorusGeometry(0.23, 0.06, 8, 18), red, sx, 1.2, sz); scarf.rotation.x = Math.PI / 2;
  const n = put(new THREE.ConeGeometry(0.04, 0.22, 8), nose, sx - 0.05, 1.4, sz + 0.3); n.rotation.x = Math.PI / 2;
  for (const dx of [-0.09, 0.09]) put(new THREE.SphereGeometry(0.03, 8, 6), coal, sx + dx, 1.48, sz + 0.21);

  // one mesh per material; the logs' own tints become vertex colours
  cabin.updateMatrixWorld(true);
  const groups = new Map();
  cabin.traverse((m) => {
    if (!m.isMesh) return;
    const mat = m.material, log = mat.isMeshStandardMaterial && mat.map && mat.emissive.getHex() === 0;
    const plain = mat.isMeshStandardMaterial && !mat.map && mat.emissive.getHex() === 0 && mat !== snowMat;
    const key = log ? "log" : plain ? "plain" : mat.uuid;
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    if (log && mat.map.offset.x) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + mat.map.offset.x); }
    const c = new Float32Array(g.attributes.position.count * 3), tint = log || plain ? mat.color : new THREE.Color(1, 1, 1);
    for (let i = 0; i < c.length; i += 3) c.set([tint.r, tint.g, tint.b], i);
    if (fancy && (log || plain)) { // the lamps' and windows' light, painted on
      const P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        let k = 0; for (const [x, y, z, r, a] of [[0, 2.2, 1.3, 1.9, 2.4], [-1.72, 1.8, 0.4, 0.9, 2.2], [1.72, 1.8, 0.4, 0.9, 2.2], [-3.05, 1.3, 0.3, 1.1, 1.5], [3.05, 1.3, 0.3, 1.1, 1.5], [0, 3.6, 0.3, 2.2, 1.3]]) k += a * Math.exp(-((P.getX(i) - x) ** 2 + (P.getY(i) - y) ** 2 + (P.getZ(i) - z) ** 2) / (r * r));
        c[i * 3] *= 1.35 + k; c[i * 3 + 1] *= 1.25 + k * 0.8; c[i * 3 + 2] *= 1.2 + k * 0.5;
      }
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    if (!groups.has(key)) groups.set(key, { mat: log ? new THREE.MeshStandardMaterial({ map: logTex, bumpMap: logTex, bumpScale: 0.6, roughness: 0.74, vertexColors: true }) : plain ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }) : mat, geos: [] });
    groups.get(key).geos.push(g);
  });
  const out = new THREE.Group();
  for (const { mat, geos } of groups.values()) { if (mat.isMeshStandardMaterial) mat.envMapIntensity = 0.15; const m = new THREE.Mesh(mergeGeometries(geos), mat); out.add(m); }
  return out;
}
