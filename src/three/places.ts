// The map of the 3D screen's one world, in metres. The dial stands at the origin facing +z, over a frozen lake;
// the cabin is on the shore behind it to the left. Each phase of the game is a place the camera stands at.
import * as THREE from "three";

export const CABIN = { x: -26, z: -15, scale: 1.3, turn: 0.445 };
const FX = Math.sin(CABIN.turn), FZ = Math.cos(CABIN.turn);
// d metres out from the cabin's front door, s metres to its left as you look at it
export const fromCabin = (d: number, s = 0): [number, number] => [CABIN.x + FX * d + FZ * s, CABIN.z + FZ * d - FX * s];

// The big tree, on the shore behind the dial to the right: it grows brighter with every question, and the 表彰式
// is held before it. d metres out from its trunk towards the lake, s metres to the right as you look at it.
export const TREE = { x: 20, z: -13, h: 17, turn: 0.25 };
const TX = Math.sin(TREE.turn), TZ = Math.cos(TREE.turn);
export const fromTree = (d: number, s = 0): [number, number] => [TREE.x + TX * d + TZ * s, TREE.z + TZ * d - TX * s];
export const PODIUM_D = 9; // the podium stands this far out from the trunk

export const shore = (x: number, z: number) => Math.hypot(x / 27, (z - 8) / 14); // < 1 on the ice
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function groundY(x: number, z: number): number {
  const s = shore(x, z), w = 0.05 * Math.sin(x * 0.9) * Math.cos(z * 0.7), land = ss(0.94, 1.12, s + w);
  const glade = 1 - ss(11, 18, Math.hypot(x - fromTree(5)[0], z - fromTree(5)[1])); // flat round the big tree
  const hills = 0.55 + 0.5 * Math.sin(x * 0.17 + 1) * Math.cos(z * 0.15) + 0.14 * Math.sin(x * 0.6 - z * 0.4) + ss(1.2, 5, s) * 2.6;
  const yard = 1 - ss(8, 15, Math.hypot(x - CABIN.x, z - CABIN.z));
  const flat = Math.max(yard, glade);
  return -0.7 + (hills + (0.75 - hills) * flat + 0.7) * land;
}

// The opening flight: out of the cabin's door (room.ts films that part), then along PATH through the forest to the lake.
export const OUTSIDE = 8.6; // seconds along PATH
export const PATH = new THREE.CatmullRomCurve3(
  ([[-22.1, 3.75, -6.9], [-18.6, 3.5, 2.5], [-19, 3, 11.5], [-24, 2.6, 18.8], [-30, 2.3, 25], [-31.5, 2.2, 32.5], [-25, 2.3, 39], [-16, 2.4, 41.5], [-7, 2.9, 44.5], [1.5, 4.8, 44], [9.5, 6.3, 36]] as number[][]).map(([x, y, z], i) => new THREE.Vector3(x, i ? y + Math.max(0, groundY(x, z)) * 0.7 : y, z)),
);
const samples = PATH.getSpacedPoints(100);
export const offPath = (x: number, z: number) => Math.min(...samples.map((p) => Math.hypot(p.x - x, p.z - z)));

// camera: x y z, then the point it looks at
const [px, pz] = fromCabin(15.5, -2.5);
export const STAND = {
  porch: [px, 2.9, pz, CABIN.x, 3.6, CABIN.z],
  sky: [3, 25, 49, 0, -1, -3], // from above: the lake, the dial, the cabin's lights
  howto: [9.5, 6.6, 36, 9.5, 7.9, 0], // the dial on the left, room for the card on the right
  wide: [0, 6, 34.5, 0, 4.7, 0],
  gaps: [0, 10.5, 32.2, 0, 3.7, 3], // 途中経過: a little from above, so that nobody hides behind another
};
