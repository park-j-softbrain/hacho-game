// Renders the sounds in synth.js to public/sfx/<name>.mp3.
// Needs Google Chrome and ffmpeg. Run: node scripts/sfx/make-sfx.mjs [name…]
// Each sound is brought to a set loudness so it sits with the found ones
// (those are about −16 to −21 LUFS); the very short ones are set by peak instead,
// since loudness can't be measured on less than half a second. The game's own sounds
// ("mmax") go by their loudest moment, which is what has to come through the BGM.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "../../public/sfx");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
// name → ["lufs" | "peak" | "mmax", target in LUFS, dBFS or LUFS]
const LEVEL = {
  howto_start: ["lufs", -18],
  slide: ["peak", -9],
  howto_points: ["peak", -6],
  kickoff: ["mmax", -17],
  question_start: ["mmax", -16.5],
  tick: ["mmax", -23.6],
  time_up: ["mmax", -16],
  correct: ["mmax", -17],
  miss: ["mmax", -17.5],
  pittari_a: ["mmax", -14.8],
  pittari_b: ["mmax", -15],
  gap_show: ["mmax", -15.5],
  hp_down: ["mmax", -18.5],
  hp_low: ["mmax", -17.5],
  sp_title: ["lufs", -18],
  sp_lead: ["lufs", -17],
  bot_fly: ["lufs", -18],
  sp_question: ["lufs", -18],
  sp_roll: ["lufs", -19],
  podium_down: ["lufs", -26],
  podium_roll: ["lufs", -21],
  podium_roll1: ["lufs", -19],
  podium_hit3: ["lufs", -17],
  podium_hit2: ["lufs", -16],
  podium_hit1: ["lufs", -15],
  sp_win: ["lufs", -16],
  shima_title: ["lufs", -16],
  shima_answer: ["lufs", -17],
  shima_roll: ["lufs", -19],
  shima_call: ["lufs", -16],
  shima_baban: ["lufs", -15],
};

// the last 80 ms fade out, so that a cut-off tail doesn't click
const FADE_END = "areverse,afade=t=in:d=0.08,areverse";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = mkdtempSync(join(tmpdir(), "sfx-"));
const port = 9341;
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmp, "profile")}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
try {
  let list;
  for (let i = 0; i < 50 && !list; i++) {
    try {
      list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    } catch {
      await wait(200);
    }
  }
  const ws = new WebSocket(list.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    pending.get(m.id)?.(m);
  };
  const evaluate = (expression) =>
    new Promise((resolve, reject) => {
      const i = ++id;
      pending.set(i, (m) => (m.result?.exceptionDetails ? reject(new Error(m.result.exceptionDetails.text)) : resolve(m.result?.result?.value)));
      ws.send(JSON.stringify({ id: i, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
    });
  await evaluate(readFileSync(join(here, "synth.js"), "utf8"));
  const names = process.argv.slice(2).length ? process.argv.slice(2) : await evaluate("SFX_NAMES");
  for (const name of names) {
    const wav = join(tmp, `${name}.wav`);
    writeFileSync(wav, Buffer.from(await evaluate(`renderSfx(${JSON.stringify(name)})`), "base64"));
    const [kind, target] = LEVEL[name];
    // ffmpeg prints its measurements on stderr; mmax pads the sound so that short ones measure too
    const filter = {
      lufs: "ebur128",
      peak: "volumedetect",
      mmax: "aresample=48000,adelay=1000,apad=pad_dur=1,ebur128=framelog=info",
    }[kind];
    const err = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", wav, "-af", filter, "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 26 }).stderr;
    const all = (re) => [...err.matchAll(re)].map((m) => Number(m[1]));
    const measured =
      kind === "mmax" ? Math.max(...all(/M:\s*(-?[\d.]+)/g))
      : kind === "lufs" ? all(/I:\s+(-?[\d.]+) LUFS/g).at(-1) // the last is the summary; the ones before it are running values
      : all(/max_volume:\s+(-?[\d.]+) dB/g).at(-1);
    const gain = (target - measured).toFixed(1);
    const mp3 = join(outDir, `${name}.mp3`);
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", wav, "-af", `volume=${gain}dB,alimiter=limit=${kind === "mmax" ? `0.75:level=false,${FADE_END}` : "0.7:level=false"}`, "-ac", "1", "-ar", "44100", "-b:a", "96k", mp3]);
    console.log(`${name}: ${kind} ${measured} → ${target} (${gain} dB)`);
  }
} finally {
  chrome.kill();
  await wait(300);
  rmSync(tmp, { recursive: true, force: true });
}
