import { useEffect, useState } from "preact/hooks";

// Game sound effects: found ones (CC0, from Openverse) and ones made by
// scripts/sfx/synth.js; see public/sfx/CREDITS.md.
// Sound tries to start when the page loads (this works where the browser allows
// autoplay for the site) and otherwise starts on the first click or tap; the
// projector shows a hint until then.
//
// The projector and the admin page usually run as two windows on one PC, and
// the operator only ever clicks the admin one. A click there can't unlock the
// projector's audio, so while the projector can't play it hands each sound to
// an admin window over a BroadcastChannel, and that window plays it.
export type Sfx =
  | "question_start"
  | "tick"
  | "time_up"
  | "submit"
  | "join"
  | "needle_sweep"
  | "correct"
  | "miss" // nobody came close: slipping hooves and a thump into the snow, a joke for the room rather than a failure
  | "howto_start"
  | "slide"
  | "howto_points"
  | "kickoff"
  | "pittari_a" // EXCELLENT: the closest table within 1 point but not on the 正解
  | "pittari_b" // ぴったり: a needle on the 正解
  | "gap_show" // 途中経過: a wind-up toy as the axis grows, a xylophone as the dots land, a longer wind-up into the top band at 3.3 s
  | "sp_lead" // 特別賞 0: a hush under 「…ですが、」, then a sting with 「まだ終わりません！」
  | "sp_title" // 特別賞 1: a harp glissando and a celesta note per letter of 特別賞
  | "sp_question" // 特別賞 2: the question card, then bells on the 正解
  | "sp_roll" // 特別賞 3: a timpani roll and rising celesta while stardust gathers; loops until stopped
  | "sp_win" // 特別賞: the orb bursts into the winner with brass, bells and a celesta run
  | "shima_title" // 島耕作特別賞 1 (Shima.tsx): a whip and taiko into 「ドンッ!!」 on a dark chord, then a rumble
  | "shima_answer" // 島耕作特別賞 2: taiko, then a stab as the 正解 lands
  | "shima_roll" // 島耕作特別賞 3: a low rumble and a taiko figure; loops until stopped
  | "shima_call" // 島耕作特別賞: the call-up panel, his line, the table's name
  | "shima_baban" // 島耕作特別賞: 「ババーン！」, a big chord and a gong
  | "hp_down"
  | "hp_low"
  | "podium_down" // 表彰式: the lights going down
  | "podium_roll" // 3位・2位's snare roll; loops until stopped
  | "podium_roll1" // 1位's, with a low chord and timpani; loops until stopped
  | "podium_hit3" // the roll stopped: 3位's light lands
  | "podium_hit2" // 2位's 「タ・ターン」
  | "podium_hit1" // 1位: the dark, two heartbeats, then the fanfare
  | "bot_fly" // 1位's mascot flies down: a whoosh and harp, a pop on landing, a wand chime
  | "r3_opening" // the 3D screen: from the cabin through the forest to the lake (opening is the 2D film's)
  | "r3_answer" // a table's answer is in; played higher the more have answered
  | "r3_tree" // 全問終了: the friends fly from the ice to the tree
  | "r3_home" // and back
  | "r3_go" | "r3_land" // the 3D screen (moves3d.ts): one friend takes off for the dial | lands on it, seeing stars
  | "r3_trick" | "r3_spin" // a leap with a somersault or a twirl, down at .8 s | the head spin, held still from 1.85 s
  | "r3_down" // they come back down to the ice
  | "r3_hello" // one wakes up in the lobby
  // the lobby: a team has its name, and its friend lands on the board with it at .6 s; one for each way to arrive
  | "r3_name" | "r3_name_b" | "r3_name_c" | "r3_name_d" | "r3_name_e"
  | "r3_cheer" | "r3_aww" // little hands clapping | the farthest table, or nobody at all
  | "r3_grow" // the question's ornament flies to the big tree and opens there
  | "r3_wait" // a free question: two seconds of drumroll before the 正解
  | "r3_pop" | "r3_crown" | "r3_santa" // one firework | 1位's crown settles | the sleigh goes by
  | "r3_hup" | "r3_snow" | "r3_skate" // the AI concierge's little scenes round the lake: a jump, a thump into the snow, gliding
  | "r3_skim" // the camera flying past the answers
  | "r3_search_full" // the needle searching, then two heartbeats in the dark
  | "r3_search_short"
  | "r3_boom" // the answer lands
  | "r3_win" // the closest table turns gold
  | "r3_last" // the last question goes up, with 「最終問題」
  | "r3_bell" | "r3_scuffle" | "r3_blow" // the 特別賞's fight between equally close tables: the bell, 1.5 s of the fight, the last blow (at 1.5 s)
  | "r3_journey" // the 3D screen's 特別賞: the flight to the castle, up to the title
  | "opening"; // the opening film into あそびかた (Screen.tsx Opening): music box, sleigh bells, a church bell

// Everything the projector plays (the phone only plays "submit"; the projector plays it too, on
// あそびかた's slide 2). The admin
// page preloads these too, since it plays them while the projector can't.
export const SCREEN_SOUNDS: readonly Sfx[] = [
  "question_start", "tick", "time_up", "join", "needle_sweep", "submit",
  "correct", "miss", "hp_down", "hp_low",
  "howto_start", "slide", "howto_points", "kickoff", "pittari_a", "pittari_b", "gap_show",
  "sp_lead", "sp_title", "sp_question", "sp_roll", "sp_win", "bot_fly",
  "podium_down", "podium_roll", "podium_roll1", "podium_hit3", "podium_hit2", "podium_hit1",
  "opening", "r3_opening", "r3_answer", "r3_tree", "r3_home", "r3_go", "r3_land", "r3_trick", "r3_spin", "r3_down", "r3_hello", "r3_name", "r3_name_b", "r3_name_c", "r3_name_d", "r3_name_e", "r3_cheer", "r3_aww", "r3_grow", "r3_wait", "r3_pop", "r3_crown", "r3_santa", "r3_hup", "r3_snow", "r3_skate", "r3_skim", "r3_search_full", "r3_search_short", "r3_boom", "r3_win", "r3_journey", "r3_last", "r3_bell", "r3_scuffle", "r3_blow",
  "shima_title", "shima_answer", "shima_roll", "shima_call", "shima_baban",
];

const VOLUME: Partial<Record<Sfx, number>> = { join: 0.6 };

// The volumes set on the admin page, for the room: three kinds of sound, each 0–2 times the file as it is. Kept in this
// browser, so what was set at the rehearsal is what the show plays; every window of this browser follows a change at once.
export type Kind = "show" | "game" | "toys";
const KIND: Partial<Record<Sfx, Kind>> = {}; // the rest are "show": results, announcements, drumrolls, openings
for (const n of ["question_start", "tick", "time_up", "submit", "join", "slide", "howto_start", "howto_points", "hp_down", "hp_low", "gap_show", "r3_answer", "r3_wait", "r3_skim"] as const) KIND[n] = "game";
for (const n of ["r3_tree", "r3_home", "r3_go", "r3_land", "r3_trick", "r3_spin", "r3_down", "r3_hello", "r3_name", "r3_name_b", "r3_name_c", "r3_name_d", "r3_name_e", "r3_cheer", "r3_aww", "r3_santa", "r3_hup", "r3_snow", "r3_skate"] as const) KIND[n] = "toys";
export const kindOf = (name: Sfx): Kind => KIND[name] ?? "show";
const KINDS_KEY = "sfx-volumes";
export const KIND_MAX = 2;
function readKinds(): Record<Kind, number> {
  const v = { show: 1, game: 1, toys: 1 };
  try {
    const kept = JSON.parse(localStorage.getItem(KINDS_KEY) ?? "{}");
    for (const k of Object.keys(v) as Kind[]) if (typeof kept?.[k] === "number" && kept[k] >= 0 && kept[k] <= KIND_MAX) v[k] = kept[k];
  } catch {
    // private window, or not ours: as the files are
  }
  return v;
}
let kinds = readKinds();
export const kindVolumes = () => kinds;
export function setKindVolume(k: Kind, v: number) {
  kinds = { ...kinds, [k]: v };
  try {
    localStorage.setItem(KINDS_KEY, JSON.stringify(kinds));
  } catch {
    // private window: lasts until reload
  }
  level();
}
if (typeof window !== "undefined") window.addEventListener("storage", (e) => {
  if (e.key !== KINDS_KEY && e.key !== null) return;
  kinds = readKinds();
  level();
});

// Each kind has a gain of its own that its sounds run through, then one limiter: turned up, loud sounds together would crackle.
let buses: Record<Kind, GainNode> | null = null;
function bus(name: Sfx): GainNode {
  if (!buses) {
    const c = ctx!, lim = c.createDynamicsCompressor(), back = c.createGain();
    lim.threshold.value = -1; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    back.gain.value = 10 ** ((-0.6 * 0.95) / 20); // the node turns everything up by this much by itself
    lim.connect(back).connect(c.destination);
    const one = (k: Kind) => { const g = c.createGain(); g.gain.value = kinds[k]; g.connect(lim); return g; };
    buses = { show: one("show"), game: one("game"), toys: one("toys") };
  }
  return buses[kindOf(name)];
}
function level() {
  if (buses && ctx) for (const k of Object.keys(buses) as Kind[]) buses[k].gain.setTargetAtTime(kinds[k], ctx.currentTime, 0.02);
}

// 試聴 on the admin page: a few sounds of the kind in turn, played here, with the music going down as in the game.
const SAMPLES: Record<Kind, readonly Sfx[]> = { show: ["r3_boom", "podium_hit3", "r3_win"], game: ["question_start", "r3_answer", "tick"], toys: ["r3_santa", "r3_trick", "r3_cheer"] };
const tried: Record<Kind, number> = { show: 0, game: 0, toys: 0 };
let trying: AudioBufferSourceNode | null = null, tries = 0;
export function trySound(k: Kind) {
  const name = SAMPLES[k][tried[k]++ % SAMPLES[k].length], me = ++tries;
  try { trying?.stop(); } catch { /* over already */ }
  trying = null;
  if (!ctx) return;
  const at = ctx.state === "running" ? Promise.resolve() : ctx.resume();
  at.then(() => load(name)).then((buf) => {
    if (!buf || me !== tries) return;
    announce({ t: "play", name });
    trying = start(buf, name, 1, 1, name === "r3_santa" ? 3 : 0);
  }).catch(() => {});
}
const KEY = "sound-on";

let ctx: AudioContext | null = null;
const buffers = new Map<Sfx, Promise<AudioBuffer | null>>();
const listeners = new Set<() => void>();
let muted = (() => {
  try {
    return localStorage.getItem(KEY) === "0";
  } catch {
    return false;
  }
})();

const notify = () => listeners.forEach((f) => f());

// What plays, said to anyone listening (the admin window's music ducks under it), in this
// window and in the others on this PC. Said whether or not this window can play it.
export type SfxEvent = { t: "play"; name: Sfx; rate?: number; vol?: number; from?: number } | { t: "loop"; on: boolean } | { t: "mood"; mood: Mood };
// What the music does round an answer (music.ts): muffled from 締め切り while everybody waits, gone in the dark, open again as it lands.
export type Mood = "open" | "under" | "silent";
export const setMood = (mood: Mood) => void (muted || announce({ t: "mood", mood }));
const sfxListeners = new Set<(e: SfxEvent) => void>();
let sfxChannel: BroadcastChannel | null | undefined;
function announce(e: SfxEvent) {
  sfxListeners.forEach((f) => f(e));
  if (sfxChannel === undefined) sfxChannel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("hacho-sfx");
  sfxChannel?.postMessage(e);
}
export function onSfx(f: (e: SfxEvent) => void) {
  sfxListeners.add(f);
  const ch = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("hacho-sfx");
  if (ch) ch.onmessage = (m: MessageEvent<SfxEvent>) => f(m.data);
  return () => {
    sfxListeners.delete(f);
    ch?.close();
  };
}

// A sound's length once it has loaded here; a guess until then.
const seconds = new Map<Sfx, number>();
export const sfxSeconds = (name: Sfx) => seconds.get(name) ?? 2.5;

function load(name: Sfx): Promise<AudioBuffer | null> {
  let p = buffers.get(name);
  if (!p) {
    const c = ctx!;
    p = fetch(`/sfx/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .then((buf) => (seconds.set(name, buf.duration), buf))
      .catch(() => null); // a missing sound just stays silent
    buffers.set(name, p);
  }
  return p;
}

// Call from a click or tap. Creates the audio context and fetches the sounds.
export function unlockSound(preload: readonly Sfx[]) {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    ctx.onstatechange = notify;
    // Not on every click, and never during one: a redraw between a click and its change event puts a radio button
    // or checkbox back to what it was, and the change is lost.
    setTimeout(notify);
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  preload.forEach(load);
}

const running = () => !!ctx && ctx.state === "running";

// rate > 1 plays higher and faster; vol 1 is the file as it is; from skips its first seconds.
// Mute is decided here, by the page the sound belongs to.
export function play(name: Sfx, rate = 1, vol = 1, from = 0) {
  if (muted) return;
  announce({ t: "play", name, rate, vol, from });
  if (running()) playHere(name, rate, vol, from);
  else relayTo()?.postMessage({ t: "play", to: relayTo.id, name, rate, vol, from } satisfies Msg);
}

function playHere(name: Sfx, rate: number, vol = 1, from = 0) {
  if (!running()) return;
  load(name).then((buf) => void (buf && start(buf, name, rate, vol, from)));
}
function start(buf: AudioBuffer, name: Sfx, rate: number, vol: number, from: number) {
  const src = ctx!.createBufferSource();
  const gain = ctx!.createGain();
  gain.gain.value = (VOLUME[name] ?? 1) * vol;
  src.buffer = buf;
  src.playbackRate.value = rate;
  src.connect(gain).connect(bus(name));
  src.start(0, from);
  return src;
}

// The drumrolls run until the admin stops them: their files loop over these seconds (the same numbers
// as SFX_LOOPS in scripts/sfx/synth.js). One loop plays at a time.
const LOOPS: Partial<Record<Sfx, [number, number]>> = { podium_roll: [4, 10], podium_roll1: [4.5, 13.5], sp_roll: [3.936, 8.856], shima_roll: [2, 6] };
let looping: { name: Sfx; stop: () => void } | null = null;
let loopRelay = ""; // the admin window playing the loop for us, if any
let loopSaid = false; // told the music a loop is on (even one nobody could play)

export function startLoop(name: Sfx) {
  stopLoop();
  if (muted) return;
  announce({ t: "loop", on: true });
  loopSaid = true;
  if (running()) loopHere(name);
  else {
    const ch = relayTo();
    if (!ch) return;
    loopRelay = relayTo.id;
    ch.postMessage({ t: "loop", to: loopRelay, name } satisfies Msg);
  }
}

// fade: seconds to fade out over (a stop into the next sound wants it short)
export function stopLoop(fade = 0.04) {
  if (loopSaid) announce({ t: "loop", on: false });
  loopSaid = false;
  stopLoopHere(fade);
  if (loopRelay) {
    screenChannel?.postMessage({ t: "loopStop", to: loopRelay, fade } satisfies Msg);
    loopRelay = "";
  }
}
let stopFade = 0.04;

function loopHere(name: Sfx) {
  stopLoopHere(0.04);
  const c = ctx!;
  let src: AudioBufferSourceNode | null = null;
  const gain = c.createGain();
  gain.connect(bus(name));
  const me = {
    name,
    stop: () => {
      const t = c.currentTime;
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + stopFade);
      src?.stop(t + stopFade + 0.02);
      src = null;
    },
  };
  looping = me;
  load(name).then((buf) => {
    if (!buf || looping !== me) return; // stopped before it loaded
    const [a, b] = LOOPS[name] ?? [0, buf.duration];
    src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = a;
    src.loopEnd = Math.min(b, buf.duration);
    src.connect(gain);
    src.start();
  });
}
function stopLoopHere(fade = 0.04) {
  stopFade = fade;
  looping?.stop();
  looping = null;
}

// The phone's needle click: a short beep, made here instead of loaded, and a
// little lower and louder on every 10. Fast drags are thinned out so the
// clicks don't run together into a buzz.
let lastClick = 0;
export function click(strong = false) {
  if (muted || !ctx || ctx.state !== "running") return;
  const c = ctx;
  const t = c.currentTime;
  if (t - lastClick < 0.018) return;
  lastClick = t;
  const osc = c.createOscillator();
  osc.type = "square";
  osc.frequency.value = strong ? 1920 : 2400;
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 5000;
  const gain = c.createGain();
  gain.gain.setValueAtTime(strong ? 0.19 : 0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
  osc.connect(filter).connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + 0.02);
}

export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(KEY, m ? "0" : "1");
  } catch {
    // private window: the choice lasts until reload
  }
  notify();
}

// Tries to unlock at load (works where the browser allows autoplay for the
// site; otherwise the context just stays suspended) and again on the first
// click, tap or key press. pointerup/touchend/click are listened to as well
// because on phones pointerdown does not count as a user gesture. Re-renders
// when sound becomes available or is muted.
const UNLOCK_EVENTS = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;

export function useSound(preload: readonly Sfx[]) {
  const [, bump] = useState(0);
  useEffect(() => {
    const on = () => bump((x) => x + 1);
    listeners.add(on);
    const first = () => unlockSound(preload);
    unlockSound(preload);
    const opts = (e: string) => (e === "touchend" ? { passive: true } : undefined);
    UNLOCK_EVENTS.forEach((e) => window.addEventListener(e, first, opts(e)));
    return () => {
      listeners.delete(on);
      UNLOCK_EVENTS.forEach((e) => window.removeEventListener(e, first));
    };
  }, []);
  return { ready: running(), muted };
}

// --- Relay between the projector and admin windows --------------------------

type Msg =
  | { t: "hello" } // projector → admin: say whether you can play
  | { t: "ready"; id: string; on: boolean } // admin → projector
  | { t: "play"; to: string; name: Sfx; rate: number; vol?: number; from?: number } // projector → one admin
  | { t: "loop"; to: string; name: Sfx } // projector → one admin: start a drumroll loop
  | { t: "loopStop"; to: string; fade: number }; // projector → that admin: stop it

const CHANNEL = "hacho-sound";
const openChannel = () =>
  typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);

// Projector side: the admin windows that can play right now, oldest first.
// Sounds go to the first one only, so two admin tabs don't play twice.
const relays = new Set<string>();
let screenChannel: BroadcastChannel | null = null;
function relayTo() {
  const id = relays.values().next().value;
  relayTo.id = id ?? "";
  return id ? screenChannel : null;
}
relayTo.id = "";

// The projector: plays itself once clicked, through an admin window until then.
// `ready` is true when either can play.
export function useScreenSound(preload: readonly Sfx[]) {
  const own = useSound(preload);
  useEffect(() => {
    const ch = openChannel();
    if (!ch) return;
    screenChannel = ch;
    ch.onmessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      if (m.t !== "ready") return;
      if (m.on) relays.add(m.id);
      else relays.delete(m.id);
      notify();
    };
    ch.postMessage({ t: "hello" } satisfies Msg);
    return () => {
      ch.close();
      screenChannel = null;
      relays.clear();
    };
  }, []);
  return { ...own, ready: own.ready || relays.size > 0, relayed: !own.ready && relays.size > 0 };
}

// The admin page: unlocks on the operator's clicks and plays what the projector
// sends. Its own mute doesn't apply; the projector has already checked its own.
export function useSoundRelay(preload: readonly Sfx[]) {
  const own = useSound(preload);
  useEffect(() => {
    const ch = openChannel();
    if (!ch) return;
    const id = Math.random().toString(36).slice(2);
    let last: boolean | null = null;
    const say = (force = false) => {
      const on = running();
      if (!force && on === last) return;
      last = on;
      ch.postMessage({ t: "ready", id, on } satisfies Msg);
    };
    ch.onmessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      if (m.t === "hello") say(true);
      else if (m.t === "play" && m.to === id) playHere(m.name, m.rate, m.vol, m.from);
      else if (m.t === "loop" && m.to === id && running()) loopHere(m.name);
      else if (m.t === "loopStop" && m.to === id) stopLoopHere(m.fade);
    };
    const changed = () => say();
    listeners.add(changed);
    say(true);
    const bye = () => ch.postMessage({ t: "ready", id, on: false } satisfies Msg);
    const back = () => say(true); // restored from the back/forward cache
    window.addEventListener("pagehide", bye);
    window.addEventListener("pageshow", back);
    return () => {
      bye();
      listeners.delete(changed);
      window.removeEventListener("pagehide", bye);
      window.removeEventListener("pageshow", back);
      ch.close();
    };
  }, []);
  return own;
}
