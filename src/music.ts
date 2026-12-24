import { useEffect, useState } from "preact/hooks";
import { adminFile } from "./net";
import { onSfx, sfxSeconds, type Mood, type Sfx } from "./sound";

// Background music, played in the admin window, one song after another, round and round.
// The songs in public/bgm are listed by themselves (the server gives them to the admin's key only).
// Files picked on the admin PC come after them; those never leave the PC: their copies are kept in this
// browser's IndexedDB, so they survive a reload, and 「追加した曲を外す」 deletes them.
// The music ducks under the game's sounds: briefly under each one, and for as long as a
// drumroll loops. The projector says what it plays over a BroadcastChannel (see sound.ts),
// so this works whether the projector plays its own sounds or this window plays them.

// How low each sound pushes the music (1 = untouched). Sounds not listed duck to DUCK.
const DUCK = 0.18;
export const LOW = DUCK;
const DUCK_BY: Partial<Record<Sfx, number>> = { tick: 1, join: 0.7, submit: 0.7, slide: 0.6, opening: 0.05, r3_opening: 0.05, r3_answer: 0.7, r3_hello: 0.7, r3_name: 0.6, r3_name_b: 0.6, r3_name_c: 0.6, r3_name_d: 0.6, r3_name_e: 0.6, r3_down: 0.7, r3_santa: 1, r3_hup: 1, r3_snow: 1, r3_skate: 1 };
const LOOP_DUCK = 0.08;
const DOWN = 0.35; // seconds to fade down
const UP = 1.6; // and back up
const TAIL = 0.4; // stay down a little past the sound's end

const VOL_KEY = "bgm-volume";
const LOW_KEY = "bgm-low";
const AT_KEY = "bgm-at";

// --- The saved list (IndexedDB: one record per file, in the order added) ---
type Saved = { id?: number; name: string; file: Blob };
function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open("hacho-bgm", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("tracks", { keyPath: "id", autoIncrement: true });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function store<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((ok, no) => {
    const r = f(d.transaction("tracks", mode).objectStore("tracks"));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }).finally(() => d.close()) as Promise<T>;
}
const saveAt = () => {
  try {
    localStorage.setItem(AT_KEY, String(state.at));
  } catch {
    // private window
  }
};

type Track = { name: string; url: string; added?: boolean };
const state = {
  tracks: [] as Track[],
  at: 0,
  playing: false,
  volume: (() => {
    try {
      const s = localStorage.getItem(VOL_KEY), v = Number(s);
      return s !== null && Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.5;
    } catch {
      return 0.5;
    }
  })(),
  // How loud the music stays under a sound, set on the admin page (1 = as loud as ever). DUCK is where it starts;
  // sounds that push the music more or less than that keep their place around it (see lowered).
  low: (() => {
    try {
      const s = localStorage.getItem(LOW_KEY), v = Number(s);
      return s !== null && Number.isFinite(v) && v >= 0 && v <= 1 ? v : DUCK;
    } catch {
      return DUCK;
    }
  })(),
};
const lowered = (level: number) => (level >= 1 ? 1 : state.low <= 0 ? (level > DUCK ? level : 0) : level ** (Math.log(state.low) / Math.log(DUCK)));
let duckUntil = 0; // performance.now() ms
let duckLevel = 1;
let loopOn = false;
let loopSince = 0;
const LOOP_MAX = 120_000; // a loop never said to stop (the projector reloaded mid-roll) stops ducking after this

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

let audio: HTMLAudioElement | null = null;
let failed = 0;
function el() {
  if (!audio) {
    audio = new Audio();
    audio.addEventListener("ended", () => next());
    audio.addEventListener("playing", () => (failed = 0));
    // A file that can't play is skipped; when none can, stop instead of going round forever.
    audio.addEventListener("error", () => {
      if (!state.playing) return;
      if (++failed >= state.tracks.length) pause();
      else next();
    });
  }
  return audio;
}

const nameOf = (file: string) => file.replace(/\.[^.]+$/, "");

export async function addFiles(files: FileList | File[]) {
  for (const f of [...files]) {
    state.tracks.push({ name: nameOf(f.name), url: URL.createObjectURL(f), added: true });
    notify();
    // Not saved (no IndexedDB, storage full): it plays until reload.
    await store("readwrite", (s) => s.add({ name: f.name, file: f } satisfies Saved)).catch(() => {});
  }
}

async function prepared(): Promise<string[]> {
  const url = adminFile("/bgm/list.json");
  const r = url && (await fetch(url));
  return r && r.ok ? r.json() : [];
}

// Once per page: the songs in public/bgm, then the files added before the reload.
let loaded = false;
async function loadSaved() {
  if (loaded) return;
  loaded = true;
  const [files, saved] = await Promise.all([
    prepared().catch(() => [] as string[]),
    store<Saved[]>("readonly", (s) => s.getAll()).catch(() => [] as Saved[]),
  ]);
  const own = saved.filter((t) => !files.includes(t.name)); // the same song picked by hand earlier plays once
  if (!files.length && !own.length) return;
  state.tracks = [
    ...files.map((f) => ({ name: nameOf(f), url: adminFile(`/bgm/${encodeURIComponent(f)}`)! })),
    ...own.map((t) => ({ name: nameOf(t.name), url: URL.createObjectURL(t.file), added: true })),
    ...state.tracks,
  ];
  const at = Number(localStorage.getItem(AT_KEY));
  state.at = Number.isInteger(at) && at >= 0 && at < state.tracks.length ? at : 0;
  notify();
}

// Takes the added files out; the songs in public/bgm stay.
export function clearAdded() {
  pause();
  state.tracks.forEach((t) => t.added && URL.revokeObjectURL(t.url));
  state.tracks = state.tracks.filter((t) => !t.added);
  state.at = 0;
  saveAt();
  store("readwrite", (s) => s.clear()).catch(() => {});
  if (audio) audio.removeAttribute("src");
  notify();
}

export function playAt(i: number) {
  if (!state.tracks.length) return;
  state.at = ((i % state.tracks.length) + state.tracks.length) % state.tracks.length;
  saveAt();
  const a = el();
  a.src = state.tracks[state.at].url;
  state.playing = true;
  apply();
  a.play().catch(() => {
    state.playing = false;
    notify();
  });
  notify();
}

export function play() {
  if (!state.tracks.length) return;
  const a = el();
  if (!a.src) return playAt(state.at);
  state.playing = true;
  apply();
  a.play().catch(() => {
    state.playing = false;
    notify();
  });
  notify();
}

export function pause() {
  state.playing = false;
  audio?.pause();
  notify();
}

export const next = () => playAt(state.at + 1);
export const prev = () => playAt(state.at - 1);

export function setVolume(v: number) {
  state.volume = v;
  try {
    localStorage.setItem(VOL_KEY, String(v));
  } catch {
    // private window
  }
  apply();
  notify();
}

// Heard at once: the music goes down to it for a moment, as it does under a sound.
export function setLow(v: number) {
  state.low = v;
  try {
    localStorage.setItem(LOW_KEY, String(v));
  } catch {
    // private window
  }
  holdLow();
}
export function holdLow() {
  duckLevel = DUCK;
  duckUntil = Math.max(duckUntil, performance.now() + 2500);
  schedule();
  notify();
}

// The music runs through Web Audio so the ducking is scheduled on the audio clock: it keeps
// working while this window is hidden behind the projector, when timers and frames slow down.
let ctx: AudioContext | null = null;
let volGain: GainNode | null = null;
let tone: BiquadFilterNode | null = null; // how muffled the music is
let hush: GainNode | null = null; // and whether it is there at all
let duckGain: GainNode | null = null;
function graph() {
  if (ctx) return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return; // no Web Audio: plays at full volume, without ducking
  ctx = new AC();
  volGain = ctx.createGain();
  duckGain = ctx.createGain();
  hush = ctx.createGain();
  tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = CLEAR;
  tone.Q.value = 0.8;
  ctx.createMediaElementSource(el()).connect(tone).connect(hush).connect(duckGain).connect(volGain).connect(ctx.destination);
}

// Round an answer the music goes under water, stops, and comes up clear with the 正解 (the projector says when).
// Muffled it is mostly bass, so the game's sounds needn't push it down as far to be heard: see duckFor.
const CLEAR = 20000, MUFFLED = 420; // Hz
const FLOOR = 0.6; // no sound lowers it further than this while it is muffled, or as it comes back
const MOOD_MAX = 600_000; // the projector closed before it said "open": the music doesn't stay muffled
let mood: Mood = "open", openedAt = -Infinity, forgotten: ReturnType<typeof setTimeout> | undefined;
export function setMood(m: Mood) {
  if (m === mood) return;
  if (m === "open") openedAt = performance.now();
  mood = m;
  clearTimeout(forgotten);
  if (m !== "open") forgotten = setTimeout(() => setMood("open"), MOOD_MAX);
  if (!ctx || !tone || !hush) return;
  const t = ctx.currentTime, f = tone.frequency, g = hush.gain;
  for (const p of [f, g]) { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); }
  if (m === "under") { f.setTargetAtTime(MUFFLED, t, 0.16); g.setTargetAtTime(1.5, t, 0.1); } // a little louder: most of it is filtered away
  else if (m === "silent") g.setTargetAtTime(0, t, 0.07);
  else { f.exponentialRampToValueAtTime(CLEAR, t + 1.4); g.setTargetAtTime(1, t, 0.12); }
}

function apply() {
  graph();
  if (ctx?.state === "suspended") ctx.resume().catch(() => {});
  if (volGain) volGain.gain.value = state.volume;
  else if (audio) audio.volume = state.volume;
}

// Points the duck gain at where it should be now, and schedules the way back up.
let shown: ReturnType<typeof setTimeout> | undefined;
function schedule() {
  const now = performance.now();
  if (loopOn && now - loopSince > LOOP_MAX) loopOn = false;
  const down = lowered(loopOn ? LOOP_DUCK : now < duckUntil ? duckLevel : 1);
  if (duckGain && ctx) {
    const g = duckGain.gain;
    const t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.setTargetAtTime(down, t, (down < g.value ? DOWN : UP) / 3);
    if (!loopOn && now < duckUntil) g.setTargetAtTime(1, t + (duckUntil - now) / 1000, UP / 3);
  }
  const ducked = loopOn || now < duckUntil;
  if (ducked !== wasDucked) {
    wasDucked = ducked;
    notify();
  }
  clearTimeout(shown);
  if (ducked && !loopOn) shown = setTimeout(schedule, duckUntil - now + 20);
  else if (loopOn) shown = setTimeout(schedule, LOOP_MAX);
}
let wasDucked = false;

function duckFor(name: Sfx) {
  const own = DUCK_BY[name] ?? DUCK, level = mood !== "open" || performance.now() - openedAt < 1500 ? Math.max(own, FLOOR) : own;
  if (level >= 1) return;
  const now = performance.now();
  const until = now + (sfxSeconds(name) + TAIL) * 1000;
  // A deeper duck wins while it lasts; a later one extends it.
  duckLevel = now >= duckUntil ? level : Math.min(duckLevel, level);
  duckUntil = Math.max(duckUntil, until);
  schedule();
}

// The admin page: follow the game's sounds for as long as the page is open.
export function useMusic() {
  const [, bump] = useState(0);
  useEffect(() => {
    const on = () => bump((x) => x + 1);
    listeners.add(on);
    loadSaved();
    const off = onSfx((e) => {
      if (e.t === "play") duckFor(e.name);
      else if (e.t === "mood") setMood(e.mood);
      else {
        loopOn = e.on;
        loopSince = performance.now();
        schedule();
      }
    });
    return () => {
      listeners.delete(on);
      off();
    };
  }, []);
  return { ...state, ducked: wasDucked };
}

// The ending has a song of its own when it is there: the one whose name holds these words, from its start.
export function playNamed(words: string) {
  const i = state.tracks.findIndex((t) => t.name.toLowerCase().includes(words.toLowerCase()));
  if (i >= 0) playAt(i);
}
