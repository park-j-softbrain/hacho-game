// Turns the opening film's pines (scripts/opening/scene.html, section 7) into what the 3D screen can draw live:
//   public/world3d/pine-<n>.webp  a whole tree as a picture, lit by the film's moon (for trees seen from afar)
//   public/world3d/pine.bin       one tree as a light mesh (for the trees the camera flies past)
// Run: node scripts/world3d/bake-trees.mjs    Needs Chrome and node_modules/three.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const root = join(import.meta.dirname, "../.."), out = join(root, "public/world3d"), tmp = mkdtempSync(join(tmpdir(), "pines-"));
const film = readFileSync(join(root, "scripts/opening/scene.html"), "utf8");
const between = (a, b) => film.slice(film.indexOf(a), film.indexOf(b));
const page = `<!doctype html><body><script type="importmap">{"imports":{"three":"/three.module.js"}}</script><script type="module">
import * as THREE from "three";
let seed = 42; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, R = (a, b) => a + (b - a) * rnd();
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const groundY = () => 0.15;
const scene = new THREE.Scene();
${between("// === 4. PAINTERLY", "// === 5. TERRAIN")}
${between("// === 7. LUSH", "// Forest layout:").replace(/const PATH_XZ = .*\n/, "const PATH_XZ = [];\n")}
const reset = () => { for (const a of [needles, needleCols, snowPillows, foliage, foliageCols]) a.length = 0; scene.clear(); };
const fill = (geo, mat, ms, cs) => { const im = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((m, i) => { im.setMatrixAt(i, m); if (cs) im.setColorAt(i, cs[i]); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); };
const W = 1024, H = 1536, SS = 2, HT = 7.5; // the picture: 5 x 7.5 m
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(W * SS, H * SS); r.setClearColor(0, 0); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; document.body.append(r.domElement);
window.picture = (n, h, dens) => {
  reset(); seed = 100 + n * 977; addPine(0, 0, h, dens);
  fill(needleGeo, needleMat, needles, needleCols); fill(pillowGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), foliage, foliageCols); fill(pillowGeo, snowMat, snowPillows);
  scene.add(new THREE.HemisphereLight(0x5c9ce6, 0x1f4980, 0.85));
  const m = new THREE.DirectionalLight(0xc2e0ff, 2.1); m.position.set(-12, 18, 15); m.castShadow = true; m.shadow.mapSize.set(4096, 4096); Object.assign(m.shadow.camera, { left: -6, right: 6, top: 9, bottom: -6, near: 1, far: 60 }); m.shadow.bias = -0.0005; m.shadow.normalBias = 0.02; scene.add(m);
  const f = new THREE.DirectionalLight(0x417ec7, 0.5); f.position.set(16, 6, 12); scene.add(f);
  const c = new THREE.OrthographicCamera(-2.5, 2.5, HT, 0, 0.1, 60); c.position.set(0, 1.2, 30); c.lookAt(0, 0, 0); c.updateMatrixWorld();
  r.render(scene, c);
  return { needles: needles.length, snow: snowPillows.length, foliage: foliage.length };
};
// the light mesh: fewer, wider needles as single triangles; low spheres for the snow and the dark body
window.mesh = () => {
  reset(); seed = 4242; addPine(0, 0, 6, 3.6);
  const pos = [], nor = [], col = [], idx = [], v = new THREE.Vector3(), n = new THREE.Vector3(), N3 = new THREE.Matrix3(), up2 = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  const add = (geo, m, paint) => { const b = pos.length / 3, p = geo.attributes.position, q = geo.attributes.normal; N3.getNormalMatrix(m); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); n.fromBufferAttribute(q, i).applyMatrix3(N3).normalize(); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); paint(n, c); col.push(c.r, c.g, c.b); } for (const i of geo.index.array) idx.push(b + i); };
  const low = new THREE.SphereGeometry(1, 7, 4), body = new THREE.SphereGeometry(1, 4, 2), shade = new THREE.Color(0.24, 0.49, 0.8), top = new THREE.Color(0.92, 0.96, 1);
  for (const m of snowPillows) add(low, m, (n, c) => c.copy(shade).lerp(top, smoothstep(-0.3, 0.65, n.y)));
  foliage.forEach((m, i) => add(body, m, (_, c) => c.copy(foliageCols[i])));
  const tri = new THREE.BufferGeometry(); tri.setAttribute("position", new THREE.Float32BufferAttribute([-0.017, 0, 0, 0.017, 0, 0, 0, 0.2, 0], 3)); tri.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 1, 0], 3)); tri.setIndex([0, 1, 2]);
  needles.forEach((m, i) => { if (i % 3 === 0) add(tri, m, (_, c) => c.copy(needleCols[i])); });
  const trunk = new THREE.CylinderGeometry(0.05, 0.25, 5.2, 7); add(trunk, new THREE.Matrix4().makeTranslation(0, 2.6, 0), (_, c) => c.set(0x162234));
  // int16 positions (8 m = 32767), int8 normals, uint8 colours (square-rooted, to keep the dark greens), uint32 index
  const nv = pos.length / 3, buf = new ArrayBuffer(8 + nv * 16 + idx.length * 4), d = new DataView(buf); d.setUint32(0, nv, true); d.setUint32(4, idx.length, true);
  new Int16Array(buf, 8, nv * 4).set(Array.from({ length: nv * 4 }, (_, i) => (i % 4 === 3 ? 0 : Math.round((pos[(i >> 2) * 3 + (i % 4)] / 8) * 32767))));
  new Int8Array(buf, 8 + nv * 8, nv * 4).set(Array.from({ length: nv * 4 }, (_, i) => (i % 4 === 3 ? 0 : Math.round(nor[(i >> 2) * 3 + (i % 4)] * 127))));
  new Uint8Array(buf, 8 + nv * 12, nv * 4).set(Array.from({ length: nv * 4 }, (_, i) => (i % 4 === 3 ? 255 : Math.round(Math.sqrt(col[(i >> 2) * 3 + (i % 4)]) * 255))));
  new Uint32Array(buf, 8 + nv * 16).set(idx);
  const b = new Uint8Array(buf); let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return { verts: nv, tris: idx.length / 3, data: btoa(s) };
};
window.ready = true;
</script></body>`;
const server = createServer((q, s) => { const f = q.url === "/" ? null : join(root, "node_modules/three/build", q.url.slice(1)); s.setHeader("Content-Type", f ? "text/javascript" : "text/html"); try { s.end(f ? readFileSync(f) : page); } catch { s.statusCode = 404; s.end(); } }).listen(8795, "127.0.0.1");
const chrome = spawn(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist", "--remote-debugging-port=9345", `--user-data-dir=${join(tmp, "p")}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
process.on("exit", () => chrome.kill());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let list; for (let i = 0; i < 50 && !list; i++) { try { list = await (await fetch("http://127.0.0.1:9345/json/list")).json(); } catch { await wait(200); } }
const ws = new WebSocket(list.find((t) => t.type === "page").webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); if (m.method === "Runtime.exceptionThrown") console.log(JSON.stringify(m.params.exceptionDetails).slice(0, 500)); };
const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => { const r = await call("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result.result.value; };
await call("Runtime.enable"); await call("Page.navigate", { url: "http://127.0.0.1:8795/" });
for (let i = 0; i < 50 && !(await ev("!!window.ready")); i++) await wait(100);
for (const [n, h, dens] of [[1, 7, 9], [2, 7.1, 8], [3, 6.9, 10]]) {
  console.log(n, JSON.stringify(await ev(`picture(${n},${h},${dens})`)));
  writeFileSync(join(out, `pine-${n}.webp`), Buffer.from((await ev(`(()=>{const c=document.createElement("canvas");c.width=1024;c.height=1536;const g=c.getContext("2d");g.imageSmoothingQuality="high";g.drawImage(document.querySelector("canvas"),0,0,1024,1536);return c.toDataURL("image/webp",0.86)})()`)).split(",")[1], "base64"));
}
const m = await ev("mesh()"); writeFileSync(join(out, "pine.bin"), Buffer.from(m.data, "base64")); console.log("mesh", m.verts, "vertices", m.tris, "triangles");
for (const f of ["pine-1.webp", "pine-2.webp", "pine-3.webp", "pine.bin"]) console.log(f, (statSync(join(out, f)).size / 1024).toFixed(0), "KB");
server.close(); process.exit(0);
