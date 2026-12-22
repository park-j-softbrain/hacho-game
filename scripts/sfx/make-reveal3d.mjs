// Renders the 3D reveal's sounds (public/sfx/r3_*.mp3) from the synth below: node scripts/sfx/make-reveal3d.mjs [names, or all]
// They sit on the timeline in src/three/timing.ts: change a time there and change it here too.
// Needs Google Chrome and ffmpeg.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const out = join(import.meta.dirname, "../../public/sfx");
const LUFS = { r3_fly: -21, r3_skim: -24, r3_search_full: -20, r3_search_short: -20, r3_boom: -14, r3_win: -17, r3_journey: -17 };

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
  const SOUNDS = {
    r3_fly: [7, () => { for (let i = 0; i < 23; i++) { const t = (i * 3) / 23; noise(1.5, 0.05, 500, 3200, { a: 0.9, q: 1.5, at: t }); bell(note(Math.floor(i / 2)), 0.1, 1.1, t + 1.5); } }],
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
    r3_win: [5, () => { [0, 2, 4, 5, 7, 9, 10, 12].forEach((n, i) => bell(note(n + 3), 0.13, 1.8, i * 0.06)); [293.7, 370, 440, 587.3].forEach((f) => tone(f, 2.8, 0.07, { type: "triangle", a: 0.05, at: 0.5 })); noise(1.6, 0.08, 6000, 11000, { a: 0.3, at: 0.4 }); }],
  };
  return async (name) => {
    const [secs, play] = SOUNDS[name];
    ac = new OfflineAudioContext(1, RATE * secs, RATE); bus = ac.createGain(); bus.gain.value = 0.5; bus.connect(ac.destination);
    const len = RATE * 2.8, ir = ac.createBuffer(1, len, RATE), d = ir.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * (1 - i / len) ** 3;
    const verb = ac.createConvolver(), wet = ac.createGain(); verb.buffer = ir; wet.gain.value = 0.3; bus.connect(verb).connect(wet).connect(ac.destination);
    play();
    const x = (await ac.startRendering()).getChannelData(0), b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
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
  for (const [name, target] of Object.entries(LUFS).filter(([n]) => !process.argv[2] || process.argv.includes(n))) {
    const raw = join(tmp, name), input = ["-f", "f32le", "-ar", "44100", "-ac", "1", "-i", raw];
    writeFileSync(raw, Buffer.from(await evaluate(`renderSound("${name}")`), "base64"));
    const said = spawnSync("ffmpeg", ["-hide_banner", "-nostats", ...input, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }).stderr;
    const gain = target - Number([...said.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)[1]);
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...input, "-af", `volume=${gain.toFixed(1)}dB,alimiter=limit=0.8:level=false,areverse,afade=t=in:d=0.3,areverse`, "-ac", "1", "-ar", "44100", "-b:a", "112k", join(out, `${name}.mp3`)]);
    console.log(name, `${gain.toFixed(1)} dB`);
  }
} finally {
  chrome.kill(); await wait(300); rmSync(tmp, { recursive: true, force: true });
}
