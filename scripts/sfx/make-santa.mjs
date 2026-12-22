// Santa's sleigh going by (public/sfx/r3_santa.mp3), cut from a recording: node scripts/sfx/make-santa.mjs <the recording>
// The recording is "Sleigh Bells 90 BPM" from soundeffectsfactory.com (see public/sfx/CREDITS.md). Its licence lets a game
// use it but not hand the original file on, so it is not in this repository: download it from there again if needed.
// The sleigh crosses from right to left in 10.8 s (three/friends.ts), nearest halfway: quiet and dull far off, bright close by.
// Needs ffmpeg.
import { execFileSync, spawnSync } from "node:child_process";
import { join } from "node:path";

const src = process.argv[2], out = join(process.env.OUT ?? join(import.meta.dirname, "../../public/sfx"), "r3_santa.mp3");
if (!src) throw new Error("node scripts/sfx/make-santa.mjs <the recording>");
const FROM = 7.93, LONG = 11.6, LUFS = -25; // from just before a shake, where the hand has settled into an even trot
const near = "pow(sin(PI*min(t,10.8)/10.8),1.3)", side = "(0.85-1.7*min(t,10.8)/10.8)"; // side: 1 right, -1 left
const turn = `(PI/4*(1+${side}))`, level = `(0.04+0.96*${near})`;
// channel 0 is the recording, channel 1 the same through a lowpass
const mix = `${level}*(val(0)*${near}+val(1)*(1-${near}))`;
const shape = `[0:a]aformat=channel_layouts=mono,asplit[a][b];[b]lowpass=f=5200[c];[a][c]join=inputs=2:channel_layout=stereo,aeval=exprs='${mix}*cos${turn}|${mix}*sin${turn}':c=stereo,afade=t=in:d=0.3,afade=t=out:st=10.6:d=1`;
const input = ["-ss", String(FROM), "-t", String(LONG), "-i", src];
const heard = spawnSync("ffmpeg", ["-hide_banner", ...input, "-filter_complex", `${shape},ebur128=peak=true`, "-f", "null", "-"], { encoding: "utf8" }).stderr;
const is = Number(heard.match(/Integrated loudness:\s+I:\s+(-?[\d.]+)/)?.[1]), peak = Number(heard.match(/True peak:\s+Peak:\s+(-?[\d.]+)/)?.[1]);
if (!Number.isFinite(is)) throw new Error(heard);
execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...input, "-filter_complex", `${shape},volume=${LUFS - is}dB`, "-map_metadata", "-1", "-ar", "44100", "-b:a", "160k", out]);
console.log(`r3_santa.mp3 ${LUFS} LUFS, peak ${(peak + LUFS - is).toFixed(1)} dB`);
