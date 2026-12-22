// A design of the tables' tokens: a snow globe on a small gold-trimmed base, with a tiny scene in it (eight kinds, four
// colours of base: 32 tables before two are the same) and the number large on the front of the glass. Unlit it is a dim
// night with the snow lying still; an answer lights it and the snow swirls. Gold: golden light, golden snow, golden base.
// Drawn in one go for all the globes: base, the wall behind the scene, snow, glass with the number, light behind; and each kind of scene.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { TokenMaker } from "../tokens";

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (n: number) => { const x = Math.sin(n * 91.7 + 3.1) * 43758.5453; return x - Math.floor(x); };
const R = 0.83, CY = 0.07, FLOOR = -0.36, FLAKES = 80; // the glass ball, how high it sits, the snow's surface in it

export const createGlobes: TokenMaker = (scene, numbers) => {
  const root = new THREE.Group(), n = numbers.length, uT = { value: 0 }; scene.add(root);
  const { map, cols } = atlas(numbers);
  // for every globe — A: light, gold, dull, lit · B: number's cell, its fade, how much the snow flies, seed · C: colour of the base, light behind, sparks
  const attr = (most: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const A = attr(n), B = attr(n), C = attr(n), HID = new THREE.Matrix4().makeScale(0, 0, 0);
  const pool = (g: THREE.BufferGeometry, m: THREE.Material, most: number, a: THREE.InstancedBufferAttribute, order = 0) => {
    g.setAttribute("iA", a); if (most === n) { g.setAttribute("iB", B); g.setAttribute("iC", C); }
    const im = new THREE.InstancedMesh(g, m, most); im.frustumCulled = false; im.renderOrder = order; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < most; i++) im.setMatrixAt(i, HID); root.add(im); return im;
  };

  // base and scenes: vertex colours; aK: metal, snow (turns to gold dust), takes the base's own colour, shines by itself
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.3, envMapIntensity: 1.3 });
  solid.onBeforeCompile = (s) => {
    s.vertexShader = "attribute vec4 aK,iA;attribute vec4 iC;varying vec4 vK,vA;varying vec3 vC;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvK=aK;vA=iA;vC=iC.rgb;");
    s.fragmentShader = "varying vec4 vK,vA;varying vec3 vC;\n" + s.fragmentShader
      .replace("#include <color_fragment>", `vec3 own=mix(vColor.rgb*(1.-.36*vK.y),vColor.rgb*vC,vK.z),gold=mix(vec3(1.,.52,.08),vec3(.8,.42,.07),vK.y);
        diffuseColor.rgb=mix(own*mix(vec3(1.),vec3(.2,.27,.42),vA.z*(1.-vK.x)*(1.-.45*vK.z)),gold,vA.y*max(max(vK.x,vK.y),max(vK.z,.65)));`)
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=max(vK.x,vK.z*vA.y);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.75,roughness,max(vK.x,vK.z));")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=vA.x*(1.-vA.z)*diffuseColor.rgb*mix(vec3(.4,.38,.34),vec3(.6,.4,.16),vA.y)*(1.-vK.x*.6)*(1.-vK.z*.8)+vK.w*vColor.rgb*(1.6*vA.x+.12*vA.w);");
  };
  // the far wall of the ball: a snowy sky with light in it. It hides what is behind, so that the number stays readable
  const wall = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: "attribute vec4 iA;varying vec4 vA;varying vec3 vP;void main(){vA=iA;vP=position;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec4 vA;varying vec3 vP;void main(){float y=vP.y/${R.toFixed(2)},g=exp(-dot(vP.xy-vec2(0.,-.1),vP.xy-vec2(0.,-.1))*3.2);
      vec3 on=mix(mix(vec3(.1,.3,.72),vec3(.012,.08,.36),smoothstep(-.4,.9,y)),vec3(.5,.72,.95),g*.6),au=mix(vec3(.62,.22,.0),vec3(1.25,.66,.05),g);
      on=mix(vec3(.5,.62,.78),on,smoothstep(-.47,-.43,y));vec3 off=mix(vec3(.02,.05,.13),vec3(.008,.022,.07),smoothstep(-.5,.8,y))*(.1+.9*vA.w);
      gl_FragColor=vec4(mix(off,mix(on,au,vA.y)*vA.x,1.-vA.z)+off*.5,1.);}`,
  });
  // the snow: each flake lies on the floor, or flies round and falls; both follow from the time alone
  const snow = new THREE.ShaderMaterial({
    uniforms: { uT }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT;attribute vec4 iA,iB,aF;varying vec2 u;varying vec4 vA;varying float vK;
      void main(){u=position.xy;vA=iA;float f=iB.z,s=aF.x*6.283+iB.w*20.;float y=fract(aF.y-uT*(.06+.07*aF.z)),a=s+uT*(.35+.7*aF.z)*(aF.w>.2?1.:-1.);
        float h=mix(${(FLOOR + 0.02).toFixed(2)},.74,y),w=sqrt(max(0.,${(R * R * 0.86).toFixed(3)}-h*h)),r=w*sqrt(aF.w);
        vec3 fly=vec3(cos(a)*r,h+${CY.toFixed(2)}+.04*sin(uT*2.+s),sin(a)*r),lie=vec3(cos(s)*.68*sqrt(aF.w),${(FLOOR + 0.05).toFixed(2)},sin(s)*.68*sqrt(aF.w));
        float z=length(instanceMatrix[0].xyz);vK=smoothstep(0.,.08,y)*smoothstep(1.,.9,y)*f;
        vec4 p=viewMatrix*instanceMatrix*vec4(mix(lie,fly,f),1.);p.xy+=position.xy*z*(.016+.02*aF.z*aF.z);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying vec2 u;varying vec4 vA;varying float vK;void main(){float a=smoothstep(1.,.45,length(u))*vK;if(a<.02)discard;
      gl_FragColor=vec4(mix(vec3(1.05,1.08,1.15),vec3(2.2,1.2,.22),vA.y)*mix(vA.x,.16*vA.w,vA.z),a*.95);}`,
  });
  // the glass: clear in the middle, bright at the rim, with the room's reflections; the number is painted on it
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: 0.04, envMapIntensity: 0.4, transparent: true, depthWrite: false, premultipliedAlpha: true });
  glass.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uN: { value: map }, uCols: { value: cols } });
    s.vertexShader = "attribute vec4 iA,iB;varying vec4 vA,vB;varying vec3 vP;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvA=iA;vB=iB;vP=position;");
    s.fragmentShader = "uniform float uCols;uniform sampler2D uN;varying vec4 vA,vB;varying vec3 vP;float gA,gInk,gH;\n" + s.fragmentShader
      .replace("#include <color_fragment>", `vec2 u=vec2(asin(clamp(vP.x/${R.toFixed(2)},-1.,1.)),asin(clamp((vP.y+.03)/${R.toFixed(2)},-1.,1.)))*${R.toFixed(2)}/1.42+.5;
        vec2 cell=vec2(mod(vB.x,uCols),floor(vB.x/uCols));vec4 no=texture2D(uN,(vec2(cell.x,uCols-1.-cell.y)+clamp(u,.004,.996))/uCols);
        float in1=step(0.,vP.z)*step(abs(u.x-.5),.496)*step(abs(u.y-.5),.496)*vB.y,ink=no.r*in1,edge=no.g*in1;gInk=ink;
        float fr=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.6);
        float ea=max(ink,edge*.96);gA=max(ea,fr*mix(.4,.4,vA.z));
        vec3 rim=mix(mix(vec3(.62,.82,1.),vec3(1.,.55,.1),vA.y)*(.62*vA.x+.1*vA.w),vec3(.10,.2,.42)*(.08+.92*vA.w),vA.z);
        vec3 line=mix(mix(vec3(.8,.84,.9),vec3(1.05,.6,.1),vA.y)*min(vA.x,1.05),vec3(.008,.02,.06),vA.z),num=mix(mix(vec3(.004,.012,.045),vec3(.05,.012,.0),vA.y),vec3(.56,.76,1.)*(.12+.88*vA.w),vA.z);
        // painted highlights: a curved window at the upper left, a small answer to it at the lower right
        vec2 hp=vP.xy-vec2(0.,${CY.toFixed(2)});float hr=length(hp)/${R.toFixed(2)},ha=atan(hp.y,hp.x),px=fwidth(hr);
        gH=step(0.,vP.z)*(smoothstep(.045+px,.045,abs(hr-.8))*smoothstep(.5,.4,abs(ha-2.45))+smoothstep(.04+px,.04,abs(hr-.8))*smoothstep(.1,.06,abs(ha-1.72))+.45*smoothstep(.025+px,.025,abs(hr-.84))*smoothstep(.4,.3,abs(ha+.62)));
        gH*=(1.-ea)*(.06+.94*vA.w)*mix(.75,.3,vA.z);gA=max(gA,gH*.5);diffuseColor.rgb=vec3(0.);`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=gH*mix(vec3(.62,.7,.8),vec3(1.2,.9,.5),vA.y)+mix(rim*fr*(1.-ea),mix(line,num,clamp(ink/max(edge,.01),0.,1.)),ea);")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular*=1.-.94*gInk;reflectedLight.indirectSpecular*=1.-.94*gInk;")
      .replace("#include <opaque_fragment>", "gl_FragColor=vec4(outgoingLight,gA);").replace("#include <premultiplied_alpha_fragment>", "");
  };
  const halo = new THREE.ShaderMaterial({
    uniforms: { uT }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 iA,iB;varying vec2 u;varying vec4 vA,vB;void main(){u=position.xy;vA=iA;vB=iB;float s=length(instanceMatrix[0].xyz);
      vec4 p=viewMatrix*vec4(instanceMatrix[3].xyz,1.);p.xyz+=normalize(p.xyz)*s*1.05;p.xy+=position.xy*s*2.35;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform float uT;varying vec2 u;varying vec4 vA,vB;void main(){float r=length(u),a=atan(u.y,u.x),soft=smoothstep(1.,.2,r);soft*=soft;
      float ray=pow(.5+.5*sin(a*9.+uT*.5+vB.w*6.),3.)*.6+pow(.5+.5*sin(a*14.-uT*.35),4.)*.5;
      gl_FragColor=vec4(mix(vec3(.45,.72,1.),vec3(1.,.5,.05),vA.y)*soft*vA.x*(1.+vA.y*ray*1.6),1.);}`,
  });

  const kinds = makeKinds(), per = Math.ceil(n / kinds.length), kA = kinds.map(() => attr(per)), H = attr(n);
  const base = pool(baseShape(), solid, n, A), back = pool(ballShape(R * 0.985, 30, -1), wall, n, A), flakes = pool(flakeShape(), snow, n, A, 2), ball = pool(ballShape(R, 32, 1), glass, n, A, 3), light = pool(new THREE.PlaneGeometry(2, 2), halo, n, H, 1);
  const inside = kinds.map((g, k) => { const im = pool(g, solid, per, kA[k]); g.setAttribute("iC", kA[k]); return im; });
  const BASES = [[0.62, 0.02, 0.035], [0.015, 0.24, 0.1], [0.03, 0.09, 0.5], [0.3, 0.05, 0.36]];

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, "YXZ"), P = new THREE.Vector3(), O = new THREE.Vector3(), S = new THREE.Vector3(), eye = new THREE.Vector3();
  let T = 0;
  return {
    begin(now, camera) { T = now; uT.value = now % 1000; eye.copy(camera.position); },
    put(i, p) {
      if (i >= n) return;
      const k = hash(i), ph = k * 6.28, s = p.since, m = p.mood, joy = m === "joy" ? 1 : 0, tense = m === "tense" ? ss(0, 0.4, s) : 0, sad = m === "sad" ? ss(0, 0.8, s) : 0;
      // it stands on its base and rocks on it
      let roll = m === "sleep" ? 0 : 0.03 * Math.sin(T * 1.4 + ph), nod = 0, yaw = (i % 2 ? 0.1 : -0.1) + 0.09 * Math.sin(T * 0.7 + ph), hop = 0;
      if (m === "awake") { const a = Math.exp(-s * 2.2); roll += 0.16 * a * Math.sin(s * 10); hop = 0.25 * a * Math.abs(Math.sin(s * 5)); }
      roll += tense * 0.03 * Math.sin(T * 27 + ph); nod += sad * 0.13;
      if (joy) { const a = 0.4 + 0.6 * Math.exp(-s * 0.6); hop = 0.16 * a * Math.abs(Math.sin(s * 5.2)); roll += 0.13 * a * Math.sin(s * 5.2); }
      if (m === "clap") { const a = ss(0, 0.5, s); roll += a * 0.11 * Math.sin(s * 7.5 + (i % 2) * Math.PI); hop = a * 0.06 * Math.abs(Math.sin(s * 7.5)); }
      roll += p.fly * 0.35 * Math.sin(T * 3.4 + ph); nod -= p.fly * 0.25;
      const dx = eye.x - p.x, dy = eye.y - p.y, dz = eye.z - p.z;
      E.set(nod - 0.6 * Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz) + yaw, roll); Q.setFromEuler(E);
      P.set(0, -p.r, 0).sub(O.set(0, -p.r, 0).applyQuaternion(Q)); P.x += p.x; P.y += p.y + hop * p.r; P.z += p.z; S.setScalar(p.r); M.compose(P, Q, S);
      for (const o of [base, back, flakes, ball, light]) o.setMatrixAt(i, M);
      const kind = i % kinds.length, j = Math.floor(i / kinds.length); inside[kind].setMatrixAt(j, M);

      const on = 1 - p.dull, over = 1 - Math.exp(-Math.max(0, p.glow - 0.6) * 1.1), shine = (ss(0, 0.5, p.glow) ** 0.9 + 0.4 * over) * (1 - 0.3 * sad) * (1 + 0.1 * joy) * (1 + 0.06 * tense * Math.sin(T * 13 + ph));
      const au = ss(0, 0.8, p.gilt); // mixtures of gold and the base's colour are muddy: pass them quickly
      A.setXYZW(i, shine, au, p.dull, p.lit); kA[kind].setXYZW(j, shine, au, p.dull, p.lit);
      B.setXYZW(i, i, p.fade, on * (m === "sleep" ? 0 : sad ? 1 - 0.6 * sad : ss(0, 0.5, s)), k);
      const c = BASES[(i + Math.floor(i / 8)) % 4]; C.setXYZW(i, c[0], c[1], c[2], 0);
      H.setXYZW(i, on * shine * (0.04 + 0.35 * over + joy * (0.06 + 0.3 * Math.exp(-s * 1.5)) + 0.18 * p.gilt), p.gilt, 0, 0);
    },
    end() { for (const a of [A, B, C, H, ...kA]) a.needsUpdate = true; for (const o of [base, back, flakes, ball, light, ...inside]) o.instanceMatrix.needsUpdate = true; },
    dispose() { scene.remove(root); for (const o of [base, back, flakes, ball, light, ...inside]) { o.geometry.dispose(); o.dispose(); } for (const m of [solid, wall, snow, glass, halo]) m.dispose(); map.dispose(); },
  };
};

// every number in one picture: red is the number, green the same but fatter (its edge)
function atlas(numbers: number[]) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(numbers.length))), cell = Math.min(256, Math.floor(2048 / cols)), c = document.createElement("canvas"); c.width = c.height = cols * cell;
  const g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = "lighter"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round";
  numbers.forEach((no, i) => {
    let size = cell * 0.98; const font = () => { g.font = `900 ${size}px "Zen Maru Gothic",sans-serif`; return g.measureText(String(no)); };
    let w = font(); const wide = w.actualBoundingBoxRight + w.actualBoundingBoxLeft; if (wide > cell * 0.84) { size *= (cell * 0.84) / wide; w = font(); }
    const x = ((i % cols) + 0.5) * cell + (w.actualBoundingBoxLeft - w.actualBoundingBoxRight) / 2, y = (Math.floor(i / cols) + 0.5) * cell + (w.actualBoundingBoxAscent - w.actualBoundingBoxDescent) / 2;
    g.fillStyle = "#f00"; g.fillText(String(no), x, y); g.lineWidth = cell * 0.045; g.strokeStyle = "#f00"; g.strokeText(String(no), x, y); // a little fatter than the font
    g.fillStyle = "#0f0"; g.fillText(String(no), x, y); g.lineWidth = cell * 0.12; g.strokeStyle = "#0f0"; g.strokeText(String(no), x, y);
  });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.NoColorSpace; map.anisotropy = 8; return { map, cols };
}

// ---- shapes. Units: 1 is the token's radius; the snow in the ball is at FLOOR ----
type RGB = [number, number, number];
const GOLD: RGB = [1, 0.62, 0.22], WHITE: RGB = [0.88, 0.94, 1], RED: RGB = [0.72, 0.03, 0.03], GREEN: RGB = [0.03, 0.26, 0.12], WOOD: RGB = [0.24, 0.085, 0.035], BLACK: RGB = [0.02, 0.022, 0.035], TAN: RGB = [0.42, 0.2, 0.075], ORANGE: RGB = [1, 0.3, 0.03], LAMP: RGB = [1, 0.55, 0.14];
const METAL = [1, 0, 0, 0], SNOW = [0, 1, 0, 0], OWN = [0, 0, 1, 0], LIGHT = [0, 0, 0, 1], PLAIN = [0, 0, 0, 0];
function part(g: THREE.BufferGeometry, c: RGB, k = PLAIN, at: number[] = [0, 0, 0], turn: number[] = [0, 0, 0], size: number | number[] = 1) {
  g.deleteAttribute("uv"); if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count, col = new Float32Array(n * 3), kk = new Float32Array(n * 4); for (let i = 0; i < n; i++) { col.set(c, i * 3); kk.set(k, i * 4); }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("aK", new THREE.BufferAttribute(kk, 4));
  const s = typeof size === "number" ? [size, size, size] : size;
  return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...(at as RGB)), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(turn as RGB))), new THREE.Vector3(...(s as RGB))));
}
const turned = (pts: number[][], seg = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const ballOf = (r: number, a = 10, b = 7) => new THREE.SphereGeometry(r, Math.ceil(a * 0.8), Math.ceil(b * 0.75)), box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z), rod = (a: number, b: number, h: number, seg = 7) => new THREE.CylinderGeometry(a, b, h, seg), cone = (r: number, h: number, seg = 9) => new THREE.ConeGeometry(r, h, seg);
const ballShape = (r: number, a: number, to: number) => { const g = new THREE.SphereGeometry(r, a, 8, 0, Math.PI * 2, 0, Math.PI * 0.64); g.rotateX((to * Math.PI) / 2); g.translate(0, CY, 0); return g; }; // only the near part (1) or the far part (-1), and a little over

function baseShape() {
  const parts = [
    part(turned([[0.001, -1], [0.72, -1], [0.76, -0.985], [0.765, -0.95], [0.73, -0.925]]), GOLD, METAL), part(turned([[0.73, -0.925], [0.7, -0.86], [0.645, -0.76], [0.61, -0.69]]), [1, 1, 1], OWN),
    part(turned([[0.61, -0.69], [0.655, -0.68], [0.665, -0.645], [0.64, -0.615], [0.585, -0.605], [0.55, -0.6]]), GOLD, METAL),
  ];
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * Math.PI * 2; parts.push(part(new THREE.SphereGeometry(0.034, 5, 4), GOLD, METAL, [Math.sin(a) * 0.688, -0.84, Math.cos(a) * 0.688])); }
  return mergeGeometries(parts);
}
function flakeShape() { // little squares; where they are is up to the shader
  const pos: number[] = [], f: number[] = []; for (let i = 0; i < FLAKES; i++) { const k = [hash(i * 4 + 1), hash(i * 4 + 2), hash(i * 4 + 3), hash(i * 4 + 4)]; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, 0); f.push(...k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aF", new THREE.Float32BufferAttribute(f, 4)); return g;
}
// The number covers the middle, so each scene stands tall on a hill behind it, with something at both sides
function makeKinds() {
  const ground = () => part(turned([[0.69, -0.36], [0.58, -0.3], [0.4, -0.2], [0.2, -0.13], [0.001, -0.11]], 20), WHITE, SNOW); // LatheGeometry faces outwards when its points go up
  const pine = (x: number, y: number, z: number, s: number) => [0, 1, 2].flatMap((i) => [part(cone(0.24 - i * 0.055, 0.26, 9), GREEN, PLAIN, [x, y + (0.16 + i * 0.15) * s, z], [0, i, 0], s), part(cone(0.155 - i * 0.04, 0.13, 9), WHITE, SNOW, [x, y + (0.235 + i * 0.15) * s, z], [0, i, 0], s)]).concat(part(rod(0.035, 0.04, 0.12), WOOD, PLAIN, [x, y + 0.02 * s, z], [0, 0, 0], s));
  const star = (x: number, y: number, z: number, r: number) => { const g = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, d = i % 2 ? r * 0.45 : r; g[i ? "lineTo" : "moveTo"](Math.sin(a) * d, Math.cos(a) * d); } return part(new THREE.ExtrudeGeometry(g, { depth: r * 0.35, bevelEnabled: false }), [1, 0.6, 0.12], [0.3, 0, 0, 0.6], [x, y, z]); };
  const slab = (x: number, y: number, z: number, w: number, d: number, a: number) => part(box(w, 0.06, d), WHITE, SNOW, [x, y, z], [0, 0, a]);
  const cabin = [
    part(box(0.72, 0.42, 0.44), WOOD, PLAIN, [0, 0.07, -0.12]), part(new THREE.CylinderGeometry(0.4, 0.4, 0.44, 3), WOOD, PLAIN, [0, 0.36, -0.12], [Math.PI / 2, 0, 0], [1.04, 1, 0.75].map((v, i) => (i === 1 ? 1 : v))),
    slab(-0.24, 0.45, -0.12, 0.66, 0.56, 0.72), slab(0.24, 0.45, -0.12, 0.66, 0.56, -0.72), part(rod(0.055, 0.055, 0.24, 6), [0.3, 0.12, 0.09], PLAIN, [0.24, 0.6, -0.16]), part(rod(0.07, 0.07, 0.05, 6), WHITE, SNOW, [0.24, 0.73, -0.16]),
    part(box(0.13, 0.13, 0.02), LAMP, LIGHT, [-0.24, 0.1, 0.11]), part(box(0.13, 0.13, 0.02), LAMP, LIGHT, [0.24, 0.1, 0.11]), part(rod(0.07, 0.07, 0.02, 12), LAMP, LIGHT, [0, 0.4, 0.105], [Math.PI / 2, 0, 0]), part(box(0.15, 0.25, 0.02), RED, PLAIN, [0, 0, 0.11]), ...pine(-0.54, -0.28, 0, 0.75), ...pine(0.55, -0.3, 0.02, 0.6),
  ];
  const wood = [...pine(0, -0.16, -0.12, 1.42), star(0, 0.64, -0.12, 0.09), ...pine(-0.47, -0.27, -0.05, 0.95), ...pine(0.47, -0.27, 0, 0.8)];
  for (let i = 0; i < 12; i++) { const a = i * 2.4, h = i / 12; wood.push(part(ballOf(0.032, 6, 4), [RED, LAMP, [0.1, 0.35, 0.9] as RGB][i % 3], [0, 0, 0, 0.5], [Math.sin(a) * 0.3 * (1 - h * 0.75), 0.02 + h * 0.52, -0.12 + Math.cos(a) * 0.3 * (1 - h * 0.75)])); }
  const snowman = [
    part(ballOf(0.31, 16, 11), WHITE, SNOW, [0, 0, -0.1]), part(ballOf(0.225, 14, 10), WHITE, SNOW, [0, 0.36, -0.1], [0, 0, 0], [1, 0.95, 1]), part(rod(0.24, 0.24, 0.028, 16), BLACK, PLAIN, [0, 0.535, -0.1]), part(rod(0.15, 0.145, 0.2, 14), BLACK, PLAIN, [0, 0.64, -0.1]), part(rod(0.154, 0.152, 0.05, 14), RED, PLAIN, [0, 0.57, -0.1]),
    part(new THREE.TorusGeometry(0.185, 0.05, 5, 13), RED, PLAIN, [0, 0.21, -0.1], [Math.PI / 2, 0, 0]), part(cone(0.035, 0.17, 7), ORANGE, PLAIN, [0, 0.36, 0.19], [Math.PI / 2, 0, 0]), ...[-0.08, 0.08].map((x) => part(ballOf(0.026, 6, 5), BLACK, PLAIN, [x, 0.43, 0.1])),
    ...[-1, 1].map((x) => part(rod(0.017, 0.024, 0.42, 5), WOOD, PLAIN, [x * 0.42, 0.18, -0.08], [0, 0, -x * 1.0])), ...pine(-0.55, -0.28, -0.12, 0.7), ...pine(0.54, -0.28, -0.12, 0.8),
  ];
  const antler = (x: number) => [part(rod(0.014, 0.02, 0.26, 5), [0.75, 0.52, 0.28], PLAIN, [x * 0.13, 0.62, 0], [0, 0, -x * 0.45]), part(rod(0.011, 0.015, 0.14, 5), [0.75, 0.52, 0.28], PLAIN, [x * 0.2, 0.65, 0], [0, 0, -x * 1.2]), part(rod(0.011, 0.015, 0.12, 5), [0.75, 0.52, 0.28], PLAIN, [x * 0.11, 0.7, 0], [0, 0, x * 0.4])];
  const deer = [
    part(ballOf(0.24, 12, 9), TAN, PLAIN, [0, 0.03, -0.22], [0, 0, 0], [1, 1, 1.3]), ...[[-0.13, -0.1], [0.13, -0.1], [-0.13, -0.38], [0.13, -0.38]].map(([x, z]) => part(rod(0.045, 0.035, 0.34, 6), TAN, PLAIN, [x, -0.16, z])), part(rod(0.11, 0.15, 0.32, 9), TAN, PLAIN, [0, 0.26, -0.04], [0.25, 0, 0]),
    part(ballOf(0.17, 12, 9), TAN, PLAIN, [0, 0.44, 0.02], [0, 0, 0], [1, 1, 1.05]), part(ballOf(0.11, 10, 7), [0.62, 0.38, 0.2], PLAIN, [0, 0.38, 0.17]), part(ballOf(0.05, 8, 6), [1, 0.04, 0.03], [0, 0, 0, 0.8], [0, 0.42, 0.28]), ...[-0.08, 0.08].map((x) => part(ballOf(0.026, 6, 5), BLACK, PLAIN, [x, 0.5, 0.16])),
    ...[-1, 1].flatMap((x) => [...antler(x), part(cone(0.05, 0.17, 6), TAN, PLAIN, [x * 0.23, 0.5, 0], [0, 0, -x * 1.35])]), part(new THREE.TorusGeometry(0.13, 0.035, 5, 12), RED, PLAIN, [0, 0.27, 0], [Math.PI / 2 - 0.2, 0, 0]), ...pine(-0.52, -0.28, -0.05, 0.85), ...pine(0.54, -0.28, -0.1, 0.7),
  ];
  const present = (x: number, y: number, z: number, w: number, h: number, c: RGB, b: RGB, a = 0) => { const at = (dx: number, dy: number, dz: number) => [x + dx * Math.cos(a) + dz * Math.sin(a), y + dy, z - dx * Math.sin(a) + dz * Math.cos(a)]; return [
    part(box(w, h, w), c, PLAIN, at(0, h / 2, 0), [0, a, 0]), part(box(w * 1.08, h * 0.2, w * 1.08), c, PLAIN, at(0, h * 0.92, 0), [0, a, 0]), part(box(w * 0.18, h * 1.04, w * 1.1), b, [0.6, 0, 0, 0.1], at(0, h / 2, 0), [0, a, 0]), part(box(w * 1.1, h * 1.04, w * 0.18), b, [0.6, 0, 0, 0.1], at(0, h / 2, 0), [0, a, 0]),
    ...[-1, 1].map((d) => part(new THREE.TorusGeometry(w * 0.16, w * 0.045, 5, 9), b, [0.6, 0, 0, 0.1], at(d * w * 0.17, h * 1.02 + w * 0.13, 0), [0, a, d * 0.5], [1.25, 0.85, 1]))]; };
  const gifts = [...present(0, -0.16, -0.14, 0.5, 0.52, RED, GOLD, 0.25), ...present(-0.46, -0.3, 0.02, 0.29, 0.3, [0.04, 0.3, 0.14], GOLD, -0.3), ...present(0.46, -0.3, 0.04, 0.28, 0.36, [0.05, 0.2, 0.7], WHITE, 0.4)];
  const bell = [
    part(turned([[0.35, -0.04], [0.37, 0], [0.31, 0.06], [0.25, 0.18], [0.22, 0.36], [0.16, 0.47], [0.05, 0.52], [0.001, 0.52]], 18), GOLD, [1, 0, 0, 0.05], [0, 0.02, -0.1]), part(ballOf(0.085, 10, 7), GOLD, METAL, [0, -0.04, -0.1]),
    ...[-1, 1].flatMap((d) => [part(new THREE.TorusGeometry(0.11, 0.04, 5, 11), RED, PLAIN, [d * 0.13, 0.62, -0.06], [0, 0, d * 0.45], [1.25, 0.8, 1]), part(box(0.08, 0.26, 0.03), RED, PLAIN, [d * 0.1, 0.47, 0.07], [-0.25, 0, d * 0.45])]), part(ballOf(0.06, 8, 6), RED, PLAIN, [0, 0.6, -0.03]),
    ...[-1, 1].flatMap((d) => [0, 1, 2].map((j) => part(ballOf(0.09, 7, 5), GREEN, PLAIN, [d * (0.42 + j * 0.09), -0.17 - j * 0.03, 0.02], [0, 0, d * (0.9 - j * 0.6)], [1.7, 0.55, 0.8]))), ...[-1, 1].flatMap((d) => [0, 1].map((j) => part(ballOf(0.05, 7, 5), RED, [0, 0, 0, 0.25], [d * (0.43 + j * 0.09), -0.11, 0.09]))),
  ];
  const cane = (x: number, z: number, h: number, d: number, tilt: number) => { const out: THREE.BufferGeometry[] = [], N = 11; for (let i = 0; i < N; i++) { // short pieces, red and white in turn, up and over
    const len = h + 0.13 * Math.PI, at = ((i + 0.5) / N) * len, bent = at > h, a = bent ? (at - h) / 0.13 : 0, px = bent ? d * (0.13 - Math.cos(a) * 0.13) : 0, py = bent ? h + Math.sin(a) * 0.13 : at;
    out.push(part(new THREE.CylinderGeometry(0.052, 0.052, (len / N) * 1.16, 7, 1, true), i % 2 ? WHITE : RED, PLAIN, [x + px * Math.cos(tilt) - py * Math.sin(tilt), -0.24 + py * Math.cos(tilt) + px * Math.sin(tilt), z], [0, 0, (bent ? -d * a : 0) + tilt])); } return out; };
  const canes = [...cane(-0.2, -0.1, 0.7, -1, 0.16), ...cane(0.2, -0.1, 0.7, 1, -0.16), ...cane(-0.44, 0.02, 0.32, -1, 0.2), ...cane(0.44, 0.02, 0.32, 1, -0.2), star(0, 0.52, -0.1, 0.17), ...pine(0, -0.2, -0.3, 0.9)];
  const penguin = [
    part(ballOf(0.3, 14, 11), [0.03, 0.05, 0.11], PLAIN, [0, 0.08, -0.12], [0, 0, 0], [1, 1.18, 0.9]), part(ballOf(0.24, 12, 9), WHITE, PLAIN, [0, 0.05, 0], [0, 0, 0], [0.95, 1.12, 0.75]), part(ballOf(0.22, 14, 10), [0.03, 0.05, 0.11], PLAIN, [0, 0.45, -0.08]), ...[-0.075, 0.075].flatMap((x) => [part(ballOf(0.095, 8, 7), WHITE, PLAIN, [x, 0.45, 0.075]), part(ballOf(0.028, 6, 5), BLACK, PLAIN, [x, 0.47, 0.165])]), part(cone(0.055, 0.13, 7), ORANGE, PLAIN, [0, 0.39, 0.2], [Math.PI / 2, 0, 0], [1.3, 1, 0.7]),
    part(cone(0.19, 0.3, 12), RED, PLAIN, [0.02, 0.73, -0.08], [0, 0, -0.18]), part(new THREE.TorusGeometry(0.175, 0.045, 5, 12), WHITE, SNOW, [0, 0.6, -0.08], [Math.PI / 2, 0, 0]), part(ballOf(0.055, 8, 6), WHITE, SNOW, [0.05, 0.87, -0.08]), part(new THREE.TorusGeometry(0.2, 0.05, 5, 13), RED, PLAIN, [0, 0.27, -0.07], [Math.PI / 2, 0, 0]),
    ...[-1, 1].map((d) => part(ballOf(0.1, 8, 6), [0.03, 0.05, 0.11], PLAIN, [d * 0.35, 0.16, -0.08], [0, 0, d * 0.9], [0.5, 2, 0.8])), ...pine(-0.55, -0.28, -0.12, 0.75), ...pine(0.55, -0.28, -0.12, 0.65),
  ];
  return [cabin, wood, snowman, deer, gifts, bell, canes, penguin].map((l) => { const g = mergeGeometries([ground(), ...l])!; g.computeBoundingBox(); return g; });
}
