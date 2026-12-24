// What stands for a table on /screen3d. world.ts decides where each one is and how it feels (TokenPose, every frame);
// a design (three/tokens/*.ts) only draws that. The designs can be swapped while the game runs.
import type * as THREE from "three";

export type Mood =
  | "sleep" // the table isn't here, or hasn't answered yet
  | "awake" // here, or has answered
  | "tense" // the needle is searching, or a drumroll is going
  | "sad" // not this time
  | "joy" // the closest table, a place on the podium, the winner
  | "clap"; // the others, once somebody has won

// The same in finer steps, one for every moment of the game. The little figures (toykit.ts) act these out; the other
// designs only know the six moods above.
export type Feel =
  | "sleep" // not here
  | "join" // just joined the lobby: hello! Then passing the time there
  | "named" // the team has a name now: up on the board with it
  | "listen" // あそびかた, 途中経過, before the drumroll
  | "pump" // ここから本番！
  | "think" | "hurry" // the table is still talking; ten seconds left
  | "done" // answered: できた！ Then at ease
  | "whee" // flying to its place on the dial
  | "nervous" // landed, waiting for the 正解
  | "tense" // the needle is searching (near: it is passing by)
  | "joy" | "close" | "last" | "clap" // the closest table | so nearly | the farthest | everybody else
  | "buried" // a free question, and a wrong answer: a heap of snow on its head
  | "boast" | "gloom" // 途中経過: among the first | far behind
  | "missed" // here, but no answer came
  | "pray" // a drumroll of the 表彰式
  | "glare" | "brawl" | "flung" // several equally close for the 特別賞: squaring up | in the thick of it | thrown through the air
  | "glad" // 2位, 3位
  | "awe" | "soar"; // before the castle | flying there, and out of the cabin
export const MOOD_OF: Record<Feel, Mood> = { sleep: "sleep", join: "awake", named: "joy", listen: "awake", pump: "awake", think: "sleep", hurry: "sleep", done: "awake", whee: "awake", nervous: "awake", tense: "tense", joy: "joy", close: "clap", last: "sad", clap: "clap", buried: "sad", boast: "joy", gloom: "sad", missed: "sleep", pray: "tense", glare: "tense", brawl: "tense", flung: "sad", glad: "joy", awe: "awake", soar: "awake" };

export type TokenPose = {
  x: number; y: number; z: number; // its middle
  r: number; // its radius in metres: 0.6 on the ice, 0.46 on the dial, about 1.2 on the podium. The body fills this and no more; hats and such may go up to 1.7 r
  glow: number; // 0.03 dark, 0.6 lit, up to 2 for a moment as it lights or lands
  gilt: number; // 0–1: turning gold
  dull: number; // 0–1: 1 is not lit yet: dark, still readable
  lit: number; // 0–1: how lit the night is
  fade: number; // 0–1: how visible the number is (it dims just before the answer)
  mood: Mood; since: number; // and how many seconds it has been in it
  feel: Feel; felt: number; // the finer mood, and how many seconds it has been in that
  near: number; // 0–1: the searching needle is right beside it
  fly: number; // 0–1: in the air and moving fast
  turn?: number; // stands turned this much (radians, + to the right of the picture) from facing the camera, and holds still there
  look?: number; // feel "named": which of the ways to arrive (timing.ts CALL_LOOKS)
  team?: boolean; // the lobby: whether the table has sent its team name
  crown: boolean; // a gold crown (ceremony.ts draws it) sits on it: 0.86 r above the middle, about r wide. No own hat then
};
export type TokenSet = {
  begin(now: number, camera: THREE.Camera): void;
  put(i: number, p: TokenPose): void; // once for every table, between begin and end
  end(): void;
  dispose(): void;
};
export type TokenMaker = (scene: THREE.Scene, numbers: number[]) => TokenSet;
