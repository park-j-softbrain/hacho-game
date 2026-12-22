// The first design: a glass ball with the table's number. Also the example of how a design is written.
import * as THREE from "three";
import type { TokenMaker } from "../tokens";

const BLUE = new THREE.Color(0x7db4ff), AMBER = new THREE.Color(0xffa61f), PALE = new THREE.Color(0xbfdcff), GOLD = new THREE.Color(0xffc545), UNLIT = new THREE.Color(0x2c4a7c), INK = new THREE.Color(0x081a3d);

export const createMarbles: TokenMaker = (scene, numbers) => {
  const root = new THREE.Group(); scene.add(root);
  const ball = new THREE.SphereGeometry(1, 32, 24), flat = new THREE.PlaneGeometry(1.87, 1.87);
  const all = numbers.map((no) => {
    const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, metalness: 0.1, envMapIntensity: 0.8 }), mesh = new THREE.Mesh(ball, mat);
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
    g.font = `900 ${no > 99 ? 58 : 84}px "Zen Maru Gothic",sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.fillText(String(no), 64, 68);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const ink = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false }), num = new THREE.Mesh(flat, ink);
    root.add(mesh, num); return { mat, mesh, map, ink, num };
  });
  let cam: THREE.Camera;
  return {
    begin(_now, camera) { cam = camera; },
    put(i, p) {
      const o = all[i]; if (!o) return;
      o.mesh.position.set(p.x, p.y, p.z); o.mesh.scale.setScalar(p.r);
      o.mat.emissive.copy(BLUE).lerp(AMBER, p.gilt); o.mat.color.copy(PALE).lerp(UNLIT, p.dull).lerp(GOLD, p.gilt); o.mat.emissiveIntensity = p.glow;
      o.num.position.copy(cam.position).sub(o.mesh.position).normalize().multiplyScalar(1.26 * p.r).add(o.mesh.position); o.num.scale.setScalar(p.r * 0.92); o.num.lookAt(cam.position);
      o.ink.opacity = p.fade; o.ink.color.copy(p.dull > 0.5 ? PALE : INK);
    },
    end() {},
    dispose() { scene.remove(root); ball.dispose(); flat.dispose(); for (const o of all) { o.mat.dispose(); o.map.dispose(); o.ink.dispose(); } },
  };
};
