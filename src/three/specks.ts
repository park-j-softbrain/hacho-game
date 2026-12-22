// Light specks: glowing dots for snow, trails, sparks, fairy lights. Additive, refilled from nothing every frame
// (begin, add…, end), so what they show depends only on the time.
import * as THREE from "three";

export type Specks = ReturnType<typeof createSpecks>;
export function createSpecks(scene: THREE.Scene, MAX_SPECKS: number) {
  const pp = new Float32Array(MAX_SPECKS * 3), pc = new Float32Array(MAX_SPECKS * 3), pz = new Float32Array(MAX_SPECKS);
  const pg = new THREE.BufferGeometry();
  for (const [n, a, s] of [["position", pp, 3], ["color", pc, 3], ["size", pz, 1]] as [string, Float32Array, number][]) pg.setAttribute(n, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
  const pm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { s: { value: 1000 } },
    vertexShader: "attribute vec3 color;attribute float size;uniform float s;varying vec3 c;void main(){vec4 m=modelViewMatrix*vec4(position,1.);c=color*smoothstep(.6,3.,-m.z);gl_PointSize=min(size*s/-m.z,s*.3);gl_Position=projectionMatrix*m;}",
    fragmentShader: "varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;float a=max(0.,1.-d);gl_FragColor=vec4(c*(a*a*.55+smoothstep(.35,.0,d)*.8),1.);}",
  });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; scene.add(pts);
  let np = 0;
  const speck = (x: number, y: number, z: number, s: number, r: number, g: number, b: number) => { if (np >= MAX_SPECKS) return; pp[np * 3] = x; pp[np * 3 + 1] = y; pp[np * 3 + 2] = z; pc[np * 3] = r; pc[np * 3 + 1] = g; pc[np * 3 + 2] = b; pz[np++] = s; };
  return {
    begin() { np = 0; },
    add: speck, // place, size in metres, colour (over 1 glows)
    end() { pg.setDrawRange(0, np); for (const n of ["position", "color", "size"]) pg.attributes[n].needsUpdate = true; },
    // pixels a metre covers at one metre's distance: (canvas height in device pixels) / (2 tan(fov / 2))
    scale(px: number) { pm.uniforms.s.value = px; },
  };
}

// The same, whose size follows whatever they are drawn on: the window, or the ice's smaller picture.
export function createShowSpecks(scene: THREE.Scene, most: number) {
  const own = createSpecks(scene, most), dots = scene.children[scene.children.length - 1] as THREE.Points, mat = dots.material as THREE.ShaderMaterial, area = new THREE.Vector2();
  dots.onBeforeRender = (renderer, _s, camera) => {
    const target = renderer.getRenderTarget(), h = target ? target.height : renderer.getDrawingBufferSize(area).y;
    mat.uniforms.s.value = (h / 2) * camera.projectionMatrix.elements[5]; mat.uniformsNeedUpdate = true;
  };
  return { ...own, dots };
}
