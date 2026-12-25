// What gives every 3D picture its look, shared by the world and the lab (three/lab): what gold and glass reflect,
// the base lights, and the finishing (glow, film-like colours, dark corners).
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

export const FOG = 0x12386c;

export function createRenderer(): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" }); // throws without WebGL
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  return renderer;
}

export function lightScene(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
// reflections for gold and glass: a dark room with a few warm and cool light panels
  {
    const room = new THREE.Scene();
    room.background = new THREE.Color(0x071631);
    const panel = (c: number, k: number, x: number, y: number, z: number, w: number, h: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
    };
    panel(0xffd9a0, 9, -9, 5, 7, 3, 9); panel(0xffc070, 6, 10, 2, 6, 2, 7); panel(0x9cc8ff, 5, 0, 11, 2, 14, 3);
    panel(0xfff0d8, 7, 2, 4, 12, 8, 0.8); panel(0x3a6fc0, 2, 0, 1, -12, 24, 5);
    const p = new THREE.PMREMGenerator(renderer);
    scene.environment = p.fromScene(room, 0.03).texture;
  }
  const hemi = new THREE.HemisphereLight(0x64a2ea, 0x1f4980, 1);
  const moon = new THREE.DirectionalLight(0xc2e0ff, 1.6); moon.position.set(-18, 26, 16);
  scene.add(hemi, moon);
  return { hemi, moon };
}

// over: another scene with its own camera, drawn on top of the first before the glow; off until its pass is enabled
export function createFinish(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, over?: { scene: THREE.Scene; camera: THREE.Camera }) {
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1280, 720, { type: THREE.HalfFloatType, samples: 2 }));
  composer.addPass(new RenderPass(scene, camera));
  const top = over ? new RenderPass(over.scene, over.camera) : null;
  if (top) { top.clear = false; top.clearDepth = true; top.enabled = false; composer.addPass(top); }
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(640, 360), 0.36, 0.6, 1));
  composer.addPass(new OutputPass());
  const last = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, lift: { value: 1 } },
    vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "uniform sampler2D tDiffuse;uniform float lift;varying vec2 u;void main(){vec3 c=texture2D(tDiffuse,u).rgb;float d=length((u-.5)*vec2(1.1,1.));c*=1.-smoothstep(.36,.78,d)*.55;gl_FragColor=vec4(pow(max(c,0.),vec3(1./lift)),1.);}",
  });
  composer.addPass(last);
  // lift > 1 raises the dark parts, for a projector in a lit room
  return Object.assign(composer, { lift: last.uniforms.lift as { value: number }, top });
}
