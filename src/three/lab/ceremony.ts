// The whole 表彰式 with made-up results for 23 tables. Seconds:
//   0 waiting | 3 3位 roll, 8 named | 14 2位 roll, 19 named | 25 1位 roll, 32 named (dark; light 34.3, lands 35, crown 37.1) … rest from 46
//   60 the same with ties: 62 2位 roll (three tables), 66 named | 72 1位 roll (two tables), 77 named … 95
//   100 opened partway: 1位 already named, at rest
import { h, render } from "preact";
import * as THREE from "three";
import type { Place, View } from "../../../shared/game";
import { Finale3D } from "../../Finale3D";
import { createBigTree } from "../bigtree";
import { type CeremonyState, createCeremony } from "../ceremony";
import * as friends from "../friends";
import type { Lab } from "./index";
import "../screen3d.css";

const NAMES: Record<number, string> = { 5: "営業二課とゆかいな仲間たち", 21: "これは二十文字ぴったりのチーム名ですよね", 12: "チーム・トナカイ" };
const place = (rank: number, ...n: number[]): Place => ({ rank, tables: n.map((x) => ({ n: x, name: NAMES[x] ?? `テーブル${x}`, score: 10 * rank })) });
const RUN: [number, Place[], number, boolean][] = []; // from when, the places, how many are out, drumming
const act = (t0: number, places: Place[], at: [number, number][]) => { RUN.push([t0, places, 0, false]); at.forEach(([a, b], i) => RUN.push([a, places, i + 1, true], [b, places, i + 1, false])); };
act(0, [place(3, 17), place(2, 5), place(1, 12)], [[3, 8], [14, 19], [25, 32]]);
act(60, [place(2, 3, 14, 21), place(1, 8, 19)], [[62, 66], [72, 77]]);

export default function (lab: Lab) {
  const N = 23, tables = Array.from({ length: N }, (_, i) => i + 1), tree = createBigTree(lab.scene), show = createCeremony(lab.scene, tree), bot = friends.createConcierge(lab.scene);
  const makeSanta = (friends as unknown as { createSanta?: (s: THREE.Scene, k: Lab["specks"]) => { update(o: { now: number; lit: number; pass: number | null }): void } }).createSanta, santa = makeSanta?.(lab.scene, lab.specks);
  // stand-ins for the world's balls
  const geo = new THREE.SphereGeometry(0.46, 32, 24), flat = new THREE.PlaneGeometry(0.86, 0.86), PALE = new THREE.Color(0xbfdcff), GOLD = new THREE.Color(0xffc545), BLUE = new THREE.Color(0x7db4ff), AMBER = new THREE.Color(0xffa61f);
  const balls = tables.map((n) => {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!; g.font = '900 84px "Zen Maru Gothic",sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.fillText(String(n), 64, 68);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, metalness: 0.1, envMapIntensity: 0.8 }), ink = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, color: 0x081a3d });
    const mesh = new THREE.Mesh(geo, mat), num = new THREE.Mesh(flat, ink); lab.scene.add(mesh, num); return { mesh, num, mat, ink };
  });
  let step = -1; const p = new THREE.Vector3();
  // the words, kept in step with the picture only while the page runs by itself
  document.documentElement.classList.add("night"); document.body.dataset.page = "screen";
  const over = document.createElement("div"); over.style.cssText = "position:fixed;inset:0"; document.body.append(over);
  const words = (key: number, s: CeremonyState) => render(h("div", { class: "screen screen3d with-finale", key }, h(Finale3D, { view: { finale: { total: s.ranks.length, shown: s.shown, places: s.places, drumming: s.drumming, ranks: s.ranks } } as unknown as View })), over);
  return {
    length: 120,
    at(t: number, dt: number) {
      const last = RUN.length - 1; let k = -1; RUN.forEach((r, i) => { if (t >= r[0]) k = i; }); if (t >= 100) k = 99;
      if (k !== step) {
        step = k; const [since, places, shown, drumming] = k === 99 ? [100, RUN[6][1], 3, false] : RUN[Math.min(k, last)];
        const out = places.slice(0, shown).map((x, i) => (drumming && i === shown - 1 ? { rank: x.rank, tables: x.tables.map(() => ({ n: 0, name: "", score: 0 })) } : x));
        const s: CeremonyState = { ranks: places.map((x) => x.rank), shown, drumming, places: out, tables, since: since as number, live: k !== 99 && shown > 0 };
        if (k === 99 || shown === 0) show.set(null); show.set(s); words(k === 99 ? 3 : t < 60 ? 1 : 2, s);
      }
      lab.look(show.aim(t)); const r = show.room(t); lab.lit = r.lit;
      show.update(t, dt, lab.specks); tree.update({ now: t, lit: r.lit, grow: r.tree, star: r.star, blaze: r.blaze }, lab.specks); bot.set(r.bot, t, Math.max(0.5, r.lit)); santa?.update({ now: t, lit: r.lit, pass: r.santa });
      balls.forEach((b, i) => {
        let o = show.ball(i, t, p); if (!o) o = { scale: tree.hook(i, N, p), gold: 0, glow: 0.5 };
        b.mesh.position.copy(p); b.mesh.scale.setScalar(o.scale); b.mat.color.copy(PALE).lerp(GOLD, o.gold); b.mat.emissive.copy(BLUE).lerp(AMBER, o.gold); b.mat.emissiveIntensity = o.glow;
        b.num.position.copy(lab.camera.position).sub(p).normalize().multiplyScalar(0.58 * o.scale).add(p); b.num.scale.setScalar(o.scale * 0.92); b.num.lookAt(lab.camera.position); b.ink.opacity = o.glow < 0.08 ? 0.25 : 1;
        const g = Math.min(1.4, o.glow) * 0.4; lab.specks.add(p.x, p.y, p.z, 3 * o.scale, (0.3 + 0.8 * o.gold) * g, 0.56 * g, (1 - 0.85 * o.gold) * g);
      });
    },
  };
}
