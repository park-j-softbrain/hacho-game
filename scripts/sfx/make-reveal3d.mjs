// Renders the 3D reveal's sounds (public/sfx/r3_*.mp3) from the synth below: node scripts/sfx/make-reveal3d.mjs [names, or all]
// They sit on the timeline in src/three/timing.ts: change a time there and change it here too.
// r3_santa is a recording: make-santa.mjs.
// Needs Google Chrome and ffmpeg.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const out = process.env.OUT ?? join(import.meta.dirname, "../../public/sfx");
const LUFS = { r3_bell: -20, r3_scuffle: -20, r3_blow: -16, r3_skim: -24, r3_search_full: -20, r3_search_short: -20, r3_boom: -14, r3_win: -17, r3_journey: -17, r3_last: -17, r3_answer: -24, r3_tree: -18, r3_home: -24, r3_go: -36, r3_land: -27, r3_trick: -28, r3_spin: -25, r3_down: -25, r3_hello: -27, r3_name: -23, r3_name_b: -23, r3_name_c: -23, r3_name_d: -23, r3_name_e: -23, r3_cheer: -24, r3_aww: -24, r3_grow: -22, r3_wait: -20, r3_pop: -25, r3_crown: -21, r3_hup: -36, r3_snow: -35, r3_skate: -37, r3_opening: -18, r3_opening_a: -17, r3_opening_c: -18 };
const STEREO = /^r3_opening/; // the rest are mono
// the openings that were not picked are only rendered when named, into OUT=<folder>
const MOCKS = ["r3_opening_a", "r3_opening_c"];

function synth() {
  const RATE = 44100;
  let ac, bus, seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tone = (f, d, v, { type = "sine", to, a = 0.004, at = 0 } = {}) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + d);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(v, at + a); g.gain.exponentialRampToValueAtTime(0.0001, at + d); o.connect(g).connect(bus); o.start(at); o.stop(at + d + 0.05);
  };
  const noise = (d, v, f0, f1, { a = 0.01, q = 0.8, type = "bandpass", at = 0 } = {}) => {
    const n = Math.ceil(RATE * d), buf = ac.createBuffer(1, n, RATE), x = buf.getChannelData(0); for (let i = 0; i < n; i++) x[i] = rnd() * 2 - 1;
    const b = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); b.buffer = buf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + d);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(v, at + a); g.gain.exponentialRampToValueAtTime(0.0001, at + d); b.connect(f).connect(g).connect(bus); b.start(at);
  };
  const bell = (f, v, d = 1.6, at = 0) => { tone(f, d, v, { at }); tone(f * 2.76, d * 0.45, v * 0.3, { at }); tone(f * 5.4, d * 0.2, v * 0.12, { at }); };
  const note = (n) => 440 * 2 ** (([0, 2, 4, 7, 9][n % 5] + 12 * Math.floor(n / 5) - 5) / 12);
  // dark − needle, and the heartbeats before boom
  const search = (d, dark, turns) => {
    tone(55, d, 0.22, { type: "sawtooth", to: 116, a: d * 0.8 }); noise(d, 0.16, 300, 5000, { a: d * 0.95, q: 1 });
    const f = (t) => Math.floor((0.5 - 0.47 * Math.cos((t / d) * Math.PI * turns)) * 60);
    for (let t = 0.01, last = f(0); t < d; t += 0.005) if (f(t) !== last) { last = f(t); tone(1900, 0.035, 0.07, { type: "triangle", at: t }); }
    for (let t = d + 0.25; t < d + dark - 0.3; t += 0.62) { tone(58, 0.2, 0.6, { to: 40, at: t }); tone(52, 0.22, 0.4, { to: 36, at: t + 0.17 }); }
  };

  // --- the opening flight, on the times of three/room.ts and world.ts stand(): the door rattles 0–0.5 and swings open 0.42–1.5, the
  // friends take off 0.9–1.7 and burst out of the doorway at 2.05, over the lake to 4.4, between the trees 4.6–7.8, up over them at 8.05,
  // the dial comes in sight at 9.3, they touch down 11–11.45, and all is still at 11.55.
  const pan = (p, f) => { const keep = bus, n = ac.createStereoPanner(); n.pan.value = p; n.connect(keep); bus = n; f(); bus = keep; };
  const N = (m) => 440 * 2 ** ((m - 69) / 12);
  // a held voice through a lowpass: horn (few saws, brighter as it speaks), strings and choir (many, slow)
  const voice = (f, d, v, { at = 0, a = 0.03, rel = 0.12, cut = 1800, from = 500, n = 3, spread = 5, type = "sawtooth", vib = 0 } = {}) => {
    const g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.6; lp.frequency.setValueAtTime(from, at); lp.frequency.linearRampToValueAtTime(cut, at + a * 1.6); lp.frequency.linearRampToValueAtTime(cut * 0.6, at + d + rel);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + a); g.gain.setValueAtTime(v, Math.max(at + a, at + d - 0.02)); g.gain.linearRampToValueAtTime(0, at + d + rel); lp.connect(g).connect(bus);
    for (let i = 0; i < n; i++) { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = (i - (n - 1) / 2) * spread;
      if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5 + i * 0.3; lg.gain.value = vib; l.connect(lg).connect(o.detune); l.start(at); l.stop(at + d + rel); }
      o.connect(lp); o.start(at); o.stop(at + d + rel + 0.02); }
  };
  const box = (m, v, at, d = 1.4) => { const f = N(m); tone(f, d, v, { at, a: 0.002 }); tone(f * 3.01, d * 0.35, v * 0.28, { at, a: 0.002 }); tone(f * 6.2, 0.09, v * 0.2, { at, a: 0.001 }); };
  const harp = (m, v, at, d = 1.6) => { tone(N(m), d, v, { type: "triangle", at, a: 0.003 }); tone(N(m) * 2, d * 0.4, v * 0.25, { at, a: 0.002 }); };
  const timp = (m, v, at, d = 0.9) => { tone(N(m) * 1.06, d, v, { to: N(m), at, a: 0.003 }); tone(N(m) * 1.5, d * 0.4, v * 0.3, { at }); noise(0.05, v * 0.35, 900, 300, { at, a: 0.002 }); };
  const jingle = (v, at) => { noise(0.13, v, 9000, 8200, { at, a: 0.003, q: 2.5 }); for (const f of [5210, 6480, 7930]) tone(f * (1 + rnd() * 0.02), 0.11, v * 0.16, { at, a: 0.001 }); };
  const cymbal = (v, at, d = 2.2) => { noise(d, v, 6500, 9500, { at, a: 0.004, q: 0.4 }); noise(d * 0.5, v * 0.6, 3200, 5200, { at, a: 0.004, q: 0.5 }); };
  // what can be seen happening; `wood` for the door, `pops` for the little ones, `wind` for the ride, `ice` for the landing
  const TREES = [4.62, 4.98, 5.3, 5.66, 5.98, 6.3, 6.66, 7.02, 7.36, 7.7];
  const foley = ({ wood = 1, pops = 1, wind = 1, ice = 1 }) => {
    for (let i = 0; i < 6; i++) { const at = 0.02 + i * 0.082, v = wood * (0.2 + 0.05 * (i % 2)); tone(170 + 40 * (i % 2), 0.07, v, { to: 95, at, a: 0.002 }); noise(0.05, v * 0.9, 1500, 600, { at, a: 0.001, q: 1.4 }); tone(2700, 0.03, v * 0.12, { type: "square", at, a: 0.001 }); } // the latch rattling
    tone(120, 0.32, 0.55 * wood, { to: 55, at: 0.46, a: 0.003 }); noise(0.18, 0.4 * wood, 900, 250, { at: 0.46, a: 0.002 }); // it gives
    voice(92, 0.75, 0.05 * wood, { at: 0.5, a: 0.15, cut: 900, from: 300, n: 2, spread: 40, vib: 45 }); // hinges
    noise(1.7, 0.26 * wind, 500, 2600, { at: 0.55, a: 1.2, q: 0.5 }); // the cold comes in
    for (let i = 0; i < 23; i++) pan(-0.8 + 1.6 * ((i % 12) / 11), () => { const at = 0.9 + ((i * 0.618034) % 1) * 0.75, f = 420 * 2 ** ((i % 7) / 7); tone(f, 0.13, 0.085 * pops, { to: f * 1.9, at, a: 0.006 }); });
    noise(1.5, 0.42 * wind, 700, 3600, { at: 1.55, a: 0.5, q: 0.6 }); tone(66, 1, 0.5 * wind, { to: 38, at: 2.02, a: 0.02 }); // out of the doorway
    noise(3, 0.12 * wind, 500, 1500, { at: 2.6, a: 1, q: 0.5 });
    TREES.forEach((at, i) => pan(i % 2 ? 0.85 : -0.85, () => noise(0.46, 0.2 * wind, 2400, 480, { at: at - 0.16, a: 0.17, q: 0.9 })));
    noise(1.9, 0.26 * wind, 500, 4200, { at: 7.3, a: 0.85, q: 0.6 }); noise(2.2, 0.13 * wind, 2600, 600, { at: 9.1, a: 0.5, q: 0.5 }); // up over the trees, and down
    for (let k = 0; k < 9; k++) pan(-0.7 + 1.4 * (k / 8), () => { const at = 11 + k * 0.05; tone(1500 + 210 * k, 0.09, 0.1 * ice, { to: 900 + 120 * k, at, a: 0.001 }); noise(0.05, 0.12 * ice, 5200, 3000, { at, a: 0.001, q: 1.2 }); tone(150, 0.1, 0.12 * ice, { to: 80, at, a: 0.002 }); });
  };
  const peep = (f, to, d, at, v = 0.22) => { tone(f, d, v, { to, at, a: 0.015, type: "triangle" }); tone(f * 2, d * 0.8, v * 0.25, { to: to * 2, at, a: 0.015 }); }; // a little one's voice
  const LAND = [74, 76, 78, 81, 83, 86, 88, 90, 93]; // a note for each that touches down

  // the cartoon fight: bonks on wood, slaps, thuds, squeaks and boings, at no fixed beat
  const thud = (at, v) => { tone(170, 0.14, v, { to: 65, at, a: 0.002 }); noise(0.07, v * 0.6, 900, 300, { at, a: 0.001 }); };
  const scuffle = (from, till, v) => {
    noise(till - from, 0.12 * v, 700, 1300, { at: from, a: 0.12, q: 0.6 });
    for (let t = from, i = 0; t < till; i++, t += 0.07 + 0.085 * rnd()) { const k = i % 6, u = v * (0.75 + 0.4 * rnd());
      if (k === 0 || k === 3) thud(t, 0.55 * u); else if (k === 1) { const f = 620 + 500 * rnd(); tone(f, 0.1, 0.34 * u, { at: t, a: 0.001 }); tone(f * 2.7, 0.04, 0.16 * u, { at: t, a: 0.001 }); }
      else if (k === 2) noise(0.05, 0.6 * u, 2600, 1300, { at: t, a: 0.001, q: 0.9 }); else if (k === 4) peep(700 + 500 * rnd(), 1300 + 500 * rnd(), 0.1, t, 0.16 * u); else tone(210, 0.2, 0.26 * u, { to: 520, at: t, a: 0.004, type: "triangle" }); }
  };

  const SOUNDS = {
    // a table's answer is in: its friend hops, and a bell. Played higher the more tables have answered (Screen3D.tsx)
    r3_answer: [1.3, () => { tone(392, 0.12, 0.3, { to: 784, a: 0.006 }); noise(0.6, 0.13, 700, 3400, { a: 0.3, q: 1.4 }); tone(150, 0.1, 0.25, { to: 75, at: 0.8, a: 0.002 }); bell(784, 0.3, 0.9, 0.09); bell(1174.7, 0.18, 0.8, 0.16); noise(0.25, 0.05, 6000, 9500, { at: 0.1, a: 0.02 }); }],
    // 全問終了: from the ice to the tree. They leave at 0–0.4, fly highest at 1.5 and hang by 2.4–3
    r3_tree: [6, () => {
      for (let k = 0; k < 9; k++) { const at = 0.05 + k * 0.05; tone(330 * 2 ** (k / 9), 0.14, 0.12, { to: 660 * 2 ** (k / 9), at, a: 0.006 }); }
      noise(2.6, 0.3, 380, 3800, { at: 0.15, a: 1.3, q: 0.7 }); noise(1.6, 0.12, 3800, 900, { at: 1.4, a: 0.3, q: 0.6 });
      for (const [i, m] of [50, 57, 62, 66].entries()) voice(N(m), 2.2, 0.03, { at: 0.2, a: 1.4, cut: 1500, spread: 8, rel: 0.5 + i * 0.05 });
      for (let i = 0; i < 16; i++) harp([62, 64, 66, 69, 71][i % 5] + 12 * Math.floor(i / 5), 0.05 + 0.004 * i, 0.55 + i * 0.105, 1.2);
      LAND.forEach((m, k) => box(m, 0.13, 2.35 + k * 0.075, 1.6)); for (let k = 0; k < 9; k++) jingle(0.05, 2.35 + k * 0.075);
      timp(38, 0.4, 3.1, 1.4); for (const m of [50, 57, 62, 66, 69, 74]) voice(N(m), 1.2, 0.035, { at: 3.08, a: 0.06, cut: 2300, rel: 1.3 }); for (const [i, m] of [86, 90, 93, 98].entries()) box(m, 0.12, 3.1 + i * 0.09, 2.2); cymbal(0.05, 3.1);
    }],
    // one friend: off to the dial (it flies for 1.5 s), and down on it with a bump, seeing stars. Played higher for each one after
    r3_go: [1.7, () => { tone(330, 0.2, 0.3, { to: 720, a: 0.01, type: "triangle" }); noise(1.45, 0.3, 500, 3200, { a: 0.8, q: 1.5 }); }],
    r3_land: [1.4, () => { bell(523.3, 0.3, 1.1); tone(210, 0.12, 0.35, { to: 90, a: 0.002 }); for (let i = 0; i < 3; i++) tone(1568 + 260 * i, 0.14, 0.05, { at: 0.16 + i * 0.13, type: "triangle" }); }],
    r3_trick: [1.5, () => { peep(430, 860, 0.16, 0.01, 0.16); noise(0.42, 0.4, 600, 3600, { a: 0.22, q: 1.3 }); noise(0.42, 0.32, 3400, 700, { at: 0.36, a: 0.1, q: 1.3 }); tone(160, 0.13, 0.5, { to: 70, at: 0.8, a: 0.002 }); noise(0.07, 0.25, 1400, 700, { at: 0.8, a: 0.002 }); }],
    // a scratched record over a small beat, then held: a chord and a glint
    r3_spin: [3.2, () => {
      const scratch = (at, d, f0, f1, v) => { voice(f0 / 4, d * 0.8, v * 0.35, { at, a: 0.01, cut: f1, from: f0, n: 2, spread: 30, rel: 0.02 }); noise(d, v, f0, f1, { at, a: d * 0.3, q: 2.2 }); };
      for (let b = 0; b < 4; b++) { const at = 0.1 + b * 0.42; tone(130, 0.16, 0.5, { to: 48, at, a: 0.002 }); noise(0.09, 0.2, 2200, 1500, { at: at + 0.21, a: 0.001 }); scratch(at, 0.15, 700, 2300, 0.3); scratch(at + 0.16, 0.12, 2300, 800, 0.24); if (b % 2) scratch(at + 0.3, 0.1, 900, 2600, 0.26); }
      for (const m of [62, 66, 69, 74]) voice(N(m), 0.22, 0.09, { at: 1.85, a: 0.01, cut: 2600, rel: 0.25 }); tone(110, 0.3, 0.6, { to: 50, at: 1.85, a: 0.002 }); box(93, 0.16, 1.93, 1.1); box(98, 0.13, 2.01, 1.1);
    }],
    r3_down: [2, () => { noise(1.1, 0.3, 2600, 450, { a: 0.3, q: 0.8 }); voice(700, 0.5, 0.05, { a: 0.05, cut: 2500, n: 2, type: "triangle" }); for (let k = 0; k < 9; k++) { const at = 1 + k * 0.04; tone(620 + 60 * k, 0.1, 0.1, { to: 420, at, a: 0.002 }); tone(140, 0.09, 0.12, { to: 80, at, a: 0.002 }); } }],
    r3_hello: [1, () => { peep(520, 780, 0.13, 0.05); peep(700, 1050, 0.2, 0.24); tone(180, 0.1, 0.3, { to: 85, at: 0.62, a: 0.002 }); }], // up it hops, and down at .65
    // three/timing.ts CALL: up through the air, onto the wooden board at .6, and a little fanfare of bells
    r3_name: [3, () => {
      noise(0.55, 0.14, 700, 3200, { a: 0.4, q: 0.9 }); [74, 78, 81, 86].forEach((m, i) => harp(m, 0.13, 0.08 + i * 0.12, 0.7));
      tone(210, 0.12, 0.4, { to: 95, at: 0.6, a: 0.002 }); noise(0.06, 0.22, 1300, 600, { at: 0.6, a: 0.001, q: 1.2 });
      [[86, 0.62], [90, 0.62], [93, 0.76], [98, 0.92]].forEach(([m, at]) => box(m, 0.17, at, 1.7)); bell(N(74), 0.2, 2, 0.62); jingle(0.2, 0.62); jingle(0.13, 0.78); peep(620, 980, 0.18, 1.05);
    }],
    // the other ways to arrive (timing.ts CALL_LOOKS), each landing at .6 too
    r3_name_b: [3.2, () => { // from high above, with snow: a music box high up, trickling down and ringing on
      noise(0.6, 0.12, 5200, 1500, { a: 0.1, q: 1 }); [105, 102, 98, 95, 93].forEach((m, i) => box(m, 0.11, 0.05 + i * 0.1, 0.7));
      tone(190, 0.1, 0.22, { to: 95, at: 0.6, a: 0.002 }); [[98, 0.6], [102, 0.72], [105, 0.84], [110, 1.02], [105, 1.24], [107, 1.4]].forEach(([m, at]) => box(m, 0.14, at, 1.6)); for (let i = 0; i < 9; i++) tone(N(98 + [0, 4, 7, 12][(i * 3) % 4]), 0.5, 0.025, { at: 0.75 + i * 0.13, a: 0.002 }); jingle(0.1, 0.6);
    }],
    r3_name_c: [2.8, () => { // a cartwheel and a proud bow: a little fanfare for toy trumpets
      noise(0.5, 0.12, 500, 2600, { a: 0.35, q: 0.9 }); for (let i = 0; i < 5; i++) noise(0.05, 0.13 + 0.05 * i, 1900, 1300, { at: 0.12 + i * 0.09, a: 0.001, q: 0.8 });
      const brass = (m, at, d, v = 0.13) => { for (const h of [0, -8, -5]) voice(N(m + h), d, h ? v * 0.6 : v, { at, a: 0.018, cut: 3000, from: 900, rel: 0.09, vib: d > 0.4 ? 9 : 0 }); };
      timp(50, 0.4, 0.6); cymbal(0.09, 0.6, 1.2); brass(74, 0.6, 0.1); brass(74, 0.76, 0.08); brass(74, 0.88, 0.08); brass(78, 1, 0.16); brass(81, 1.22, 0.7, 0.15); timp(50, 0.3, 1.22);
    }],
    r3_name_d: [3, () => { // winding round: harp runs up and round, with a sweep at the landing
      [62, 66, 69, 74, 78, 81].forEach((m, i) => harp(m, 0.13, 0.03 + i * 0.09, 0.9)); noise(0.55, 0.09, 900, 2800, { a: 0.4, q: 1.2 });
      tone(200, 0.1, 0.25, { to: 95, at: 0.6, a: 0.002 }); [86, 83, 81, 78, 81, 83, 86, 90].forEach((m, i) => harp(m, 0.14, 0.6 + i * 0.085, 1.1)); for (const [i, m] of [74, 78, 81, 86, 93].entries()) harp(m, 0.12, 1.34 + i * 0.025, 1.8); jingle(0.1, 1.34);
    }],
    r3_name_e: [2.8, () => { // right past the audience, then clapping: a bouncing xylophone and small hands
      const xylo = (m, v, at) => { tone(N(m), 0.24, v, { at, a: 0.001 }); tone(N(m) * 3, 0.07, v * 0.45, { at, a: 0.001 }); noise(0.015, v * 0.5, 3000, 2400, { at, a: 0.001 }); };
      tone(260, 0.55, 0.12, { to: 900, a: 0.3, type: "triangle" }); noise(0.55, 0.1, 500, 3500, { a: 0.42, q: 1 }); tone(230, 0.12, 0.35, { to: 85, at: 0.6, a: 0.002 });
      [[86, 0.6], [81, 0.72], [86, 0.84], [90, 0.96], [93, 1.08], [90, 1.2], [93, 1.32], [98, 1.5], [98, 1.6]].forEach(([m, at]) => xylo(m, 0.24, at));
      for (let h = 0; h < 5; h++) for (let t = 0.7 + h * 0.016; t < 1.9; t += 0.24) noise(0.04, 0.1 * (1 - (t - 0.7) / 1.7), 1500 + 160 * h, 1100, { at: t + rnd() * 0.02, a: 0.001, q: 1.2 }); peep(700, 1100, 0.15, 1.7);
    }],
    r3_cheer: [3.2, () => {
      for (let i = 0; i < 14; i++) { const beat = 0.185 + 0.012 * (i % 5); for (let t = 0.02 * i; t < 2.5; t += beat) { const v = 0.11 * Math.min(1, t * 4 + 0.4) * (1 - (t / 2.6) ** 3); noise(0.045, v, 1500 + 130 * i, 1100, { at: t + rnd() * 0.03, a: 0.001, q: 1.2 }); } }
      for (let i = 0; i < 11; i++) { const f = 480 * 2 ** ((i % 6) / 6); peep(f, f * 1.55, 0.22, 0.05 + i * 0.09 + rnd() * 0.05, 0.09); }
    }],
    r3_aww: [2.2, () => { for (let i = 0; i < 5; i++) { const f = 560 * 2 ** ((i * 2) / 12); tone(f * 1.1, 0.95, 0.1, { to: f * 0.62, at: 0.05 + i * 0.05, a: 0.1, type: "triangle" }); } for (const [i, m] of [66, 65, 64, 62].entries()) voice(N(m), i === 3 ? 0.6 : 0.16, 0.12, { at: 0.75 + i * 0.22, a: 0.02, cut: 1100, from: 400, n: 2, vib: i === 3 ? 30 : 0 }); }],
    // three/ornaments.ts: it flies for 1.7 s, then its small ones open between 1.85 and 3
    r3_grow: [4.6, () => {
      noise(1.7, 0.16, 1200, 5200, { a: 1, q: 0.9 }); for (let i = 0; i < 14; i++) tone(N(86 + [0, 2, 4, 7, 9][i % 5] + 12 * Math.floor(i / 10)), 0.4, 0.045, { at: 0.08 + i * 0.112, a: 0.003 });
      bell(N(74), 0.32, 2.4, 1.7); bell(N(81), 0.2, 2.2, 1.76); for (let i = 0; i < 16; i++) box([78, 81, 83, 86, 88, 90][(i * 5) % 6] + (i > 8 ? 12 : 0), 0.05, 1.85 + i * 0.072, 0.9);
    }],
    r3_wait: [2.6, () => { for (let t = 0, i = 0; t < 1.92; i++) { const v = 0.1 + 0.3 * (t / 1.92) ** 1.6; noise(0.07, v, 1900 + 300 * (i % 2), 1300, { at: t, a: 0.001, q: 0.7 }); tone(185, 0.06, v * 0.6, { to: 150, at: t, a: 0.001 }); t += 0.052 + 0.006 * rnd(); } tone(65, 1.95, 0.25, { to: 98, a: 1.6 }); noise(0.3, 0.3, 7000, 9000, { at: 1.95, a: 0.002, q: 0.5 }); }],
    // a firework that bursts at 0
    r3_pop: [2, () => { tone(95, 0.5, 0.8, { to: 34, a: 0.002 }); noise(0.35, 0.5, 1800, 200, { type: "lowpass", a: 0.002 }); for (let i = 0; i < 40; i++) noise(0.02, 0.09 * (1 - i / 44), 3500 + 3000 * rnd(), 3000, { at: 0.16 + i * 0.028 + rnd() * 0.03, a: 0.001, q: 2 }); }],
    r3_crown: [3, () => { [86, 90, 93, 98, 102].forEach((m, i) => box(m, 0.16, i * 0.055, 2)); bell(N(74), 0.25, 2.6); jingle(0.2, 0.02); cymbal(0.08, 0, 2); }],
    r3_hup: [1, () => { peep(430, 900, 0.17, 0.01); peep(900, 760, 0.1, 0.2, 0.1); }],
    r3_snow: [1, () => { noise(0.4, 0.6, 1500, 300, { a: 0.006, q: 0.5 }); tone(120, 0.16, 0.5, { to: 60, a: 0.003 }); noise(0.5, 0.12, 4500, 2500, { at: 0.08, a: 0.05, q: 0.7 }); }],
    r3_skate: [4.5, () => { for (let i = 0; i < 7; i++) noise(0.62, 0.3 * (1 - i / 9), 3000 + 500 * (i % 2), 5200, { at: i * 0.55, a: 0.22, q: 1.8 }); }],
    // the way back from the tree to the ice
    r3_home: [4, () => { noise(2.7, 0.3, 3000, 420, { at: 0.1, a: 0.9, q: 0.7 }); for (let i = 0; i < 12; i++) harp([62, 64, 66, 69, 71][(11 - i) % 5] + 12 * Math.floor((11 - i) / 5), 0.07, 0.35 + i * 0.12, 1); for (let k = 0; k < 9; k++) tone(700 + 70 * k, 0.1, 0.09, { to: 480 + 50 * k, at: 2.3 + k * 0.06, a: 0.002 }); }],
    // A: a sleigh ride. 6/8 with a beat every 0.5 s, so that 2.05, 8.05 and 11.55 are all beats
    r3_opening_a: [15, () => {
      foley({ wind: 0.8, ice: 0.8 });
      for (let i = 0; i < 9; i++) timp(45, 0.1 + 0.035 * i, 1.05 + i * 0.111, 0.3);
      for (let i = 0; i < 6; i++) voice(N([57, 61, 64, 69, 73, 76][i]), 0.98 - i * 0.14, 0.022 + 0.004 * i, { at: 1.05 + i * 0.14, a: 0.1, cut: 2200, rel: 0.05 });
      const CH = [[38, 62, 66, 69], [43, 62, 67, 71], [47, 62, 66, 71], [43, 62, 67, 71], [40, 64, 67, 71], [45, 61, 64, 69], [46, 62, 65, 70], [48, 64, 67, 72], [50, 66, 69, 74]];
      CH.forEach(([b, ...c], s) => { const t = 2.05 + s, up = s > 5 ? 1.25 : s > 2 ? 0.8 : 1;
        for (let u = 0; u < 6; u++) { const at = t + u / 6, on = u % 3 === 0; if (u % 3 !== 1) for (const m of c) voice(N(m), 0.09, (on ? 0.04 : 0.026) * up, { at, a: 0.008, cut: 2600, from: 1400, n: 2, rel: 0.05 }); pan(0.35, () => jingle((on ? 0.12 : u % 3 === 2 ? 0.08 : 0.045) * up, at)); }
        for (const h of [0, 0.5]) { timp(h ? b + (b < 43 ? 7 : -5) : b, (h ? 0.22 : 0.36) * up, t + h, 0.5); tone(N(b), 0.4, 0.2 * up, { type: "triangle", at: t + h, a: 0.01 }); }
        for (const m of c) voice(N(m), 0.94, 0.013 * up, { at: t, a: 0.12, cut: 1700, n: 4, spread: 9, rel: 0.12 }); });
      const TUNE = [[74, 2], [78, 1], [81, 3], [83, 2], [81, 1], [79, 3], [78, 2], [79, 1], [81, 2], [78, 1], [74, 2], [76, 1], [74, 3], [76, 2], [78, 1], [79, 2], [76, 1], [81, 2], [83, 1], [85, 2], [81, 1], [86, 4], [82, 2], [84, 2], [86, 1], [88, 3], [90, 4], [86, 2]];
      let u = 0; for (const [m, d] of TUNE) { const at = 2.05 + u / 6, lift = u >= 36 ? 1.25 : 1; voice(N(m - 12), d / 6 - 0.03, 0.075 * lift, { at, a: 0.025, cut: 2300 * lift, from: 700, n: 3, spread: 6, vib: d > 2 ? 9 : 0, rel: 0.07 }); if (u >= 36) voice(N(m), d / 6 - 0.03, 0.03, { at, a: 0.03, cut: 3200, n: 3, vib: 8 }); pan(-0.3, () => box(m + 12, 0.05 * lift, at, 0.9)); u += d; }
      for (const t of [2.05, 8.05]) { cymbal(0.16, t); timp(38, 0.6, t, 1.4); }
      LAND.forEach((m, k) => pan(-0.6 + 1.2 * (k / 8), () => box(m, 0.12, 11 + k * 0.05, 1.2)));
      timp(38, 0.75, 11.55, 1.6); cymbal(0.16, 11.55, 2.6); for (const m of [38, 50, 57, 62, 66, 69, 74]) voice(N(m), 0.9, 0.045, { at: 11.55, a: 0.03, cut: 2600, rel: 1.3 }); for (const [i, m] of [86, 90, 93, 98].entries()) box(m, 0.13, 11.6 + i * 0.07, 2.4); jingle(0.16, 11.55); jingle(0.1, 11.72); jingle(0.12, 11.88);
    }],
    // B, the one picked: a music box and a choir, in three. The box is wound up as the door rattles
    r3_opening: [15.5, () => {
      foley({ wood: 0.7, wind: 0.55, pops: 0.8, ice: 0.6 });
      for (let i = 0; i < 10; i++) { tone(2300 + 60 * i, 0.025, 0.12, { type: "square", at: 0.06 + i * 0.075, a: 0.001 }); }
      for (let i = 0; i < 20; i++) pan(-0.7 + 1.4 * (i / 19), () => harp([57, 59, 61, 64, 66][i % 5] + 12 * Math.floor(i / 5), 0.05 + 0.005 * i, 1.0 + i * 0.052, 1.5));
      const CH = [[38, 57, 62, 66, 69], [47, 57, 62, 66, 71], [43, 59, 62, 66, 71], [45, 57, 61, 64, 69], [46, 58, 62, 65, 69], [45, 57, 62, 64, 69]];
      CH.forEach(([b, ...c], s) => { const t = 2.05 + s * 1.5, up = s > 3 ? 1.3 : 0.85 + s * 0.05; tone(N(b), 1.5, 0.2 * up, { type: "triangle", at: t, a: 0.02 }); tone(N(b + 12), 1.2, 0.09, { at: t, a: 0.02 });
        for (const m of c) { voice(N(m), 1.42, 0.02 * up, { at: t, a: 0.32, cut: 1050, from: 600, n: 4, spread: 12, vib: 10, rel: 0.35 }); if (s > 3) voice(N(m + 12), 1.42, 0.011, { at: t, a: 0.3, cut: 2000, n: 3, spread: 12, vib: 12, rel: 0.35 }); }
        for (const h of [0.5, 1]) for (const m of c.slice(1)) harp(m, 0.05 * up, t + h, 0.8); });
      const TUNE = [[90, 2], [93, 1], [90, 1], [88, 1], [86, 1], [88, 3], [83, 3], [86, 2], [88, 1], [90, 1], [91, 1], [90, 1], [88, 4], [85, 2], [89, 2], [93, 1], [94, 1], [93, 1], [89, 1], [88, 3], [93, 3]];
      let u = 0; for (const [m, d] of TUNE) { const at = 2.05 + u / 4; pan(-0.2, () => box(m, 0.17, at, 1.7)); pan(0.3, () => box(m - 12, 0.07, at, 1.4)); u += d; }
      for (let i = 0; i < 34; i++) pan(rnd() * 1.6 - 0.8, () => tone(N(98 + [0, 2, 4, 7, 9][i % 5]), 0.5, 0.012, { at: 2.4 + i * 0.25 + rnd() * 0.1, a: 0.003 }));
      for (let i = 0; i < 12; i++) harp([58, 62, 65, 69][i % 4] + 12 * Math.floor(i / 4), 0.06, 7.5 + i * 0.046, 1.4); cymbal(0.05, 8.05, 3);
      LAND.forEach((m, k) => pan(-0.6 + 1.2 * (k / 8), () => box(m, 0.15, 11 + k * 0.05, 1.6)));
      tone(N(38), 2.6, 0.3, { type: "triangle", at: 11.55, a: 0.01 }); for (const m of [50, 57, 62, 66, 69, 74]) voice(N(m), 1.2, 0.028, { at: 11.55, a: 0.12, cut: 1500, n: 4, spread: 12, vib: 10, rel: 1.6 }); for (const [i, m] of [74, 81, 86, 90, 98].entries()) box(m, 0.15, 11.55 + i * 0.1, 2.8); bell(N(74), 0.12, 2.6, 11.55);
    }],
    // C: mostly what is on the screen: the door, the wind, the trees going by, the little ones' voices
    r3_opening_c: [15, () => {
      foley({ wood: 1.7, wind: 1.7, pops: 0.9, ice: 2 });
      const chirp = (i, at, v = 0.12) => pan(((i * 7) % 11) / 5.5 - 1, () => { const f = 520 * 2 ** ((i % 6) / 6); voice(f, 0.07, v, { at, a: 0.02, cut: 2600, from: 900, n: 2, type: "triangle", rel: 0.05 }); tone(f, 0.17, v, { to: f * (i % 3 ? 1.6 : 0.75), at: at + 0.02, a: 0.02, type: "triangle" }); });
      for (let i = 0; i < 5; i++) chirp(i, 0.12 + i * 0.13, 0.09); for (let i = 0; i < 14; i++) chirp(i + 2, 1.15 + i * 0.07); // 「わーっ」 out of the door
      [3.1, 3.32, 4.2, 5.12, 5.3, 6.15, 6.9, 7.05].forEach((t, i) => chirp(i * 3 + 1, t, 0.08)); for (let i = 0; i < 9; i++) chirp(i + 4, 7.85 + i * 0.075, 0.1);
      voice(N(38), 5.6, 0.05, { at: 2.05, a: 0.8, cut: 420, from: 200, n: 4, spread: 10, rel: 0.4 }); for (const m of [57, 62, 64]) voice(N(m), 5.4, 0.016, { at: 2.4, a: 1.4, cut: 900, n: 3, spread: 10, rel: 0.5 });
      for (let i = 0; i < 40; i++) pan(0.3, () => jingle(i % 4 === 0 ? 0.075 : 0.035, 2.05 + i * 0.2235));
      tone(55, 1.6, 0.5, { to: 32, at: 8.05, a: 0.01 }); for (const m of [46, 58, 62, 65, 69, 74]) voice(N(m), 2.6, 0.028, { at: 8.0, a: 0.5, cut: 1900, n: 4, spread: 10, rel: 0.6 }); // the sky opens
      LAND.forEach((m, k) => box(m + 12, 0.06, 11 + k * 0.05, 1)); chirp(3, 11.62, 0.1); chirp(8, 11.74, 0.1);
      for (const m of [50, 57, 62, 66, 69]) voice(N(m), 0.8, 0.03, { at: 11.55, a: 0.05, cut: 1900, rel: 1.4 }); timp(38, 0.5, 11.55, 1.4); for (const [i, m] of [86, 93, 98].entries()) box(m, 0.11, 11.6 + i * 0.09, 2.2);
    }],
    r3_skim: [6.5, () => { noise(4, 0.16, 180, 900, { a: 1.6, q: 0.6 }); for (const f of [110, 164.8, 220, 277.2]) tone(f, 4.2, 0.05, { type: "triangle", a: 1.5 }); }],
    r3_search_full: [4.5, () => search(3.1, 1.4, 3.2)],
    r3_search_short: [2.8, () => search(2, 0.8, 2.35)],
    // the flight to the castle; 0 is 0.2 s before TAKEOFF. The cloud on the saddle is at 3.1, the pass runs to 5.85 (REVEAL) with a thin cloud at 5.1, the title comes at 7.95
    r3_journey: [10.3, () => {
      noise(1.3, 0.3, 200, 4200, { a: 1, q: 0.9 }); tone(62, 1.2, 0.35, { to: 190, a: 0.9 }); // off
      noise(2.3, 0.2, 700, 3800, { a: 1.7, q: 0.7, at: 0.9 }); noise(1.1, 0.24, 4200, 600, { a: 0.3, q: 0.6, at: 2.75 }); // over the ice and the trees, through the cloud on the saddle
      noise(2.8, 0.26, 420, 5200, { a: 2.4, q: 0.8, at: 3.3 }); for (let i = 0; i < 7; i++) noise(0.34, 0.16, 2600, 500, { a: 0.12, q: 1.1, at: 3.5 + i * 0.32 }); // walls rushing by
      // a pulse that climbs a step at a time: D, F, G, A, C, D
      [146.8, 174.6, 196, 220, 261.6, 293.7].forEach((f, s) => { for (let i = 0; i < 4; i++) { const t = 0.75 + s * 0.848 + i * 0.212, v = 0.045 + 0.012 * s; tone(f * (i % 2 ? 1.5 : 1), 0.3, v, { type: "sawtooth", a: 0.008, at: t }); tone(f / 2, 0.24, v * 1.8, { type: "triangle", a: 0.006, at: t }); if (i === 0) tone(82, 0.4, 0.3 + s * 0.05, { to: 44, at: t }); } });
      for (let i = 0; i < 30; i++) bell(note(5 + Math.floor(i / 2) + (i % 3)), 0.02 + 0.0016 * i, 0.7, 0.8 + i * 0.167); // the comets
      // out over the gulf: it opens wide
      tone(98, 2.6, 0.6, { to: 36, at: 5.8 }); noise(2.4, 0.26, 7000, 900, { a: 0.02, q: 0.5, at: 5.8 });
      [73.4, 146.8, 220, 293.7, 370, 440, 587.3].forEach((f, i) => { for (const d of [0.997, 1.003]) tone(f * d, 3.2, 0.055, { type: i < 4 ? "sawtooth" : "triangle", a: 0.18 + 0.05 * i, at: 5.8 }); });
      [2, 5, 7, 9, 12, 14].forEach((n, i) => bell(note(n + 5), 0.09, 2.2, 5.9 + i * 0.11));
      noise(1.35, 0.12, 900, 7000, { a: 1.15, q: 0.8, at: 6.65 }); // up to the title
    }],
    r3_boom: [6, () => { tone(120, 2.6, 0.9, { to: 27 }); noise(2.2, 0.7, 5000, 90, { type: "lowpass", a: 0.004 }); [220, 277.2, 329.6, 440, 554.4, 659.3].forEach((f, i) => { tone(f, 3.6, 0.07, { type: "sawtooth", a: 0.03 }); bell(f * 2, 0.08, 3, 0.1 + i * 0.05); }); }],
    // 「最終問題」: a roll that swells, a hit as the words land, horns climbing in fifths, and glitter as the gold runs along the dial
    r3_last: [4.6, () => {
      for (let t = 0, i = 0; t < 0.5; i++, t += 0.052) timp(38, 0.1 + 0.4 * (t / 0.5) ** 1.5, t, 0.3);
      noise(0.55, 0.2, 2500, 8500, { a: 0.5, q: 0.6 });
      timp(38, 0.95, 0.55, 2); tone(73.4, 1.8, 0.5, { to: 36, at: 0.55 }); cymbal(0.2, 0.55, 2.6);
      [[50, 0.55, 0.42], [57, 0.55, 0.42], [57, 1.02, 0.2], [62, 1.02, 0.2], [62, 1.27, 1.5], [66, 1.27, 1.5], [69, 1.27, 1.5], [50, 1.27, 1.5]].forEach(([m, at, d]) => voice(N(m), d, 0.13, { at, a: 0.035, rel: 0.5, cut: 2300, from: 600, n: 3, spread: 7, vib: 6 }));
      timp(45, 0.5, 1.02, 0.5); timp(38, 0.8, 1.27, 1.6);
      [74, 78, 81, 86, 90, 93, 98].forEach((m, i) => box(m, 0.1, 1.35 + i * 0.1, 1.6)); jingle(0.12, 1.27);
    }],
    // three/duel.ts, timing.ts DUEL: a boxing bell | 1.5 s of the fight, played over and over
    r3_bell: [2.4, () => { for (const at of [0.1, 0.32]) { for (const [f, v] of [[1046, 0.4], [1568, 0.22], [2637, 0.2], [3350, 0.12]]) tone(f, 1.5, v, { at, a: 0.001 }); noise(0.03, 0.4, 4000, 2500, { at, a: 0.001 }); } }],
    r3_scuffle: [2, () => scuffle(0, 1.5, 1)],
    // the drumroll has stopped: a wilder scuffle, a breath, and the blow at 1.5; the others fly off whistling, and an echo of the bell
    r3_blow: [4.4, () => {
      scuffle(0.12, 1.3, 1.25); noise(0.45, 0.4, 900, 6000, { at: 1.05, a: 0.4, q: 0.8 }); tone(130, 1.6, 1, { to: 30, at: 1.5, a: 0.002 }); noise(0.7, 0.8, 4000, 150, { type: "lowpass", at: 1.5, a: 0.002 }); cymbal(0.25, 1.5, 2);
      for (let i = 0; i < 3; i++) tone(1100 + 260 * i, 1, 0.09, { to: 2600 + 300 * i, at: 1.62 + i * 0.09, a: 0.05 }); [86, 90, 93].forEach((m, i) => box(m, 0.16, 1.62 + i * 0.07, 1.6));
    }],
    r3_win: [5, () => { [0, 2, 4, 5, 7, 9, 10, 12].forEach((n, i) => bell(note(n + 3), 0.13, 1.8, i * 0.06)); [293.7, 370, 440, 587.3].forEach((f) => tone(f, 2.8, 0.07, { type: "triangle", a: 0.05, at: 0.5 })); noise(1.6, 0.08, 6000, 11000, { a: 0.3, at: 0.4 }); }],
  };
  return async (name, ch) => {
    const [secs, play] = SOUNDS[name];
    ac = new OfflineAudioContext(ch, RATE * secs, RATE); bus = ac.createGain(); bus.gain.value = 0.5; bus.connect(ac.destination);
    const len = RATE * 2.8, ir = ac.createBuffer(ch, len, RATE); for (let c = 0; c < ch; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * (1 - i / len) ** 3; }
    const verb = ac.createConvolver(), wet = ac.createGain(); verb.buffer = ir; wet.gain.value = 0.3; bus.connect(verb).connect(wet).connect(ac.destination);
    play();
    const done = await ac.startRendering(), x = new Float32Array(done.length * ch); for (let c = 0; c < ch; c++) { const d = done.getChannelData(c); for (let i = 0; i < d.length; i++) x[i * ch + c] = d[i]; }
    const b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
    let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return btoa(s);
  };
}

const tmp = mkdtempSync(join(tmpdir(), "r3-")), port = 9343, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmp, "p")}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
try {
  let list; for (let i = 0; i < 50 && !list; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await wait(200); } }
  const ws = new WebSocket(list.find((t) => t.type === "page").webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); };
  const evaluate = (expression) => new Promise((ok, no) => { pending.set(++id, (m) => (m.result?.exceptionDetails ? no(new Error(JSON.stringify(m.result.exceptionDetails))) : ok(m.result.result.value))); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
  await evaluate(`window.renderSound=(${synth})();0`);
  for (const [name, target] of Object.entries(LUFS).filter(([n]) => process.argv[2] ? process.argv.includes(n) : !MOCKS.includes(n))) {
    const ch = STEREO.test(name) ? 2 : 1, raw = join(tmp, name), input = ["-f", "f32le", "-ar", "44100", "-ac", `${ch}`, "-i", raw];
    writeFileSync(raw, Buffer.from(await evaluate(`renderSound("${name}",${ch})`), "base64"));
    const said = spawnSync("ffmpeg", ["-hide_banner", "-nostats", ...input, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }).stderr;
    const gain = target - Number([...said.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)[1]);
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...input, "-af", `volume=${gain.toFixed(1)}dB,alimiter=limit=0.8:level=false,areverse,afade=t=in:d=0.3,areverse`, "-ac", `${ch}`, "-ar", "44100", "-b:a", ch > 1 ? "160k" : "112k", join(out, `${name}.mp3`)]);
    console.log(name, `${gain.toFixed(1)} dB`);
  }
} finally {
  chrome.kill(); await wait(300); rmSync(tmp, { recursive: true, force: true });
}
