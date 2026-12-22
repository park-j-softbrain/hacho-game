// One design of the tables' tokens in the real scene: /lab3d?part=tokens&kind=marble (any file of three/tokens whose
// first export is a TokenMaker), &n=60 for more tables. Seconds:
//   0–4 a question, from the projector's own camera: half still to answer, one more every 0.3 s
//   4–7 the same, seen closely: asleep, awake, tense, sad, joy, clap, gold (two rows, others behind)
//   7–9 flying to the dial · 9–12 on the dial, small, one gold · 12–15 on the podium-size: three large, joy, the first crowned
//   15–17 in the dark before an answer (lit .04)
// &moods=1: a gallery instead, one figure for every moment of the game with its name under it, each starting over and over
import * as THREE from "three";
import { STAND } from "../places";
import { type Feel, MOOD_OF, type TokenMaker, type TokenPose } from "../tokens";
import type { Lab } from "./index";

export default async function (lab: Lab) {
  const q = new URLSearchParams(location.search), kind = q.get("kind") ?? "marble", n = Number(q.get("n") ?? (q.get("moods") ? 24 : 23));
  const files = import.meta.glob<Record<string, TokenMaker>>("../tokens/*.ts");
  await Promise.all(["900 80px 'Zen Maru Gothic'", "800 80px 'Shippori Mincho B1'"].map((f) => document.fonts.load(f, "0123456789"))).catch(() => {});
  const set = Object.values(await files[`../tokens/${kind}.ts`]())[0](lab.scene, Array.from({ length: n }, (_, i) => i + 1));
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const MOODS: Feel[] = ["sleep", "done", "tense", "last", "joy", "clap"];
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 8, 24), new THREE.MeshStandardMaterial({ color: 0xffc84e, metalness: 1, roughness: 0.2 })); crown.rotation.x = Math.PI / 2; crown.visible = false; lab.scene.add(crown); // stands in for the ceremony's
  const base: TokenPose = { x: 0, y: 0, z: 0, r: 0.6, glow: 0.6, gilt: 0, dull: 0, lit: 0.95, fade: 1, mood: "awake", since: 5, feel: "done", felt: 5, near: 0, fly: 0, crown: false };
  const home = (i: number) => { const per = Math.ceil(n / 2), row = Math.floor(i / per), k = i - row * per - (Math.min(per, n - row * per) - 1) / 2, gap = Math.min(2.1, 25 / per); return { x: k * gap, y: 0.57, z: 6.6 + row * 3.5 - Math.abs(k * gap) * 0.06 }; };
  const dial = (i: number) => { const a = Math.PI * (1 - (i + 0.5) / n), r = 8.7 - (i % 3) * 1.1; return { x: Math.cos(a) * r, y: 1.75 + Math.sin(a) * r, z: 0.75 }; };
  const feel = (p: TokenPose, f: Feel, s: number) => { p.feel = f; p.mood = MOOD_OF[f]; p.felt = p.since = s; };
  if (q.get("moods")) return gallery();
  return {
    length: 17,
    at(t: number) {
      lab.lit = t > 15 ? 0.04 : 0.95; crown.visible = t >= 12 && t < 15;
      if (t < 4 || t >= 15 || (t >= 7 && t < 12)) lab.look(STAND.wide); else if (t < 7) lab.look([0.5, 2.3, 20.5, 0, 1.3, 8]); else lab.look([0, 3, 15, 0, 2.6, 6]);
      set.begin(t, lab.camera);
      for (let i = 0; i < n; i++) {
        const p: TokenPose = { ...base, ...home(i), lit: lab.lit };
        if (t < 4) { const at = (i - n / 2) * 0.3, on = t > at; feel(p, on ? "done" : t > 2.5 ? "hurry" : "think", on ? Math.min(5, t - at) : 5); p.dull = on ? 0 : 1; p.glow = on ? 0.6 + 2 * Math.exp(-p.since * 3) : 0.03; }
        else if (t < 7) { const front = i < 7 ? i : -1; if (front >= 0) { p.x = (front - 3) * 1.75; p.z = 9.5; feel(p, front === 6 ? "joy" : MOODS[front], t - 4); if (front === 6) p.gilt = 1; p.dull = front === 0 ? 1 : 0; p.glow = front === 0 ? 0.03 : 0.6; } else { p.x = ((i % 8) - 3.5) * 1.9; p.z = 4 - Math.floor(i / 8) * 2; } }
        else if (t < 9) { const h = home(i), d = dial(i), u = ss(7 + (i % 6) * 0.08, 8.5 + (i % 6) * 0.08, t); p.x = h.x + (d.x - h.x) * u; p.y = h.y + (d.y - h.y) * u + Math.sin(u * Math.PI) * 6; p.z = h.z + (d.z - h.z) * u + Math.sin(u * Math.PI) * 6; p.fly = Math.sin(u * Math.PI); p.r = 0.6 - 0.14 * u; p.glow = 1; feel(p, "whee", t); }
        else if (t < 12) { Object.assign(p, dial(i)); p.r = 0.46; feel(p, t < 10 ? "tense" : i === 9 ? "joy" : Math.abs(i - 9) < 3 ? "close" : i > 20 ? "last" : "clap", t < 10 ? t - 9 : t - 10); if (i === 9 && t >= 10) { p.gilt = ss(10, 10.4, t); p.r = 0.76; p.z = 2; } p.glow = i === 9 ? 0.6 : 0.3; }
        else if (t < 15) { if (i < 3) { p.x = [0, -3, 3][i]; p.y = [2.6, 2, 1.7][i]; p.z = 6; p.r = [1.15, 0.97, 0.97][i]; p.gilt = [1, 0.12, 0.55][i]; feel(p, i ? "glad" : "joy", t - 12); p.crown = i === 0; if (!i) crown.position.set(p.x, p.y + 0.86 * p.r + 0.1, p.z); } else { feel(p, "clap", t - 12); p.z = 1; p.x = ((i % 10) - 4.5) * 1.6; p.y = 0.6 + Math.floor(i / 10) * 1.6; } }
        else { Object.assign(p, dial(i)); p.r = 0.46; feel(p, "tense", t - 15); p.glow = 0.06; p.fade = 0.25; }
        set.put(i, p);
      }
      set.end();
    },
  };

  // one of each; [what it is called, the feeling, seconds into it when the loop starts, anything else]
  function gallery() {
    const ALL: [string, Feel, number, Partial<TokenPose>?][] = [
      ["참가 전", "sleep", 5, { dull: 1 }], ["참가!", "join", 0], ["대기", "join", 9], ["설명 듣는 중", "listen", 1], ["본게임 시작!", "pump", 0], ["생각 중", "think", 1, { dull: 1 }],
      ["10초 전", "hurry", 0, { dull: 1 }], ["제출!", "done", 0], ["제출 후", "done", 9], ["다이얼로 비행", "whee", 0, { fly: 1 }], ["착지", "nervous", 0], ["두근두근", "nervous", 5],
      ["바늘 접근", "tense", 0], ["우승", "joy", 0, { gilt: 1 }], ["아깝다", "close", 0], ["꼴찌", "last", 0], ["박수·환호", "clap", 0], ["미제출", "missed", 0, { dull: 1 }],
      ["발표 전 기도", "pray", 0], ["3위", "glad", 0, { gilt: 0.55 }], ["2위", "glad", 0, { gilt: 0.12 }], ["1위 왕관", "joy", 0, { gilt: 1, crown: true }], ["성으로 비행", "soar", 0], ["성을 보고 감탄", "awe", 0],
    ];
    const COLS = 8, GX = 2.35, GY = 2.55, LOOP = 4.2, at = (i: number) => [((i % COLS) - (COLS - 1) / 2) * GX, 7.4 - Math.floor(i / COLS) * GY];
    const back = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.MeshBasicMaterial({ color: 0x0a2350, fog: false })); back.position.set(0, 5, 17); lab.scene.add(back);
    ALL.forEach(([name], i) => {
      const c = document.createElement("canvas"); c.width = 512; c.height = 96; const g = c.getContext("2d")!; g.font = "700 58px 'Apple SD Gothic Neo','Noto Sans KR',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#ffe9b0"; g.fillText(name, 256, 50);
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.43), new THREE.MeshBasicMaterial({ map, transparent: true, fog: false })), [x, y] = at(i); m.position.set(x, y - 0.98, 20); lab.scene.add(m);
    });
    crown.scale.setScalar(0.6);
    return {
      length: LOOP * 12,
      at(t: number) {
        lab.lit = 0.95; lab.look([0, 4.9, 34.7, 0, 4.9, 0]); set.begin(t, lab.camera); const u = t % LOOP; crown.visible = true;
        for (let i = 0; i < Math.min(n, ALL.length); i++) {
          const [, f, from, more] = ALL[i], [x, y] = at(i), p: TokenPose = { ...base, x, y, z: 20, r: 0.62, ...more };
          feel(p, f, from + (from ? t : u)); p.glow = p.dull ? 0.03 : 0.6 + (from ? 0 : 1.6 * Math.exp(-u * 3));
          if (f === "tense") p.near = Math.exp(-(((u % 2.1) - 1.05) ** 2) * 9); if (f === "whee") p.fly = ss(0, 0.3, u) * ss(LOOP, LOOP - 0.3, u);
          if (p.crown) crown.position.set(x, y + 0.86 * p.r + 0.06, 20);
          set.put(i, p);
        }
        set.end();
      },
    };
  }
}
