// A design of the tables' tokens: a small Christmas lantern with the number on its glass. Unlit it is cold dark glass;
// an answer lights the candle and the glass fills with soft amber-white light. Gold: all of it gold, with rays.
// Four draws for all of them (frame, ring, glass, light behind with the sparks): the number, the candle and the
// flame are drawn by the glass's shader, the flame where the eye's line meets the middle of the lantern, so it has depth.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { TokenMaker } from "../tokens";

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (n: number) => { const x = Math.sin(n * 91.7 + 3.1) * 43758.5453; return x - Math.floor(x); };
const PIVOT = 1.25; // it swings from its ring

export const createLanterns: TokenMaker = (scene, numbers) => {
  const root = new THREE.Group(), n = numbers.length, uT = { value: 0 }; scene.add(root);
  const { map, cols } = atlas(numbers);
  // for every lantern — A: light, gold, dull, lit · B: number's cell, its fade, flame's height, its flutter · C: how far the light has filled the glass, seed, light behind, sparks
  const attr = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const A = attr(), B = attr(), C = attr();
  const pool = (g: THREE.BufferGeometry, m: THREE.Material) => {
    g.setAttribute("iA", A); g.setAttribute("iB", B); g.setAttribute("iC", C);
    const im = new THREE.InstancedMesh(g, m, n); im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) im.setMatrixAt(i, HID); root.add(im); return im;
  };

  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.3, envMapIntensity: 1.5 });
  metal.onBeforeCompile = (s) => {
    s.vertexShader = "attribute vec2 aK;attribute vec4 iA;varying vec2 vK;varying vec4 vA;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvK=aK;vA=iA;");
    s.fragmentShader = "varying vec2 vK;varying vec4 vA;\n" + s.fragmentShader // vK: snow or metal, how much of the lantern's own light falls on it
      .replace("#include <color_fragment>", "vec3 gold=mix(vec3(1.,.5,.07),vec3(1.,.56,.1),vK.x);diffuseColor.rgb=mix(vColor.rgb*mix(1.,.62,vA.z),gold,vA.y);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=metalness*(1.-vK.x);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(roughness,.75-.3*vA.y,vK.x);")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=vA.x*(mix(vec3(1.,.55,.22),vec3(1.,.42,.03),vA.y)*vK.y*mix(.5,.7,vA.y)+gold*vA.y*.2);");
  };
  const pane = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: 0.1, envMapIntensity: 0.55 });
  pane.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT, uN: { value: map }, uCols: { value: cols } });
    s.vertexShader = "attribute vec4 iA,iB,iC;varying vec4 vA,vB,vC;varying vec3 vP,vE,vO;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vA=iA;vB=iB;vC=iC;vP=position;vO=normal;mat3 own=mat3(instanceMatrix);vE=(cameraPosition-instanceMatrix[3].xyz)*own/dot(own[0],own[0]);`);
    s.fragmentShader = `uniform float uT,uCols;uniform sampler2D uN;varying vec4 vA,vB,vC;varying vec3 vP,vE,vO;float gMetal,gRough,gInk;
      float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      ` + s.fragmentShader
      .replace("#include <color_fragment>", `
        float side=step(abs(vO.z),abs(vO.x)),front=(1.-side)*step(0.,vO.z);vec2 f=vec2(mix(vP.x,vP.z,side),vP.y+.09);
        vec2 b=abs(f)-vec2(.61,.555)+.27;float d=length(max(b,0.))+min(max(b.x,b.y),0.)-.27; // the pane's edge: inside is < 0
        float px=fwidth(d),frame=smoothstep(-px,px,d),line=frame*(1.-smoothstep(.028,.028+px,d));
        vec3 ray=normalize(vP-vE);float go=clamp(-dot(vP,vec3(vE.x,0.,vE.z))/min(dot(ray,vec3(vE.x,0.,vE.z)),-1e-3),0.,1.5);vec3 q=vP+ray*go;float qx=dot(q.xz,normalize(vec2(vE.z,-vE.x)));
        // the light in the glass, from the flame outwards
        float r=length((vP-vec3(0.,-.1,0.))*vec3(.9,1.,.6)),g=exp(-r*r*3.4),full=smoothstep(vC.x*1.9,vC.x*1.9-.6,r);
        vec3 lamp=mix(mix(vec3(.24,.055,.005),vec3(1.3,.84,.4),g),mix(vec3(.5,.13,.0),vec3(1.3,.6,.01),g),vA.y);
        // candle and flame
        float fy=(q.y+.3)/max(vB.z,.02),w=ns(vec2(uT*(5.+9.*vB.w),vC.y*37.))-.5,up=clamp(fy,0.,1.);
        float fx=(qx-up*up*w*(.12+.34*vB.w))/(.38*sqrt(vB.z)),body=1.9*sqrt(up)*(1.-up);
        float fl=smoothstep(.0,.35,body-abs(fx)*1.25)*step(0.,fy)*step(.02,vB.z),core=smoothstep(.1,.6,body*.85-abs(fx)*1.6);
        float wax=smoothstep(.17,.155,abs(qx))*smoothstep(-.34,-.355,q.y+.02*cos(qx*18.));
        // the number, on the front pane
        vec2 u=vec2(f.x,f.y-.005)/1.2+.5;vec2 cell=vec2(mod(vB.x,uCols),floor(vB.x/uCols));
        vec4 no=texture2D(uN,(vec2(cell.x,uCols-1.-cell.y)+clamp(u,.004,.996))/uCols);float in1=front*step(abs(u.x-.5),.496)*step(abs(u.y-.5),.496)*vB.y;
        float ink=no.r*in1,edge=no.g*in1;
        // frost in the corners, less of it when warm
        float ice=smoothstep(-.3,.02,d+.16*(ns(f*9.)-.5)+.08*(ns(f*27.)-.5))*(1.-frame);
        vec3 cold=mix(vec3(.012,.03,.075),vec3(.03,.075,.16),smoothstep(-.6,.5,f.y));
        vec3 base=mix(cold,mix(vec3(.05,.028,.015),vec3(.2,.08,.0),vA.y),1.-vA.z);base=mix(base,mix(vec3(.24,.4,.62),mix(vec3(.3,.17,.08),vec3(.6,.3,.03),vA.y),1.-vA.z),ice*mix(.2,.5,vA.z));
        base=mix(base,vec3(.5,.42,.34)*mix(1.,.45,vA.z),wax*.7*(1.-no.g*in1*vA.z));
        vec3 shine=(lamp*(.95+.12*ice)*full+lamp*wax*.12)*vA.x;shine=mix(shine,mix(mix(vec3(1.25,.62,.16),vec3(1.4,.66,.04),vA.y),vec3(2.5,2.,1.15),core)*(.35+.65*vA.x),fl*min(1.,vA.x*3.)*(1.-vA.z));
        base*=1.-edge*mix(.0,.75,vA.z);shine+=lamp*edge*vA.x*.22*(1.-vA.z);
        base=mix(base,mix(vec3(.022,.008,.012),vec3(.55,.76,1.),vA.z),ink);shine=mix(shine,mix(vec3(0.),vec3(.34,.5,.72)*(.12+.88*vA.w),vA.z),ink);
        vec3 brass=mix(vec3(.85,.52,.2)*mix(1.,.55,vA.z),vec3(1.,.62,.14),vA.y),dark=mix(vec3(.075,.06,.06),vec3(1.,.56,.1),vA.y);
        base=mix(base,mix(dark,brass,line),frame);shine=mix(shine,vA.x*(line*vec3(.3,.13,.03)+vA.y*vec3(.3,.16,.02)),frame);
        gMetal=frame;gRough=mix(mix(.08,.45,max(ice*.8,ink*.6)),.3,frame);gInk=ink;diffuseColor.rgb=base;`)
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular*=1.-.8*gInk;reflectedLight.indirectSpecular*=1.-.8*gInk;") // reflections don't wash out the number
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=gMetal;").replace("#include <roughnessmap_fragment>", "float roughnessFactor=gRough;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=shine;");
  };
  // the light round it: soft and small, a warm ring of it in joy, rays when gold; sparks fly up in it
  const halo = new THREE.ShaderMaterial({
    uniforms: { uT }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 iA,iC;varying vec2 u;varying vec4 vA,vC;void main(){u=position.xy;vA=iA;vC=iC;float s=length(instanceMatrix[0].xyz);
      vec4 p=viewMatrix*vec4(instanceMatrix[3].xyz,1.);p.xyz+=normalize(p.xyz)*s*1.05;p.xy+=position.xy*s*2.35;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform float uT;varying vec2 u;varying vec4 vA,vC;float h(float n){return fract(sin(n*91.7)*43758.5453);}
      void main(){float r=length(u),a=atan(u.y,u.x),soft=smoothstep(1.,.2,r);soft*=soft;
        float ray=pow(.5+.5*sin(a*9.+uT*.5+vC.y*6.),3.)*.6+pow(.5+.5*sin(a*14.-uT*.35),4.)*.5;
        vec3 c=mix(vec3(1.,.52,.2),vec3(1.,.5,.05),vA.y)*soft*vC.z*(1.+vA.y*ray*1.6);
        if(vC.w>.01)for(int i=0;i<9;i++){float k=float(i)+vC.y*40.,t=fract(uT*(.35+.3*h(k))+h(k+.5)),x=(h(k+floor(uT*.4))-.5)*1.1+.07*sin(uT*3.+k*2.);
          float m=length(u-vec2(x*(.6+.5*t),-.25+1.15*t));c+=vec3(1.6,.95,.35)*vC.w*smoothstep(.022,.004,m)*sin(t*3.14);}
        gl_FragColor=vec4(c,1.);}`,
  });
  const HID = new THREE.Matrix4().makeScale(0, 0, 0);
  const frame = pool(frameShape(), metal), ring = pool(ringShape(), metal), glass = pool(loft([[-0.68, 0.69], [-0.4, 0.725], [-0.09, 0.74], [0.22, 0.735], [0.5, 0.705]]), pane), light = pool(new THREE.PlaneGeometry(2, 2), halo);
  light.renderOrder = 1;

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, "YXZ"), P = new THREE.Vector3(), O = new THREE.Vector3(), S = new THREE.Vector3(), eye = new THREE.Vector3();
  let T = 0;
  return {
    begin(now, camera) { T = now; uT.value = now % 1000; eye.setFromMatrixPosition(camera.matrixWorld); if (!camera.parent) eye.copy(camera.position); },
    put(i, p) {
      if (i >= n) return;
      const k = hash(i), ph = k * 6.28, s = p.since, m = p.mood, joy = m === "joy" ? 1 : 0, tense = m === "tense" ? ss(0, 0.4, s) : 0, sad = m === "sad" ? ss(0, 0.8, s) : 0;
      // how it hangs: always moving a little; it swings hard when something happens and calms down
      let roll = 0.045 * Math.sin(T * 1.5 + ph) * (m === "sleep" ? 0.4 : 1), nod = 0.03 * Math.sin(T * 1.1 + ph * 2), yaw = (i % 2 ? 0.13 : -0.13) + 0.07 * Math.sin(T * 0.7 + ph), hop = 0;
      if (m === "awake") roll += 0.2 * Math.exp(-s * 1.6) * Math.sin(s * 7);
      roll += tense * 0.035 * Math.sin(T * 23 + ph) + joy * (0.09 + 0.16 * Math.exp(-s)) * Math.sin(s * 5.2);
      nod += sad * 0.17; if (joy) hop = 0.13 * Math.abs(Math.sin(s * 5.2)) * (0.45 + 0.55 * Math.exp(-s * 0.5));
      if (m === "clap") { const a = ss(0, 0.5, s); roll += a * 0.13 * Math.sin(s * 7.5 + (i % 2) * Math.PI); hop = a * 0.06 * Math.abs(Math.sin(s * 7.5)); }
      roll += p.fly * 0.42 * Math.sin(T * 3.4 + ph); nod -= p.fly * 0.3;
      const dx = eye.x - p.x, dy = eye.y - p.y, dz = eye.z - p.z;
      E.set(nod - 0.6 * Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz) + yaw * (1 - 0.6 * p.gilt), roll); Q.setFromEuler(E);
      const lift = PIVOT * p.r; P.set(0, lift, 0).sub(O.set(0, lift, 0).applyQuaternion(Q)); P.x += p.x; P.y += p.y + hop * p.r; P.z += p.z; S.setScalar(p.r);
      M.compose(P, Q, S); frame.setMatrixAt(i, M); glass.setMatrixAt(i, M); light.setMatrixAt(i, M);
      if (p.crown) ring.setMatrixAt(i, HID); else { O.set(0, 0.87 * p.r, 0).applyQuaternion(Q).add(P); E.set(E.x - nod * 0.5, E.y, roll * -0.6); Q2.setFromEuler(E); M.compose(O, Q2, S); ring.setMatrixAt(i, M); } // the ring lags behind

      // the light: glow 0.6 is a burning lantern
      const flick = 1 + (0.03 + 0.12 * tense) * (Math.sin(T * 13 + ph) * 0.6 + Math.sin(T * 21.7 + ph * 3) * 0.4), over = 1 - Math.exp(-Math.max(0, p.glow - 0.6) * 1.1);
      const fire = (ss(0, 0.5, p.glow) ** 0.9 + 0.5 * over) * flick * (1 - 0.14 * sad) * (1 + joy * 0.12), on = 1 - p.dull;
      const caught = m === "awake" ? 1 - ss(0.65, 1.1, p.glow) * (0.55 - 0.55 * ss(0, 0.35, s)) : 1; // only while it is being lit
      const tall = on * (0.72 + 0.1 * Math.sin(T * 2.3 + ph)) * (0.25 + 0.75 * caught + 0.35 * over) * (1 - 0.55 * sad) * (1 + 0.25 * joy);
      A.setXYZW(i, fire, p.gilt, p.dull, p.lit);
      B.setXYZW(i, i, p.fade, tall, Math.min(1, tense + 0.6 * p.fly + 0.25 * joy));
      C.setXYZW(i, caught * 1.0, k, on * fire * (0.09 + 0.45 * over + joy * (0.06 + 0.4 * Math.exp(-s * 1.5)) + 0.14 * p.gilt), on * Math.max(joy, 0.7 * p.gilt) * Math.min(1, p.glow * 1.6));
    },
    end() { for (const a of [A, B, C, frame.instanceMatrix, ring.instanceMatrix, glass.instanceMatrix, light.instanceMatrix]) a.needsUpdate = true; },
    dispose() { scene.remove(root); for (const o of [frame, ring, glass, light]) { o.geometry.dispose(); o.dispose(); } metal.dispose(); pane.dispose(); halo.dispose(); map.dispose(); },
  };
};

// every number in one picture: red is the number, green the same but fatter (its edge)
function atlas(numbers: number[]) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(numbers.length))), cell = Math.min(256, Math.floor(2048 / cols)), c = document.createElement("canvas"); c.width = c.height = cols * cell;
  const g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = "lighter"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round";
  numbers.forEach((no, i) => {
    let size = cell * 0.98; const font = () => { g.font = `900 ${size}px "Zen Maru Gothic",sans-serif`; return g.measureText(String(no)); };
    let w = font(); const wide = w.actualBoundingBoxRight + w.actualBoundingBoxLeft; if (wide > cell * 0.86) { size *= (cell * 0.86) / wide; w = font(); }
    const x = ((i % cols) + 0.5) * cell + (w.actualBoundingBoxLeft - w.actualBoundingBoxRight) / 2, y = (Math.floor(i / cols) + 0.5) * cell + (w.actualBoundingBoxAscent - w.actualBoundingBoxDescent) / 2;
    g.fillStyle = "#f00"; g.fillText(String(no), x, y); g.lineWidth = cell * 0.045; g.strokeStyle = "#f00"; g.strokeText(String(no), x, y); // a little fatter than the font
    g.fillStyle = "#0f0"; g.fillText(String(no), x, y); g.lineWidth = cell * 0.1; g.strokeStyle = "#0f0"; g.strokeText(String(no), x, y);
  });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.NoColorSpace; map.anisotropy = 8; return { map, cols };
}

// a surface through rounded squares: [height, half width] from the bottom up
function loft(rows: number[][], seg = 24, wave?: (a: number, row: number) => [number, number]) {
  const pos: number[] = [], idx: number[] = [];
  rows.forEach(([y, h], j) => { for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** -0.2, [dy, dh] = wave ? wave(a, j) : [0, 0]; pos.push(s * k * (h + dh), y + dy, c * k * (h + dh)); } });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const nor = g.attributes.normal; for (let j = 0; j < rows.length; j++) { const a = j * (seg + 1), b = a + seg, v = new THREE.Vector3().fromBufferAttribute(nor, a).add(new THREE.Vector3().fromBufferAttribute(nor, b)).normalize(); nor.setXYZ(a, v.x, v.y, v.z); nor.setXYZ(b, v.x, v.y, v.z); } // no seam
  return g;
}
const DARK = [0.05, 0.04, 0.045], BRASS = [0.9, 0.56, 0.2], SNOW = [0.86, 0.92, 1];
function tint(g: THREE.BufferGeometry, c: number[], snow = 0, warm = 0) {
  g.deleteAttribute("uv"); const n = g.attributes.position.count, col = new Float32Array(n * 3), k = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { col.set(c, i * 3); k[i * 2] = snow; k[i * 2 + 1] = warm; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("aK", new THREE.BufferAttribute(k, 2)); return g;
}
function frameShape() {
  const parts = [
    tint(loft([[-1, 0.02], [-1, 0.6], [-0.965, 0.66]]), DARK), tint(loft([[-0.965, 0.66], [-0.935, 0.72], [-0.89, 0.74], [-0.86, 0.71]]), BRASS), tint(loft([[-0.86, 0.71], [-0.8, 0.665], [-0.75, 0.68]]), DARK), tint(loft([[-0.75, 0.68], [-0.735, 0.755], [-0.69, 0.765], [-0.67, 0.74], [-0.665, 0.66]]), BRASS, 0, 0.12),
    tint(loft([[0.47, 0.7], [0.475, 0.77], [0.51, 0.8], [0.55, 0.78]]), BRASS, 0, 0.12), tint(loft([[0.55, 0.78], [0.545, 0.88], [0.575, 0.9], [0.6, 0.875]]), DARK),
    tint(loft([[0.6, 0.875], [0.655, 0.66], [0.72, 0.47], [0.79, 0.34], [0.84, 0.3]]), DARK), tint(loft([[0.84, 0.3], [0.85, 0.02]]), DARK),
    // snow lying on the roof, its lower edge uneven
    tint(loft([[0.6, 0.85], [0.625, 0.885], [0.675, 0.85], [0.745, 0.67], [0.815, 0.49], [0.87, 0.34], [0.89, 0.18], [0.895, 0.01]], 32, (a, j) => { const w = Math.sin(a * 5 + 0.6) * 0.5 + Math.sin(a * 9 + 2) * 0.35 + Math.sin(a * 13) * 0.15; return j < 3 ? [(j ? 0.02 : 0.055) * w - (j ? 0 : 0.03), 0.018 * w] : [0.012 * w, 0.01 * w]; }), SNOW, 1, 0.05),
  ];
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const at = 0.628; // corner posts with a bead at each end
    const post = new THREE.CylinderGeometry(0.05, 0.05, 1.16, 7, 1, true); post.translate(x * at, -0.09, z * at); parts.push(tint(post, BRASS, 0, 0.1));
    for (const y of [-0.62, 0.42]) { const b = new THREE.SphereGeometry(0.078, 7, 5); b.scale(1, 0.75, 1); b.translate(x * at, y, z * at); parts.push(tint(b, BRASS, 0, 0.1)); }
    const foot = new THREE.SphereGeometry(0.1, 6, 4); foot.scale(1, 0.7, 1); foot.translate(x * 0.5, -0.98, z * 0.5); parts.push(tint(foot, BRASS));
  }
  return mergeGeometries(parts);
}
// the little upper roof with the ring, its own mesh: it goes when a crown is put on. Its origin is the top of the roof
function ringShape() {
  const cap = new THREE.LatheGeometry([[0.05, 0.27], [0.085, 0.3], [0.05, 0.335], [0.001, 0.34]].map(([x, y]) => new THREE.Vector2(x, y)), 8);
  const r = new THREE.TorusGeometry(0.19, 0.036, 6, 20); r.translate(0, 0.5, 0);
  return mergeGeometries([
    tint(loft([[-0.14, 0.25], [0.02, 0.23]], 16), BRASS, 0, 0.5), tint(loft([[0.02, 0.23], [0.02, 0.34], [0.05, 0.35], [0.07, 0.32]], 16), BRASS), tint(loft([[0.05, 0.33], [0.13, 0.2]], 16), DARK),
    tint(loft([[0.06, 0.32], [0.085, 0.35], [0.12, 0.33], [0.19, 0.22], [0.255, 0.13], [0.295, 0.075], [0.3, 0.01]], 16, (a, j) => { const w = Math.sin(a * 5 + 1) * 0.6 + Math.sin(a * 8) * 0.4; return j < 3 ? [(j ? 0.01 : 0.03) * w, 0.01 * w] : [0, 0]; }), SNOW, 1),
    tint(cap, BRASS), tint(r, BRASS),
  ]);
}
