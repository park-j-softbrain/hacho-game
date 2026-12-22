// The lobby in the cabin for 3 s, then the exit through the door. /lab3d?part=room&n=60 for more tables, &hold=1 to stay.
import * as THREE from "three";
import { CABIN } from "../places";
import { ROOM_EXIT, ROOM_STAND, createRoom, exitBall, exitOpen, roomExit } from "../room";
import type { Lab, Piece } from "./index";

const START = 3;
export default function (lab: Lab): Piece {
  const q = new URLSearchParams(location.search), n = Number(q.get("n") ?? 23), hold = q.has("hold");
  const room = createRoom(lab.scene), cabin = lab.scene.children.find((o) => o.type === "Group" && o.position.x === CABIN.x && o.position.z === CABIN.z && o.scale.x === CABIN.scale)!;
  const lamps = lab.scene.children.filter((o): o is THREE.PointLight => o instanceof THREE.PointLight && (o.distance === 15 || o.distance === 24)).map((l) => [l, l.color.clone()] as const); // the porch's and the yard's
  const ball = new THREE.SphereGeometry(0.46, 32, 24), plate = new THREE.PlaneGeometry(0.86, 0.86);
  const balls = Array.from({ length: n }, (_, i) => {
    const on = i % 5 !== 3, m = new THREE.Mesh(ball, new THREE.MeshPhysicalMaterial({ color: on ? 0xbfdcff : 0x16305e, roughness: 0.12, clearcoat: 1, metalness: 0.1, emissive: 0x7db4ff, emissiveIntensity: on ? 0.45 : 0.03, envMapIntensity: 0.8 }));
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!; g.font = '900 84px "Zen Maru Gothic",sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = on ? "#0a1c44" : "#cfe0ff"; g.fillText(String(i + 1), 64, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const num = new THREE.Mesh(plate, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); num.renderOrder = 3;
    lab.scene.add(m, num); return { m, num };
  });
  const p = new THREE.Vector3(), to = new THREE.Vector3();
  return {
    length: hold ? undefined : START + ROOM_EXIT + 0.8,
    at(t) {
      const x = hold ? -1 : t - START, shown = x < ROOM_EXIT; cabin.visible = !shown;
      const k = 0.12 + 0.88 * THREE.MathUtils.smoothstep(x, 2.4, ROOM_EXIT); for (const [l, c] of lamps) l.color.copy(c).multiplyScalar(k); // the snow outside stays moonlit, seen from the room
      lab.look(x < 0 ? ROOM_STAND : roomExit(x));
      room.update({ now: t, shown, open: x < 0 ? 0 : exitOpen(x), lit: 1 }, lab.specks);
      balls.forEach(({ m, num }, i) => {
        const s = x < 0 ? room.seat(i, n, p) : exitBall(i, n, x, p); m.position.copy(p); m.scale.setScalar(s); num.scale.setScalar(s);
        to.copy(lab.camera.position).sub(p).normalize(); num.position.copy(p).addScaledVector(to, 0.5 * s); num.up.set(0, 1, 0).applyQuaternion(lab.camera.quaternion); num.lookAt(lab.camera.position);
        if (x > 1) for (let k = 1; k < 14; k++) { exitBall(i, n, x - k * 0.022, p); if (p.distanceTo(m.position) > 0.2) lab.specks.add(p.x, p.y, p.z, 0.14 * (1 - k / 14), 0.2 * (1 - k / 14), 0.32 * (1 - k / 14), 0.5 * (1 - k / 14)); }
      });
    },
  };
}
