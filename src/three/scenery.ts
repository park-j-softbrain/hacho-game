// The night around the dial: sky, moon, mountains, snow, the frozen lake, the pines and the cabin.
// The far pines are pictures of the opening film's trees that turn to face the camera; the ones beside the
// flight path are real meshes, shown only while the camera flies past them. (scripts/world3d/bake-trees.mjs)
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { createCabin } from "./cabin";
import { dressCabin } from "./cottage";
import { CABIN, TREE, fromCabin, groundY, offPath, shore } from "./places";

const PINE_H = 7.5; // the height of a pine's picture in metres; it is 2/3 as wide
const MOON = new THREE.Vector3(-18, 26, 16);
const HALF = 80; // the ground's shadow picture covers ±80 m, around z = 0

export const MOON_DIR = new THREE.Vector3(-0.46, 0.262, -0.848).normalize();
// the sky over the lake in direction n; the way to the far gulf starts under the very same one (valley.ts)
export const LAKE_SKY = `float skyH(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
  vec3 lakeSky(vec3 n,vec3 m,float t){float y=n.y;
    vec3 c=mix(vec3(.085,.27,.5),vec3(.026,.115,.28),smoothstep(-.02,.25,y));
    c=mix(c,vec3(.008,.03,.1),smoothstep(.2,.75,y));
    float md=max(0.,dot(n,m));c+=vec3(.16,.38,.68)*pow(md,14.)*.3+vec3(.4,.65,.95)*pow(md,160.)*.5;
    float a=n.x*4.+sin(n.x*7.+t*.05)*.5;
    float au=pow(max(0.,sin(a*2.+y*3.+t*.07)),3.)*smoothstep(.14,.3,y)*smoothstep(.65,.32,y);
    c+=au*mix(vec3(.02,.2,.2),vec3(.08,.08,.3),smoothstep(.2,.5,y))*.4;
    vec3 q=n*170.;vec3 id=floor(q);float s=skyH(id);vec3 f=fract(q)-.5;
    return c+step(.991,s)*smoothstep(.45,.0,length(f))*smoothstep(.05,.3,y)*(.5+.5*sin(t*2.+s*900.))*vec3(1.2,1.4,1.7)*(1.-smoothstep(.97,.99,md));}`;

// a wave of gold light running out over the snow and the forest: its radius round (0, 1) in metres, its strength, and what stays lit behind it
const WAVE = "uniform vec3 wave;float goldAt(vec2 q){float d=length(q-vec2(0.,1.))-wave.x;return wave.y*(exp(-d*d*.022))+wave.z*smoothstep(3.,-6.,d)*exp(-max(0.,-d)*.004);}";

export function createScenery(scene: THREE.Scene, fancy = false) {
  const wave = { value: new THREE.Vector3(0, 0, 0) };
  let seed = 31;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const R = (a: number, b: number) => a + (b - a) * rnd();
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ---- sky ----
  const moonDir = MOON_DIR;
  const sky = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { k: { value: 1 }, t: { value: 0 }, m: { value: moonDir } },
    vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 d;uniform float k,t;uniform vec3 m;${LAKE_SKY}void main(){gl_FragColor=vec4(lakeSky(normalize(d),m,t)*k,1.);}`,
  });
  const skyBall = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), sky); scene.add(skyBall);
  const moonMat = new THREE.SpriteMaterial({ map: moonPicture(), fog: false, depthWrite: false, transparent: true });
  const moon = new THREE.Sprite(moonMat); moon.position.copy(moonDir).multiplyScalar(245); moon.scale.setScalar(27); moon.renderOrder = -1.5; scene.add(moon);

  // ---- mountains: two ridges with snow on their upper halves ----
  const ridgeMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true }), ridges: THREE.Mesh[] = [];
  const ridge = (dist: number, base: number, high: number, rock: number, snow: number, turn: number) => {
    const pos: number[] = [], col: number[] = [], idx: number[] = [], A = new THREE.Color(rock), B = new THREE.Color(snow), c = new THREE.Color(), N = 420, ROWS = 7;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2 + turn, jag = Math.abs(Math.sin(a * 5.3)) * 0.55 + Math.abs(Math.sin(a * 11.7 + 1)) * 0.3 + Math.abs(Math.sin(a * 31 + 2)) * 0.12 + 0.05 * Math.sin(a * 97);
      const h = base + high * jag;
      for (let r = 0; r < ROWS; r++) {
        const f = r / (ROWS - 1);
        pos.push(Math.sin(a) * dist, -3 + (h + 3) * f, Math.cos(a) * dist);
        c.copy(A).lerp(B, ss(0.35, 1, f + 0.22 * Math.sin(a * 60 + r * 1.9) + (jag - 0.5) * 0.5)); col.push(c.r, c.g, c.b);
        if (i && r) { const k = i * ROWS + r; idx.push(k - ROWS - 1, k - 1, k - ROWS, k - ROWS, k - 1, k); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, ridgeMat); ridgeMat.side = THREE.DoubleSide; m.renderOrder = -1; scene.add(m); ridges.push(m);
  };
  ridge(190, 6, 44, 0x103262, 0x3f79bd, 0.4); ridge(140, 3, 24, 0x0b264e, 0x2a5c9c, 2.1);

  // ---- where the pines stand ----
  type Spot = { x: number; z: number; h: number; near: boolean };
  const spots: Spot[] = [];
  const free = (x: number, z: number, gap: number) => spots.every((s) => Math.hypot(s.x - x, s.z - z) > gap);
  const clear = (x: number, z: number) => {
    if (shore(x, z) < 1.16) return false;
    const dx = x - CABIN.x, dz = z - CABIN.z, d = dx * Math.sin(CABIN.turn) + dz * Math.cos(CABIN.turn), s = dx * Math.cos(CABIN.turn) - dz * Math.sin(CABIN.turn);
    if (d > -9 && d < 34 && Math.abs(s) < 9 + Math.max(0, d) * 0.12) return false; // the cabin and its view of the lake
    const ex = x - TREE.x, ez = z - TREE.z, td = ex * Math.sin(TREE.turn) + ez * Math.cos(TREE.turn), ts = ex * Math.cos(TREE.turn) - ez * Math.sin(TREE.turn);
    if (td > -8 && td < 34 && Math.abs(ts) < 9.5) return false; // the big tree, the podium and their view
    return !(z > 20 && x > -9 && x < 17); // where the camera stands to see the whole dial
  };
  // a few chosen ones framing the cabin
  for (const [d, s, h] of [[1, -9.8, 7.4], [-3, 9.8, 8], [5, 10.4, 6.6], [6, -11, 6.8], [-9, -5, 9], [-10, 1, 9.6], [-9, 6, 8.8]]) { const [x, z] = fromCabin(d, s); spots.push({ x, z, h, near: false }); }
  // the avenue along the flight path
  for (let i = 0; i < 4000 && spots.length < 38; i++) { const x = R(-40, 6), z = R(14, 52), o = offPath(x, z); if (o > 2.9 && o < 4.6 && clear(x, z) && free(x, z, 3.4)) spots.push({ x, z, h: R(5.6, 7.6), near: true }); }
  // the rest of the forest, thinner with distance
  for (let i = 0; i < 9000 && spots.length < 420; i++) { const x = R(-78, 78), z = R(-72, 72), far = Math.hypot(x, z); if (offPath(x, z) > 4.4 && clear(x, z) && free(x, z, far > 45 ? 3.6 : 2.9)) spots.push({ x, z, h: R(5.8, 9.4), near: false }); }

  // ---- snow ----
  const shade = document.createElement("canvas"); shade.width = shade.height = 2048;
  const groundMap = new THREE.CanvasTexture(shade); groundMap.colorSpace = THREE.SRGBColorSpace; groundMap.anisotropy = 8;
  { const g = shade.getContext("2d", { willReadFrequently: true })!; g.fillStyle = "#fff"; g.fillRect(0, 0, 2048, 2048); }
  {
    const g = new THREE.PlaneGeometry(300, 300, 300, 300); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, groundY(x, z)); uv.setXY(i, 0.5 + x / (2 * HALF), 0.5 - z / (2 * HALF)); }
    g.computeVertexNormals();
    const snowy = new THREE.MeshStandardMaterial({ color: 0xd2e4ff, map: groundMap, roughness: 0.88, envMapIntensity: 0.2 });
    snowy.onBeforeCompile = (s) => {
      s.uniforms.wave = wave;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vG;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvG=position.xz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vG;${WAVE}`).replace("#include <emissivemap_fragment>", "float gw=goldAt(vG);diffuseColor.rgb*=mix(vec3(1.),vec3(1.,.5,.14),min(1.,gw));totalEmissiveRadiance+=vec3(1.,.4,.07)*gw*.8;");
    };
    scene.add(new THREE.Mesh(g, snowy));
  }
  // the pines' moon shadows, laid flat into the ground's picture once the trees' pictures are here
  function paintShadows(pine: CanvasImageSource) {
    const S = 2048 / (2 * HALF), dark = document.createElement("canvas"); dark.width = 256; dark.height = 384;
    const d = dark.getContext("2d")!; d.filter = "blur(4px)"; d.drawImage(pine, 0, 0, 256, 384); d.filter = "none"; d.globalCompositeOperation = "source-in"; d.fillStyle = "#4f7fc4"; d.fillRect(0, 0, 256, 384);
    const g = shade.getContext("2d")!; g.globalCompositeOperation = "multiply"; // no canvas filter here: blurring every tree hangs the graphics card
    const sx = -MOON.x / MOON.y, sz = -MOON.z / MOON.y, l = Math.hypot(sx, sz); // a metre of tree throws this much shadow
    for (const t of spots) {
      const k = (t.h / 7) * PINE_H, w = (k * 2) / 3, X = (t.x + HALF) * S, Z = (t.z + HALF) * S;
      if (Math.abs(t.x) > HALF || Math.abs(t.z) > HALF) continue;
      // picture right → across the shadow, picture up → along it
      g.setTransform((-sz / l) * w * S / 256, (sx / l) * w * S / 256, (-sx * k * S) / 384, (-sz * k * S) / 384, X, Z);
      g.drawImage(dark, -128, -384);
      g.setTransform(1, 0, 0, 1, 0, 0);
      const b = g.createRadialGradient(X, Z, 0, X, Z, w * 0.5 * S); b.addColorStop(0, "#5f8ccd"); b.addColorStop(1, "#ffffff"); g.fillStyle = b; g.beginPath(); g.arc(X, Z, w * 0.5 * S, 0, 7); g.fill();
    }
    // the cabin's
    const c = [[5.6, -7], [5.6, 2], [-5.6, 2], [-5.6, -7]].map(([s, dd]) => fromCabin(dd * 1.0, s)); g.fillStyle = "#4f7fc4"; g.beginPath();
    for (const [x, z] of [c[0], c[1], ...[c[1], c[0], c[3]].map(([x, z]) => [x + sx * 5.5, z + sz * 5.5]), c[3]]) g.lineTo((x + HALF) * S, (z + HALF) * S);
    g.fill(); groundMap.needsUpdate = true;
  }

  // ---- the frozen lake ----
  const lake = new Reflector(new THREE.PlaneGeometry(64, 36), {
    textureWidth: 960, textureHeight: 540, clipBias: 0.002, multisample: 0,
    shader: {
      name: "Ice", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: "uniform mat4 textureMatrix;varying vec4 u;varying vec3 w;void main(){u=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `uniform sampler2D tDiffuse;varying vec4 u;varying vec3 w;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){vec2 p=u.xy/u.w;
          float a=n(w.xz*vec2(.35,.9))+.5*n(w.xz*vec2(1.3,2.7));
          p+=(vec2(n(w.xz*3.),n(w.xz*3.+9.))-.5)*.005;
          vec3 c=vec3(0.);for(int i=0;i<7;i++){float k=(float(i)-3.);c+=texture2D(tDiffuse,p+vec2(0.,k*.003)).rgb;}c/=7.;
          float frost=smoothstep(.75,1.2,a);
          float crack=smoothstep(.012,.0,abs(n(w.xz*.42+n(w.xz*1.4)*.35)-.5));
          float lum=dot(c,vec3(.33));
          c=mix(c*.74,c*.5+vec3(.02,.05,.1)*min(1.,lum*12.),frost);
          // snow blown onto the ice, thick along the shore
          float s=length(vec2(w.x/27.,(w.z-8.)/14.));float drift=smoothstep(.78,1.02,s+.16*(n(w.xz*.5)-.5)+.05*(n(w.xz*2.)-.5));
          c=mix(c,vec3(.2,.34,.6)*min(1.,lum*7.+.02),drift*.75);
          c+=crack*(1.-drift)*(lum*.8+.01)*vec3(.6,.8,1.);
          gl_FragColor=vec4(c,1.);}`,
    },
  });
  lake.rotation.x = -Math.PI / 2; lake.position.set(0, 0, 8); scene.add(lake);

  // ---- the pines ----
  const pineMats: THREE.ShaderMaterial[] = [];
  const nearPictures: THREE.InstancedMesh[] = [];
  const loader = new THREE.TextureLoader();
  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
  const door = fromCabin(4);
  const pictures: THREE.Texture[] = (scene.userData.pines = []); // the pines on the way to the gulf use them too
  for (let v = 0; v < 3; v++) {
    const tex = loader.load(`/world3d/pine-${v + 1}.webp`, (t) => { if (v === 0) paintShadows(t.image as HTMLImageElement); });
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; pictures.push(tex);
    const mat = new THREE.ShaderMaterial({
      uniforms: { wave, map: { value: tex }, k: { value: 1 }, warm: { value: 1 }, fogC: { value: new THREE.Color() }, fogD: { value: 0 } }, alphaToCoverage: true, side: THREE.DoubleSide,
      // instanceMatrix holds the foot (x y z), the height in its y scale and the cabin's glow in its x scale
      vertexShader: `varying vec2 u,vG;varying float far,glow;uniform vec3 door;
        void main(){vec3 foot=instanceMatrix[3].xyz;vG=foot.xz;float hh=instanceMatrix[1][1];glow=instanceMatrix[0][0];
          vec3 to=cameraPosition-foot;to.y=0.;to=normalize(to);vec3 side=vec3(to.z,0.,-to.x);
          float flip=instanceMatrix[2][2];
          vec3 p=foot+side*position.x*hh*.6667*flip+vec3(0.,position.y*hh,0.);u=uv;vec4 m=viewMatrix*vec4(p,1.);far=-m.z;gl_Position=projectionMatrix*m;}`,
      fragmentShader: `uniform sampler2D map;uniform float k,warm,fogD;uniform vec3 fogC;varying vec2 u,vG;varying float far,glow;${WAVE}
        void main(){vec4 c=texture2D(map,u);float a=clamp((c.a-.4)/max(fwidth(c.a),.0001)+.5,0.,1.);if(a<.02)discard;
          vec3 q=c.rgb*1.25*k;q+=c.rgb*vec3(2.6,1.15,.35)*glow*warm*smoothstep(.75,.0,u.y);float gw=goldAt(vG);q=mix(q,vec3(1.,.47,.1)*(dot(c.rgb,vec3(.33))*3.2+.04),min(.92,gw))*(1.+.5*gw);
          float f=1.-exp(-fogD*fogD*far*far);gl_FragColor=vec4(mix(q,fogC,f),a);}`,
    });
    pineMats.push(mat);
    for (const near of [false, true]) {
      const list = spots.filter((s, i) => i % 3 === v && s.near === near), im = new THREE.InstancedMesh(quad, mat, list.length), M = new THREE.Matrix4();
      list.forEach((s, i) => { const hh = (s.h / 7) * PINE_H, glow = Math.exp(-((Math.hypot(s.x - door[0], s.z - door[1]) / 9) ** 2)); M.set(glow, 0, 0, s.x, 0, hh, 0, groundY(s.x, s.z) - 0.25, 0, 0, i % 2 ? 1 : -1, s.z, 0, 0, 0, 1); im.setMatrixAt(i, M); });
      im.frustumCulled = false; scene.add(im); if (near) nearPictures.push(im);
    }
  }
  // the real ones, for the flight
  let pines: THREE.InstancedMesh[] = [];
  fetch("/world3d/pine.bin").then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((b) => {
    const [nv, ni] = new Uint32Array(b, 0, 2), g = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(new Int16Array(b, 8, nv * 4), 4, true);
    g.setAttribute("position", pos); g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(b, 8 + nv * 8, nv * 4), 4, true)); g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(b, 8 + nv * 12, nv * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, 8 + nv * 16, ni), 1));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.15 });
    // the colours are stored square-rooted
    mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", "diffuseColor.rgb*=vColor.rgb*vColor.rgb;"); };
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    // one mesh each, so that those out of view aren't drawn
    pines = spots.filter((s) => s.near).map((s) => {
      const im = new THREE.InstancedMesh(g, mat, 1), k = (s.h / 6) * 8; // positions are stored in eighths
      im.setMatrixAt(0, M.compose(new THREE.Vector3(s.x, groundY(s.x, s.z) - 0.25, s.z), Q.setFromAxisAngle(up, R(0, 6)), new THREE.Vector3(k, k, k)));
      im.computeBoundingSphere(); im.visible = false; scene.add(im); return im;
    });
  }).catch(() => {}); // without them the flight passes the pictures

  // ---- the cabin, its lamps and the Christmas tree beside it ----
  const cabin = createCabin(fancy); const cy = 0.62;
  cabin.position.set(CABIN.x, cy, CABIN.z); cabin.rotation.y = CABIN.turn; cabin.scale.setScalar(CABIN.scale); scene.add(cabin);
  const local = (x: number, y: number, z: number) => { const [X, Z] = fromCabin(z * CABIN.scale, x * CABIN.scale); return new THREE.Vector3(X, cy + y * CABIN.scale, Z); };
  const porch = new THREE.PointLight(0xffa640, 26, 15, 1.6), yard = new THREE.PointLight(0xffb454, 26, 24, 1.6);
  porch.position.copy(local(0, 2.3, 1.2)); yard.position.copy(local(0, 2.6, 4.6)); scene.add(porch, yard);
  // little lights along the eaves and on the tree: [place, colour]
  const fairy: [THREE.Vector3, THREE.Color][] = [];
  const warm = new THREE.Color(1.5, 0.85, 0.3), mixC = [new THREE.Color(1.6, 0.3, 0.25), new THREE.Color(1.6, 1, 0.3), new THREE.Color(0.3, 1.3, 0.6), new THREE.Color(0.4, 0.8, 1.7)];
  for (let i = 0; i <= 22; i++) for (const sgn of [-1, 1]) { const f = i / 22; fairy.push([local(sgn * f * 4.95, 4.78 - f * 2.33, 0.58), warm]); }
  const [tx, tz] = fromCabin(7.6, 7.4), ty = groundY(tx, tz) - 0.2, th = 5.4; // the tree
  spots.push({ x: tx, z: tz, h: (th / PINE_H) * 7, near: false });
  { const im = new THREE.InstancedMesh(quad, pineMats[0], 1); im.setMatrixAt(0, new THREE.Matrix4().set(0.35, 0, 0, tx, 0, th, 0, ty, 0, 0, 1, tz, 0, 0, 0, 1)); im.frustumCulled = false; scene.add(im); }
  for (let i = 0; i < 70; i++) { const f = i / 70, a = i * 2.4, r = (1 - f) * th * 0.29 + 0.06; fairy.push([new THREE.Vector3(tx + Math.cos(a) * r, ty + 0.35 + f * (th - 0.9), tz + Math.sin(a) * r), mixC[i % 4]]); }
  const star = new THREE.Vector3(tx, ty + th * 0.9, tz);
  const chimney = local(-0.25, 6.4, -2.5), dress = fancy ? dressCabin(cabin, scene, cy) : null;

  return {
    // The camera leaves for the far gulf (castle.ts): the gulf's own dome has taken over the sky, the moon stays where
    // it is seen, and the painted ridges give way to the real mountains behind them. a: 0 at the lake – 1 gone
    leave(way: { a: number; e: number } | null, camera: THREE.Vector3) {
      const a = way?.a ?? 0; skyBall.visible = !way; moonMat.opacity = 1 - ss(0.1, 0.75, a); moon.visible = a < 0.75;
      moon.position.copy(moonDir).multiplyScalar(245).addScaledVector(camera, way?.e ?? 0);
      const k = 1 - ss(0.4, 0.95, way?.e ?? 0); ridgeMat.opacity = k; for (const m of ridges) m.visible = k > 0;
    },
    wave: wave.value, lake, cabin, fairy, star, chimney,
    // lit: 0 dark – 1 full; flying: the camera is among the avenue's trees
    // porchK: the lamps before the door, turned down while the camera is inside, or they burn the snow white
    update(lit: number, now: number, flying: boolean, fog: THREE.FogExp2, porchK = 1) {
      const k = 0.1 + 0.9 * lit; dress?.update(lit);
      sky.uniforms.k.value = 0.12 + 0.88 * lit; sky.uniforms.t.value = now % 1000;
      moonMat.color.setScalar(0.08 + 0.95 * Math.min(1, lit * 1.3)); const far = wave.value.y * ss(40, 66, wave.value.x) * 1.6, rk = 0.08 + 0.92 * lit; ridgeMat.color.setRGB(rk * (1 + 3 * far), rk * (1 + 0.7 * far), rk * (1 - 0.35 * far));
      for (const m of pineMats) { m.uniforms.k.value = k; m.uniforms.warm.value = 0.15 + 0.85 * lit; (m.uniforms.fogC.value as THREE.Color).copy(fog.color); m.uniforms.fogD.value = fog.density; }
      const real = flying && pines.length > 0;
      for (const p of pines) p.visible = real; for (const p of nearPictures) p.visible = !real;
      const flick = 1 + 0.04 * Math.sin(now * 7) + 0.03 * Math.sin(now * 11.3);
      porch.intensity = 26 * (0.15 + 0.85 * lit) * flick * porchK; yard.intensity = (fancy ? 13 : 26) * (0.12 + 0.88 * lit) * flick * porchK;
    },
  };
}
export type Scenery = ReturnType<typeof createScenery>;

function moonPicture() {
  const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d")!;
  g.beginPath(); g.arc(256, 256, 236, 0, 7); g.clip();
  const b = g.createRadialGradient(210, 200, 20, 256, 256, 240); b.addColorStop(0, "#ffffff"); b.addColorStop(0.75, "#eef3fb"); b.addColorStop(1, "#c3d2ea"); g.fillStyle = b; g.fillRect(0, 0, 512, 512);
  g.filter = "blur(9px)"; g.fillStyle = "#8fa3c4";
  for (const [x, y, rx, ry, a] of [[150, 236, 58, 100, 0.55], [196, 160, 62, 52, 0.6], [286, 168, 36, 32, 0.6], [326, 226, 46, 38, 0.55], [406, 186, 22, 28, 0.6], [382, 280, 26, 40, 0.45], [216, 334, 42, 34, 0.45], [150, 338, 22, 22, 0.45], [252, 88, 100, 14, 0.35]]) { g.globalAlpha = a; g.beginPath(); g.ellipse(x, y, rx, ry, 0.2, 0, 7); g.fill(); }
  g.filter = "blur(2px)"; g.globalAlpha = 0.8; g.fillStyle = "#fff"; for (const [x, y, r] of [[230, 424, 9], [176, 226, 7], [120, 208, 5]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
