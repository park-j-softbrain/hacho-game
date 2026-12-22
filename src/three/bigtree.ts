// The big Christmas tree on the shore: a dark snowy pine that every question makes richer, until the 表彰式 is held
// before it. `grow` (questions played / all of them) brings one new thing after another:
//   0–.5 warm lights climb from the foot in a spiral · .2–.6 glass baubles · .35–.65 gold ribbon · .45–.75 icicles,
//   candles · .6–.92 presents · .7–.92 a ribbon of light in the air · .8–1 the whole tree glitters
// Each piece knows the grow it appears at (`at`), and the shaders do the rest, so any grow can be shown at any time.
import * as THREE from "three";
import type { Specks } from "./specks";
import { TREE, fromTree, groundY } from "./places";

export const H = 15.9; // the branches' height; the star stands on them
const TURNS = 9; // windings of the light string
const PI2 = Math.PI * 2;
export const radius = (f: number) => 5.3 * Math.pow(Math.max(0, 1 - f), 0.86) + 0.14; // f: height, 0 foot – 1 top
const RADIUS = `float radius(float f){return 5.3*pow(max(0.,1.-f),.86)+.14;}`;
// a light running up the tree while blaze is on
const WAVE = `float wave(float f){return pow(.5+.5*sin(f*11.-uT*8.),3.);}`;

export function createBigTree(scene: THREE.Scene) {
  let seed = 77;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const R = (a: number, b: number) => a + (b - a) * rnd();
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const gy = groundY(TREE.x, TREE.z);
  const tree = new THREE.Group(); tree.position.set(TREE.x, gy, TREE.z); tree.rotation.y = TREE.turn; scene.add(tree); // its +z faces the ceremony's camera
  // grow, time, how lit, blaze, star, how freshly grown, half the picture's height in pixels
  const U = { uG: { value: 0 }, uT: { value: 0 }, uK: { value: 1 }, uB: { value: 0 }, uS: { value: 0 }, uF: { value: 0 }, uPx: { value: 540 } };
  const HEAD = "uniform float uG,uT,uK,uB,uS,uF,uPx;" + WAVE;
  const dummy = new THREE.Object3D();

  // ---- branches: curved cards with a painted fir branch, laid over each other like shingles ----
  {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], SEG = 4;
    for (const roll of [0, 0.85, -0.85]) {
      const b = pos.length / 3, c = Math.cos(roll), s = Math.sin(roll);
      for (let i = 0; i <= SEG; i++) for (const x of [-1, 0, 1]) {
        const v = i / SEG, X = x * 0.46, Y = -Math.abs(x) * 0.09;
        pos.push(X * c - Y * s, X * s + Y * c + 0.16 * Math.sin(v * 2.4) - 0.24 * v * v, v); uv.push((x + 1) / 2, v);
      }
      for (let i = 0; i < SEG; i++) for (let j = 0; j < 2; j++) { const k = b + i * 3 + j; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => [0, 0.8, 0.6][i % 3]), 3)); // soft, as one round body
    // whorls of long branches one above the other, and darker short ones filling the gaps between them
    const spots: { f: number; a: number; inner: boolean }[] = [], WHORLS = 20;
    for (let w = 0; w < WHORLS; w++) {
      const t = w / (WHORLS - 1), f = 0.99 * (1 - Math.pow(1 - t, 1.12)), n = Math.max(6, Math.round((PI2 * radius(f)) / 0.62)), a0 = rnd() * 6;
      for (let i = 0; i < n; i++) { const a = a0 + ((i + R(-0.3, 0.3)) / n) * PI2; spots.push({ f: Math.min(0.99, Math.max(0, f + R(-0.012, 0.012))), a, inner: false }, { f: Math.min(0.985, f + 0.5 / WHORLS), a: a + PI2 / n / 2, inner: true }); }
    }
    const N = spots.length, tint = new Float32Array(N * 2), mat = new THREE.MeshStandardMaterial({ map: branchPicture(rnd), roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.38, alphaToCoverage: true, envMapIntensity: 0.12 });
    const mesh = new THREE.InstancedMesh(g, mat, N);
    dummy.rotation.order = "YXZ";
    spots.forEach(({ f, a, inner }, i) => {
      const len = (0.8 + 2 * (1 - f)) * R(0.85, 1.15), tip = radius(f) * (inner ? 0.86 : R(0.97, 1.16)), down = 0.42 - 1.25 * f ** 4 + R(-0.1, 0.1);
      const root = Math.max(0, tip - len * Math.cos(down));
      dummy.position.set(Math.sin(a) * root, 0.95 + f * (H - 0.95) + len * Math.sin(down) * 0.7, Math.cos(a) * root);
      dummy.rotation.set(down, a, R(-0.2, 0.2)); dummy.scale.set(len * R(0.8, 1.05), len, len); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      tint[i * 2] = inner ? 0.4 : R(0.8, 1.25); tint[i * 2 + 1] = !inner && rnd() < 0.42 ? 0.5 : 0; // brightness, which of the two pictures
    });
    g.setAttribute("tint", new THREE.InstancedBufferAttribute(tint, 2));
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = "attribute vec2 tint;varying vec3 vP;varying vec2 vTint;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvP=(instanceMatrix*vec4(position,1.)).xyz;vTint=vec2(tint.x,uv.y);")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv.x=vMapUv.x*.5+tint.y;");
      s.fragmentShader = HEAD + "varying vec3 vP;varying vec2 vTint;\n" + s.fragmentShader
        .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.a*=1.35;diffuseColor.rgb*=vTint.x*mix(.08,1.25,smoothstep(.15,.9,vTint.y));")
        .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal=normalize(vNormal);")
        // the light string warms the branches along it
        .replace("#include <emissivemap_fragment>", `{
          float f=vP.y/${H.toFixed(1)},turn=atan(vP.x,vP.z)/${PI2.toFixed(5)};
          float d=abs(fract(f*${TURNS}.-turn+.5)-.5)*${(H / TURNS).toFixed(3)};
          float on=smoothstep(f*.5+.005,f*.5+.05,uG),near=exp(-d*d*5.);
          float fresh=uF*exp(-pow((uG-f*.5)/.06,2.));
          vec3 warm=vec3(1.,.47,.12)*(near*3.2+.5+1.1*smoothstep(.5,1.,uG))*on*(1.+fresh*1.5);
          warm+=vec3(1.,.5,.1)*uB*(.5+2.6*wave(f));
          warm+=vec3(1.,.8,.45)*uS*1.6*exp(-pow((${H.toFixed(1)}-vP.y)/2.6,2.));
          totalEmissiveRadiance+=min(diffuseColor.rgb,vec3(.2,.2,.16))*warm*uK;
          diffuseColor.rgb*=mix(vec3(1.),vec3(.62,.5,.36),on*smoothstep(.12,.4,diffuseColor.r)); // snow under warm lights turns golden, not white
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.22,.02)*(.25+diffuseColor.g*3.),uB*.75);}`);
    };
    tree.add(mesh);
    // the dark inside, so that nothing shines through
    const pts: THREE.Vector2[] = []; for (let i = 0; i <= 12; i++) pts.push(new THREE.Vector2(radius(i / 12) * 0.66, 1.3 + (i / 12) * (H - 3.6)));
    tree.add(new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.01, 1.3), ...pts], 20), new THREE.MeshStandardMaterial({ color: 0x030b0a, roughness: 1, envMapIntensity: 0 })));
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.6, 2.2, 12), new THREE.MeshStandardMaterial({ color: 0x24140c, roughness: 1, envMapIntensity: 0.1 })); trunk.position.y = 0.8; tree.add(trunk);
  }

  // ---- things hung on it: instances that pop out at their own grow ----
  const things = (g: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, list: { p: number[]; s: number[]; ry?: number; at: number; c?: THREE.Color }[], glow: number, gild = 0) => {
    const im = new THREE.InstancedMesh(g, mat, list.length), at = new Float32Array(list.length);
    dummy.rotation.set(0, 0, 0);
    list.forEach((o, i) => { dummy.position.set(o.p[0], o.p[1], o.p[2]); dummy.rotation.y = o.ry ?? 0; dummy.scale.set(o.s[0], o.s[1], o.s[2]); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); at[i] = o.at; if (o.c) im.setColorAt(i, o.c); });
    g.setAttribute("at", new THREE.InstancedBufferAttribute(at, 1));
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = HEAD + "attribute float at;varying float vF,vNew;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        {float q=clamp((uG-at)/.05,0.,1.)-1.;transformed*=q<=-1.?0.:1.+2.7*q*q*q+1.7*q*q;vF=(instanceMatrix[3].y)/${H.toFixed(1)};vNew=uF*exp(-pow((uG-at)/.07,2.));}`);
      s.fragmentShader = HEAD + "varying float vF,vNew;\n" + s.fragmentShader
        .replace("#include <color_fragment>", `#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.6,.14),uB*${gild.toFixed(2)});`)
        .replace("#include <emissivemap_fragment>", `totalEmissiveRadiance+=diffuseColor.rgb*uK*(${glow.toFixed(2)}+vNew*1.2+uB*(.3+2.*wave(vF)));`);
    };
    mat.customProgramCacheKey = () => `thing${glow},${gild}`;
    tree.add(im);
  };
  const on = (f: number, a: number, out: number): number[] => { const r = radius(f) + out; return [Math.sin(a) * r, 0.6 + f * (H - 0.75), Math.cos(a) * r]; };
  {
    const cols = [0xc80d18, 0xd99a2b, 0xc80d18, 0xf0c36a, 0x9a0a2a, 0xd99a2b, 0x8fc4ee].map((c) => new THREE.Color(c)), list = [];
    for (let i = 0; i < 250; i++) { const f = 0.02 + 0.95 * (1 - Math.sqrt(1 - ((i + 0.5) / 250) * 0.97)), s = R(0.17, 0.3) * (1 - f * 0.35); list.push({ p: on(f, i * 2.39996 + 0.7, R(-0.12, 0.08)), s: [s, s, s], at: 0.2 + 0.36 * f + R(0, 0.03), c: cols[Math.floor(rnd() * cols.length)] }); }
    things(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ metalness: 0.75, roughness: 0.14, envMapIntensity: 1.5 }), list, 0.28, 0.85);
  }
  {
    const list = [], g = new THREE.ConeGeometry(0.055, 1, 6); g.translate(0, 0.5, 0); g.rotateX(Math.PI);
    for (let i = 0; i < 260; i++) { const f = 0.02 + 0.85 * (1 - Math.sqrt(1 - (i + 0.5) / 260)); list.push({ p: on(f, i * 2.39996 + 2.1, R(-0.05, 0.12)), s: [1, R(0.4, 1), 1], at: 0.45 + 0.17 * f + R(0, 0.02), c: new THREE.Color(0xbfe2ff) }); }
    things(g, new THREE.MeshStandardMaterial({ metalness: 0.1, roughness: 0.08, envMapIntensity: 1.4 }), list, 0.45, 0.5);
  }
  type Dot = { p: number[]; s: number; at: number; kind: number; c: number[] }; // kind: 0 string, 1 candle, 2 glitter
  const dots: Dot[] = [];
  {
    const list = [], g = new THREE.CylinderGeometry(0.055, 0.065, 1, 8); g.translate(0, 0.5, 0);
    for (let i = 0; i < 110; i++) {
      const f = 0.03 + 0.88 * (1 - Math.sqrt(1 - (i + 0.5) / 110)), p = on(f, i * 2.39996 + 4, 0.12), at = 0.57 + 0.15 * f;
      list.push({ p, s: [1, 0.42, 1], at, c: new THREE.Color(0xfff0d8) }); dots.push({ p: [p[0], p[1] + 0.55, p[2]], s: 0.62, at: at + 0.01, kind: 1, c: [2.6, 1.35, 0.42] });
    }
    things(g, new THREE.MeshStandardMaterial({ roughness: 0.6 }), list, 0.5);
  }
  {
    // presents round the foot, more at the sides: the podium hides the middle
    const boxes = [], bands = [], cols = [0xb3121e, 0x14418f, 0xe9e2d2, 0x0f5a3c, 0xc28a25, 0x7d1030].map((c) => new THREE.Color(c)), gold = new THREE.Color(0xf0b840), white = new THREE.Color(0xfff4dc);
    const band = new THREE.BufferGeometry(); {
      const parts = [new THREE.BoxGeometry(0.17, 1.02, 1.02), new THREE.BoxGeometry(1.02, 1.02, 0.17), new THREE.TorusGeometry(0.15, 0.05, 6, 12), new THREE.TorusGeometry(0.15, 0.05, 6, 12)];
      parts[0].translate(0, 0.5, 0); parts[1].translate(0, 0.5, 0); parts[2].scale(1.4, 0.8, 1.6); parts[2].rotateZ(0.5); parts[2].translate(0.2, 1.13, 0); parts[3].scale(1.4, 0.8, 1.6); parts[3].rotateZ(-0.5); parts[3].translate(-0.2, 1.13, 0);
      const P: number[] = [], Nn: number[] = [], I: number[] = [];
      for (const p of parts) { const b = P.length / 3; P.push(...p.attributes.position.array); Nn.push(...p.attributes.normal.array); I.push(...Array.from(p.index!.array, (k) => k + b)); }
      band.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); band.setAttribute("normal", new THREE.Float32BufferAttribute(Nn, 3)); band.setIndex(I);
    }
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    const piles = [[7.2, 5, 0], [8.7, 4.2, 0], [8, 3.2, 0], [7.8, 4.5, 1], [9.9, 5.2, 0]]; // beside the podium: right, out, stacked
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1, pile = piles[(i - 16) >> 1], a = side * (0.25 + 1.5 * Math.sqrt((i >> 1) / 8)), r = 4.3 + (i % 3) * 1.1, w = R(0.75, 1.45), o = { p: pile ? [side * pile[0], pile[2] * 1.15, pile[1]] : [Math.sin(a) * r, 0, Math.cos(a) * r], s: pile ? (pile[2] ? [1, 0.7, 1] : [1.5, 1.15, 1.4]) : [w, R(0.55, 1.25), w * R(0.8, 1.1)], ry: R(0, 3), at: 0.6 + (pile?.[2] ? 0.29 : (0.27 * ((i * 7) % 26)) / 26) };
      const c = Math.floor(rnd() * 6); boxes.push({ ...o, c: cols[c] }); bands.push({ ...o, c: c === 4 || c === 0 ? white : gold });
    }
    things(box, new THREE.MeshStandardMaterial({ roughness: 0.5 }), boxes, 0.12); things(band, new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.6 }), bands, 0.3);
  }

  // ---- the gold ribbon, wound between the light string's windings ----
  {
    const pos: number[] = [], idx: number[] = [], N = 900, T = TURNS / 1.5;
    for (let i = 0; i <= N; i++) {
      const f = (i / N) * 0.97, a = f * T * PI2 + 1.2, r = radius(f) + 0.13 + 0.1 * Math.sin(i * 0.33), w = 0.24 * (1 - f * 0.5), y = 0.6 + f * (H - 0.75) + 0.1 * Math.sin(i * 0.33 + 1);
      for (const s of [-1, 1]) pos.push(Math.sin(a) * (r - s * 0.07), y + s * w, Math.cos(a) * (r - s * 0.07));
      if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xe8a530, metalness: 0.85, roughness: 0.28, side: THREE.DoubleSide, envMapIntensity: 1.3 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = "varying float vF;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\nvF=position.y/${H.toFixed(1)};`);
      s.fragmentShader = HEAD + "varying float vF;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", "float at=.35+.27*vF;if(uG<at)discard;totalEmissiveRadiance+=vec3(1.,.55,.13)*uK*(.16+uF*2.*exp(-(uG-at)/.02)+uB*(.3+2.*wave(vF)));");
    };
    tree.add(new THREE.Mesh(g, mat));
  }

  // ---- lights ----
  {
    let f = 0.012;
    while (f < 0.985) { const r = radius(f); dots.push({ p: on(f, 0, 0), s: R(0.26, 0.36), at: 0.004 + f * 0.5, kind: 0, c: [2.3, 1.25, 0.42] }); const p = dots[dots.length - 1].p, a = (((0.6 + f * (H - 0.75)) / H) * TURNS) * PI2; p[0] = Math.sin(a) * (r + 0.16); p[2] = Math.cos(a) * (r + 0.16); f += 0.17 / Math.hypot(r * TURNS * PI2, H); }
    const jewel = [[2.4, 1.7, 0.9], [2.4, 1.7, 0.9], [2.5, 0.4, 0.25], [0.5, 1.2, 2.6], [2.2, 2.2, 2.4]];
    for (let i = 0; i < 1300; i++) { const h = 0.985 * (1 - Math.sqrt(1 - (i + 0.5) / 1300)); dots.push({ p: on(h, i * 2.39996 + 1, R(-0.1, 0.2)), s: R(0.18, 0.42), at: 0.78 + R(0, 0.17), kind: 2, c: jewel[Math.floor(rnd() * 5)] }); }
    const g = new THREE.BufferGeometry(), put = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    put("position", dots.flatMap((d) => d.p), 3); put("color", dots.flatMap((d) => d.c), 3); put("info", dots.flatMap((d) => [d.s, d.at, d.kind, rnd()]), 4);
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
      vertexShader: HEAD + `attribute vec3 color;attribute vec4 info;varying vec3 c;
        void main(){float s=info.x,at=info.y,k=info.z,r=info.w,f=position.y/${H.toFixed(1)};
          float o=smoothstep(at,at+.03,uG),fresh=uF*exp(-pow((uG-at)/.06,2.));
          float tw=k<.5?.8+.2*sin(uT*(1.+r*2.)+r*40.):k<1.5?.86+.14*sin(uT*(9.+r*5.)+r*40.):pow(.5+.5*sin(uT*(1.2+r*2.5)+r*60.),5.)*1.6+.12;
          tw*=1.+fresh*(1.+2.*pow(.5+.5*sin(uT*14.+r*70.),4.));
          c=mix(color,vec3(2.6,1.25,.3),uB)*tw*o*uK*(1.+.3*smoothstep(.5,1.,uG)+uB*(-.2+1.*wave(f)));
          vec4 m=modelViewMatrix*vec4(position,1.);m.z+=.12;
          gl_PointSize=s*(1.+fresh*.8+uB*.5*wave(f))*projectionMatrix[1][1]*uPx/-m.z;gl_Position=projectionMatrix*m;}`,
      fragmentShader: "varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.,a=max(0.,1.-d);gl_FragColor=vec4(c*(a*a*.4+smoothstep(.42,.05,d)*.9),1.);}",
    }));
    const size = new THREE.Vector2();
    pts.onBeforeRender = (r) => { U.uPx.value = (r.getRenderTarget()?.height ?? r.getDrawingBufferSize(size).y) / 2; (pts.material as THREE.ShaderMaterial).uniformsNeedUpdate = true; };
    tree.add(pts);
  }

  // ---- the ribbon of light in the air ----
  {
    const N = 420, a: number[] = [], idx: number[] = [];
    for (let k = 0; k < 2; k++) for (let i = 0; i <= N; i++) { for (const s of [-1, 1]) a.push(i / N, s, k); if (i) { const b = (k * (N + 1) + i) * 2; idx.push(b - 2, b, b - 1, b - 1, b, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(a, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: U,
      vertexShader: HEAD + RADIUS + `varying vec3 v;void main(){float u=position.x,k=position.z;v=vec3(u,position.y,k);
        float a=u*12.+k*3.14159-uT*.45,r=radius(u)+1.+.35*sin(u*17.+uT*.8+k*2.)*(1.-u*.6);
        vec3 p=vec3(sin(a)*r,.5+u*15.4+.3*sin(u*23.-uT*1.1+k),cos(a)*r);p.y+=position.y*(.1+.5*sin(3.14*u)*(.6+.4*sin(u*19.+uT)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: HEAD + `varying vec3 v;void main(){float head=(uG-.7)/.2;if(v.x>head*1.05)discard;
        float e=1.-abs(v.y),flow=.45+.55*sin(v.x*34.-uT*3.+v.y*1.5),thread=smoothstep(.12,.0,abs(v.y-.55*sin(v.x*40.+uT)))+smoothstep(.1,.0,abs(v.y+.5*sin(v.x*31.-uT*1.3)));
        float tip=exp(-pow((head-v.x)/.05,2.))*step(head,1.05);
        vec3 c=mix(vec3(1.3,.62,.16),vec3(1.4,.9,.42),v.z)*(e*e*.5*flow+thread*.8*e+tip*e*2.)*smoothstep(0.,.05,v.x)*smoothstep(1.,.93,v.x);
        gl_FragColor=vec4(c*uK*(1.+uB*2.),1.);}`,
    }));
    m.frustumCulled = false; tree.add(m);
  }

  // ---- warm light on the snow ----
  {
    const pos: number[] = [], idx: number[] = [], M = 17, cx = Math.round(TREE.x), cz = Math.round(TREE.z), W = 2 * M + 1; // on the ground's own 1 m grid
    for (let j = -M; j <= M; j++) for (let i = -M; i <= M; i++) { pos.push(cx + i, groundY(cx + i, cz + j) + 0.05, cz + j); if (i > -M && j > -M) { const k = pos.length / 3 - 1; idx.push(k - W - 1, k - 1, k - W, k - 1, k, k - W); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
      vertexShader: `varying float d;void main(){d=distance(position.xz,vec2(${TREE.x.toFixed(2)},${TREE.z.toFixed(2)}));gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: HEAD + "varying float d;void main(){float a=exp(-pow(max(0.,d-3.)/5.5,2.))*smoothstep(17.,12.,d);gl_FragColor=vec4(vec3(1.,.42,.08)*a*uK*(.2*smoothstep(0.,.12,uG)+.32*uG+uB*.4),1.);}",
    }));
    scene.add(m);
  }

  // ---- the star, its rays, and a haze of light behind the tree: pictures that face the camera ----
  const top = new THREE.Vector3(TREE.x, gy + H + 0.35, TREE.z);
  const board = (y: number, size: number, toward: number, frag: string) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
      vertexShader: `varying vec2 p;void main(){p=position.xy;vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);m.xyz*=1.-(${toward.toFixed(1)})/length(m.xyz);m.xy+=p*${size.toFixed(1)};gl_Position=projectionMatrix*m;}`,
      fragmentShader: HEAD + `varying vec2 p;void main(){float r=length(p),edge=smoothstep(1.,.55,r);vec3 c;${frag}gl_FragColor=vec4(c*edge*uK,1.);}`,
    }));
    m.position.y = y; m.frustumCulled = false; tree.add(m);
  };
  board(6.5, 14, -2, "c=vec3(1.,.42,.06)*exp(-r*r*4.)*(.24*uG*uG+.4*uB);");
  board(H + 0.35, 13, 1.2, `float a=atan(p.y,p.x),q=0.;
    q+=pow(abs(cos(a*2.5+uT*.21)),90.)*exp(-r*4.2);q+=pow(abs(cos(a*4.-uT*.16+.6)),60.)*exp(-r*6.5)*.8;q+=pow(abs(cos(a*9.+uT*.1)),14.)*exp(-r*11.)*.7;
    float cross=exp(-abs(p.y)*130.)*exp(-abs(p.x)*3.6)+exp(-abs(p.x)*130.)*exp(-abs(p.y)*4.6);
    float s=uS*(1.+uB*.5);c=vec3(1.,.64,.2)*(q*2.4+exp(-r*r*70.)*1.1+exp(-r*5.)*.45)*s+vec3(1.,.9,.68)*cross*1.7*s;`);
  const starMat = new THREE.MeshStandardMaterial({ color: 0xc08a2c, metalness: 0.85, roughness: 0.32, flatShading: true, emissive: 0xffb040, emissiveIntensity: 0 });
  const starMesh = new THREE.Mesh(starShape(1.05, 0.44, 0.3), starMat); starMesh.position.y = H + 0.35; tree.add(starMesh);

  // ---- two real lights ----
  const foot = new THREE.PointLight(0xffa04a, 0, 26, 1.5), high = new THREE.PointLight(0xffc46a, 0, 30, 1.5);
  foot.position.set(0, 3.2, 8); high.position.set(0, H + 0.6, 2.6); tree.add(foot, high);

  let lastG = -1, lastNow = 0, fresh = 0;
  const layouts = new Map<number, Hook[]>();
  return {
    top,
    hook(i: number, n: number, out: THREE.Vector3): number {
      let l = layouts.get(n); if (!l) layouts.set(n, (l = hooks(n)));
      const h = l[Math.min(i, l.length - 1)], [x, z] = fromTree(h.d, h.s); out.set(x, gy + h.y, z); return h.k;
    },
    update({ now, lit, grow, star, blaze }: { now: number; lit: number; grow: number; star: number; blaze: number }, specks: Specks) {
      // what has just come shimmers for a moment; opened midway, it simply doesn't
      const dt = Math.min(0.1, Math.max(0, now - lastNow));
      if (lastG >= 0 && grow > lastG) fresh = Math.min(1, fresh + dt * 5); else fresh *= Math.exp(-dt * 1.3);
      lastG = grow; lastNow = now;
      const k = 0.1 + 0.9 * lit;
      U.uG.value = grow; U.uT.value = now % 1000; U.uK.value = k; U.uB.value = blaze; U.uS.value = star; U.uF.value = fresh;
      starMesh.rotation.y = Math.PI * 4 * ss(0, 1, star) + 0.55 * star * Math.sin(now * 0.9); starMesh.scale.setScalar(1 + 0.25 * star + 0.15 * blaze);
      starMat.emissiveIntensity = (0.05 + star * 3.2) * k;
      foot.intensity = k * (8 * ss(0, 0.2, grow) + 16 * grow + 26 * blaze); high.intensity = k * (26 * star + 26 * blaze);
      // gold dust: drifting down from .8 on, thrown up by blaze
      const dust = ss(0.8, 1, grow) * k;
      if (dust > 0.01) for (let i = 0; i < 160; i++) {
        const h = (i * 0.6180339) % 1, u = (h + now * (0.03 + 0.03 * ((i * 0.37) % 1))) % 1, f = 1 - u, a = i * 2.4 + now * 0.12, r = radius(f) + 0.5 + 1.6 * ((i * 0.713) % 1), b = dust * Math.sin(u * Math.PI) * (0.35 + 0.65 * Math.sin(now * 3 + i) ** 2);
        const [x, z] = fromTree(Math.cos(a) * r, Math.sin(a) * r); specks.add(x, gy + 0.4 + f * H, z, 0.13, 1.7 * b, 1.1 * b, 0.45 * b);
      }
      if (blaze > 0.01) for (let i = 0; i < 420; i++) {
        const u = (i * 0.6180339 + now * (0.45 + 0.3 * ((i * 0.37) % 1))) % 1, a = i * 2.4 + u * 3, r = radius(u) + 0.4 + 0.8 * ((i * 0.713) % 1), b = blaze * k * Math.sin(u * Math.PI);
        const [x, z] = fromTree(Math.cos(a) * r, Math.sin(a) * r); specks.add(x, gy + 0.3 + u * (H + 1), z, 0.24, 2.6 * b, 1.6 * b, 0.55 * b);
      }
      // sparks along the front of the climbing lights
      if (fresh > 0.02) for (let i = 0; i < 70; i++) {
        const f = Math.min(0.97, grow * 2), a = i * 2.4 + now, u = (i * 0.618 + now * 0.9) % 1, r = radius(f) + 0.2 + u * 0.9, b = fresh * k * (1 - u);
        const [x, z] = fromTree(Math.cos(a) * r, Math.sin(a) * r); specks.add(x, gy + 0.6 + f * (H - 0.75) + u * 1.2, z, 0.2, 2.4 * b, 1.5 * b, 0.6 * b);
      }
    },
  };
}

// Where n balls hang: rows over the side facing the ceremony's camera, as far apart as they can be, in reading order.
type Hook = { s: number; y: number; d: number; k: number }; // metres to the right, up, out from the trunk; scale
export function hooks(n: number, most = 1.35): Hook[] { // most: the largest scale
  const LOW = 4.1, HIGH = 13.6, at = (y: number) => Math.max(0, radius((y - 0.6) / (H - 0.75))), wide = (y: number) => at(y) * 0.8;
  const rows = (gap: number) => { const c = Math.max(1, Math.floor((HIGH - LOW) / (gap * 0.92)) + 1), l: { y: number; n: number }[] = []; for (let i = 0; i < c; i++) { const y = c > 1 ? HIGH - ((HIGH - LOW) * i) / (c - 1) : 8; l.push({ y, n: Math.floor((2 * wide(y)) / gap) + 1 }); } return l; };
  let gap = 4; while (gap > 0.3 && rows(gap).reduce((a, r) => a + r.n, 0) < n) gap *= 0.985;
  const l = rows(gap); let over = l.reduce((a, r) => a + r.n, 0) - n;
  while (over-- > 0) l.reduce((a, r) => (r.n > 0 && r.n / (wide(r.y) + 0.5) > a.n / (wide(a.y) + 0.5) ? r : a)).n--; // from the fullest row
  const list: Hook[] = [];
  l.forEach((r, row) => { for (let j = 0; j < r.n; j++) {
    const w = wide(r.y), t = r.n > 1 ? (2 * j) / (r.n - 1) - 1 : ((row % 2) - 0.5) * Math.min(1, 0.5 / w), s = t * w; // hung in arcs, like garlands
    list.push({ s, y: r.y + 0.3 * t * t * Math.min(1, w / 3), d: Math.sqrt(Math.max(0.1, at(r.y) ** 2 - s * s)), k: 1 });
  } });
  // as large as the closest two allow, as the camera sees them
  const eye = (h: Hook) => { const z = 30 - h.d; return [(h.s / z) * 26, ((h.y - 3.5) / z) * 26]; };
  let min = 9; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const a = eye(list[i]), b = eye(list[j]); min = Math.min(min, Math.hypot(a[0] - b[0], a[1] - b[1])); }
  const k = Math.min(most, (min * 0.88) / 0.92); for (const h of list) { h.k = k; h.d += 0.25 + 0.46 * k; }
  return list;
}

function starShape(R: number, r: number, deep: number) {
  const p: number[] = [], rim = (i: number) => { const a = (i / 10) * PI2, q = i % 2 ? r : R; return [Math.sin(a) * q, Math.cos(a) * q, 0]; };
  for (let i = 0; i < 10; i++) { p.push(0, 0, deep, ...rim(i + 1), ...rim(i)); p.push(0, 0, -deep, ...rim(i), ...rim(i + 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}

// Two fir branches side by side, stem at the bottom, tip at the top: one with little snow, one laden with it.
function branchPicture(rnd: () => number) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d")!; g.lineCap = "round";
  const line = (x: number, y: number, a: number, l: number, w: number, col: string) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); };
  const greens = ["#0d3a2c", "#124a35", "#0a2e26", "#1a5a3e", "#0f4234"];
  for (let v = 0; v < 2; v++) {
    const X = 256 + v * 512, twigs: number[][] = [[X, 505, 0, 485]];
    for (let y = 480; y > 50; y -= 37) for (const s of [-1, 1]) { const t = (505 - y) / 488; twigs.push([X, y + (rnd() - 0.5) * 12, s * (0.92 - t * 0.3 + (rnd() - 0.5) * 0.16), 235 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.7 + 0.26)), 0.8) * (0.78 + rnd() * 0.3)]); }
    for (const [x, y, a, l] of twigs) {
      line(x, y, a, l * 0.97, 6, "#1c1a14");
      for (let d = 0; d < l; d += 3) for (const s of [-1, 1]) line(x + Math.sin(a) * d, y - Math.cos(a) * d, a + s * (0.5 + rnd() * 0.5), (13 + rnd() * 8) * (1.1 - (0.5 * d) / l), 2.8, greens[Math.floor(rnd() * 5)]);
    }
    // snow lying along the twigs in broken, uneven strips
    for (const [x, y, a, l] of twigs) for (let d = l * 0.15; d < l * 0.95; ) {
      const run = 18 + rnd() * 50;
      if (rnd() < (v ? 0.5 : 0.1)) for (let e = 0; e < run && d + e < l; e += 4) {
        const w = (4 + 6 * Math.sin((Math.PI * e) / run)) * (0.8 + rnd() * 0.4), px = x + Math.sin(a) * (d + e), py = y - Math.cos(a) * (d + e);
        g.fillStyle = "#86a5d0"; g.beginPath(); g.arc(px + 1.5, py + 3, w, 0, 7); g.fill(); g.fillStyle = "#c3d6f0"; g.beginPath(); g.arc(px, py, w * 0.88, 0, 7); g.fill();
      }
      d += run + 6 + rnd() * 16;
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
