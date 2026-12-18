import { useEffect, useState } from "preact/hooks";
import { onSfx, sfxSeconds, type Sfx } from "./sound";

// Background music, played in the admin window from files picked on the admin PC.
// The files never leave the PC: their copies are kept in this browser's IndexedDB, so the
// list survives a reload, and the 「リストを空にする」 button deletes them.
// The music ducks under the game's sounds: briefly under each one, and for as long as a
// drumroll loops. The projector says what it plays over a BroadcastChannel (see sound.ts),
// so this works whether the projector plays its own sounds or this window plays them.

// How low each sound pushes the music (1 = untouched). Sounds not listed duck to DUCK.
const DUCK = 0.18;
const DUCK_BY: Partial<Record<Sfx, number>> = { tick: 1, join: 0.7, submit: 0.7, slide: 0.6, opening: 0.05 };
const LOOP_DUCK = 0.08;
const DOWN = 0.35; // seconds to fade down
const UP = 1.6; // and back up
const TAIL = 0.4; // stay down a little past the sound's end

const VOL_KEY = "bgm-volume";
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

type Track = { name: string; url: string };
const state = {
  tracks: [] as Track[],
  at: 0,
  playing: false,
  volume: (() => {
    try {
      const v = Number(localStorage.getItem(VOL_KEY));
      return Number.isFinite(v) && v > 0 && v <= 1 ? v : 0.5;
    } catch {
      return 0.5;
    }
  })(),
};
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
    state.tracks.push({ name: nameOf(f.name), url: URL.createObjectURL(f) });
    notify();
    // Not saved (no IndexedDB, storage full): it plays until reload.
    await store("readwrite", (s) => s.add({ name: f.name, file: f } satisfies Saved)).catch(() => {});
  }
}

// Once per page: the list saved before the reload.
let loaded = false;
async function loadSaved() {
  if (loaded) return;
  loaded = true;
  const saved = await store<Saved[]>("readonly", (s) => s.getAll()).catch(() => [] as Saved[]);
  if (!saved.length) return;
  state.tracks = [...saved.map((t) => ({ name: nameOf(t.name), url: URL.createObjectURL(t.file) })), ...state.tracks];
  const at = Number(localStorage.getItem(AT_KEY));
  state.at = Number.isInteger(at) && at >= 0 && at < state.tracks.length ? at : 0;
  notify();
}

export function clearTracks() {
  pause();
  state.tracks.forEach((t) => URL.revokeObjectURL(t.url));
  state.tracks = [];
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

// The music runs through Web Audio so the ducking is scheduled on the audio clock: it keeps
// working while this window is hidden behind the projector, when timers and frames slow down.
let ctx: AudioContext | null = null;
let volGain: GainNode | null = null;
let duckGain: GainNode | null = null;
function graph() {
  if (ctx) return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return; // no Web Audio: plays at full volume, without ducking
  ctx = new AC();
  volGain = ctx.createGain();
  duckGain = ctx.createGain();
  ctx.createMediaElementSource(el()).connect(duckGain).connect(volGain).connect(ctx.destination);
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
  const down = loopOn ? LOOP_DUCK : now < duckUntil ? duckLevel : 1;
  if (duckGain && ctx) {
    const g = duckGain.gain;
    const t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.setTargetAtTime(down, t, (down < g.value ? DOWN : UP) / 3);
    if (!loopOn && now < duckUntil) g.setTargetAtTime(1, t + (duckUntil - now) / 1000, UP / 3);
  }
  const ducked = down < 1;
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
  const level = DUCK_BY[name] ?? DUCK;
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
