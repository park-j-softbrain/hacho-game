// Makes public/sfx/needle_sweep.mp3 from the clicks of needle_clicks.mp3 (the found recording),
// one click each time the answer line has turned by the same angle, so the sound follows the line:
// a fast rattle at first, then slower and slower until it stops.
// EASE and SWEEP are .target-sweep in src/style.css; change them together.
// Needs ffmpeg. Run: node scripts/sfx/make-needle.mjs
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const EASE = [0.2, 0.7, 0.25, 1];
const SWEEP = 2; // seconds
const CLICKS = 24;
const RATE = 44100;
// where the recording's clicks start, in seconds
const FOUND = [0.08, 0.158, 0.249, 0.343, 0.427, 0.513, 0.593, 0.67, 0.762, 0.856, 0.94, 1.026, 1.105, 1.183, 1.275, 1.395, 1.546, 1.718, 1.884, 2.075];

const here = dirname(fileURLToPath(import.meta.url));
const raw = execFileSync("ffmpeg", ["-loglevel", "error", "-i", join(here, "needle_clicks.mp3"), "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-"], { maxBuffer: 1 << 26 });
const src = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));

// when the line has gone the fraction p of its way
const bez = (a, b, u) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
function when(p) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 50; i++) {
    const u = (lo + hi) / 2;
    if (bez(EASE[1], EASE[3], u) < p) lo = u;
    else hi = u;
  }
  return SWEEP * bez(EASE[0], EASE[2], lo);
}

const out = new Float32Array(Math.round(RATE * (SWEEP + 0.05)));
const times = [];
for (let i = 0; i < CLICKS; i++) {
  const t = when((i + 0.5) / CLICKS);
  times.push(t);
  const k = i % (FOUND.length - 1);
  const from = Math.round((FOUND[k] - 0.002) * RATE);
  const len = Math.round((FOUND[k + 1] - FOUND[k] - 0.004) * RATE);
  let peak = 0;
  for (let j = 0; j < len; j++) peak = Math.max(peak, Math.abs(src[from + j]));
  // every click is heard: they are brought near one level, a little softer as the line slows
  const gain = (0.5 - 0.15 * (i / CLICKS)) * (0.85 + 0.3 * ((i * 7) % 5) / 4) / peak;
  const at = Math.round((t - 0.002) * RATE);
  for (let j = 0; j < len && at + j < out.length; j++) if (at + j >= 0) out[at + j] += src[from + j] * gain * Math.min(1, (len - j) / (0.02 * RATE));
}
execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-i", "-", "-af", "alimiter=limit=0.7:level=false", "-b:a", "96k", join(here, "../../public/sfx/needle_sweep.mp3")], { input: Buffer.from(out.buffer) });
console.log(times.map((t) => t.toFixed(3)).join(" "));
