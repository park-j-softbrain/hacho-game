// The far gulf and its castle alone, from chosen stands. Each second is one of them:
//   0 title | 1 low by the bridge | 2 drumroll | 3 pulled back | 4 in the pass | 5 as it comes into sight | 6 a close look | 7 dark, before it is lit
//   8 on the bridge | 9 beside its arches | 10 the road in the pass | 11 the pylons at the pass's mouth
import * as THREE from "three";
import { FAR, U, createValley } from "../valley";
import type { Lab } from "./index";

const VIEWS = [
  [-36, 11, 196, 0, 66, 0], [22, 24, 235, 0, 62, 0], [16, 17, 165, 0, 84, 0], [-46, 42, 335, 0, 74, 0], [-22, 40, 820, 40, 34, 640], [-60, 8, 400, 0, 50, 0], [30, 60, 90, 0, 70, 0], [-36, 11, 196, 0, 66, 0],
  [24, 24, 262, 26, 26, 180], [-6, 9, 285, 26, 13, 300], [-34, 20, 790, -36, 12, 690], [-10, 14, 392, 14, 16, 440],
];
export default function (lab: Lab) {
  const v = createValley(lab.scene); v.root.visible = true; const cam = lab.camera; cam.near = 0.5; cam.far = 2700; cam.fov = 50; cam.updateProjectionMatrix();
  return { at(t: number) {
    const i = Math.min(VIEWS.length - 1, Math.floor(t)), p = VIEWS[i]; cam.position.set(p[0], p[1], p[2]).add(FAR); v.dome.position.copy(cam.position).sub(FAR); cam.lookAt(new THREE.Vector3(p[3], p[4], p[5]).add(FAR));
    U.uT.value = t; U.uY.value = i === 7 ? -99 : 999; U.uA.value.setRGB(0.92, 0.52, 1.35); U.uB.value.setRGB(0.2, 0.72, 1.55); U.uGlow.value.setRGB(0.44, 0.36, 0.87).multiplyScalar(i === 7 ? 0.05 : 1);
  } };
}
