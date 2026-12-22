// The far place the 特別賞 is given at (castle.ts): a gulf of ice among sheer peaks, reached through a narrow pass, and
// a castle of ice crystal on a crag of frozen columns in the middle of it, with a long arched bridge up to its gate.
// Everything is drawn by its own shaders (no lamps), so it costs the rest of the game nothing while it is hidden.
// An invented castle: spires like clusters of rock crystal, set back in stages, joined by flying ribs.
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { FOG } from "./look";
import { groundY } from "./places";
import { LAKE_SKY, MOON_DIR } from "./scenery";

// Where the gulf lies in the world; everything below is measured from here. The pass to it begins behind the lake's forest:
// at z 1505 (135 m behind the dial) its ground runs under the lake's snow, so that the way there is one unbroken piece of land.
export const FAR = new THREE.Vector3(0, 0, -1640);
export const BASE = 34, TIP = 156; // the terrace the castle stands on, and the highest spire's point

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const h2 = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = ss(0, 1, x - i), v = ss(0, 1, y - j); return mix(mix(h2(i, j), h2(i + 1, j), u), mix(h2(i, j + 1), h2(i + 1, j + 1), u), v); };
const ridged = (x: number, y: number) => { let s = 0, a = 0.5, w = 1; for (let o = 0; o < 5; o++) { const n = (1 - Math.abs(2 * noise(x, y) - 1)) ** 2 * w; s += n * a; w = clamp(n * 1.6); a *= 0.5; [x, y] = [x * 1.9 + y * 0.7 + 3.1, y * 1.9 - x * 0.7 + 7.7]; } return s; };

// the pass winds; the camera and the balls fly along this line
export const passX = (z: number) => 64 * Math.sin(z / 135) * ss(420, 640, z) * (1 - ss(1330, 1500, z));
// between the lake and the pass there is a saddle to climb over
export const saddle = (z: number) => 52 * ss(1500, 1400, z) * ss(1060, 1370, z);
// metres from the water's edge, inland
const inland = (x: number, z: number) => Math.min((Math.hypot(x / 232, (z - 45) / 350) - 1) * 232, z > 200 ? Math.abs(x - passX(z)) - 34 - 14 * ss(1250, 1400, z) - 110 * ss(1390, 1500, z) : 1e9);
export function land(x: number, z: number): number {
  const y = wild(x, z) + saddle(z); if (z < 1460) return y;
  const lake = ss(1462, 1486, z) * (1 - ss(118, 148, Math.abs(x))); // on to the lake's own ground, then down under it
  return lake > 0 ? mix(y, groundY(x, z + FAR.z) + 0.4 - 3.4 * ss(1494, 1508, z), lake) : y;
}
function wild(x: number, z: number): number {
  const d = inland(x, z) + 20 * (noise(x / 38, z / 38) - 0.5) + 6 * (noise(x / 9, z / 9) - 0.5);
  if (d < 0) return mix(-7, 3.5 + 3 * noise(x / 20, z / 20), ss(400, 470, z));
  const behind = Math.exp(-((x / 190) ** 2)) * ss(-180, -330, z), tall = 330 + 90 * noise(x / 210 + 5, z / 210) - 230 * behind;
  return -1 + (1 - Math.exp(-d / 88)) * tall * (0.24 + 0.95 * ridged(x / 185 + 2.3, z / 185)) + 9 * ss(0, 14, d);
}

// ---- what the shaders share ----
// time | brightness | how high the light has come up the castle | the drumroll's running light | many colours | aurora | the wave of gold
export const U = {
  uT: { value: 0 }, uK: { value: 1 }, uY: { value: 999 }, uRun: { value: 0 }, uMap: { value: 0 }, uAur: { value: 0.6 }, uWave: { value: -99 }, uNight: { value: 1 },
  // the way there: 1 while the air and the sky are still the lake's – 0; how lit the lake is; what its sky is seen from
  uLake: { value: 0 }, uLit: { value: 0.8 }, uC: { value: new THREE.Vector3() },
  uA: { value: new THREE.Color(1.1, 0.5, 1.2) }, uB: { value: new THREE.Color(0.25, 0.7, 1.5) }, uGlow: { value: new THREE.Color(0, 0, 0) },
};
const v3 = (c: { toArray(): number[] }) => `vec3(${c.toArray().map((x) => x.toFixed(5)).join()})`;
const GLSL = `uniform float uT,uK,uY,uRun,uMap,uAur,uWave,uNight,uLake,uLit;uniform vec3 uA,uB,uGlow,uC;${LAKE_SKY}
  const vec3 FAR=vec3(${FAR.x.toFixed(1)},${FAR.y.toFixed(1)},${FAR.z.toFixed(1)});const vec3 MOON=vec3(-.52,.55,.655);
  float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
  vec3 aurora(vec3 n){float z=atan(n.x,-n.z);vec3 c=vec3(0.);
    for(int i=0;i<3;i++){float k=float(i),b=.2+.1*k+.09*sin(z*(1.7+k*.6)+uT*.05+k*2.1)+.035*sin(z*5.3-uT*.08+k),d=n.y-b;
      float ray=.45+.55*ns(vec2(z*(26.+9.*k)+uT*.12*(k-1.),k*7.))*(.6+.8*ns(vec2(z*3.+uT*.06,k)));
      float a=smoothstep(-.012,.02,d)*(exp(-max(d,0.)*(9.-1.5*k))+.5*exp(-max(d,0.)*40.))*ray*(1.-.25*k)*(.25+.95*smoothstep(.25,.8,ns(vec2(z*1.7+k*5.+uT*.03,k*3.))));
      c+=a*mix(vec3(.05,.75,.5),mix(vec3(.12,.3,.95),vec3(.62,.16,.8),smoothstep(.12,.42,d)),smoothstep(.0,.2,d));}
    return c*uAur*smoothstep(.02,.16,n.y);}
  vec3 night(vec3 n){float y=max(n.y,0.);vec3 c=mix(vec3(.04,.105,.24),vec3(.012,.042,.125),smoothstep(0.,.3,y));c=mix(c,vec3(.004,.012,.05),smoothstep(.25,.85,y));
    return c+vec3(.12,.18,.34)*pow(max(0.,1.-length(n.xz-vec2(0.,-.95))*1.1),3.)*.5;}
  // things fade into the air with distance, sooner down in the mist over the ice
  vec3 air(vec3 c,vec3 p,vec3 cam,float thin){vec3 v=p-cam;float d=length(v);vec3 n=v/d;float low=exp(-max(p.y,0.)*.03);
    float f=1.-exp(-d*(.0005+.0009*low)*thin);vec3 g=mix(c,(night(vec3(n.x,.06,n.z))*1.05+uGlow*.05*exp(-length(p.xz)*.006))*uNight,f);
    if(uLake<.001)return g;
    // from the lake: its fog for what is near, and what is far is lost in its sky, until the camera has come closer
    vec3 h=mix(${v3(new THREE.Color(FOG))}*(.1+.9*uLit),lakeSky(n,${v3(MOON_DIR)},uT)*(.12+.88*uLit),smoothstep(110.,330.,d));
    return mix(g,mix(c,h,1.-exp(-d*d*9e-5)),uLake);}`;
const LOCAL = "varying vec3 lp;"; // position measured from FAR
// Photographed ice, rock and snow (scripts/world3d/pack-ice.sh): red is the brightness, green and blue which way the surface leans.
const SURFACE = "uniform sampler2D tIce,tRock,tSnow;";
function surfaces(scene: THREE.Scene) {
  const all = ["ice", "rock", "snow"].map((n) => { const t = new THREE.TextureLoader().load(`/world3d/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; });
  // handed to the graphics card as soon as they have come, not at their first showing in the middle of the flight
  const ready = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial()); ready.frustumCulled = false; const wait = new Set(all);
  ready.onBeforeRender = (renderer) => { for (const t of wait) if (t.image?.complete) { renderer.initTexture(t); wait.delete(t); } if (!wait.size) ready.onBeforeRender = () => {}; };
  scene.add(ready);
  return { ...U, tIce: { value: all[0] }, tRock: { value: all[1] }, tSnow: { value: all[2] } };
}

export function createValley(scene: THREE.Scene) {
  const root = new THREE.Group(); root.position.copy(FAR); root.visible = false; scene.add(root);
  const put = <M extends THREE.Material>(g: THREE.BufferGeometry, m: M) => { const o = new THREE.Mesh(g, m); root.add(o); return o; };

  const skin = surfaces(scene);

  // ---- the sky, with curtains of northern lights ----
  const dome = put(new THREE.SphereGeometry(2200, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 d;${GLSL}float h3(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
      void main(){vec3 n=normalize(d);vec3 c=night(n)+aurora(n);
        for(int i=0;i<2;i++){vec3 q=n*(i==0?150.:260.),id=floor(q),f=fract(q)-.5;float s=h3(id);c+=step(i==0?.991:.984,s)*smoothstep(.42,0.,length(f))*smoothstep(.04,.3,n.y)*(.55+.45*sin(uT*2.+s*900.))*(i==0?vec3(1.3,1.5,1.8):vec3(.5,.6,.8));}
        c+=vec3(.2,.26,.42)*pow(ns(n.xy*5.+n.z*3.),3.)*smoothstep(.25,.0,abs(n.y*.8-n.x*.55-.42))*.35;
        c*=uNight;
        if(uLake>.001){float b=dot(uC,n);vec3 l=normalize(uC+n*(sqrt(b*b+9e4-dot(uC,uC))-b));c=mix(c,lakeSky(l,${v3(MOON_DIR)},uT)*(.12+.88*uLit),uLake);} // the lake's sky is a ball of 300 m round the dial
        gl_FragColor=vec4(c,1.);}`,
  }));
  dome.renderOrder = -2; dome.frustumCulled = false;

  // ---- the peaks ----
  {
    const X0 = -760, X1 = 760, Z0 = -760, Z1 = 1568, S = 7.4, nx = Math.round((X1 - X0) / S), nz = Math.round((Z1 - Z0) / S), pos = new Float32Array((nx + 1) * (nz + 1) * 3), idx: number[] = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = mix(X0, X1, i / nx), z = mix(Z0, Z1, j / nz), k = (j * (nx + 1) + i) * 3; pos[k] = x; pos[k + 1] = land(x, z); pos[k + 2] = z;
      if (i && j) { const a = j * (nx + 1) + i; idx.push(a - nx - 2, a - 1, a - nx - 1, a - nx - 1, a - 1, a); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    put(g, new THREE.ShaderMaterial({
      uniforms: skin,
      vertexShader: LOCAL + "varying vec3 n;void main(){lp=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: LOCAL + SURFACE + "varying vec3 n;" + GLSL + `void main(){vec3 cam=cameraPosition-FAR;float far=length(lp-cam);
        vec3 g=normalize(n),w=pow(abs(g),vec3(4.));w/=w.x+w.y+w.z;float fine=1.-smoothstep(250.,900.,far);bool plain=cam.y<0.;
        #define ROCK(k) (texture2D(tRock,lp.zy*(k)).rgb*w.x+texture2D(tRock,lp.xz*(k)).rgb*w.y+texture2D(tRock,lp.xy*(k)).rgb*w.z)
        // broad cliffs, then the stone itself, then its grain near by
        vec3 r1=ROCK(vec2(.0052,.0046)),r2=plain?vec3(.5):ROCK(vec2(.027,.023)),r3=plain||far>260.?vec3(.5):ROCK(vec2(.15,.13));float near=1.-smoothstep(90.,260.,far);r3=mix(vec3(.5),r3,near);
        vec3 s1=plain?vec3(.5):texture2D(tSnow,lp.xz*.045).rgb,s2=plain?vec3(.5):texture2D(tSnow,lp.zx*.0085).rgb;
        vec2 lean=(r1.gb-.5)*2.4+(r2.gb-.5)*1.8*fine+(r3.gb-.5)*1.3;vec3 across=normalize(vec3(g.z,0.,-g.x)+vec3(.001,0.,0.)),down=cross(g,across);
        float grit=.42*r1.r+.36*r2.r+.22*r3.r,strata=r1.r;
        // snow lies where it is not too steep, in every crack and on every ledge
        float snow=smoothstep(-.03,.1,g.y-.5+.55*(grit-.42)+.32*lean.y*(1.-w.y));
        vec3 N=normalize(g+(across*lean.x+down*lean.y)*mix(.85,.12,snow)+vec3(s1.g-.5,0.,s1.b-.5)*snow*.7*fine+vec3(s2.g-.5,0.,s2.b-.5)*snow*.9);
        vec3 c=mix(mix(vec3(.02,.036,.08),vec3(.11,.16,.27),grit*grit*1.5+.1*(r3.r-.5)),vec3(.4,.54,.85)*(.88+.24*s1.r),snow);
        float m=max(0.,dot(N,MOON)),rim=max(0.,dot(N,normalize(vec3(.35,.35,-.87))));
        c*=vec3(.09,.15,.3)+vec3(.5,.66,.95)*m*1.05+vec3(.1,.35,.42)*rim*uAur*.55;
        // the castle's light on the walls around it
        vec3 to=vec3(0.,60.,0.)-lp;float d=length(to);c+=(.12+.5*snow)*uGlow*max(0.,dot(N,to/d)+.25)*exp(-d*.0062)*1.5;
        gl_FragColor=vec4(air(c*uNight,lp,cam,1.),1.);}`,
    }));
  }

  // ---- the gulf: a mirror of old ice ----
  const gulf = new Reflector(new THREE.PlaneGeometry(620, 800), {
    textureWidth: 960, textureHeight: 540, clipBias: 0.002, multisample: 0,
    shader: {
      name: "Gulf", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: "uniform mat4 textureMatrix;varying vec4 u;varying vec3 lp;void main(){u=textureMatrix*vec4(position,1.);lp=(modelMatrix*vec4(position,1.)).xyz-" + `vec3(${FAR.x.toFixed(1)},${FAR.y.toFixed(1)},${FAR.z.toFixed(1)})` + ";gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `uniform sampler2D tDiffuse;varying vec4 u;varying vec3 lp;${GLSL}
        void main(){vec3 cam=cameraPosition-FAR,v=normalize(cam-lp);float far=length(cam-lp),fine=exp(-far*.006);vec2 p=u.xy/u.w;
          p+=(vec2(ns(lp.xz*.7),ns(lp.xz*.7+9.))-.5)*.012*(.3+fine);
          vec3 c=vec3(0.);for(int i=0;i<7;i++)c+=texture2D(tDiffuse,p+vec2(0.,(float(i)-3.)*.0042)).rgb;c/=7.;
          float a=ns(lp.xz*vec2(.02,.035))+.5*ns(lp.xz*.11),drift=smoothstep(.82,1.12,a),fr=.35+.65*pow(1.-v.y,3.);
          float crack=smoothstep(.03,.0,abs(ns(lp.xz*.055+ns(lp.xz*.2)*.5)-.5))+.6*smoothstep(.04,.0,abs(ns(lp.xz*.021+4.+ns(lp.xz*.09)*.4)-.5));
          vec3 ice=vec3(.012,.05,.1)*uNight+c*fr;ice+=crack*vec3(.1,.22,.34)*(.25+.75*fine)*uNight;
          vec3 sn=(vec3(.09,.15,.29)+uGlow*.2*exp(-length(lp.xz)*.011))*uNight*(.8+.4*ns(lp.xz*.5)*fine);
          gl_FragColor=vec4(air(mix(ice,sn,drift*.8),lp,cam,.8),1.);}`,
    },
  });
  Object.assign((gulf.material as THREE.ShaderMaterial).uniforms, U);
  gulf.rotation.x = -Math.PI / 2; gulf.position.set(0, 0, 60); root.add(gulf);

  // ---- the castle, its crag and its bridge ----
  const { geo, coarse, lamps, points, gate } = build();
  const stone = put(geo, new THREE.ShaderMaterial({
    uniforms: skin, side: THREE.DoubleSide,
    vertexShader: "attribute vec4 fa;attribute vec2 kd;varying vec4 f;varying vec2 k;varying vec3 n;" + LOCAL + "void main(){lp=position;f=fa;k=kd;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    // f: metres across the facet from its middle (or along a longer piece), half its width there, metres up its stage, the stage's height
    // k: the kind (see build), a random number of the facet's own
    fragmentShader: "varying vec4 f;varying vec2 k;varying vec3 n;" + LOCAL + SURFACE + GLSL + `
      void main(){vec3 cam=cameraPosition-FAR,V=cam-lp;float far=length(V);V/=far;vec3 N=normalize(n);if(dot(N,V)<0.)N=-N;vec3 G=N;
        bool plain=cam.y<0.; // seen in the ice below: without the fine things
        float K=floor(k.x+.5),wall=step(K,.5),block=max(wall,step(5.5,K)*step(K,6.5)),ice=max(step(K,1.5),block),rock=step(1.5,K)*step(K,2.5),fall=step(2.5,K)*step(K,3.5),snowy=step(3.5,K)*step(K,4.5),pine=step(4.5,K)*step(K,5.5),way=step(6.5,K)*step(K,7.5),lamp=step(7.5,K);
        float up=clamp((lp.y-${BASE.toFixed(1)})/${(TIP - BASE).toFixed(1)},0.,1.),edge=f.y-abs(f.x),px=max(max(fwidth(lp.y),fwidth(f.x)),fwidth(lp.z)*.7)+.0001;
        float on=smoothstep(uY+3.,uY-5.,lp.y),run=pow(.5+.5*sin(lp.y*.085-uT*8.),7.),wave=exp(-pow((lp.y-uWave)*.075,2.));
        if(lamp>.5){gl_FragColor=vec4(air(vec3(3.4,2.1,.85)*(.6+.4*G.z*G.z)+vec3(.3),lp,cam,.8),1.);return;}
        // the way across the face and the way up it, in metres
        vec3 T=normalize(cross(vec3(0.,1.,.01),N)),B=cross(N,T);float lying=smoothstep(.6,.8,abs(N.y));
        bool piece=f.y>90.&&ice>.5&&abs(N.y)>.3;vec2 at=piece?f.xz:lying>.5?lp.xz:vec2(f.x+k.y*37.,lp.y);if(piece)lying=0.;else if(lying>.5){T=vec3(1.,0.,0.);B=vec3(0.,0.,-1.);}
        // courses of cut ice: each block its own piece, its edges worn round
        float row=floor(at.y/1.6),bx=at.x/3.2+.5*mod(row,2.)+.17*hs(vec2(row,3.)),col=floor(bx);vec2 q=vec2((fract(bx)-.5)*3.2,(fract(at.y/1.6)-.5)*1.6),to=vec2(1.6,.8)-abs(q);
        float see=block*(1.-lying)*(1.-smoothstep(.12,.5,px))*(plain?0.:1.),own=mix(.35+.5*k.y,.3+.55*hs(vec2(col,row)+floor(k.y*50.)),see),joint=see*(1.-smoothstep(.02,.07+px,min(to.x,to.y)));
        // light bends inside: the pattern deep in the ice slides against the surface as the camera moves
        vec3 s1=vec3(.45,.5,.5);float deep=.42,nv0=max(0.,dot(N,V));
        if(!plain){vec2 a=at*(ice>.5?.115:.16)+own*see*vec2(3.7,1.9);
          if(rock>.5)s1=texture2D(tRock,vec2(at.x,lp.y*.8)*.085).rgb;else if(snowy+way+pine>.5)s1=texture2D(tSnow,lp.xz*.11+lp.y*.05).rgb;else{s1=texture2D(tIce,a*vec2(1.,fall>.5?.25:1.)).rgb;deep=texture2D(tIce,a.yx*.63+.37-vec2(dot(V,B),dot(V,T))*.11/max(.3,nv0)).r;}
          vec2 h=(s1.gb*2.-1.)*(rock>.5?1.5:snowy+way>.5?.9:.5);
          // every edge is worn round
          float w=min(.42,f.y*.3);if(f.y<90.)h.x+=sign(f.x)*smoothstep(w,0.,edge)*.75*(1.-snowy)*(1.-way);
          h+=see*(sign(q)*smoothstep(vec2(.2),vec2(.0),to)*.55+(vec2(hs(vec2(col,row)+4.),hs(vec2(col,row)+8.))-.5)*.16);
          N=normalize(N+T*h.x+B*h.y);}
        float nv=max(0.,dot(N,V)),fr=.05+.95*pow(clamp(1.-nv,0.,1.),3.6),m=max(0.,dot(N,MOON)),shy=max(0.,dot(G,MOON)),sp=pow(max(0.,dot(reflect(-MOON,N),V)),70.);
        vec3 R=reflect(-V,N);vec3 sky=night(R)*1.5+(plain?vec3(0.):aurora(R)*.8);
        float under=f.w>2.&&f.w<59.?mix(.45,1.,smoothstep(0.,1.6,f.w-f.z)):1.; // in the shade of the cornice
        // ---- ice
        float frost=smoothstep(.5,.95,s1.r),clear=mix(deep,.35,snowy);
        vec3 c=mix(vec3(.012,.045,.115),vec3(.085,.235,.39),clear)*(.55+.6*own);
        c+=frost*vec3(.09,.15,.22)*(.35+1.1*m);c+=vec3(.12,.21,.34)*m*(.35+.75*s1.r);c+=sky*fr*1.15+sp*vec3(1.3,1.5,1.8)*(.4+.6*own);
        c*=1.-.45*joint;c+=joint*vec3(.05,.085,.13)*(.4+m);c*=uNight*under;
        vec3 tint=mix(uA,uB,smoothstep(.04,.8,up+.1*sin(lp.x*.09)));
        vec3 many=.5+.5*cos(6.283*(vec3(0.,.33,.62)+lp.y*.011+lp.x*.008-uT*.13));tint=mix(tint,vec3(.7,.95,1.35),.5*smoothstep(.45,.9,deep)*(1.-uMap));tint=mix(tint,many*many*vec3(1.7,.95,1.9)+.12,uMap*.7);
        // the light inside: strong low in each stage, at thin edges and in the clear pieces, held back by joints and frost
        float foot=exp(-max(f.z,0.)*.2)*step(f.w,30.)*smoothstep(3.,9.,f.w),thin=(f.y<90.?smoothstep(.55,.0,edge)*.55:0.)+pow(clamp(1.-nv0,0.,1.),2.)*.4;
        float inner=(.12+.6*foot+.42*deep+thin*.5)*(.6+.7*own)*(1.-.6*joint)*(.22+1.15*shy+.3*fr);if(f.w>39.)inner*=.8;inner*=mix(1.,.42,smoothstep(38.,70.,lp.z));
        c=mix(c,c*vec3(.72,.7,.88),ice*on*.6);c+=ice*tint*tint*inner*on*uK*.62*under;
        c+=ice*(mix(uA,uB,.4)+.25)*(uRun*run*1.3)*(.2+.9*deep*own+foot);
        c+=(ice+.35*fall)*vec3(2.1,1.35,.55)*wave*(.25+.9*deep);
        // windows: hundreds of small ones, set deep in the wall, so that it reads as huge
        if(wall>.5){vec2 cell=vec2(1.75,4.1),o=vec2(k.y>.5?.5:0.,0.),qw=vec2(f.x/cell.x+o.x,f.z/cell.y),id=floor(qw),g=(fract(qw)-.5)*cell;float r=hs(id+k.y*91.),aa=px*.7;
          if(r>.36&&f.y-abs((id.x+.5-o.x)*cell.x)>.62&&(id.y+1.)*cell.y<f.w-1.2&&f.z>.6){
            #define ARCH(p) max(abs((p).x)-.33,max(abs((p).x)*1.5+(p).y-1.35,-(p).y-1.15))
            float fine=1.-smoothstep(.12,.4,px);vec2 back=g+vec2(dot(V,T),dot(V,B))/max(.25,nv0)*-.32*fine;float a=ARCH(g),b=ARCH(back);
            float hole=smoothstep(aa,-aa,a),pane=hole*smoothstep(aa,-aa,b),ring=smoothstep(.2+aa,.2-aa,a)-hole;
            float bars=max(smoothstep(.045+aa,.045-aa*.5,abs(back.x)),smoothstep(.04+aa,.04-aa*.5,abs(fract(back.y*1.6)-.5)/1.6))*fine;
            float fl=.88+.12*sin(uT*(1.+r*2.)+r*40.);vec3 wc=mix(vec3(2.5,1.4,.52),vec3(1.9,1.65,1.45),step(.86,r))*fl*(.75+.5*smoothstep(-1.1,.6,-back.y));
            float shine=on*uK*(1.+uRun*(1.8*run-.5))+1.6*wave;
            c=mix(c,c*1.25+vec3(.07,.11,.17)*(.3+m)*uNight+wc*shine*.07,ring);
            c=mix(c,vec3(.012,.03,.07)*uNight+wc*shine*.2,hole);c=mix(c,vec3(.02,.05,.1)*uNight+wc*shine*(1.-.75*bars),pane);
            c+=wc*shine*.05*exp(-max(0.,a)*2.2)*(1.-hole);}}
        // ---- the crag, the falls, the snow, the road, the pines
        float lit=(.3+.7*exp(-max(0.,${BASE.toFixed(1)}-lp.y)*.055));vec3 gl=uGlow*lit;
        vec3 rk=mix(vec3(.02,.038,.08),vec3(.16,.24,.38),s1.r)*(.45+1.9*m)*(.6+.7*k.y)+sky*fr*.18;
        vec3 fc=mix(vec3(.03,.085,.17),vec3(.17,.32,.46),deep)*(.4+1.3*m)+sky*fr*.7+sp*vec3(.9,1.1,1.3)+frost*vec3(.08,.13,.18);
        vec3 sn=vec3(.36,.5,.8)*(.17+.95*m)*(.86+.28*s1.r)+sp*.15;
        // paving under trodden snow
        vec2 pv=vec2(f.x/1.5+.5*mod(floor(lp.x*.8),2.),lp.x*.8),pe=(.5-abs(fract(pv)-.5))*vec2(1.5,1.25);float stone=smoothstep(.62,.3,s1.r)*.6*(1.-smoothstep(.1,.5,px));
        vec3 rd=mix(sn,mix(vec3(.05,.1,.19),vec3(.1,.18,.3),hs(floor(pv)))*(.4+1.2*m)*(.5+.5*smoothstep(.02,.12,min(pe.x,pe.y))),stone);
        vec3 pn=vec3(.012,.035,.05)+vec3(.15,.22,.36)*smoothstep(.42,.6,s1.r)*(.2+m);
        c=mix(c,rk*vec3(.8,.95,1.2)*uNight+gl*.1*(.4+s1.r)*exp(-length(lp.xz)*.006),rock);c=mix(c,fc*uNight+gl*(.08+.3*deep*deep),fall);c=mix(c,rd*uNight+gl*.1*exp(-length(lp.xz)*.006),way);
        // snow settles on whatever lies flat, in the corners at each stage's foot, and on the windward side of the spires
        float bed=smoothstep(.45,.8,G.y+(s1.r-.5)*.5),drift=ice*(1.-wall*.3)*smoothstep(.55,.0,f.z-.9*s1.r)*step(f.w,30.)*step(2.,f.w),blown=step(.5,K)*step(K,1.5)*smoothstep(.55,1.05,s1.r*.7+.55*dot(G,vec3(-.7,.4,.55)))*.4;
        float dust=(rock*smoothstep(.2,.5,N.y+(s1.r-.5)*.5)+see*.7*smoothstep(.3,.6,N.y))*(1.-smoothstep(.2,.8,px));
        float cover=max(max(max(snowy,dust),bed*(1.-pine)*(1.-way)),max(drift,blown)*(plain?0.:1.));
        c=mix(c,sn*uNight*mix(1.,under,ice)+gl*.13*exp(-length(lp.xz)*.006)+ice*tint*tint*on*uK*.07,cover);c=mix(c,pn*uNight+gl*.02,pine);
        gl_FragColor=vec4(air(min(max(c,0.),vec3(7.)),lp,cam,.8),1.);}`,
  }));

  stone.onBeforeRender = (_r, _s, cam) => geo.setDrawRange(0, cam.matrixWorld.elements[13] < FAR.y ? coarse : Infinity); // from under the ice: the reflection

  // the great doorway and the window over it, with light pouring out through carved tracery
  const door = put(gate, new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: LOCAL + "varying vec2 q;void main(){lp=position;q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: LOCAL + "varying vec2 q;" + GLSL + `void main(){float on=smoothstep(uY+3.,uY-5.,lp.y),px=fwidth(lp.x)+fwidth(lp.y)*.5,top=step(0.,q.y);
      vec2 p=vec2(q.x*mix(3.2,3.6,top),(q.y+1.-top)*mix(12.5,15.4,top));
      #define BAR(d,w) smoothstep((w)+px,(w)-px*.4,abs(d))
      float r=length(p-vec2(0.,10.2)),an=atan(p.x,p.y-10.2),x3=abs(abs(p.x)-1.2),side=abs(p.x)>1.2?abs(p.x)-2.4:p.x,b; // three lights under a rose, or two leaves of a door
      float head=length(vec2(abs(side)+1.1,max(0.,p.y-6.6)))-2.1;
      float win=max(max(p.y<7.9?BAR(x3,.13):0.,p.y>6.6&&p.y<8.6?BAR(head,.1):0.),max(BAR(r-2.05,.17),r<2.05?max(BAR(r-.62,.1),max(BAR(sin(an*4.)*r*.25,.06)*step(.62,r),BAR(length(vec2(abs(mod(an+.3927,.7854)-.3927)*1.45,r-1.4))-.38,.05))):0.));win=max(win,p.y<6.6?BAR(abs(fract(p.y/1.65)-.5)*1.65-.0,.05):0.);
      float dr=max(BAR(p.x,.1),max(BAR(abs(fract(p.y/2.1)-.5)*2.1,.07)*step(p.y,8.4),max(BAR(p.y-8.4,.14),p.y>8.4?BAR(sin(atan(p.x,p.y-8.4)*5.)*length(p-vec2(0.,8.4))*.2,.06):BAR(abs(abs(p.x)-1.6),.06))));
      b=mix(dr,win,top);vec3 c=mix(vec3(3.,1.9,.85),vec3(2.5,1.35,1.4),smoothstep(0.,1.,q.y));vec3 pane=.72+.4*cos(6.283*(vec3(0.,.33,.6)+hs(floor(vec2(p.x*.83+.5,p.y/1.65))+floor(an*1.27)*step(r,2.05)))*.5);
      c*=mix(vec3(1.),pane,.55*top*smoothstep(8.6,7.6,p.y))*(1.-.88*b)*(1.05-.4*q.x*q.x);
      gl_FragColor=vec4(air(mix(vec3(.02,.05,.11)*uNight,c*(.35+.65*uK)*(1.+.5*uMap),on),lp,cameraPosition-FAR,.8),1.);}`,
  }));
  door.renderOrder = 1;

  // ---- banks of mist: pictures of cloud that face the camera ----
  const puffs: number[][] = [];
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 66 + 95 * hash(i); puffs.push([Math.cos(a) * r, 3 + 9 * hash(i + 0.3), Math.sin(a) * r * 0.9 + 12, 44 + 50 * hash(i + 0.6), 0.34]); } // round the crag's foot
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, z = -330 + 720 * hash(i + 0.1); puffs.push([s * (185 + 60 * hash(i + 0.7)), 26 + 70 * hash(i + 0.4), z, 90 + 90 * hash(i + 0.8), 0.24]); } // along the walls
  for (let i = 0; i < 12; i++) puffs.push([(hash(i) - 0.5) * 560, 20 + 60 * hash(i + 0.5), -330 - 60 * hash(i + 0.2), 190, 0.34]); // behind the castle
  for (let i = 0; i < 20; i++) { const z = 455 + 190 * hash(i + 0.9); puffs.push([passX(z) + (hash(i + 0.35) - 0.5) * 84, 8 + 60 * hash(i + 0.15), z, 60 + 50 * hash(i + 0.55), 0.62]); } // the last bank, before it comes out over the gulf
  for (let i = 0; i < 26; i++) { const z = 700 + 700 * hash(i + 0.95); puffs.push([passX(z) + (hash(i + 0.25) - 0.5) * 100, 4 + 90 * hash(i + 0.45), z, 34 + 46 * hash(i + 0.65), 0.3]); } // in the pass
  for (let i = 0; i < 30; i++) { const z = 1290 + 170 * hash(i + 0.05); puffs.push([passX(z) + (hash(i + 0.85) - 0.5) * 190, saddle(z) + 6 + 46 * hash(i + 0.65), z, 40 + 44 * hash(i + 0.35), 0.5]); } // hanging over the saddle
  puffs.sort((a, b) => a[2] - b[2]);
  const pg = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1) as unknown as THREE.InstancedBufferGeometry);
  pg.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(puffs.flatMap((p) => p.slice(0, 4))), 4)); pg.setAttribute("a", new THREE.InstancedBufferAttribute(new Float32Array(puffs.map((p) => p[4])), 1)); pg.instanceCount = puffs.length;
  const mist = put(pg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: U,
    vertexShader: "attribute vec4 at;attribute float a;varying vec2 q;varying float k,id;" + LOCAL + "uniform float uT,uLake;void main(){q=position.xy*2.;id=at.x*.37+at.z*.11;vec4 m=modelViewMatrix*vec4(at.xyz+vec3(sin(uT*.05+at.z)*5.,0.,0.),1.);m.xy+=position.xy*at.w*vec2(1.7,.8);lp=at.xyz+vec3(0.,position.y*at.w*.8,0.);k=a*smoothstep(8.,70.,-m.z)*(1.-.75*uLake);gl_Position=projectionMatrix*m;}",
    fragmentShader: "varying vec2 q;varying float k,id;" + LOCAL + GLSL + `void main(){float r=length(q);if(r>1.)discard;vec2 p=q*1.6+id+vec2(uT*.02,0.);float n=.6*ns(p*1.5)+.3*ns(p*3.4)+.15*ns(p*7.);
      float a=smoothstep(1.,.15,r+.55*(.55-n))*k;vec3 c=mix(vec3(.035,.07,.16),vec3(.11,.19,.36),smoothstep(.3,.85,n+.25*q.y))*uNight+uGlow*(.05+.1*n)*exp(-length(lp-vec3(0.,40.,0.))*.0085)*1.6;gl_FragColor=vec4(c,a);}`,
  }));
  mist.frustumCulled = false; mist.renderOrder = 2;

  // ---- light: out of the doorway, and the beam up to the sky ----
  const glowMat = (frag: string) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...U, a: { value: 0 } },
    vertexShader: "varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "uniform float a;varying vec2 q;" + GLSL + frag,
  });
  const beam = put(new THREE.PlaneGeometry(90, 900), glowMat("void main(){float x=abs(q.x*2.-1.),y=q.y;float core=exp(-x*x*150.),soft=exp(-x*x*13.);float s=.8+.2*sin(y*50.-uT*9.)+.25*ns(vec2(q.x*30.,y*14.-uT*2.));vec3 c=mix(vec3(1.6,1.05,.5),vec3(1.1,.55,1.5),smoothstep(0.,.5,y));gl_FragColor=vec4(c*(core*1.4+soft*.32)*s*a*smoothstep(1.,.25,y)*smoothstep(0.,.13,y),1.);}"));
  beam.position.set(0, BASE + 480, -5); beam.renderOrder = 3; beam.frustumCulled = false;

  // ---- speed: streaks of snow past the camera, and the cloud it flies through (both in the world, not in the gulf) ----
  const N = 520, sp = new Float32Array(N * 4 * 3), sc = new Float32Array(N * 4 * 2), si: number[] = [];
  for (let i = 0; i < N; i++) { for (let c = 0; c < 4; c++) { sp.set([hash(i), hash(i + 0.31), hash(i + 0.67)], (i * 4 + c) * 3); sc.set([c % 2 ? 1 : -1, c > 1 ? 1 : 0], (i * 4 + c) * 2); } si.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3)); sg.setAttribute("c", new THREE.BufferAttribute(sc, 2)); sg.setIndex(si);
  const streaks = new THREE.Mesh(sg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { v: { value: new THREE.Vector3() }, a: { value: 0 }, box: { value: 60 } },
    vertexShader: `attribute vec2 c;uniform vec3 v;uniform float box;varying vec2 q;varying float f;
      void main(){vec3 p=mod(position*box-cameraPosition,box)-box*.5+cameraPosition;q=c;vec3 e=p-v*c.y;
        vec4 A=viewMatrix*vec4(p,1.),B=viewMatrix*vec4(e,1.),m=c.y>.5?B:A;vec3 dir=B.xyz-A.xyz;vec3 side=normalize(cross(dir+vec3(0.,0.,.0001),m.xyz));
        m.xyz+=side*c.x*(.012+.0011*-m.z);f=smoothstep(1.,6.,-A.z)*smoothstep(box*.5,box*.25,length(p-cameraPosition));gl_Position=projectionMatrix*m;}`,
    fragmentShader: "uniform float a;varying vec2 q;varying float f;void main(){gl_FragColor=vec4(vec3(.7,.95,1.4)*a*f*(1.-q.y)*(1.-q.x*q.x),1.);}",
  }));
  streaks.frustumCulled = false; streaks.visible = false; streaks.renderOrder = 4; scene.add(streaks);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, uniforms: { a: { value: 0 }, z: { value: 0 }, k: { value: 1 }, r: { value: 1.78 } },
    vertexShader: "varying vec2 q;void main(){q=position.xy;gl_Position=vec4(position.xy,0.,1.);}",
    // rushing cloud: rings of noise that grow outwards from where the camera is heading
    fragmentShader: `uniform float a,z,k,r;varying vec2 q;float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 p=q*vec2(r,1.);float n=0.,w=0.;for(int i=0;i<4;i++){float f=fract(z+float(i)*.25),s=exp(-f*2.6)*5.,g=sin(f*3.1416);vec2 u=p*s+float(i)*7.3;n+=g*(.6*ns(u)+.3*ns(u*2.3)+.18*ns(u*5.));w+=g;}n/=w;
        float d=length(p);float o=clamp(a*2.1-1.05+n*1.15*step(.001,a)+(a-.5)*.35*(1.-d),0.,1.)*smoothstep(0.,.12,a);
        gl_FragColor=vec4(mix(vec3(.16,.28,.52),vec3(.62,.8,1.12),smoothstep(.25,.8,n))*k,o);}`,
  }));
  veil.frustumCulled = false; veil.visible = false; veil.renderOrder = 9; scene.add(veil);

  // ---- the forest goes on: over the saddle and thinly down the pass, as the pictures the lake's far pines are ----
  {
    const pictures = (scene.userData.pines ?? []) as THREE.Texture[], quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), at: number[][] = [];
    for (let i = 0; i < 26000 && at.length < 1500; i++) {
      const z = 1566 - 640 * hash(i + 0.21) ** 1.7, x = passX(z) * (1 - ss(1400, 1500, z)) + (hash(i + 0.77) - 0.5) * (z > 1400 ? 290 : 170), d = inland(x, z);
      if (d > 42 || (z < 1400 && Math.abs(x - passX(z)) < 27) || (z < 1330 && hash(i + 0.5) < 0.6) || (z < 1494 && Math.hypot(land(x + 3, z) - land(x - 3, z), land(x, z + 3) - land(x, z - 3)) > 7) || at.some((p) => Math.abs(p[2] - z) < 3.4 && Math.abs(p[0] - x) < 3.4)) continue;
      at.push([x, z > 1494 ? groundY(x, z + FAR.z) : land(x, z), z, 6.2 + 4.5 * hash(i + 0.33)]);
    }
    pictures.forEach((map, v) => {
      const list = at.filter((_, i) => i % 3 === v), g = new THREE.InstancedBufferGeometry().copy(quad as unknown as THREE.InstancedBufferGeometry); g.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), 4)); g.instanceCount = list.length;
      const m = put(g, new THREE.ShaderMaterial({
        uniforms: { ...U, map: { value: map } }, alphaToCoverage: true, side: THREE.DoubleSide,
        vertexShader: "attribute vec4 at;varying vec2 u;" + LOCAL + `void main(){vec3 to=cameraPosition-${v3(FAR)}-at.xyz;to.y=0.;to=normalize(to);lp=at.xyz+vec3(to.z,0.,-to.x)*position.x*at.w*.6667*(fract(at.w*7.)>.5?1.:-1.)+vec3(0.,position.y*at.w-.3,0.);u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(lp,1.);}`,
        fragmentShader: "uniform sampler2D map;varying vec2 u;" + LOCAL + GLSL + "void main(){vec4 c=texture2D(map,u);float a=clamp((c.a-.4)/max(fwidth(c.a),.0001)+.5,0.,1.);if(a<.02)discard;gl_FragColor=vec4(air(c.rgb*mix(.62*uNight,1.25*(.1+.9*uLit),uLake),lp,cameraPosition-FAR,1.),a);}",
      }));
      m.frustumCulled = false;
    });
  }

  return { root, dome, lamps, points, beam, streaks, veil, gulf };
}
export type Valley = ReturnType<typeof createValley>;

// ---- the road: through the pass on its right-hand side, out between two pylons, and over the gulf to the gate ----
export const ROAD_FROM = 1480; // where it begins, towards the lake; it follows the ground from there
const MOUTH = 440; // here it leaves the rock and becomes the bridge
const DECK: [number, number, number][] = [[41, 0, BASE + 0.6], [62, 5, BASE - 0.4], [100, 17, 31], [150, 26, 26.4], [205, 29.5, 21.6], [262, 28, 17.6], [330, 22, 14], [400, 17, 11.6], [MOUTH, 15, 10.6], [500, 13, 9.8]]; // z, x, y
const grade: number[] = []; // the ground beside the pass's line, smoothed, every 10 m from z = 460
const ground = (i: number) => (grade[i] ??= Math.max(...[-6, -2, 2, 6].flatMap((dx) => [0, 5].map((dz) => land(passX(460 + i * 10 + dz) + 14 + dx, 460 + i * 10 + dz)))));
const level = (z: number) => { const f = Math.max(0, (z - 460) / 10), i = Math.floor(f); let s = 0, w = 0; for (let k = -4; k <= 5; k++) { const a = 1 - Math.abs(i + k - f) / 6; if (a > 0) { s += a * ground(Math.max(0, i + k)); w += a; } } return s / w + 1.1; };
const deck = (z: number, j: 1 | 2) => { // smooth through DECK
  let i = 0; while (i < DECK.length - 2 && DECK[i + 1][0] < z) i++;
  const v = (n: number) => { const p = DECK[Math.max(0, n - 1)], q = DECK[Math.min(DECK.length - 1, n + 1)]; return (q[j] - p[j]) / (q[0] - p[0]); }, a = DECK[i], b = DECK[i + 1], h = b[0] - a[0], u = clamp((z - a[0]) / h), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * h * v(i) + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * h * v(i + 1);
};
// the middle of the road at z (41, the gate – ROAD_FROM)
export function road(z: number): [number, number, number] { const k = ss(MOUTH, 500, z); return [mix(deck(z, 1), passX(z) + 14, k), k > 0 ? mix(deck(z, 2), level(z), k) : deck(z, 2), z]; }

// ---- the castle's shape ----
// kinds: 0 a wall of ice blocks with windows, 1 clear carved ice, 2 rock, 3 a frozen fall, 4 snow, 5 a pine, 6 blocks without windows, 7 the road, 8 a lamp
function build() {
  const P: number[] = [], NN: number[] = [], F: number[] = [], KD: number[] = [], lamps: number[][] = [], points: number[][] = [];
  let id = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), n = new THREE.Vector3();
  // a facet: two lower corners, two upper ones (metres), how far up its stage it begins and ends; normals if it is part of
  // something round; along: its place along a longer piece, so that the courses run on
  const face = (a: number[], b: number[], c: number[], d: number[], kind: number, y0: number, y1: number, tall: number, rnd = hash(id++), normals?: number[][], along?: [number, number]) => {
    A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); B.set((c[0] + d[0]) / 2 - a[0], (c[1] + d[1]) / 2 - a[1], (c[2] + d[2]) / 2 - a[2]); n.crossVectors(A, B).normalize();
    const w0 = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2, w1 = Math.hypot(d[0] - c[0], d[1] - c[1], d[2] - c[2]) / 2;
    for (const [p, s, w, y, q] of [[a, -1, w0, y0, 0], [b, 1, w0, y0, 1], [d, 1, w1, y1, 3], [a, -1, w0, y0, 0], [d, 1, w1, y1, 3], [c, -1, w1, y1, 2]] as [number[], number, number, number, number][]) {
      const m = normals?.[q]; P.push(p[0], p[1], p[2]); NN.push(m ? m[0] : n.x, m ? m[1] : n.y, m ? m[2] : n.z);
      if (along) F.push(along[s < 0 ? 0 : 1], 99, y, tall); else F.push(s * w, w, y, tall); KD.push(kind, rnd);
    }
  };
  // a many-sided block that may narrow: its corners at the foot and at the top; soft: round instead of faceted
  type More = { cap?: number; y0?: number; tall?: number; sx?: number; dx?: number; dz?: number; soft?: boolean; rough?: number };
  const prism = (x: number, z: number, y: number, h: number, r0: number, r1: number, sides: number, rot: number, kind: number, o: More = {}) => {
    const { y0 = 0, tall = h, sx = 1, dx = 0, dz = 0, rough = 0 } = o, seed = rough ? hash(x * 3.1 + z * 7.7) * 99 : 0, bump = (i: number) => (rough ? 1 + rough * (hash(seed + (i % sides)) - 0.5) : 1);
    const at = (i: number, r: number, yy: number, k: number) => { const a = rot + ((i + (rough ? 0.5 * rough * (hash(seed + (i % sides) + 0.5) - 0.5) : 0)) / sides) * Math.PI * 2, q = r * bump(i); return [x + dx * k + Math.sin(a) * q * sx, yy, z + dz * k + Math.cos(a) * q]; };
    const out = (i: number) => { const a = rot + (i / sides) * Math.PI * 2, s = (r0 - r1) / Math.max(0.01, h), l = Math.hypot(1, s); return [Math.sin(a) / l, s / l, Math.cos(a) / l]; };
    for (let i = 0; i < sides; i++) face(at(i, r0, y, 0), at(i + 1, r0, y, 0), at(i, r1, y + h, 1), at(i + 1, r1, y + h, 1), kind, y0, y0 + h, tall, undefined, o.soft ? [out(i), out(i + 1), out(i), out(i + 1)] : undefined);
    if (o.cap !== undefined) for (let i = 0; i < sides; i++) face(at(i, r1, y + h, 1), at(i + 1, r1, y + h, 1), [x + dx, y + h + r1 * 0.16, z + dz], [x + dx, y + h + r1 * 0.16, z + dz], o.cap, 0, 1, 1);
  };
  // rings one over the other: [height above y, radius]
  const turn = (x: number, z: number, y: number, rings: number[][], sides: number, rot: number, kind: number, soft = false, tall?: number) => { const top = rings[rings.length - 1][0]; for (let i = 1; i < rings.length; i++) { const [h0, r0] = rings[i - 1], [h1, r1] = rings[i]; prism(x, z, y + h0, h1 - h0, r0, r1, sides, rot, kind, { y0: h0, tall: tall ?? top, soft }); } };
  // a crystal: slender, drawn in like a candle flame; the large ones have a flared foot, ribs and a finial
  const spike = (x: number, z: number, y: number, h: number, r: number, sides: number, rot: number, kind = 1) => {
    if (h < 6.5) { turn(x, z, y, [[0, r * 0.8], [h * 0.16, r], [h * 0.42, r * 0.5], [h, 0.015]], sides, rot, kind, false, 40); return; }
    const m = Math.max(sides, r > 2 ? 14 : 9), rings: number[][] = [[0, r * 1.16], [h * 0.018, r * 1.16], [h * 0.03, r * 1.02]];
    for (let i = 1; i <= 8; i++) { const t = i / 8; rings.push([h * mix(0.03, 1, t), Math.max(0.02, r * (0.74 * (1 - t) + 0.28 * (1 - t) ** 3.2))]); }
    turn(x, z, y, rings, m, rot, kind, true, 50);
    if (r > 1.1) for (const [f, k] of [[0.2, 1], [0.44, 0.72], [0.66, 0.5]]) { const q = r * (0.74 * (1 - f) + 0.28 * (1 - f) ** 3.2) + 0.03, w = Math.min(0.34, r * 0.12) * (0.5 + k); turn(x, z, y + h * f, [[-w, q], [-w * 0.3, q + w * 0.8], [w * 0.3, q + w * 0.8], [w, q * 0.99]], m, rot, 1); }
    if (r > 0.9) turn(x, z, y + h * 0.985, [[-0.4, 0.04], [-0.1, 0.2 + r * 0.03], [0.15, 0.2 + r * 0.03], [1.9 + r * 0.3, 0.012]], 6, rot, 1);
  };
  // a tower: stages set back one over the other, each with a moulded cornice under snow and a crown of small crystals, then a long spire
  const tower = (x: number, z: number, y: number, r: number, h: number, tip: number, stages: number, sides = r > 5.5 ? 10 : 8, rot = hash(id) * 1.1) => {
    let yy = y, rr = r; const total = Array.from({ length: stages }, (_, k) => 1 - k * 0.17).reduce((a, b) => a + b), e = Math.min(1, r * 0.17);
    for (let k = 0; k < stages; k++) {
      const hh = (h * (1 - k * 0.17)) / total, top = rr * 0.92, lip = rr * 1.1, st = { tall: hh };
      turn(x, z, yy, [[0, rr * 1.1], [e * 0.8, rr * 1.1], [e * 1.3, rr * 1.01]], sides, rot, 6); // foot
      prism(x, z, yy, hh, rr, top, sides, rot, 0, st);
      if (hh > 9) for (const f of [0.36, 0.7]) { const q = mix(rr, top, f), w = e * 0.3; turn(x, z, yy + hh * f, [[-w, q], [-w * 0.2, q + w], [w * 0.6, q + w], [w * 1.2, q]], sides, rot, 1); } // string courses
      turn(x, z, yy + hh, [[-e * 1.5, top * 0.995], [-e * 0.7, top * 1.035], [-e * 0.6, top * 1.06], [0, lip * 0.985], [e * 0.1, lip], [e * 0.8, lip]], sides, rot, 1);
      turn(x, z, yy + hh + e * 0.8, [[0, lip * 1.01], [e * 0.3, lip * 1.0], [e * 0.5, lip * 0.9], [e * 0.62, rr * 0.6]], sides, rot, 4, true); // snow lying on it
      if (r > 3) for (let i = 0; i < sides * 3; i++) { if (hash(id + i * 0.7) < 0.25) continue; const a = rot + ((i + 0.5) / (sides * 3)) * Math.PI * 2, l = e * (0.7 + 2.4 * hash(id + i) ** 2), q = lip * (i % 3 === 1 ? 0.94 : 0.965); prism(x + Math.sin(a) * q, z + Math.cos(a) * q, yy + hh - l + e * 0.1, l, 0.01, 0.1 + 0.05 * r * 0.3, 4, a, 3); } // icicles
      for (let i = 0; i < sides; i++) {
        const a = rot + (i / sides) * Math.PI * 2, m = rot + ((i + 0.5) / sides) * Math.PI * 2, tall = Math.min(hh * 0.55, r * 1.9) * (0.8 + 0.4 * hash(id));
        spike(x + Math.sin(a) * lip * 0.95, z + Math.cos(a) * lip * 0.95, yy + hh + e * 0.7, tall, r * 0.105, 5, a); if (i % 2 === 0) points.push([x + Math.sin(a) * lip, yy + hh + r * 0.2, z + Math.cos(a) * lip]);
        if (r > 3.4) spike(x + Math.sin(m) * lip * 0.86, z + Math.cos(m) * lip * 0.86, yy + hh + e * 0.7, tall * 0.5, r * 0.07, 4, m);
        // buttresses at the corners, stepped, each step under its own snow
        if (r > 3) {
          const s = Math.sin(a), c = Math.cos(a), w = r * 0.062, q = (rad: number, yq: number, side: number) => [x + s * rad + c * w * side, yq, z + c * rad - s * w * side];
          let y1 = yy, out = rr * (k ? 1.13 : 1.27); const inn = top * 0.93;
          for (const f of [0.42, 0.78]) {
            const y2 = yy + hh * f, o2 = mix(rr, out, 0.93), nxt = mix(rr, out, 0.42), y3 = y2 + (out - nxt) * 1.1;
            face(q(out, y1, -1), q(out, y1, 1), q(o2, y2, -1), q(o2, y2, 1), 6, y1 - yy, y2 - yy, hh); face(q(o2, y2, -1), q(o2, y2, 1), q(nxt, y3, -1), q(nxt, y3, 1), 4, 0, 1, 1);
            face(q(inn, y1, -1), q(out, y1, -1), q(inn, y3, -1), q(o2, y2, -1), 6, y1 - yy, y2 - yy, hh); face(q(out, y1, 1), q(inn, y1, 1), q(o2, y2, 1), q(inn, y3, 1), 6, y1 - yy, y2 - yy, hh); y1 = y2; out = nxt;
          }
        }
      }
      yy += hh + e * 1.1; rr = rr * 0.79;
    }
    spike(x, z, yy, tip, rr * 0.98, sides, rot); points.push([x, yy + tip, z, 1]);
    if (rr > 1.6) for (let i = 0; i < 6; i++) { const a = rot + (i / 6) * Math.PI * 2; spike(x + Math.sin(a) * rr * 1.02, z + Math.cos(a) * rr * 1.02, yy, tip * 0.24, rr * 0.17, 5, a); } // small crystals at the spire's foot
    for (let i = 1; i < 7; i++) for (let s = 0; s < 6; s += 2) { const a = rot + (s / 6) * Math.PI * 2, f = i / 7, rad = rr * (0.74 * (1 - f) + 0.28 * (1 - f) ** 3.2) + 0.1; points.push([x + Math.sin(a) * rad, yy + tip * f, z + Math.cos(a) * rad]); }
    return yy + tip;
  };
  const Y = BASE;
  // the keep, and the crystals that grow out of its shoulders
  const keepTop = Y + 68; tower(0, -5, Y, 11.5, 64, TIP - keepTop - 5, 4, 12, Math.PI / 12);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.42, r = 10.6; tower(Math.sin(a) * r, -5 + Math.cos(a) * r, Y + 14 + 9 * hash(i + 3), 2.7, 26 + 9 * hash(i + 8), 17 + 6 * hash(i), 2); }
  // the great towers round it: no two alike, the left one higher
  tower(-21, -9, Y - 2, 6.8, 50, 33, 3); tower(20.5, -6, Y - 2, 6, 38, 29, 3); tower(-9, -24, Y - 2, 5.4, 58, 30, 3); tower(12, -24, Y - 2, 5, 48, 28, 3);
  tower(-15.5, 13, Y - 1, 3.9, 30, 21, 3); tower(16, 14, Y - 1, 3.7, 25, 20, 3); tower(-34, -1, Y - 5, 4.9, 30, 23, 3); tower(34, 1, Y - 5, 4.6, 24, 21, 3); tower(-29, -21, Y - 4, 4.4, 38, 23, 3); tower(30, -20, Y - 4, 4.2, 33, 22, 3);
  tower(-46, 8, Y - 10, 3.4, 20, 16, 2); tower(46, 9, Y - 10, 3.3, 17, 16, 2); tower(-27, 21, Y - 7, 2.9, 17, 14, 2); tower(27.5, 22, Y - 7, 2.9, 15, 14, 2); tower(-40, 20, Y - 14, 2.4, 13, 11, 2); tower(39, 21, Y - 14, 2.4, 12, 11, 2);
  for (const s of [-1, 1]) tower(s * 9.6, 30, Y - 1, 2.5, 26, 17, 3, 8, Math.PI / 8);
  // walls between the outer towers: a cornice, battlements with snow on them, a crystal now and then
  const wall = (x0: number, z0: number, x1: number, z1: number, y: number, h: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L, m = Math.max(1, Math.round(L / 6)), at = (l: number, out: number, yy: number) => [x0 + dx * l - dz * out, yy, z0 + dz * l + dx * out];
    const strip = (o0: number, h0: number, o1: number, h1: number, kind: number) => face(at(0, o0, y + h0), at(L, o0, y + h0), at(0, o1, y + h1), at(L, o1, y + h1), kind, 0, 1, 40, 0.4, undefined, [0, L]);
    for (let i = 0; i < m; i++) face(at((L * i) / m, 0, y), at((L * (i + 1)) / m, 0, y), at((L * i) / m, 0, y + h), at((L * (i + 1)) / m, 0, y + h), 0, 0, h, h);
    strip(0, h - 1.3, 0.45, h - 0.7, 1); strip(0.45, h - 0.7, 0.45, h, 1); strip(0.45, h, -1.6, h + 0.25, 4);
    for (let l = 0.7; l < L - 0.6; l += 2.1) { const p = at(l, 0.1, 0); prism(p[0], p[2], y + h, 1.25, 0.78, 0.74, 4, Math.atan2(dx, dz) + Math.PI / 4, 6, { cap: 4 }); }
    for (let i = 0; i <= L / 5; i++) { const p = at(Math.min(L, i * 5), 0.3, 0); spike(p[0], p[2], y + h - 0.2, 4.2, 0.34, 5, 0.78); points.push([p[0], y + h + 1, p[2] + 0.4]); }
  };
  wall(-46, 8, -40, 20, Y - 16, 14); wall(-40, 20, -27, 21, Y - 14, 14); wall(-27, 21, -9.6, 30, Y - 8, 15); wall(9.6, 30, 27.5, 22, Y - 8, 14); wall(27.5, 22, 39, 21, Y - 14, 13); wall(39, 21, 46, 9, Y - 16, 14);
  wall(-34, 3, -15.5, 15, Y - 3, 18); wall(15.5, 16, 34, 5, Y - 3, 16);
  // the great hall: a steep gable towards the bridge
  const HX = 8.2, HZ = 29, HB = 8, H1 = 19, H2 = 41;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) { const z0 = mix(HB, HZ, i / 4), z1 = mix(HB, HZ, (i + 1) / 4); face([s * HX, Y, s > 0 ? z1 : z0], [s * HX, Y, s > 0 ? z0 : z1], [s * HX, Y + H1, s > 0 ? z1 : z0], [s * HX, Y + H1, s > 0 ? z0 : z1], 0, 0, H1, H1); face([s * HX * 1.1, Y + H1 - 0.6, s > 0 ? z1 : z0], [s * HX * 1.1, Y + H1 - 0.6, s > 0 ? z0 : z1], [0, Y + H2, s > 0 ? z1 : z0], [0, Y + H2, s > 0 ? z0 : z1], 6, 0, H2 - H1, H2 - H1); }
    // flying buttresses: arched ribs from the outer crystals to the hall and to the keep, snow along their backs
    for (const [x0, z0, y0, x1, z1, y1] of [[15.5, 13, 19, 7, 14, 24], [16, 14, 13, 8, 22, 17], [20.5, -6, 38, 9, -5, 46], [20.5, -6, 24, 10, -5, 32], [34, 1, 20, 22, -5, 28], [27.5, 22, 10, 15.5, 14, 17]]) for (let i = 0; i < 14; i++) {
      const at = (u: number, up: number) => [s * mix(x0, x1, u), Y + mix(y0, y1, u) + Math.sin(u * Math.PI) * 3.2 + up * (0.75 + 0.9 * (2 * u - 1) ** 2), mix(z0, z1, u)]; const a = i / 14, b = (i + 1) / 14, o = (p: number[], d: number, y = 0) => [p[0], p[1] + y, p[2] + d], a0 = a * 12, b0 = b * 12, k = 0.3;
      face(o(at(a, -1), 0.45), o(at(b, -1), 0.45), o(at(a, 0), 0.45), o(at(b, 0), 0.45), 1, 0, 40, 40, k, undefined, [a0, b0]); face(o(at(a, 0), 0.62, -0.05), o(at(b, 0), 0.62, -0.05), o(at(a, 0), 0, 0.28), o(at(b, 0), 0, 0.28), 4, 0, 1, 1); face(o(at(a, 0), 0, 0.28), o(at(b, 0), 0, 0.28), o(at(a, 0), -0.62, -0.05), o(at(b, 0), -0.62, -0.05), 4, 0, 1, 1); face(o(at(a, -1), -0.45), o(at(b, -1), -0.45), o(at(a, -1), 0.45), o(at(b, -1), 0.45), 1, 0, 40, 40, k, undefined, [a0, b0]);
    }
  }
  // the gable: crystals side by side, like organ pipes, highest in the middle, where they stand on the window's arch
  for (let i = -6; i <= 6; i++) { const x = i * 1.36, top = H2 + 5 - Math.abs(i) * 3.45; const from = [30.4, 28.6, 24.6][Math.abs(i)] ?? 0; prism(x, HZ + 0.1, Y + from, top - from, 0.95, 0.8, 10, 0, 1, { soft: true, tall: 50 }); spike(x, HZ + 0.1, Y + top, 7 - Math.abs(i) * 0.4, 0.8, 8, 0); points.push([x, Y + top + 6, HZ + 0.4]); }
  // doorway below, tall window above, both pointed: q = -1..1 across, height 0..1 (the window), -1..0 (the door)
  const gp: number[] = [], gu: number[] = [], half = (v: number) => (v < 0.5 ? 1 : Math.sqrt(4 - 3 * ((v - 0.5) / 0.5) ** 2) - 1), M = 40;
  const arch = (w: number, y0: number, h: number, z: number, v0: number) => {
    for (let i = 0; i < M; i++) { const a = i / M, b = (i + 1) / M, wa = half(a) * w, wb = half(b) * w; for (const [s, v, ww] of [[-1, a, wa], [1, a, wa], [1, b, wb], [-1, a, wa], [1, b, wb], [-1, b, wb]]) { gp.push(s * ww, y0 + v * h, z); gu.push((s * ww) / w, v0 + v * 0.99); } }
    // mouldings round it, one outside the other, each standing further out
    for (let o = 0; o < 4; o++) { const g = 0.12 + o * 0.46, zz = z + 0.15 + o * 0.34, e = 0.25, line: number[][] = []; for (let i = 0; i <= M; i++) line.push([half(i / M) * w + g, y0 + (i / M) * (h + g * 1.7)]); const all = [...line.map(([a, b]) => [-a, b]), ...[...line].reverse()];
      for (let i = 1; i < all.length; i++) { const [xa, ya] = all[i - 1], [xb, yb] = all[i], l = Math.hypot(xb - xa, yb - ya); if (l < 0.01) continue; const nx = -(yb - ya) / l, ny = (xb - xa) / l, ring = [[-e, 0], [-e * 0.6, e * 0.8], [e * 0.6, e * 0.8], [e, 0]], p = (x: number, y: number, r: number[]) => [x + nx * r[0], y + ny * r[0], zz + r[1]]; for (let k = 1; k < ring.length; k++) face(p(xa, ya, ring[k]), p(xa, ya, ring[k - 1]), p(xb, yb, ring[k]), p(xb, yb, ring[k - 1]), 1, 0, 40, 40, 0.5 + o * 0.1, undefined, [0, 0.4]); } }
  };
  arch(3.2, Y + 0.3, 12.5, HZ + 0.7, -1.0); arch(3.6, Y + 14.8, 15.4, HZ + 0.7, 0.01);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { prism(s * (5.6 + i * 0.75), HZ + 1.6 + i * 0.7, Y, 12 - i * 2, 0.55, 0.4, 10, 0, 1, { soft: true, tall: 50 }); spike(s * (5.6 + i * 0.75), HZ + 1.6 + i * 0.7, Y + 12 - i * 2, 6.6, 0.5, 8, 0); }
  const gate = new THREE.BufferGeometry(); gate.setAttribute("position", new THREE.Float32BufferAttribute(gp, 3)); gate.setAttribute("uv", new THREE.Float32BufferAttribute(gu, 2));

  // one unbroken skin through nu x nv points, shaded smooth; u runs to the right, v upward
  const sheet = (nu: number, nv: number, kind: number, at: (u: number, v: number) => number[]) => {
    const grid = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => at(i / nu, j / nv)));
    const up = grid.map((row, j) => row.map((_, i) => { const a = row[i ? i - 1 : nu - 1], b = row[i < nu ? i + 1 : 1], c = grid[Math.max(0, j - 1)][i], d = grid[Math.min(nv, j + 1)][i]; A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); B.set(d[0] - c[0], d[1] - c[1], d[2] - c[2]); n.crossVectors(A, B); if (n.lengthSq() < 1e-8) n.set(0, 1, 0); n.normalize(); return [n.x, n.y, n.z]; }));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i], d = grid[j + 1][i + 1]; face(a, b, c, d, kind, a[1], c[1], 60, 0.5, [up[j][i], up[j][i + 1], up[j + 1][i], up[j + 1][i + 1]], [i * 1.4, i * 1.4 + 1.4]); }
  };
  const rough = (x: number, y: number) => noise(x, y) * 0.55 + noise(x * 2.3 + 7, y * 2.3) * 0.3 + noise(x * 5.1, y * 5.1 + 3) * 0.15;
  const near = (x: number, z: number) => z > 30 && Math.abs(x - road(Math.max(41, z))[0]) < 6.4;
  const gully = (a: number) => Math.sin(a * 5 + 0.7);
  // the crag itself: a cliff in ledges, split by clefts, standing out in buttresses towards its foot
  const cliff = (u: number, v: number) => {
    const t = u * Math.PI * 2, c = Math.sin(t), d = Math.cos(t), g = gully(Math.atan2(d, c)), y = mix(-3, Y - 0.3, v), x = c * 52, z = d * 52, free = ss(1.02, 0.86, v);
    const k = (1 - v) * 3 + 3 * noise(x / 13, z / 13 + 9), shelf = Math.floor(k) + ss(0, 0.4, k - Math.floor(k)) - 3 * noise(x / 13, z / 13 + 9), cleft = Math.abs(2 * noise(x / 10 + 20 + y * 0.03, z / 10 + 20) - 1);
    const R = 50.5 + 9 * (1 - v) + free * (1.6 * shelf - 5 * ss(0.35, 0, cleft) + 13 * (rough(x / 11 + y / 17, z / 11 + y / 9) - 0.45) + 3 * (noise(x / 2.6 + y / 5, z / 2.6 + y / 2.4) - 0.5) - 3.5 * ss(0.5, 0.9, g));
    return [c * R, y + 0.9 * (noise(c * 14, d * 14 + y) - 0.5) * ss(1, 0.9, v), d * R * 0.74];
  };
  sheet(340, 46, 2, cliff);
  for (let i = 0; i < 5; i++) { const mid = 0.25 - (Math.PI / 2 - 0.7 + i * Math.PI * 2) / 5 / Math.PI / 2; if (near(Math.sin(mid * Math.PI * 2) * 60, Math.cos(mid * Math.PI * 2) * 44)) continue;
    sheet(72, 40, 3, (u, v) => { // each fall hangs in folds, and spreads towards the ice
      const o = u * 2 - 1, wide = 0.026 + 0.016 * (1 - v) ** 2, p = cliff((((mid + o * wide) % 1) + 1) % 1, v * 0.985), body = Math.sqrt(Math.max(0, 1 - o * o)), fold = Math.abs(Math.sin(u * 23 + 2.5 * noise(u * 6 + i * 9, v * 2.5))) ** 0.7 + 0.6 * noise(u * 30, v * 5 + i), k = 1 + (body * (3.2 + 2.6 * fold + 5 * (1 - v) ** 2) - 1) / 58;
      return [p[0] * k, p[1], p[2] * k];
    }); }
  sheet(150, 5, 4, (u, v) => { const e = cliff(u, 1), k = 1 - v, h = v < 0.01 ? -0.5 : 0.35 * noise(u * 40, v * 9); return [e[0] * (k + (v < 0.01 ? 0.012 : 0)), Y - 0.3 + h, e[2] * (k + (v < 0.01 ? 0.012 : 0))]; }); // snow over its top
  // icicles where the falls break over the edge
  for (let i = 0; i < 420; i++) { const a = i * 2.39996, r = 48 + 14 * hash(i), x = Math.cos(a) * r, z = Math.sin(a) * r * 0.74; if (Math.sin(a * 5 + 0.7) < 0.3 || near(x, z)) continue; const h = 5 + 15 * hash(i + 0.5) ** 1.5, y = Y - 3 - ss(48, 64, r) * 14; prism(x * 1.02, z * 1.02, y - h, h * 0.6, 0.04, 0.35 + 0.3 * hash(i + 0.1), 6, i, 3, { soft: true }); prism(x * 1.02, z * 1.02, y - h * 0.4, h * 0.4, 0.35 + 0.3 * hash(i + 0.1), 1.1 + 0.6 * hash(i + 0.1), 6, i, 3, { soft: true }); }

  // ---- the bridge, and the road it is the end of ----
  {
    const W = 3.5, side = (z: number) => { const a = road(z - 0.6), b = road(z + 0.6), l = Math.hypot(b[0] - a[0], b[2] - a[2]); return [(b[2] - a[2]) / l, -(b[0] - a[0]) / l]; }; // to the right, seen from the castle
    const walk = (z0: number, z1: number, step: number) => { const n = Math.ceil((z1 - z0) / step); let l = 0, was: number[] | null = null; return Array.from({ length: n + 1 }, (_, i) => { const z = mix(z0, z1, i / n), p = road(z), s = side(z); if (was) l += Math.hypot(p[0] - was[0], p[2] - was[2]); was = p; return { p, s, l, z }; }); };
    type Way = ReturnType<typeof walk>;
    const s0 = (a: number, e: number, s: number[]) => [s[0] * a - s[1] * e, s[1] * a + s[0] * e]; // across the road and along it, turned to the world
    // draws an outline (metres to the side, metres up) along the way; k: which side of the road
    const sweep = (way: Way, line: number[][], kind: number, k: number, rnd = 0.4) => { for (let i = 1; i < way.length; i++) { const a = way[i - 1], b = way[i], at = (w: Way[0], q: number[]) => [w.p[0] + w.s[0] * q[0] * k, w.p[1] + q[1], w.p[2] + w.s[1] * q[0] * k]; for (let j = 1; j < line.length; j++) { const u = line[j - 1], v = line[j]; if (k > 0) face(at(b, u), at(a, u), at(b, v), at(a, v), kind, u[1] + 20, v[1] + 20, 60, rnd, undefined, [b.l, a.l]); else face(at(a, u), at(b, u), at(a, v), at(b, v), kind, u[1] + 20, v[1] + 20, 60, rnd, undefined, [a.l, b.l]); } } };
    const over = walk(41, MOUTH + 6, 1.3), through = walk(MOUTH + 6, ROAD_FROM, 9);
    const top = [[0, 0.1], [1.7, 0.06], [2.5, 0.1], [3.1, 0.3], [W, 0.42]];
    for (const k of [-1, 1]) {
      sweep(over, [...top].reverse(), 7, k); sweep(through, [[4.6, 0.1], [3.9, 0.45], ...[...top].reverse().slice(1)], 7, k);
      sweep(over, [[W - 0.05, -2.2], [W + 0.05, -1.5], [W + 0.4, -1.15], [W + 0.5, -0.6], [W + 0.5, -0.1], [W + 0.38, 0.1], [W + 0.38, 0.42], [W - 0.06, 0.42]], 1, k); // cornice and kerb
      sweep(over, [[W - 0.02, 1.12], [W + 0.34, 1.12], [W + 0.36, 1.3], [W + 0.3, 1.36]], 1, k); sweep(over, [[W + 0.38, 1.34], [W + 0.3, 1.5], [W + 0.14, 1.56], [W, 1.5], [W - 0.08, 1.34], [W - 0.02, 1.12]], 4, k); // the rail, and the snow on it
      sweep(through, [[13, -9], [8.4, -3.2], [5.3, -0.4], [4.6, 0.1]], 4, k); // its bank
    }
    // spans: pointed arches between piers in the ice
    const SPAN = 19.9, count = Math.round((MOUTH - 41) / SPAN), zAt = (i: number) => mix(41, MOUTH, i / count), rise = (z: number) => Math.min(10.5, Math.max(4, road(z)[1] - 3.5));
    const low = (z: number) => { const f = (((z - 41) / (MOUTH - 41)) * count) % 1, u = Math.abs(f * 2 - 1); return 1.9 + rise(z) * (1 - Math.sqrt(Math.max(0, 4 - 3 * Math.min(1, u / 0.88) ** 2)) + 1) * 0.999; };
    const fine = walk(41, MOUTH, 0.8), at = (w: Way[0], o: number, dy: number) => [w.p[0] + w.s[0] * o, w.p[1] + dy, w.p[2] + w.s[1] * o];
    for (let i = 1; i < fine.length; i++) {
      const a = fine[i - 1], b = fine[i], la = -low(a.z), lb = -low(b.z); face(at(a, -W, la), at(b, -W, lb), at(a, W, la), at(b, W, lb), 6, 0, 7, 60, 0.6, undefined, [a.l, b.l]); // under the arch
      for (const k of [-1, 1]) { const [p, q] = k > 0 ? [b, a] : [a, b], lp0 = k > 0 ? lb : la, lq = k > 0 ? la : lb; face(at(p, k * W, lp0), at(q, k * W, lq), at(p, k * W, -1.2), at(q, k * W, -1.2), 6, 20 + lp0, 20, 60, 0.4, undefined, [p.l, q.l]);
        const o = W + 0.28, t = 0.75; face(at(p, k * o, lp0), at(q, k * o, lq), at(p, k * o, Math.min(-1.3, lp0 + t)), at(q, k * o, Math.min(-1.3, lq + t)), 1, 0, 40, 40, 0.5, undefined, [p.l, q.l]); face(at(p, k * o, Math.min(-1.3, lp0 + t)), at(q, k * o, Math.min(-1.3, lq + t)), at(p, k * W, Math.min(-1.25, lp0 + t + 0.15)), at(q, k * W, Math.min(-1.25, lq + t + 0.15)), 4, 0, 1, 1); face(at(q, k * o, lq), at(p, k * o, lp0), at(q, k * W, lq), at(p, k * W, lp0), 1, 0, 40, 40, 0.5, undefined, [q.l, p.l]); } // the arch's ring
    }
    // balusters, posts, lamps
    let l = 0, was = road(41), n = 0;
    for (let z = 42; z < MOUTH + 4; z += 0.25) {
      const p = road(z); l += Math.hypot(p[0] - was[0], p[2] - was[2]); was = p; if (l < 0.86) continue; l = 0; n++; const s = side(z);
      for (const k of [-1, 1]) {
        const x = p[0] + s[0] * (W + 0.16) * k, zz = p[2] + s[1] * (W + 0.16) * k;
        if (n % 8) { turn(x, zz, p[1] + 0.4, [[0, 0.1], [0.2, 0.15], [0.42, 0.07], [0.72, 0.13]], 5, 0, 1); continue; }
        const tall = n % 16 === 0; turn(x, zz, p[1] - 0.9, [[1.1, 0.5], [2.35, 0.46], [2.45, 0.6], [2.7, 0.6]], 8, 0, 6); turn(x, zz, p[1] + 1.8, [[0, 0.62], [0.16, 0.56], [0.3, 0.1]], 8, 0, 4, true); // a post under snow
        if (tall) { turn(x, zz, p[1] + 1.9, [[0, 0.16], [1.9, 0.1], [2, 0.26], [2.1, 0.3]], 8, 0, 1); turn(x, zz, p[1] + 4, [[0, 0.24], [0.25, 0.36], [0.85, 0.3]], 6, 0, 8); turn(x, zz, p[1] + 4.85, [[0, 0.44], [0.2, 0.34], [1.5, 0.02]], 6, 0, 1); lamps.push([x, p[1] + 4.5, zz]); } else spike(x, zz, p[1] + 1.95, 1.7, 0.2, 5, 0.78);
      }
    }
    for (let i = 0; i <= count; i++) {
      const z = zAt(i), p = road(z), s = side(z); if (z < 58) continue; const yaw = Math.atan2(s[0], s[1]), h = p[1] - 1.9 - rise(z);
      const slab = (y0: number, y1: number, l0: number, l1: number, d0: number, d1: number, kind: number) => { const c = (y: number, len: number, dep: number) => { const t = [-s[1], s[0]], e = 0.36 * dep; return [[len, -dep + e], [len, dep - e], [len - e, dep], [-len + e, dep], [-len, dep - e], [-len, -dep + e], [-len + e, -dep], [len - e, -dep]].map(([a, b]) => [p[0] + s[0] * a + t[0] * b, y, p[2] + s[1] * a + t[1] * b]); }, a = c(y0, l0, d0), b = c(y1, l1, d1); for (let j = 0; j < 8; j++) { const q = (j + 1) % 8; face(a[q], a[j], b[q], b[j], kind, y0 + 5, y1 + 5, 60); } };
      const under = Math.max(1.2, h + 2.4); slab(-3, under, 4.5, 3.75, 2.1, 1.35, 6); slab(under - 0.9, under - 0.2, 3.9, 4.4, 1.5, 2, 1); slab(under - 0.2, under + 0.3, 4.4, 4.2, 2, 1.8, 1); slab(under + 0.3, under + 0.75, 4.3, 3.4, 1.9, 1, 4); // shaft, capital, snow
      sheet(44, 7, 4, (u, v) => { const t = u * Math.PI * 2, c = Math.sin(t), d = Math.cos(t), q = (1 - v * 0.75) * (0.8 + 0.5 * rough(c * 1.7 + i * 5, d * 1.7 + 9)), a = c * 7.6 * q, e = d * 5 * q; return [p[0] + s0(a, e, s)[0], -0.5 + 2.3 * Math.sin(v * 1.57) * (0.6 + 0.8 * rough(c * 2 + i * 3, d * 2 + v * 2)), p[2] + s0(a, e, s)[1]]; }); // frozen in: snow drifted round its foot
      for (const k of [-1, 1]) { const x = p[0] + s[0] * 4.4 * k, zz = p[2] + s[1] * 4.4 * k; turn(x, zz, 0, [[0, 1.25], [under, 1], [under + 0.4, 1.3], [under + 0.9, 1.3], [under + 1.2, 1]], 8, yaw, 6); turn(x, zz, under + 1.2, [[0, 0.95], [p[1] - under - 1.6, 0.8], [p[1] - under - 1.2, 1.15], [p[1] - under + 0.5, 1.15]], 8, yaw, 6, false, 60); turn(x, zz, p[1] + 1.7, [[0, 1.2], [0.25, 1.1], [0.4, 0.5]], 8, yaw, 4, true); spike(x, zz, p[1] + 1.9, 6.6 + 1.6 * (i % 2), 0.62, 8, yaw); points.push([x, p[1] + 8.4, zz]); } // a turret on either side
      for (let j = 0; j < 7; j++) { const o = (j - 3) * 1.1, L = 0.7 + 1.9 * hash(i * 9 + j); for (const e of [-1, 1]) prism(p[0] + s[0] * o - s[1] * e * 1.95, p[2] + s[1] * o + s[0] * e * 1.95, under - 0.2 - L, L, 0.02, 0.17, 4, j, 3); }
    }
    // where it leaves the rock: a shoulder of stone, two pylons and an arch between them
    const g = road(MOUTH + 8), s = side(MOUTH + 8), gx = (o: number) => g[0] + s[0] * o, gz = (o: number) => g[2] + s[1] * o;
    sheet(150, 34, 2, (u, v) => {
      const t = u * Math.PI * 2, c = Math.sin(t), e = Math.cos(t), w = 1 - v, r = 38 * w * (0.8 + 0.4 * rough(c * 2.2 + 4, e * 2.2 + 4)), x = g[0] + 3 + c * r, z = g[2] + 15 + e * r * 0.95, d = Math.abs(x - road(Math.max(MOUTH, z))[0]);
      const k = 4 * ss(0.25, 1, w) + 1.5 * noise(x / 8, z / 8), fallen = (Math.floor(k) + ss(0.45, 1, k - Math.floor(k))) / 5, y = mix(g[1] + 5, -3, clamp(fallen)) + 6 * (rough(x / 7, z / 7) - 0.4) - 14 * ss(0.8, 1, w); // its edge well under the ice and the snow
      return [x, Math.min(y, mix(g[1] - 0.5, 99, ss(6, 11, d))), z];
    });
    for (const k of [-1, 1]) { tower(gx(k * 7.4), gz(k * 7.4), g[1] - 4, 3.1, 21, 15, 2, 8, 0.39); lamps.push([gx(k * 4.3), g[1] + 4.6, gz(k * 4.3) - 3]); }
    { const T = 28, y0 = g[1] + 8.5, w = 4.9, d = 1.3, f = [-s[1] * d, s[0] * d], q = (i: number, o: number, e: number) => { const u = (i / T) * 2 - 1, v = Math.sqrt(Math.max(0, 4 - 3 * u * u)) - 1; return [gx(u * w), y0 + v * 5.6 + o, gz(u * w)].map((c, j) => (j === 1 ? c : c + (j ? f[1] : f[0]) * e)); };
      const roof = (i: number) => 9.4 + 3.4 * (1 - Math.abs((i / T) * 2 - 1)) - (Math.sqrt(Math.max(0, 4 - 3 * ((i / T) * 2 - 1) ** 2)) - 1) * 5.6;
      for (let i = 0; i < T; i++) { const m: [number, number] = [i * 0.35, i * 0.35 + 0.35]; for (const e of [-1, 1]) { const [a, b] = e > 0 ? [i, i + 1] : [i + 1, i]; face(q(a, 0, e), q(b, 0, e), q(a, roof(a), e), q(b, roof(b), e), 6, 20, 30, 60, 0.4, undefined, e > 0 ? m : [m[1], m[0]]); face(q(a, 0, e * 1.25), q(b, 0, e * 1.25), q(a, 0.7, e * 1.25), q(b, 0.7, e * 1.25), 1, 0, 40, 40, 0.5, undefined, m); face(q(a, 0.7, e * 1.25), q(b, 0.7, e * 1.25), q(a, 0.85, e), q(b, 0.85, e), 4, 0, 1, 1); } face(q(i, 0, -1.25), q(i + 1, 0, -1.25), q(i, 0, 1.25), q(i + 1, 0, 1.25), 1, 0, 40, 40, 0.5, undefined, m); face(q(i, roof(i), 1.2), q(i + 1, roof(i + 1), 1.2), q(i, roof(i) + 0.5, 0), q(i + 1, roof(i + 1) + 0.5, 0), 4, 0, 1, 1); face(q(i, roof(i) + 0.5, 0), q(i + 1, roof(i + 1) + 0.5, 0), q(i, roof(i), -1.2), q(i + 1, roof(i + 1), -1.2), 4, 0, 1, 1); if (i % 4 === 2) { const p = q(i, roof(i) + 0.3, 0); spike(p[0], p[2], p[1], i === 14 ? 7.5 : 3, i === 14 ? 0.6 : 0.3, 6, 0); } } }
    // lamp posts along the pass
    for (let z = MOUTH + 34, i = 0; z < ROAD_FROM - 6; z += 27, i++) for (const k of [-1, 1]) { const p = road(z + (k > 0 ? 0 : 13)), q = side(z), x = p[0] + q[0] * 3.9 * k, zz = p[2] + q[1] * 3.9 * k; turn(x, zz, p[1] - 0.6, [[0, 0.62], [1.5, 0.5], [1.65, 0.62], [1.8, 0.2], [4.4, 0.13], [4.5, 0.32], [4.6, 0.36]], 8, 0, 6); turn(x, zz, p[1] + 1.05, [[0, 0.62], [0.2, 0.45], [0.3, 0.2]], 8, 0, 4, true); turn(x, zz, p[1] + 4, [[0, 0.28], [0.3, 0.42], [1, 0.35]], 6, 0, 8); turn(x, zz, p[1] + 5, [[0, 0.55], [0.22, 0.42], [1.7, 0.02]], 6, 0, 1); lamps.push([x, p[1] + 4.6, zz]); }
  }

  // pines and little lights along the shore: they tell how big the rest is
  let k = 0; for (let i = 0; i < 9000 && k < 420; i++) { const x = (hash(i) - 0.5) * 620, z = -300 + 680 * hash(i + 0.5), d = inland(x, z); if (d < 1 || d > 34 || hash(i + 0.8) < d / 40) continue; const y = land(x, z); if (y > 46 || y < 0.5) continue; k++; const h = 4 + 3.5 * hash(i + 0.3); for (let j = 0; j < 4; j++) prism(x, z, y - 0.6 + h * 0.19 * j, h * 0.46, h * (0.22 - 0.045 * j), 0.02, 8, i + j, 5, { rough: 0.5 }); if (k % 8 === 0) lamps.push([x + 2, y + 1.6, z]); }

  // the largest facets first, so that the reflection can leave out the small ones; those without any surface go
  const size: number[] = [], order: number[] = [];
  for (let i = 0; i < P.length / 9; i++) { const o = i * 9; A.set(P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]); B.set(P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2]); if ((size[i] = n.crossVectors(A, B).length() / 2) > 1e-5) order.push(i); }
  order.sort((a, b) => size[b] - size[a]);
  const sorted = (from: number[], w: number) => { const to = new Float32Array(order.length * 3 * w); order.forEach((i, j) => { for (let q = 0; q < 3 * w; q++) to[j * 3 * w + q] = from[i * 3 * w + q]; }); return new THREE.BufferAttribute(to, w); };
  const geo = new THREE.BufferGeometry(), coarse = order.findIndex((i) => size[i] < 0.45) * 3;
  geo.setAttribute("position", sorted(P, 3)); geo.setAttribute("normal", sorted(NN, 3)); geo.setAttribute("fa", sorted(F, 4)); geo.setAttribute("kd", sorted(KD, 2));
  return { geo, coarse, lamps, points, gate };
}
